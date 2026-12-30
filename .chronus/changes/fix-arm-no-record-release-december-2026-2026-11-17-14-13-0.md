---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Fix `arm-no-record` to detect dictionary usage consistently, including resource properties, without flagging ordinary models named `Record`.
