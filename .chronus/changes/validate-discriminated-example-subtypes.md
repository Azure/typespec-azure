---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-examples"
---

Validate polymorphic example values against the subtype selected by the Swagger `discriminator` (matching `x-ms-discriminator-value` or the definition name), so subtype-only properties are no longer reported as unevaluated.
