---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Add support for the `integer` type, which is emitted as `int64`. Previously, properties of type `integer` and extensible enums with `integer` values (e.g. `union IconCode { integer, Sunny: 1 }`) failed with `UnsupportedTsp`.
