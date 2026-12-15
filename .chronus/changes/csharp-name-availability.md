---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
  - "@azure-tools/typespec-azure-rulesets"
---

Add the opt-in `csharp-name-availability` linter rule to report generic C# name-availability operation and type names. Respect C#-scoped `@clientName` overrides and leave the resource-qualified replacement name to the author.
