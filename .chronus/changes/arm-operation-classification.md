---
changeKind: feature
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Add `provider-or-resource-operation` to check ARM resource-shaped operations, exact resource model registration, and explicit provider classification. Add `@providerOperation`, `getProviderOperation`, `isProviderOperation`, and `isResourceOperation`, and automatically classify standard provider templates.

Update `use-operation-decorator` to respect explicit provider classification and GET resource actions.
