---
changeKind: fix
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Fix `arm-resource-path-segment-invalid-chars` to report on project-owned targets for `ResourceNameParameter` spreads, check resources discovered by `resolveArmResources`, and validate static HTTP operation path segments (including `@route`, `LegacyOperations`, `@action`, and `@singleton` segments). Also fix `getDecoratorParam` lookup for decorator arguments.
