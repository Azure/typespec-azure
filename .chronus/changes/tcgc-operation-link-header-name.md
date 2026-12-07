---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
---

Expose the HTTP header wire name as optional `SdkOperationLink.serializedName` metadata for response-header polling and final-operation links, so emitters no longer need to read `property.__raw`. Existing link properties and response-body links are unchanged.
