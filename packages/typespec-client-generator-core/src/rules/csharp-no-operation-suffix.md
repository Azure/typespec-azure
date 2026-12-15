The [.NET SDK naming guidelines](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-definition-operation-suffixes) reserve `Operation` for operation objects, not DTOs that carry status or results.

For single-service, unversioned C# data-plane generation with the default client layout, the rule checks generated models with no base type that are explicitly public or remain public under `keepAll`. It skips uncertain names, management-plane transformations, and inheritance it cannot verify. It does not inspect hand-written C#.

#### ❌ Incorrect

```tsp
@access(Access.public, "csharp")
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

Choose a name that describes the DTO's role and verify that it is unique in the generated C# namespace. Prefer a C#-scoped override when preserving the shared name; do not change the wire contract.

## Suppression

Review the change against the shipped SDK's compatibility baseline. Suppression is appropriate when a rename would break an existing public SDK contract.
