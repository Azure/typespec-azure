---
changeKind: fix
packages:
  - "@azure-tools/typespec-java"
---

Update the Java generator to TypeSpec core commit `4260b67c` to pick up upstream features and fixes:

- Fix optional unwrapped XML list fields in immutable models ([microsoft/typespec#12723](https://github.com/microsoft/typespec/pull/12723)).
- Preserve ARM paging when chaining `mapPage` ([microsoft/typespec#12665](https://github.com/microsoft/typespec/pull/12665)).
- Support string-encoded booleans ([microsoft/typespec#12676](https://github.com/microsoft/typespec/pull/12676)) and expose `getOperationId()` on supported typed poll results ([microsoft/typespec#12566](https://github.com/microsoft/typespec/pull/12566)).
- Reduce generated Java boilerplate ([microsoft/typespec#12664](https://github.com/microsoft/typespec/pull/12664)) and shrink the emitter JAR ([microsoft/typespec#12648](https://github.com/microsoft/typespec/pull/12648)).