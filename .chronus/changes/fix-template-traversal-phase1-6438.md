---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-core"
  - "@azure-tools/typespec-azure-resource-manager"
---

Skip non-exposed template declarations and instantiated template-source objects via `isTemplateDeclarationOrInstance` in `no-query-in-point-op`, `no-query-in-post`, `lro-location-header`, `use-model-request-body`, `scope-path-segment-casing`, and `operation-missing-api-version`, preventing duplicate diagnostics while preserving warnings on exposed operations inherited from templated interfaces.
