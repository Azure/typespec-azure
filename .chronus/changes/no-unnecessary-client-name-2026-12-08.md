---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
  - "@azure-tools/typespec-azure-rulesets"
---

Add opt-in `no-unnecessary-client-name` linter rule to flag `@clientName` decorators that match the existing name without changing the generated SDK name.
