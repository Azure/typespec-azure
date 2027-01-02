---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Generated clients now return an error when a string parameter in a plain `{name}` path expression, or an API version in the path, is `.` or `..`. Before, the value was removed from the path and the request could reach a different resource.
