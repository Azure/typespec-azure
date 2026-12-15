---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
  - "@azure-tools/typespec-azure-rulesets"
---

Add the opt-in `csharp-name-availability` linter rule to require consistent, resource-qualified C# method, request, result, and reason names for recognized name-availability APIs. Respect C#-scoped overrides and provide review guidance instead of guessing domain names or changing wire contracts.
