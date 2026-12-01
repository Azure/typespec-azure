---
changeKind: breaking
packages:
  - "@azure-tools/typespec-go"
---

Operations whose success responses include both a model body and no body (e.g. a `200` with a model or a `204`) now return the model as a named pointer field (e.g. `BlobLayout *BlobLayout`) in the response envelope instead of anonymously embedding it. The field is `nil` when the response has no body.
