---
changeKind: feature
packages:
  - "@azure-tools/typespec-azure-core"
---

Add the Azure.Core `@breakingChangeJustification` decorator to record in-code justifications for
approved breaking changes. The decorator warns when its `kind` option is not a supported breaking
change kind. Also add the metadata and diagnostics used by breaking-change analysis.