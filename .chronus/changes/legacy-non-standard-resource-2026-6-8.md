---
changeKind: feature
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Add `@Azure.ResourceManager.Legacy.nonStandardResource` decorator and `Legacy.NonStandardResource`, `Legacy.NonStandardProxyResource`, `Legacy.NonStandardTrackedResource` and `Legacy.NonStandardExtensionResource` templates to register existing resource models that do not follow the standard resource shape. The decorator does not change the emitted schema; the templates exclude inapplicable metadata such as a `@path` `name` property from the payload by default, which can be changed with the `IncludeInapplicableMetadataInPayload` template parameter. These should only be used to describe existing stable APIs.
