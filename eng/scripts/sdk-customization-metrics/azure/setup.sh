#!/usr/bin/env bash
# One-time Azure setup for the hosted dashboard with human review. Safe to run again.
#
# Runs in bash (macOS, Linux, WSL or Git Bash on Windows).
# Needs: Azure CLI signed in (`az login --tenant <tenant>`) with Owner on the subscription or
# resource group, and GitHub CLI signed in (`gh auth login`) with admin on the repository.
#
#   SUB=<subscription> TENANT=<tenant> REVIEWERS='you@microsoft.com,teammate@microsoft.com' ./setup.sh
#
# Optional settings (environment variables):
#   RG, LOCATION      resource group and region (default: rg-sdk-customization-metrics, eastus2)
#   REPO              GitHub repository (default: iscai-msft/typespec-azure)
#   AUTH_CLIENT_ID    app registration for reviewer sign-in; leave unset on the first run
#   AUTH_TENANT_ID    tenant reviewers sign in with (default: TENANT)
#
# What it does:
#   1. Creates the resource group.
#   2. Creates an identity for GitHub Actions with Contributor on that group only, trusted for
#      this repository's "sdk-metrics-azure" environment (OIDC: no secrets are stored).
#   3. Deploys main.bicep: Container App (placeholder image), registry, Cosmos DB, and the
#      app's identity with access to the database.
#   4. Grants the registry roles: the app pulls, GitHub Actions pushes.
#   5. Sets the repository variables the deploy and weekly workflows read.
#   6. Starts the deploy workflow, which builds the site image and deploys it.
set -euo pipefail

SUB=${SUB:?Set SUB to the subscription id}
TENANT=${TENANT:?Set TENANT to the subscription tenant id}
RG=${RG:-rg-sdk-customization-metrics}
LOCATION=${LOCATION:-eastus2}
REPO=${REPO:-iscai-msft/typespec-azure}
BRANCH=sdk-customization-metrics
REVIEWERS=${REVIEWERS:?Set REVIEWERS to a comma-separated list of sign-in names, or *}
AUTH_CLIENT_ID=${AUTH_CLIENT_ID:-}
AUTH_TENANT_ID=${AUTH_TENANT_ID:-$TENANT}
IDENTITY=id-sdk-metrics-github
DEPLOYMENT=sdk-customization-metrics
HERE=$(cd "$(dirname "$0")" && pwd)

step() { printf '\n== %s\n' "$*"; }

# Grants a role to a service principal by object id; no Microsoft Graph lookup is needed
# (corporate tenants often refuse the CLI a Graph token without an extra sign-in).
grant() { # principal-id role scope
  local count
  count=$(az role assignment list --scope "$3" --role "$2" --fill-principal-name false \
    --query "length([?principalId=='$1'])" -o tsv)
  if [ "$count" != "0" ]; then
    echo "  $2 already assigned"
    return
  fi
  for attempt in 1 2 3 4 5 6; do # a new identity can take a minute to propagate
    if az role assignment create --assignee-object-id "$1" --assignee-principal-type ServicePrincipal \
      --role "$2" --scope "$3" --query roleDefinitionName -o tsv; then
      return
    fi
    [ "$attempt" = 6 ] && exit 1
    echo "  waiting for the identity to propagate…"
    sleep 20
  done
}

step "Subscription"
az account set --subscription "$SUB"
if [ "$(az account show --query tenantId -o tsv)" != "$TENANT" ]; then
  echo "Subscription $SUB is not in tenant $TENANT. Run: az login --tenant $TENANT" >&2
  exit 1
fi
az account show --query '{subscription:name, user:user.name}' -o table

step "Resource providers"
for ns in Microsoft.App Microsoft.ContainerRegistry Microsoft.DocumentDB Microsoft.ManagedIdentity Microsoft.Network; do
  az provider register --namespace "$ns" --wait && echo "  $ns"
done

step "Resource group $RG ($LOCATION)"
az group create --name "$RG" --location "$LOCATION" --query properties.provisioningState -o tsv
SCOPE=$(az group show --name "$RG" --query id -o tsv)

step "GitHub Actions identity"
az identity create --resource-group "$RG" --name "$IDENTITY" --query name -o tsv
CLIENT_ID=$(az identity show -g "$RG" -n "$IDENTITY" --query clientId -o tsv)
PRINCIPAL_ID=$(az identity show -g "$RG" -n "$IDENTITY" --query principalId -o tsv)
grant "$PRINCIPAL_ID" Contributor "$SCOPE"
SUBJECT="repo:$REPO:environment:sdk-metrics-azure"
if ! az identity federated-credential show -g "$RG" --identity-name "$IDENTITY" \
  --name github-sdk-metrics-azure >/dev/null 2>&1; then
  az identity federated-credential create -g "$RG" --identity-name "$IDENTITY" \
    --name github-sdk-metrics-azure --issuer https://token.actions.githubusercontent.com \
    --subject "$SUBJECT" --audiences api://AzureADTokenExchange --query subject -o tsv
