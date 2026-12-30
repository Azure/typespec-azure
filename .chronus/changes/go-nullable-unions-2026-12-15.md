---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Fix nullable unions (e.g. `content: string | Foo[] | null`) not being emitted, which left the referencing model field with an undefined type. A named union used as both nullable and non-nullable is emitted once.
