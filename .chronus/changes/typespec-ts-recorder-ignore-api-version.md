---
changeKind: fix
packages:
  - "@azure-tools/typespec-ts"
---

Generated TypeScript SDK tests now import their recorder helper correctly. Both generated recorder helpers ignore `api-version` when matching playback requests.
