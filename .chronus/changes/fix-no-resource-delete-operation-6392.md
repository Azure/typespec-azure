---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Update `no-resource-delete-operation` to use `resolveArmResources` instead of deprecated `getArmResources` so `Legacy.LegacyOperations` create/update and delete operations are resolved accurately per resource path.
