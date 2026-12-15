---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
  - "@azure-tools/typespec-azure-rulesets"
---

Add the opt-in `csharp-no-operation-suffix` rule to report project-defined DTO names ending in `Operation` in both data-plane and management-plane specs. Respect C#-scoped `@clientName` overrides and leave the replacement name to the author.
