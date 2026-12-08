---
changeKind: feature
packages:
  - "@azure-tools/typespec-go"
---

The OASIS repeatable requests headers `Repeatability-Request-ID` and `Repeatability-First-Sent` are no longer exposed as method options. The generated code now sets them to a new UUID and the current time respectively.
