// Hosting for the SDK customization metrics dashboard with human review.
//
//   Container App (consumption)  serves the published dashboard and /api/reviews
//     - built-in sign-in (Microsoft Entra ID) identifies reviewers
//     - a user-assigned managed identity pulls the image and reads and writes Cosmos DB
//   Container registry (Basic)   holds the site image the deploy workflow builds
//   Cosmos DB for NoSQL (serverless)  stores submitted reviews; key access disabled
//
// Container Apps rather than App Service: internal Microsoft subscriptions start with an App
// Service quota of zero for every plan size, and Container Apps does not use that quota.
//
// azure/setup.sh deploys this once (with a placeholder image) and grants the registry roles;
// the deploy workflow then redeploys it with each new image. The deploying identity needs
// Contributor on the group only: no role assignments are made here (Cosmos DB data access
// uses a Cosmos DB SQL role assignment; registry roles are granted by setup.sh).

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

@description('Site image. The default is a public placeholder, used until the first deploy.')
param image string = 'mcr.microsoft.com/k8se/quickstart:latest'

var placeholderImage = 'mcr.microsoft.com/k8se/quickstart:latest'
var usesPlaceholder = image == placeholderImage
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

resource registry 'Microsoft.ContainerRegistry/registries@2023-07-01' = {
  name: '${namePrefix}${suffix}'
  location: location
  sku: { name: 'Basic' }
  properties: { adminUserEnabled: false }
}

// Microsoft subscriptions deny Container Apps environments outside a virtual network
// (policy "acatsgfornonvnetenv"), so the environment gets its own network. Ingress stays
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
        targetPort: usesPlaceholder ? 80 : 8080
        transport: 'auto'
        allowInsecure: false
      }
      registries: usesPlaceholder ? [] : [{ server: registry.properties.loginServer, identity: appIdentity.id }]
    }
    template: {
      containers: [
        {
          name: 'site'
          image: image
          resources: { cpu: json('0.25'), memory: '0.5Gi' }
          env: [
            { name: 'PORT', value: '8080' }
            { name: 'COSMOS_ENDPOINT', value: cosmos.properties.documentEndpoint }
            { name: 'COSMOS_DATABASE', value: databaseName }
            { name: 'COSMOS_CONTAINER', value: containerName }
            { name: 'SDK_METRICS_REVIEWERS', value: reviewers }
            // DefaultAzureCredential picks the user-assigned identity by its client id.
            { name: 'AZURE_CLIENT_ID', value: appIdentity.properties.clientId }
            // Trust the sign-in headers only when Container Apps sign-in is in front of the app.
            { name: 'SDK_METRICS_TRUST_AUTH_HEADERS', value: empty(authClientId) ? 'false' : 'true' }
          ]
          probes: usesPlaceholder ? [] : [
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
output registryName string = registry.name
output registryLoginServer string = registry.properties.loginServer
output appIdentityPrincipalId string = appIdentity.properties.principalId
output cosmosAccount string = cosmos.name
