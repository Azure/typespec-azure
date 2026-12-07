---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Singularize ARM resource type path segments before PascalCasing and concatenating when synthesizing default legacy resource names in `getDefaultLegacyResourceName` and `getDefaultLegacyExtensionResourceName`.
