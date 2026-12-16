---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
---

Extend `csharp-model-suffix` to reserve `Operation` for SDK operation objects on both planes and `Data` for established ARM resource-data roles on the management plane. Respect effective C# names and preserve existing `Options`/`Request`/`Response` guidance and preset registrations; the new checks run wherever the existing rule is enabled, including `best-practices:csharp` and `client-sdk`. Provide manual naming guidance for `Operation` and `Data` without speculative renames or wire-contract changes.