ARM resource models with a `location` property must support create-or-replace with PUT and partial updates with PATCH in every API version. This matches Swagger's tracked-resource selection, which is based on the `location` property. PATCH is not required for private endpoint connection proxy item paths. The PATCH request body is validated separately by `arm-resource-patch`.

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

## LintDiff Equivalent

This rule covers the PUT and PATCH requirements from [TrackedResourcesMustHavePut](https://github.com/Azure/azure-openapi-validator/blob/main/docs/tracked-resources-must-have-put.md) and [TrackedResourcePatchOperation](https://github.com/Azure/azure-openapi-validator/blob/main/docs/tracked-resource-patch-operation.md).
