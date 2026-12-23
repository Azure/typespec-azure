---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Fix doc comments on union types repeating the type name (e.g. `// Foo - Foo - ...`).
