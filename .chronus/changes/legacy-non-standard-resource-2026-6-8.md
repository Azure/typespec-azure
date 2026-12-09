---
changeKind: feature
packages:
  - "@azure-tools/typespec-azure-resource-manager"
---

Add @Azure.ResourceManager.Legacy.nonStandardResource decorator and Legacy.NonStandardResource, Legacy.NonStandardProxyResource, Legacy.NonStandardTrackedResource and Legacy.NonStandardExtensionResource templates to register existing resource models that do not follow the standard resource shape, without changing their emitted schema. These should only be used to describe existing stable APIs.
