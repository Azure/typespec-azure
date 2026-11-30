---
changeKind: feature
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Add `createArmRule` linter rule wrapper with ARM resource and provider hooks (`armResource`, `armProvider`, `resolvedArmResource`, and `armProviderOperation`), and migrate HTTP and ARM resource linter rules to use `createHttpRule` and `createArmRule`.
