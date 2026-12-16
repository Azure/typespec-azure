---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
  - "@azure-tools/typespec-azure-rulesets"
---

Extend `csharp-model-suffix` to reserve `Operation` for SDK operation objects on both planes and `Data` for established ARM resource-data roles on the management plane. Respect effective C# names and preserve existing `Options`/`Request`/`Response` guidance. Keep the combined rule enabled in `best-practices:csharp` but disable it in the general `client-sdk` preset so suffix guidance remains opt-in. Provide manual naming guidance for `Operation` and `Data` without speculative renames or wire-contract changes.