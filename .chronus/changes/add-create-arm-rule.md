---
changeKind: feature
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Add `createArmRule` linter rule helper with `armResource`, `armResourceOperation`, `armProvider`, and `armProviderOperation` hooks backed by `resolveArmResources`. Resource operation hooks receive the operation and its owning `ResolvedResource`.
