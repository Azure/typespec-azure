---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

The `endpoint` client parameter is now always emitted as a required `string`, regardless of its authored type. Previously, an `@server` endpoint parameter authored with a literal type (e.g. `endpoint: "https://..."`) failed with `UnsupportedTsp`. Any path suffix in the server URL is still appended to the caller-supplied endpoint.
