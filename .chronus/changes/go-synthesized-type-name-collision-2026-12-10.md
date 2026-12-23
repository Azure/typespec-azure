---
changeKind: fix
packages:
  - "@azure-tools/typespec-go"
---

Report a `NameCollision` diagnostic when a synthesized type name, such as a method options type or response envelope, collides with another type in the package. Previously this generated code that didn't compile. For example, with `single-client` enabled, a model renamed to `CreateJobOptions` collided with the options type for the `CreateJob` method.
