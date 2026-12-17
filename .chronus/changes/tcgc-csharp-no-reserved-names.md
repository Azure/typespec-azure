---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
  - "@azure-tools/typespec-azure-rulesets"
---

Add `csharp-no-reserved-names` to `@azure-tools/typespec-client-generator-core/best-practices:csharp` to warn about effective public C# type names matching the checked-in `AZC0034` reserved-name catalog, including unused declarations. Keep it disabled in the TCGC `all` ruleset and the general `client-sdk`, `data-plane`, and `resource-manager` presets of `@azure-tools/typespec-azure-rulesets`; names require contextual review rather than automatic renaming.
