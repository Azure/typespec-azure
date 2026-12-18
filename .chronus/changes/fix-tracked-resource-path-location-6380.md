---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Fix `tracked-resource-required-operations` so `ProxyResource` models with an HTTP metadata `location` parameter (`@path`, `@query`, or `@header`) are not misclassified as tracked resources.
