---
changeKind: fix
packages:
  - "@azure-tools/typespec-ts"
---

Respect `@access(Access.internal)` on operations and internal-only types so internal operations, all-internal operation groups, and internal-only models, enums, and unions are excluded from public client surfaces, barrel `index.ts` re-exports, and `package.json` subpath exports while still being generated in internal implementation files.
