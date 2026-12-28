---
changeKind: feature
packages:
  - "@azure-tools/typespec-go"
---

Support `@azureServiceConfigurations` endpoint templates whose leading placeholder has a non-empty string default value in every configuration (such as `{endpoint}/{apiVersion}` or `{endpoint}`). Register each configuration's default value as `cloud.ServiceConfiguration.Endpoint`, omit the leading endpoint parameter from generated client constructors, and join any trailing path suffix onto `c.Endpoint` with `runtime.JoinPaths` after substituting remaining template parameters.
