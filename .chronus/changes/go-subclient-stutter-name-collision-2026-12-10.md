---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Fix a data-plane sub-client whose name matches the package stutter prefix getting the same name as its parent client. This produced a recursive fake server type. The sub-client is now named with its untrimmed name.
