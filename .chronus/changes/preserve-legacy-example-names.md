---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-examples"
---

`tsp-examples-migrate` always records a legacy example's name as `id` or `title`, including when it matches the `operationId`, so TCGC example names keep their Swagger casing (for example `GeoCatalogs_Create`).
