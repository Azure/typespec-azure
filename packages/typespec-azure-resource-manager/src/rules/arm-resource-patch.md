An ARM PATCH request must support partial updates without requiring or changing unrelated resource properties.

The request body must be a non-empty object with compatible resource properties at their original JSON nesting levels. A tracked resource's PATCH model must include `tags`.

Every exposed partial-update property must:

- Be explicitly optional, including nested fields and fields inside `identity`.
- Have no default value, including `false`, `0`, or `""`.
- Correspond to a resource property that allows `Lifecycle.Update`. Making a separate PATCH declaration writable does not make a read-only or create-only resource property updatable.

These requirements apply recursively to nested models and permitted keyed collections such as `Record<T>`. Array and tuple properties must themselves be optional and default-free, but their elements represent replacement values and need not be partial objects. Element types must still be compatible with the resource.

Use `ArmCustomPatchSync` or `ArmCustomPatchAsync` with explicit update models. The legacy `ArmResourcePatch*` templates and `implicitOptionality: true` do not make authored required fields safe for all SDKs.

## ❌ Incorrect

Here, changing one field still requires `displayName`, and omitting `enabled` can supply an unintended default:

```tsp
import "@azure-tools/typespec-azure-resource-manager";

using Azure.ResourceManager;

@armProviderNamespace
@service
namespace Microsoft.Contoso;

model Widget
  is TrackedResource<{
    displayName: string;
    enabled?: boolean;
  }> {
  ...ResourceNameParameter<Widget>;
}

model WidgetPatch {
  ...Foundations.ArmTagsProperty;
  properties?: {
    displayName: string;
    enabled?: boolean = false;
  };
}

@armResourceOperations
interface Widgets {
  update is ArmCustomPatchSync<Widget, PatchModel = WidgetPatch>;
}
```

## ✅ Correct

Make each partial-update field optional and remove its default:

```tsp
import "@azure-tools/typespec-azure-resource-manager";

using Azure.ResourceManager;

@armProviderNamespace
@service
namespace Microsoft.Contoso;

model Widget
  is TrackedResource<{
    displayName: string;
    enabled?: boolean;
  }> {
  ...ResourceNameParameter<Widget>;
}

model WidgetPatch {
  ...Foundations.ArmTagsProperty;
  properties?: {
    displayName?: string;
    enabled?: boolean;
  };
}

@armResourceOperations
interface Widgets {
  update is ArmCustomPatchSync<Widget, PatchModel = WidgetPatch>;
}
```

## LintDiff Equivalent

- [ConsistentPatchProperties](https://github.com/Azure/azure-openapi-validator/blob/main/docs/consistent-patch-properties.md): resource-property layout.
- [UnSupportedPatchProperties](https://github.com/Azure/azure-openapi-validator/blob/main/docs/un-supported-patch-properties.md): immutable resource properties.
- [PatchBodyParametersSchema](https://github.com/Azure/azure-openapi-validator/blob/main/docs/patch-body-parameters-schema.md): optionality, defaults, and write visibility, strengthened for authored optionality, `identity`, and keyed-value recursion.
- [PatchPropertiesCorrespondToPutProperties](https://github.com/Azure/azure-openapi-validator/blob/main/docs/patch-properties-correspond-to-put-properties.md): complementary native resource/type checks. PUT request validation belongs to `arm-resource-operation-response`; this rule does not compare PATCH directly with PUT.

When both this rule and `no-unsafe-patch-body-properties` are configured, this rule owns ARM PATCH diagnostics. The other rule retains its standalone compatibility behavior and its non-ARM PATCH checks.

## Impact

- **Area:** API, SDK

Unsafe PATCH shapes can force unrelated updates or make SDKs require fields that should be optional.

## Suppression

Prefer explicit update models. For a published contract that cannot change compatibly, suppress `@azure-tools/typespec-azure-resource-manager/arm-resource-patch` on the reported property or service operation with a reviewed compatibility reason. Do not remove published fields or change their optionality solely to silence a warning without API and SDK compatibility review.
