---
changeKind: feature
packages:
  - "@azure-tools/typespec-azure-core"
---

Add the `AzureServiceConfigurations` model with typed standard Azure cloud properties (`public`, `government`, and `china`), and update `@azureServiceConfigurations` to accept `AzureServiceConfigurations | Record<AzureServiceConfiguration>` while keeping existing `Record<AzureServiceConfiguration>` catalogs backwards-compatible.
