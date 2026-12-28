---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
---

Extend `csharp-no-banned-suffix` to warn on public C# model names ending with `Definition` across management and data-plane specs, and resolve ARM resource exclusions for both `Data` and `Definition` via `resolveArmResources`. Respect C#-scoped `@clientName` overrides (including `exact()`) and provide manual C#-scoped naming guidance without blind suffix-stripping auto-fixes.
