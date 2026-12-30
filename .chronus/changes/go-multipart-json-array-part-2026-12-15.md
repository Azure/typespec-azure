---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Fix multipart parts containing a non-file array (e.g. `HttpPart<string[]>`). The part is now sent as a single JSON part, as `HttpPart<Model[]>` already was, instead of the Go `%v` formatting of the slice, and an unset optional array isn't sent. Generating fakes for such parts no longer fails with an `InternalError`.
