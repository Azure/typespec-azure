---
changeKind: feature
packages:
  - "@azure-tools/typespec-go"
---

Honor `@clientServiceAudience` custom cloud member overrides from TCGC's `serviceConfigurations.audience` in `zz_cloud_config.go`, and align standard cloud configuration keys with `Azure.Core.AzureServiceConfigurations` (`public`, `government`, and `china`). Custom cloud member overrides now report `UnsupportedTsp` when the OAuth2 scopes don't use the `<audience>/.default` form, since TCGC can't produce an audience for them.
