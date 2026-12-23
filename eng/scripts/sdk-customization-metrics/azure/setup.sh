#!/usr/bin/env bash
# One-time Azure setup for the hosted review site. Safe to run again.
#
# Runs in bash (macOS, Linux, WSL or Git Bash on Windows), from the repository root.
# Needs: Azure CLI signed in (`az login --tenant <tenant>`) with Contributor (or Owner) on the
# subscription or resource group; GitHub CLI signed in (`gh auth login`) only for the second
# run, which sets the repository variable that links the Pages copy to the review site.
#
#   SUB=<subscription> TENANT=<tenant> REVIEWERS='you@microsoft.com,teammate@microsoft.com' ./setup.sh
#
# Optional settings (environment variables):
#   RG, LOCATION      resource group and region (default: rg-sdk-customization-metrics, eastus2)
#   REPO              GitHub repository (default: iscai-msft/typespec-azure)
#   AUTH_CLIENT_ID    app registration for reviewer sign-in; leave unset on the first run
#   AUTH_TENANT_ID    tenant reviewers sign in with (default: TENANT)
#
# The site needs no deployments after this: it serves the GitHub Pages copy and runs the server
# bundle the Pages workflow publishes (see main.bicep). Rerun this script only to change
# reviewers or sign-in, or after editing main.bicep.
set -euo pipefail

SUB=${SUB:?Set SUB to the subscription id}
TENANT=${TENANT:?Set TENANT to the subscription tenant id}
RG=${RG:-rg-sdk-customization-metrics}
LOCATION=${LOCATION:-eastus2}
REPO=${REPO:-iscai-msft/typespec-azure}
REVIEWERS=${REVIEWERS:?Set REVIEWERS to a comma-separated list of sign-in names, or *}
AUTH_CLIENT_ID=${AUTH_CLIENT_ID:-}
AUTH_TENANT_ID=${AUTH_TENANT_ID:-$TENANT}
DEPLOYMENT=sdk-customization-metrics
HERE=$(cd "$(dirname "$0")" && pwd)

step() { printf '\n== %s\n' "$*"; }

step "Subscription"
az account set --subscription "$SUB"
if [ "$(az account show --query tenantId -o tsv)" != "$TENANT" ]; then
  echo "Subscription $SUB is not in tenant $TENANT. Run: az login --tenant $TENANT" >&2
  exit 1
fi
az account show --query '{subscription:name, user:user.name}' -o table

step "Resource providers"
for ns in Microsoft.App Microsoft.DocumentDB Microsoft.ManagedIdentity Microsoft.Network; do
  az provider register --namespace "$ns" --wait && echo "  $ns"
done

step "Resource group $RG ($LOCATION)"
az group create --name "$RG" --location "$LOCATION" --query properties.provisioningState -o tsv

step "Azure resources (main.bicep) — takes a few minutes"
PARAMS=(reviewers="$REVIEWERS" authClientId="$AUTH_CLIENT_ID" authTenantId="$AUTH_TENANT_ID")
reason() { # Azure's reason for the last failure (some CLI versions print "content ... consumed")
  sleep 15 # the activity log lags a few seconds
  az monitor activity-log list --resource-group "$RG" --offset 15m \
    --query "[?status.value=='Failed'] | [0].properties.statusMessage" -o tsv >&2
  # A policy denial names its policies only here; print each one's name.
  az monitor activity-log list --resource-group "$RG" --offset 15m \
    --query "[?operationName.value=='Microsoft.Authorization/policies/deny/action'] | [0].properties.policies" \
    -o tsv 2> /dev/null | python3 -c '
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

step "Checking the site"
for attempt in $( # a new replica downloads the server bundle first
  seq 1 24
); do
  if curl -fsS "$SITE_URL/healthz" > /dev/null 2>&1; then
    echo "  $SITE_URL/healthz is up"
    break
  fi
  [ "$attempt" = 24 ] && echo "  Not answering yet; check: az containerapp logs show -g $RG -n $(output appName)" >&2
  sleep 10
done

if [ -n "$AUTH_CLIENT_ID" ]; then
  step "Repository variable on $REPO"
  # The weekly job then applies reviews from the site, and the Pages copy links to it.
  gh variable set SDK_METRICS_REVIEW_SITE --body "$SITE_URL" --repo "$REPO" && echo "  SDK_METRICS_REVIEW_SITE"
fi

step "Done"
echo "Site: $SITE_URL/sdk-customization-metrics/"
if [ -z "$AUTH_CLIENT_ID" ]; then
  cat << MSG

Sign-in is not set up yet, so the site is read-only. Next:
  1. Create an app registration in the tenant your reviewers sign in with:
       az ad app create --display-name "SDK customization metrics" \\
         --sign-in-audience AzureADMyOrg --enable-id-token-issuance true \\
         --web-redirect-uris "$REDIRECT" --query appId -o tsv
  2. Run this script again with AUTH_CLIENT_ID=<that appId> (and AUTH_TENANT_ID=<that tenant>
     if it is not $TENANT).
MSG
fi
