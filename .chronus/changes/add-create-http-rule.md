---
changeKind: feature
packages:
  - "@azure-tools/typespec-azure-core"
---

Add `createHttpRule` linter rule helper with `httpService` and `httpOperation` hooks backed by a per-program cached `getAllHttpServices` lookup and nested `@service` deduplication.
