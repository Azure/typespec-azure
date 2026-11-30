---
changeKind: feature
packages:
  - "@azure-tools/typespec-azure-core"
---

Add `createHttpRule` linter rule wrapper with cached `getAllHttpServices` hooks (`httpService` and `httpOperation`) and migrate HTTP linter rules to use it.
