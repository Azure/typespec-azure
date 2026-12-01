---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Remove the read-only visibility check from the `resource-name` rule. The rule still checks `@path` on the `name` property and validates the resource model name.