else
  echo "Federated credential already exists ($SUBJECT)"
fi

step "Azure resources (main.bicep) — takes a few minutes"
# Keep the image of an earlier deployment, so running this again does not take the site down.
IMAGE=$(az deployment group show -g "$RG" -n "$DEPLOYMENT" --query properties.parameters.image.value \
  -o tsv 2>/dev/null || true)
PARAMS=(reviewers="$REVIEWERS" authClientId="$AUTH_CLIENT_ID" authTenantId="$AUTH_TENANT_ID")
[ -n "$IMAGE" ] && PARAMS+=(image="$IMAGE")
reason() { # Azure's reason for the last failure (some CLI versions print "content ... consumed")
  sleep 15 # the activity log lags a few seconds
  az monitor activity-log list --resource-group "$RG" --offset 15m \
    --query "[?status.value=='Failed'] | [0].properties.statusMessage" -o tsv >&2
  # A policy denial names its policies only here; print each one's name.
  az monitor activity-log list --resource-group "$RG" --offset 15m \
    --query "[?operationName.value=='Microsoft.Authorization/policies/deny/action'] | [0].properties.policies" \
    -o tsv 2>/dev/null | python3 -c '
import json, sys
text = sys.stdin.read().strip()
for p in json.loads(text) if text else []:
    print("  denied by policy:", p.get("policyDefinitionDisplayName") or p.get("policyDefinitionName"), "|", p.get("policyDefinitionId"))
' >&2 || true
}
if ! az deployment group validate --resource-group "$RG" --template-file "$HERE/main.bicep" \
  --parameters "${PARAMS[@]}" --query properties.provisioningState -o tsv; then
  echo "The template was rejected; nothing was deployed. Azure's reason:" >&2
  reason
  exit 1
fi
if ! az deployment group create --resource-group "$RG" --name "$DEPLOYMENT" \
  --template-file "$HERE/main.bicep" --parameters "${PARAMS[@]}" \
  --query properties.provisioningState -o tsv; then
  echo "Deployment failed. Failed operations:" >&2
  az deployment operation group list --resource-group "$RG" --name "$DEPLOYMENT" \
    --query "[?properties.provisioningState=='Failed'].{resource:properties.targetResource.resourceType, error:properties.statusMessage.error.message}" \
    -o json >&2
  exit 1
fi
output() {
  az deployment group show --resource-group "$RG" --name "$DEPLOYMENT" \
    --query "properties.outputs.$1.value" -o tsv
}
SITE_URL=$(output siteUrl)
REDIRECT=$(output signInRedirectUri)
REGISTRY_ID=$(az acr show --name "$(output registryName)" --query id -o tsv)

step "Registry access"
grant "$(output appIdentityPrincipalId)" AcrPull "$REGISTRY_ID"
grant "$PRINCIPAL_ID" AcrPush "$REGISTRY_ID"

step "Repository variables on $REPO"
set_var() { gh variable set "$1" --body "$2" --repo "$REPO" && echo "  $1"; }
set_var AZURE_CLIENT_ID "$CLIENT_ID"
set_var AZURE_TENANT_ID "$TENANT"
set_var AZURE_SUBSCRIPTION_ID "$SUB"
set_var SDK_METRICS_AZURE_RESOURCE_GROUP "$RG"
set_var SDK_METRICS_REVIEWERS "$REVIEWERS"
set_var SDK_METRICS_AZURE_ENABLED true
if [ -n "$AUTH_CLIENT_ID" ]; then
  set_var SDK_METRICS_AUTH_CLIENT_ID "$AUTH_CLIENT_ID"
  set_var SDK_METRICS_AUTH_TENANT_ID "$AUTH_TENANT_ID"
  # Only once sign-in works: the weekly job then applies reviews, and Pages links here.
  set_var SDK_METRICS_REVIEW_SITE "$SITE_URL"
fi

step "Deploying the site"
gh workflow run sdk-customization-metrics-azure.yml --repo "$REPO" --ref "$BRANCH"
echo "Follow it with: gh run watch --repo $REPO \$(gh run list --repo $REPO --workflow sdk-customization-metrics-azure.yml --limit 1 --json databaseId -q '.[0].databaseId')"

step "Done"
echo "Site (once the workflow finishes): $SITE_URL/sdk-customization-metrics/"
if [ -z "$AUTH_CLIENT_ID" ]; then
  cat <<MSG

Sign-in is not set up yet, so the site is read-only. Next:
  1. Create an app registration in the tenant your reviewers sign in with:
       az ad app create --display-name "SDK customization metrics" \\
         --sign-in-audience AzureADMyOrg --enable-id-token-issuance true \\
         --web-redirect-uris "$REDIRECT" --query appId -o tsv
  2. Run this script again with AUTH_CLIENT_ID=<that appId> (and AUTH_TENANT_ID=<that tenant>
     if it is not $TENANT).
MSG
fi
