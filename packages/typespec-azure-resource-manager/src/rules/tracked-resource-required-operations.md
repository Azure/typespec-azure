Tracked ARM resources must define both create-or-replace (PUT) and partial update (PATCH) operations. Private endpoint connection proxy resources do not require a PATCH operation.

## Impact

- **Area:** API

Without these operations, clients cannot create or update the tracked resource.

## ❌ Incorrect

This tracked resource has PUT but no PATCH operation:

```typespec
@armResourceOperations
interface Widgets {
  create is ArmResourceCreateOrReplaceSync<Widget>;
}
```

## ✅ Correct

Provide both lifecycle operations:

```typespec
@armResourceOperations
interface Widgets {
  create is ArmResourceCreateOrReplaceSync<Widget>;
  update is ArmResourcePatchSync<Widget, WidgetProperties>;
}
```

## Suppression

Prefer adding the missing operation. Suppress this rule only for an intentional exception approved by an ARM reviewer.

## LintDiff Equivalent

This rule covers the PUT and PATCH requirements from [TrackedResourcesMustHavePut](https://github.com/Azure/azure-openapi-validator/blob/main/docs/tracked-resources-must-have-put.md) and [TrackedResourcePatchOperation](https://github.com/Azure/azure-openapi-validator/blob/main/docs/tracked-resource-patch-operation.md).
