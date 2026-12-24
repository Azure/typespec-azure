---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Fix `unsupported type kind enum for discriminator property` when a discriminated subtype renames its discriminator with `@clientName` (e.g. `@@clientName(StringField.type, "fieldType")`). The inherited base property is no longer duplicated in the subtype, and the generated `Get<Base>()` method maps the renamed field.
