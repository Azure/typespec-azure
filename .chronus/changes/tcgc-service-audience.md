---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
---

Expose a shared service-level extensible `SdkEnumType` on `SdkClientInitializationType.serviceConfigurations.audience` when every `@azureServiceConfigurations` entry uses a single `/.default` OAuth2 scope, and add the scoped `@clientServiceAudience` decorator to customize the generated audience enum name and member names in `client.tsp`.
