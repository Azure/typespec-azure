---
changeKind: feature
packages:
  - "@azure-tools/typespec-java"
---

Update the Java generator to TypeSpec core commit `76cfdb5f94`. The emitter exports Azure Resource Manager resource provider metadata ([microsoft/typespec#12809](https://github.com/microsoft/typespec/pull/12809)) and skips unused metadata while reusing example data for samples and tests ([microsoft/typespec#12748](https://github.com/microsoft/typespec/pull/12748)). Running the emitter now requires Java 17 or later ([microsoft/typespec#12752](https://github.com/microsoft/typespec/pull/12752)).
