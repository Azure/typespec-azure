---
changeKind: feature
packages:
  - "@azure-tools/typespec-ts"
---

Support paired endpoint and authentication `serviceConfigurations` metadata from TCGC (`@azureServiceConfigurations` and `@clientServiceAudience`), emitting typed `serviceConfiguration` and `audience` client options, shared extensible audience enums from `serviceConfigurations.audience`, and per-configuration endpoint and credential resolution.
