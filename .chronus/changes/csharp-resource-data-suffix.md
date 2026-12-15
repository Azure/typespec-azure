---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
  - "@azure-tools/typespec-azure-rulesets"
---

Add the opt-in `csharp-resource-data-suffix` rule to report ordinary management-plane C# model names ending in `Data`. Respect C#-scoped `@clientName` overrides and established ARM resource-data roles, exclude data-plane models, and provide manual naming guidance without automatic semantic renames. Keep the rule disabled in the general Azure rulesets.