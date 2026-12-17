---
changeKind: internal
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Migrate HTTP and ARM resource linter rules to use `createHttpRule` and `createArmRule` with cached `getAllHttpServices` service-scoped traversal, and skip intermediate template instances in `resource-name`.
