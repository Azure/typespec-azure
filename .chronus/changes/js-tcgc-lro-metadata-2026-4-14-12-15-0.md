---
changeKind: feature
packages:
  - "@azure-tools/typespec-ts"
---

Long-running operation pollers now expose LRO status metadata selected with `@lroStatusMetadata` and the operation ID selected with `@lroOperationId` as typed properties on `operationState` (excluding paged LROs), refreshing from the latest status-monitor response and falling back to the polling URI including after `restorePoller` rehydration.
