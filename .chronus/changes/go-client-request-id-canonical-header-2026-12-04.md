---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Set the `x-ms-client-request-id` request header with its canonical name so it's visible to `http.Header.Get`, preventing duplicate headers when azcore's request ID policy is in the pipeline.
