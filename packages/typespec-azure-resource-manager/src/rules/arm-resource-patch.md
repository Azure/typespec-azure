The request body of a resource PATCH must contain one or more updatable resource properties. If the resource has a `tags` property, include it in PATCH input too.

PATCH input properties must have compatible types and match the resource's JSON property names, including within nested objects. PATCH may omit resource properties, make them optional, and allow explicit `null` resets.

Only properties visible in the update request count. Remove read-only resource properties from PATCH input, or correct their visibility if they are intended to be updatable.

## Impact

- **Area:** API

Unexpected or incompatible PATCH properties can expose inputs that the resource cannot store.

## Example resource

Import `@typespec/http` and `@azure-tools/typespec-azure-resource-manager`, with `using TypeSpec.Http;` and `using Azure.ResourceManager;`. In a namespace annotated with `@service` and `@armProviderNamespace`, combine this shared resource with either the incorrect or correct interface below.

```tsp
model Widget
  is TrackedResource<{
    displayName?: string;
  }> {
  ...ResourceNameParameter<Widget>;
}
```

## ❌ Incorrect

`extra` is writable in PATCH but does not exist on the resource.

```tsp
@armResourceOperations
interface Widgets {
  update is ArmCustomPatchSync<
    Widget,
    PatchModel = {
      tags?: Record<string>;
      properties?: {
        displayName?: string;
        extra?: string;
      };
    }
  >;
}
```

## ✅ Correct

Remove the extra property so that every PATCH input property matches the resource.

```tsp
@armResourceOperations
interface Widgets {
  update is ArmCustomPatchSync<
    Widget,
    PatchModel = {
      tags?: Record<string>;
      properties?: {
        displayName?: string;
      };
    }
  >;
}
```

## Suppression

Suppress per the RPC guidelines; otherwise use the standard PATCH operations.

## LintDiff Equivalent

This rule corresponds to the LintDiff rule [ConsistentPatchProperties](https://github.com/Azure/azure-openapi-validator/blob/main/docs/consistent-patch-properties.md).

### Consolidated PATCH coverage

The checks formerly proposed as `patch-properties-correspond-to-put` are part of `arm-resource-patch`, not a separate rule to enable.

| Migrated lintdiff rule                                                                                                                                       | Coverage in this existing TypeSpec rule                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ConsistentPatchProperties](https://github.com/Azure/azure-openapi-validator/blob/main/docs/consistent-patch-properties.md)                                  | The existing resource checks require PATCH input to be a model whose properties are a subset of the resource, including the required tags behavior.                                                                                                                                       |
| [PatchPropertiesCorrespondToPutProperties](https://github.com/Azure/azure-openapi-validator/blob/main/docs/patch-properties-correspond-to-put-properties.md) | Partial coverage: checks nonempty PATCH input against the associated ARM resource's updatable properties and compatible types, including nested/inherited properties and JSON names. Does not compare the actual PUT input, property-level constraints, or individual API-version shapes. |

This check applies to operations associated with an ARM resource, including inherited operations, and does not require a matching PUT. Unassociated custom HTTP operations are outside its scope.

Ordinary nested objects can be partial. Custom scalars with the same standard base type are accepted, and object members inside collections are not compared. The check permits explicit property resets and does not require whole-schema or annotation/default equality. It does not compare property-level format, length, cardinality, or numeric constraints.

`arm-resource-operation-response` and `use-operation-decorator` provide complementary response and operation-registration checks. They do not prove that the resource and PUT request accept the same input.
