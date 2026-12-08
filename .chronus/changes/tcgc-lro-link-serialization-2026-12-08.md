---
changeKind: fix
packages:
  - "@azure-tools/typespec-client-generator-core"
---

Expose HTTP header wire names on `ResponseHeader` `SdkOperationLink.property.serializedName` and populate `serializationOptions.json` for `ResponseBody` links and `@lroOperationId` properties even when polling models are not otherwise emitted.
