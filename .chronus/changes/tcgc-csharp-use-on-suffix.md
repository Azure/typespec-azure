---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
  - "@azure-tools/typespec-azure-rulesets"
---

Add the `csharp-use-on-suffix` linter rule requiring the `On` suffix for public C# timestamp properties and parameters. It is enabled in `best-practices:csharp` but remains opt-in in `client-sdk`. Projects targeting .NET libraries under `sdk/ai` can configure `suffix: At` to validate the `At` convention instead.