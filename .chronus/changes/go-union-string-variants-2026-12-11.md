---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Fix unions with more than one string variant (e.g. `string | "never" | "always" | Model`), whose generated `UnmarshalJSON` had duplicate `case jsonString:` clauses and didn't compile. A JSON string is now matched against string literal variants first, then the known values of enum variants, and otherwise decoded into the `string` variant (or the enum variant when there's no `string` variant).
