---
changeKind: internal
packages:
  - "@azure-tools/typespec-client-generator-core"
---

Migrate `get-operation-name` and `use-correct-verb` linter rules to use `createHttpRule` with cached `getAllHttpServices` service-scoped traversal.
