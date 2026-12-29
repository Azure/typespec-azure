---
changeKind: internal
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Migrate HTTP and resolved ARM resource linter rules to use `createHttpRule` and `createArmRule` with cached `getAllHttpServices` service-scoped traversal.
