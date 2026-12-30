---
changeKind: feature
packages:
  - "@azure-tools/typespec-azure-resource-manager"
  - "@azure-tools/typespec-azure-rulesets"
---

Add `arm-resource-action-attachment` linter rule that flags resource `POST` actions whose path contains additional `type/{name}` segments beyond the instance path of the resource they are attached to. The rule is included in ARM `all` and disabled in the `resource-manager` ruleset.
