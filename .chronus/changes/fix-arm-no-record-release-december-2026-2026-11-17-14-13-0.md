---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Fix `arm-no-record` to detect dictionaries in spreads, nullable types, and arrays without flagging ordinary models named `Record`.