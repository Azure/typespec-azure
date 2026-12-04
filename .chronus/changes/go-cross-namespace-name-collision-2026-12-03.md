---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Report a `NameCollision` diagnostic when types from different namespaces (or of different kinds) map to the same Go type name, instead of silently merging them and emitting duplicate symbols. Use `@clientName` to rename the colliding types.
