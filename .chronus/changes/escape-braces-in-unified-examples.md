---
changeKind: feature
packages:
  - "@azure-tools/typespec-azure-examples"
---

Use `{{` and `}}` to keep literal braces in unified example values. `tsp-examples-migrate` escapes braces in legacy JSON values so tokens such as `{upload-token}` survive migration and expansion unchanged.
