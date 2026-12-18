---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
  - "@azure-tools/typespec-azure-rulesets"
---

Add `csharp-timestamp-suffix` to check public C# timestamp properties and parameters after date-time name normalization, including `plainDate` and protocol-only typed parameters. Enable it in `best-practices:csharp` and keep it opt-in in `client-sdk`. AI SDK libraries can configure `suffix: At` and use exact C# `@clientName` overrides to preserve that suffix.