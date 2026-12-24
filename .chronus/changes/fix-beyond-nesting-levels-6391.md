---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Update `beyond-nesting-levels` to also check resolved ARM resource paths from `resolveArmResources`, catching tracked resources nested beyond 3 levels via `LegacyOperations`, `RoutedOperations`, or `@route` while avoiding false positives on read-only same-model sub-routes.
