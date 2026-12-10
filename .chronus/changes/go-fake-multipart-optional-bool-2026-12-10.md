---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Fix fake servers for optional `boolean` multipart parts, which assigned the `strconv.ParseBool` result directly to the `*bool` field and didn't compile. The parsed value is now wrapped with `to.Ptr`.
