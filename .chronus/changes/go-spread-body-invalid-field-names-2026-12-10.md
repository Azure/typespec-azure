---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Fix invalid Go code for spread body parameters whose wire names aren't valid Go identifiers (e.g. `filter-lang`). The anonymous body struct now uses the parameter's Go name for such fields, and the struct tag keeps the wire name.
