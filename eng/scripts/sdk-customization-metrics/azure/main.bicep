// Hosting for the SDK customization metrics dashboard with human review.
//
//   Container App (consumption)  serves the dashboard and /api/reviews
//     - the site files and the server bundle both come from the GitHub Pages copy, so new
//       data and code reach the site without deploying anything to Azure (GitHub Actions
//       cannot sign in to Microsoft tenants from a personal fork)
//     - built-in sign-in (Microsoft Entra ID) identifies reviewers
//     - a user-assigned managed identity reads and writes Cosmos DB
//   Cosmos DB for NoSQL (serverless)  stores submitted reviews; key access is disabled
//
// Container Apps rather than App Service: internal Microsoft subscriptions start with an App
// Service quota of zero for every plan size, and Container Apps does not use that quota.
// Deployed by azure/setup.sh. No role assignments are made here (Cosmos DB data access uses a
// Cosmos DB SQL role assignment).

@description('Azure region for all resources.')
param location string = resourceGroup().location

@description('Short prefix for resource names (lowercase letters and digits).')
@minLength(3)
@maxLength(12)
param namePrefix string = 'sdkmetrics'

@description('Comma-separated sign-in names allowed to submit reviews, or * for anyone who signs in. Empty means nobody.')
param reviewers string = ''

@description('Client ID of the Microsoft Entra app registration used for sign-in. Empty leaves sign-in off (the site is read-only).')
param authClientId string = ''

@description('Tenant that reviewers sign in with.')
param authTenantId string = tenant().tenantId

@description('GitHub Pages root of the published site; the app serves its files and runs its server bundle.')
param siteUpstream string = 'https://iscai-msft.github.io/typespec-azure/'

@description('Public Node.js image the server bundle runs on.')
param image string = 'docker.io/library/node:22-alpine'

var suffix = uniqueString(resourceGroup().id, namePrefix)
var databaseName = 'sdkmetrics'
var containerName = 'reviews'
// Cosmos DB Built-in Data Contributor (data plane read/write).
var cosmosDataContributor = '00000000-0000-0000-0000-000000000002'

resource cosmos 'Microsoft.DocumentDB/databaseAccounts@2024-11-15' = {
  name: '${namePrefix}-${suffix}'
  location: location
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    capabilities: [{ name: 'EnableServerless' }]
    locations: [{ locationName: location, failoverPriority: 0 }]
    consistencyPolicy: { defaultConsistencyLevel: 'Session' }
    disableLocalAuth: true
    disableKeyBasedMetadataWriteAccess: true
    minimalTlsVersion: 'Tls12'
    publicNetworkAccess: 'Enabled'
  }
}

resource database 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2024-11-15' = {
  parent: cosmos
  name: databaseName
  properties: { resource: { id: databaseName } }
}

resource reviewsContainer 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-11-15' = {
  parent: database
  name: containerName
  properties: {
    resource: {
      id: containerName
      partitionKey: { paths: ['/identity'], kind: 'Hash' }
    }
  }
}

resource appIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-${namePrefix}-app'
  location: location
}

// Microsoft subscriptions deny Container Apps environments outside a virtual network
// (policy "acatsgfornonvnetenv"), so the environment gets its own network. Ingress stays // cspell:disable-line
// public: the network security group admits HTTPS (and HTTP, which redirects) from the internet.
resource nsg 'Microsoft.Network/networkSecurityGroups@2024-05-01' = {
  name: 'nsg-${namePrefix}-apps'
  location: location
  properties: {
    securityRules: [
      {
        name: 'allow-web-inbound'
        properties: {
          priority: 100
          direction: 'Inbound'
          access: 'Allow'
          protocol: 'Tcp'
          sourceAddressPrefix: 'Internet'
          sourcePortRange: '*'
          destinationAddressPrefix: 'VirtualNetwork'
          destinationPortRanges: ['80', '443']
        }
      }
    ]
  }
}

resource network 'Microsoft.Network/virtualNetworks@2024-05-01' = {
  name: 'vnet-${namePrefix}'
  location: location
  properties: {
    addressSpace: { addressPrefixes: ['10.40.0.0/16'] }
    subnets: [
      {
        name: 'container-apps'
        properties: {
          addressPrefix: '10.40.0.0/23'
          // Required by Microsoft policy; the environment's own load balancer handles outbound.
          defaultOutboundAccess: false
          networkSecurityGroup: { id: nsg.id }
          delegations: [
            { name: 'container-apps', properties: { serviceName: 'Microsoft.App/environments' } }
          ]
        }
      }
    ]
  }
}

