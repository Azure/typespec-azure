ARM PATCH request bodies should allow partial updates: provide an updatable object payload containing only resource properties at their original nesting level with compatible types, exclude immutable properties, and avoid required fields and defaults.

## How to fix

- Provide a non-empty object request body with at least one updatable property on ARM resource PATCH operations.
- Remove properties that do not belong to the resource, or move them to their resource JSON nesting level.
- Use PATCH property types that are compatible with the corresponding resource property types (including compatible scalar bases, collection elements, and JSON Merge Patch `null` resets outside non-nullable array items).
- Exclude immutable `id`, `name`, `type`, `location`, and `properties.provisioningState` from PATCH input, even when lifecycle annotations are missing or incorrectly allow updates.
- Exclude other properties whose resource declaration does not allow `Lifecycle.Update`, including read-only and create-only resource properties. Making a separate PATCH property writable does not make the resource property updatable.
- Make PATCH fields optional and remove default values, including `false`, `0`, and `""`.
- Exclude properties that cannot be updated. Properties exposed in PATCH input must use default visibility or explicitly include `Lifecycle.Update`.

Required fields inside replacement array elements are allowed. Top-level `identity` fields need only match the resource layout and compatible property types. Check SDK optionality separately when using legacy implicit PATCH optionality.

## ❌ Incorrect

Given a `Widget` tracked resource with `displayName` and `description` in its `properties` model, this request exposes non-updatable `location`, requires `properties` and `displayName`, adds an unknown property, and supplies a default:

```tsp
model UnsafeWidgetPatch {
  location?: string;
  properties: {
    displayName: string;
    extra?: string;
    description?: string = "default";
  };
}

@armResourceOperations
interface Widgets {
  update is ArmCustomPatchSync<Widget, UnsafeWidgetPatch>;
}
```

## ✅ Correct

Use an explicit update model with optional, default-free resource properties:

```tsp
model WidgetProperties {
  displayName: string;
  description?: string;
}

model Widget is TrackedResource<WidgetProperties> {
  ...ResourceNameParameter<Widget>;
}

model WidgetPatchProperties {
  displayName?: string;
  description?: string;
}

model WidgetPatch {
  properties?: WidgetPatchProperties;
}

@armResourceOperations
interface Widgets {
  update is ArmCustomPatchSync<Widget, WidgetPatch>;
}
```

## LintDiff Equivalent

- [ConsistentPatchProperties](https://github.com/Azure/azure-openapi-validator/blob/main/docs/consistent-patch-properties.md)
- [UnSupportedPatchProperties](https://github.com/Azure/azure-openapi-validator/blob/main/docs/un-supported-patch-properties.md)
- [PatchBodyParametersSchema](https://github.com/Azure/azure-openapi-validator/blob/main/docs/patch-body-parameters-schema.md)
- [PatchPropertiesCorrespondToPutProperties](https://github.com/Azure/azure-openapi-validator/blob/main/docs/patch-properties-correspond-to-put-properties.md)

## Impact

- **Area:** API

Unsafe PATCH shapes can prevent partial updates, expose immutable state, or make clients require fields that should be optional.

## Suppression

Suppress only for a documented existing contract that cannot be corrected compatibly. Prefer fixing the property's optionality, default, visibility, or nesting.
