---
changeKind: fix
packages:
  - "@azure-tools/typespec-client-generator-core"
---

Fix `csharp-use-bool-prefix` to accept the auxiliaries used by its negation check and both base and third-person singular forms of supported verbs, including `WasDeleted`, `WillRetry`, `enablesLogging`, and `supportHttps`.