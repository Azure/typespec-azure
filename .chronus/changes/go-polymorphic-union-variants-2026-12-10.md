---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Support discriminated subtypes as variants of non-discriminated unions (e.g. `union Tool { CodeInterpreterTool, FileSearchTool }`). Variants are unmarshaled by their discriminator value instead of failing with `UnsupportedTsp`. A discriminated base type used as a variant now reports a clear `UnsupportedTsp` error. Also fix the `failed to find discriminator field` error for discriminated models without JSON usage (e.g. `@@usage(Model, Usage.output)`).
