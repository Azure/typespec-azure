---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Fix `use-api-version` to validate API-version parameters on endpoints in interfaces that extend generic interfaces. The diagnostic recommends standard `Azure.ResourceManager` operation templates to provide the required parameter.
