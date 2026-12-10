---
changeKind: feature
packages:
  - "@azure-tools/typespec-go"
---

Consume TCGC's paired `serviceConfigurations.audience` values and `@clientServiceAudience` custom cloud member names in `zz_cloud_config.go`, and align standard cloud configuration keys with `Azure.Core.AzureServiceConfigurations` (`public`, `government`, and `china`).
