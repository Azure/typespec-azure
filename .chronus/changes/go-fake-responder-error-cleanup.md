---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Remove fake server `PagerResponder` entries on page errors and remove exhausted `PollerResponder` entries before returning errors (such as `SetTerminalError`), while keeping queued responses for non-terminal polling errors.
