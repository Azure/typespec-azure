PATCH request bodies should allow partial updates: provide an updatable object payload containing only resource properties at their original nesting level with compatible types, exclude immutable properties, and avoid required fields and defaults. Body presence and shape checks apply to ARM resource PATCH operations; property layout, type, immutability, optionality, default, and visibility checks apply to `@patch` request bodies.

## How to fix

- Provide a non-empty object request body with at least one updatable property on ARM resource PATCH operations.
- Remove properties that do not belong to the resource, or move them to their resource JSON nesting level.
- Use PATCH property types that are compatible with the corresponding resource property types (including compatible scalar bases, collection elements, and JSON Merge Patch `null` resets outside non-nullable array items).
- Exclude immutable `id`, `name`, `type`, `location`, and `properties.provisioningState` from PATCH input, even when lifecycle annotations are missing or incorrectly allow updates.
- Exclude other properties whose resource declaration does not allow `Lifecycle.Update`, including read-only and create-only resource properties. Making a separate PATCH property writable does not make the resource property updatable.
- Make PATCH fields optional and remove default values, including `false`, `0`, and `""`.
- Exclude properties that cannot be updated. Properties exposed in PATCH input must use default visibility or explicitly include `Lifecycle.Update`.

Required fields inside replacement array elements are allowed. Top-level `identity` fields need only match the resource layout and compatible property types. By default, operations using legacy `@patch(#{ implicitOptionality: true })` retain their effective HTTP optionality behavior.

## Stricter ARM partial-update checks

Set `strictArmPatch: true` to require explicitly optional fields in ARM resource PATCH models, including operations inherited from legacy templates. This also checks required fields, defaults, and resource Update visibility inside permitted keyed values such as `Record<T>`. Existing configurations using `true` keep their current behavior.

```yaml
linter:
  enable:
    "@azure-tools/typespec-azure-resource-manager/no-unsafe-patch-body-properties":
      strictArmPatch: true
```

Use `ArmCustomPatchSync` or `ArmCustomPatchAsync` with an explicit update model rather than relying on implicit optionality. The existing identity and replacement-sequence exceptions remain in place, and non-ARM behavior does not change. Enable the option only after reviewing existing published contracts; do not make a breaking service-definition change solely to silence a warning.

## ❌ Incorrect

Given a `Widget` tracked resource with `displayName`, `count` (`int32`), and `description` in its `properties` model, this request exposes non-updatable `location`, requires `properties` and `displayName`, uses an incompatible type for `count`, adds an unknown property, and supplies a default:

```tsp
model UnsafeWidgetPatch {
  location?: string;
  properties: {
    displayName: string;
    count?: string;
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

Use an explicit update model with optional, default-free, type-compatible resource properties:

```tsp
model WidgetProperties {
  displayName: string;
  count?: int32;
  description?: string;
}

model Widget is TrackedResource<WidgetProperties> {
  ...ResourceNameParameter<Widget>;
}

model WidgetPatchProperties {
  displayName?: string;
  count?: int32;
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
