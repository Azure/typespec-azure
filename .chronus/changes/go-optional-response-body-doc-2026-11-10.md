---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

The named response envelope field for an optional model response body now has a doc comment explaining that it's `nil` when the service returns a successful response without a body.
