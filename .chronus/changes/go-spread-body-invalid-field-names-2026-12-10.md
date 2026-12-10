---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Fix invalid Go code for spread body parameters whose wire names aren't valid Go identifiers (e.g. `filter-lang`). The anonymous body struct fields are now named after the Go parameters, and the struct tags keep the wire names.
