---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Detect dictionary shapes (`...Record<T>` spreads, inline `Record<T> | null` unions, and `Record<T>[]` arrays) in `arm-no-record` using `program.checker.isStdType(..., "Record")` and `isRecordModelType`, avoiding false positives on ordinary user models named `Record`.
