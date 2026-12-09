---
changeKind: breaking
packages:
  - "@azure-tools/typespec-client-generator-core"
---

Use `SdkServiceResponseHeader` for `ResponseHeader` `SdkOperationLink.property` values to expose HTTP header wire names, and populate `serializationOptions.json` for `ResponseBody` links and `@lroOperationId` properties even when polling models are not otherwise emitted.
