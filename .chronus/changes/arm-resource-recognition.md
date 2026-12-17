---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Resolve ARM resource instances from registered PATCH and DELETE operations in `resolveArmResources`. Registered actions that do not match a resource are returned in `providerOperations` alongside unmatched lists, retaining their resource metadata.
