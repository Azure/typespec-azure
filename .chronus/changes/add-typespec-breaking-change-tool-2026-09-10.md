---
changeKind: feature
packages:
  - "@azure-tools/typespec-breaking-change"
---

Add the `@azure-tools/typespec-breaking-change` package, a tool for detecting breaking changes in Azure TypeSpec HTTP APIs. It compares API versions within a project and between base and head revisions, honors `@breakingChangeJustification` from Azure.Core, traces findings back to their TypeSpec source, and reports results through the `typespec-breaking-change` CLI in console, JSON, Markdown, and GitHub formats.