resource environment 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: '${namePrefix}-env-${suffix}'
  location: location
  properties: {
    vnetConfiguration: {
      infrastructureSubnetId: network.properties.subnets[0].id
      internal: false
    }
    workloadProfiles: [{ name: 'Consumption', workloadProfileType: 'Consumption' }]
  }
}

resource app 'Microsoft.App/containerApps@2024-03-01' = {
  name: '${namePrefix}-${suffix}'
  location: location
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${appIdentity.id}': {} } }
  properties: {
    managedEnvironmentId: environment.id
    workloadProfileName: 'Consumption'
    configuration: {
      ingress: {
        external: true
        targetPort: 8080
        transport: 'auto'
        allowInsecure: false
      }
    }
    template: {
      containers: [
        {
          name: 'site'
          image: image
          // Fetch the server bundle the Pages workflow publishes, then run it. Each new replica
          // (after every scale-from-zero) picks up the latest bundle.
          command: ['node']
          args: [
            '--input-type=module'
            '-e'
            'const r = await fetch(process.env.SERVER_URL); if (!r.ok) throw new Error("server bundle: HTTP " + r.status); const { writeFile } = await import("node:fs/promises"); await writeFile("/tmp/server.mjs", Buffer.from(await r.arrayBuffer())); await import("/tmp/server.mjs");'
          ]
          resources: { cpu: json('0.25'), memory: '0.5Gi' }
          env: [
            { name: 'PORT', value: '8080' }
            { name: 'NODE_ENV', value: 'production' }
            { name: 'SITE_UPSTREAM', value: siteUpstream }
            { name: 'SERVER_URL', value: '${siteUpstream}review-server/server.mjs' }
            { name: 'COSMOS_ENDPOINT', value: cosmos.properties.documentEndpoint }
            { name: 'COSMOS_DATABASE', value: databaseName }
            { name: 'COSMOS_CONTAINER', value: containerName }
            { name: 'SDK_METRICS_REVIEWERS', value: reviewers }
            // DefaultAzureCredential picks the user-assigned identity by its client id.
            { name: 'AZURE_CLIENT_ID', value: appIdentity.properties.clientId }
            // Trust the sign-in headers only when Container Apps sign-in is in front of the app.
            { name: 'SDK_METRICS_TRUST_AUTH_HEADERS', value: empty(authClientId) ? 'false' : 'true' }
          ]
          probes: [
            { type: 'Startup', httpGet: { path: '/healthz', port: 8080 }, periodSeconds: 5, failureThreshold: 24 }
            { type: 'Liveness', httpGet: { path: '/healthz', port: 8080 }, periodSeconds: 30 }
            { type: 'Readiness', httpGet: { path: '/healthz', port: 8080 }, periodSeconds: 10 }
          ]
        }
      ]
      // Scales to zero when idle: the first visit after a quiet spell takes a few seconds.
      scale: { minReplicas: 0, maxReplicas: 1 }
    }
  }
}

// Sign-in is optional for visitors (the dashboard is public); the API requires it to submit.
resource auth 'Microsoft.App/containerApps/authConfigs@2024-03-01' = if (!empty(authClientId)) {
  parent: app
  name: 'current'
  properties: {
    platform: { enabled: true }
    globalValidation: { unauthenticatedClientAction: 'AllowAnonymous' }
    identityProviders: {
      azureActiveDirectory: {
        enabled: true
        registration: {
          openIdIssuer: '${az.environment().authentication.loginEndpoint}${authTenantId}/v2.0'
          clientId: authClientId
        }
        validation: { allowedAudiences: [authClientId, 'api://${authClientId}'] }
      }
    }
  }
}

resource cosmosAccess 'Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments@2024-11-15' = {
  parent: cosmos
  name: guid(cosmos.id, appIdentity.id, cosmosDataContributor)
  properties: {
    roleDefinitionId: '${cosmos.id}/sqlRoleDefinitions/${cosmosDataContributor}'
    principalId: appIdentity.properties.principalId
    scope: cosmos.id
  }
}

output appName string = app.name
output siteUrl string = 'https://${app.properties.configuration.ingress.fqdn}'
output signInRedirectUri string = 'https://${app.properties.configuration.ingress.fqdn}/.auth/login/aad/callback'
output cosmosAccount string = cosmos.name
