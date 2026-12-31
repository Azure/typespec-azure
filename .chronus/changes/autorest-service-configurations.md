---
changeKind: feature
packages:
  - "@azure-tools/typespec-autorest"
---

Adopt `@azureServiceConfigurations` in `@azure-tools/typespec-autorest` so OpenAPI 2.0 emission uses the default `public` configuration's server and authentication for `host`/`x-ms-parameterized-host`, `securityDefinitions`, and `security`, while keeping non-default cloud auth models excluded from `definitions`.