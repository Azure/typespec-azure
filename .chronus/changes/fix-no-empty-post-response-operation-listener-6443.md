---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Migrate `no-empty-post-response` from deprecated `getArmResources` to an `operation` listener guarded by `isTemplateDeclarationOrInstance` and `getArmProviderNamespace`, covering custom and provider-level synchronous ARM POST 200 responses.
