The [.NET SDK naming guidelines](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-definition-operation-suffixes) reserve `Operation` for operation objects, not DTOs that carry status or results.

The rule reports project-defined DTO names ending in `Operation`, using C#-scoped name overrides. It applies to data-plane and management-plane models, including inherited DTOs and LRO status or submission payloads. A TypeSpec base named `Operation` does not make a DTO an SDK operation object.

This is a declaration-level check, including unused named models. Internal models, template declarations/instances, imported library types, and models replaced with `@alternateType` are excluded. It does not generate an SDK or inspect operation classes produced by the C# emitter or written by hand.

#### ❌ Incorrect

```tsp
model WidgetDeploymentOperation {
  progress: int32;
}

@get op getStatus(): WidgetDeploymentOperation;
```

#### ✅ Correct

```tsp
@@clientName(WidgetDeploymentOperation, "WidgetDeploymentStatus", "csharp");
```

## Impact

- **Area:** SDK

Choose a name that describes the DTO's role. The rule reports the name but does not choose a replacement. Prefer a C#-scoped override when preserving the shared name; do not change the wire contract.

Review any rename against the shipped SDK's compatibility baseline.
