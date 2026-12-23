---
changeKind: breaking
packages:
  - "@azure-tools/typespec-client-generator-core"
  - "@azure-tools/typespec-azure-rulesets"
---

Rename `csharp-model-suffix` to `csharp-no-banned-suffix`; update explicit linter configuration and diagnostic suppressions to the new rule name. Reserve `Operation` for SDK operation objects on both planes and `Data` for established ARM resource-data roles on the management plane, including unused public model declarations. Respect effective C# names and preserve existing `Options`/`Request`/`Response` guidance. Keep the rule enabled in `best-practices:csharp` but opt-in in `client-sdk`, without speculative renames or wire-contract changes.