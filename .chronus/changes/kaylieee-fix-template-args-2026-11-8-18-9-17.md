---
changeKind: fix
packages:
  - "@azure-tools/typespec-client-generator-core"
---

Fix `serializedName` fallback for `path`, `cookie`, `query`, `header`, and server template parameters renamed with `@clientName` to preserve the wire parameter name instead of the client-facing name.
