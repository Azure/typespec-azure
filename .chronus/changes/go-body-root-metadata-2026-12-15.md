---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Fix a crash when a `@bodyRoot` model mixes HTTP metadata (`@path`, `@header`, `@query`) with body properties. Required metadata is now a positional parameter and optional metadata goes in the method's options, while the remaining properties are sent as the body (e.g. `UpdateAssistant(ctx, assistantID string, body UpdateAssistantOptions, options)`). HTTP metadata inherited from a base model is no longer dropped. No body is sent when none of its properties are visible in the request and the model has no additional properties.
