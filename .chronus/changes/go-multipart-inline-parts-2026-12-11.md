---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Support inline `@multipartBody` models with multiple parts, which failed with `unexpected number of properties`. Each part is now a separate method parameter, with optional parts in the method's options type. Also fix fake servers taking the address of optional multipart parameters, which didn't compile.
