---
changeKind: feature
packages:
  - "@azure-tools/typespec-azure-resource-manager"
  - "@azure-tools/typespec-azure-rulesets"
---

Add opt-in validation for declared ARM resource list operations. The `resource-missing-list` rule checks each resource's required collection paths without evaluating individual API versions.