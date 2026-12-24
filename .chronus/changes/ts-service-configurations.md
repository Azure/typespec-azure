---
changeKind: feature
packages:
  - "@azure-tools/typespec-ts"
---

Support TCGC `serviceConfigurations` and `serviceConfigurations.audience` (`@azureServiceConfigurations` and `@clientServiceAudience`), emitting shared extensible audience enums (`Known<Service>Audience`), optional `audience` client options, and default (`public`) endpoint and credential resolution.
