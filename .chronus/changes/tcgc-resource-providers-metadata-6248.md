---
changeKind: feature
packages:
  - "@azure-tools/typespec-client-generator-core"
---

Expose ARM resource provider and resource type metadata on `SdkPackage.metadata.resourceProviders` (`SdkResourceProviderMetadata[]`) for management-plane packages so SDK emitters can write consistent provider namespace and resource type metadata without relying on generated Swagger files. Non-ARM packages omit `resourceProviders`.
