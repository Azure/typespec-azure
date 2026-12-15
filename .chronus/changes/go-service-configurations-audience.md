---
changeKind: feature
packages:
  - "@azure-tools/typespec-go"
---

Honor `@clientServiceAudience` custom cloud member overrides from TCGC's `serviceConfigurations.audience` in `zz_cloud_config.go`, and align standard cloud configuration keys with `Azure.Core.AzureServiceConfigurations` (`public`, `government`, and `china`).
