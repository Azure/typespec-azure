---
changeKind: feature
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Add the `model-as-resource` linter rule, disabled by default, which reports ARM actions and unregistered operations whose resolved HTTP verb, path, and response describe a resource read, create-or-update, update, delete, or list operation.
