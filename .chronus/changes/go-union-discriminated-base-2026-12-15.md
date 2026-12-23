---
changeKind: feature
packages:
  - "@azure-tools/typespec-go"
---

Support a discriminated base type, and slices and maps of it, as a variant of a non-discriminated union (e.g. `union ResponseFormatOption { string, ResponseFormat }`). The variant is held by its `...Classification` interface so the fields of any subtype are retained. When the union has other object variants, it's matched by the discriminator values of its subtypes, and a discriminator value unknown to the union is decoded into the base type.
