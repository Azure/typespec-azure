---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Fix clients whose API version location is heterogeneous across the client hierarchy (e.g. a mix of path/query/header params, or operations without an API version). In this case, the API version is stored on each client.
