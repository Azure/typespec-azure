---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Support inline `@multipartBody` models with multiple parts, which failed with `unexpected number of properties`. Each part is now a separate method parameter, with optional parts in the method's options type and literal parts always sent with their fixed value. Model parts are sent as JSON, and file parts with a fixed content type (e.g. `HttpPart<File<"image/png">>`) send that content type even when they aren't the first part. Also fix fake servers that didn't compile for optional multipart parameters, or panicked when receiving an optional `File` part with a fixed content type.
