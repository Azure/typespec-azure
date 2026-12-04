---
changeKind: fix
packages:
  - "@azure-tools/typespec-java"
---

Update the Java generator to TypeSpec core commit `4260b67c`. Fix optional unwrapped XML list fields in immutable models ([microsoft/typespec#12723](https://github.com/microsoft/typespec/pull/12723)) and update npm dependencies to address Dependabot alerts ([microsoft/typespec#12724](https://github.com/microsoft/typespec/pull/12724)). This sync also preserves ARM paging when chaining `mapPage` ([microsoft/typespec#12665](https://github.com/microsoft/typespec/pull/12665)), reduces generated boilerplate ([microsoft/typespec#12664](https://github.com/microsoft/typespec/pull/12664)), supports string-encoded booleans ([microsoft/typespec#12676](https://github.com/microsoft/typespec/pull/12676)), exposes `getOperationId()` on supported typed poll results ([microsoft/typespec#12566](https://github.com/microsoft/typespec/pull/12566)), reduces the emitter JAR size ([microsoft/typespec#12648](https://github.com/microsoft/typespec/pull/12648)), and adds SSE test coverage ([microsoft/typespec#12677](https://github.com/microsoft/typespec/pull/12677)).