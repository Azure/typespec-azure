ARM resource paths must use valid resource-type/name pairs and scopes. Provider namespace components in every ARM HTTP path must start with an uppercase letter and contain only letters and digits. The final provider namespace must match the service's ARM provider namespace.

Resource path checks apply to lifecycle and list operations associated with resolved ARM resources. Malformed lifecycle routes and unmatched lists may not be checked if the ARM resource resolver omits them. Diagnostics are reported on each checked operation; operations that share a path are not deduplicated.

After the final `providers/{namespace}` segment, lifecycle paths (including PATCH) must have an even number of segments and end with the bound model's resource type and name. The name must be a path parameter or a literal declared by `@singleton` on that model. List paths must have an odd number of segments and end with the listed collection type. The rule does not compare the ancestor segments to the model's declared parent hierarchy; a literal name for an ancestor singleton still counts as one segment.

Tracked-resource scope is determined from the resource model: a top-level `location` property, including an inherited property, marks the resource as tracked. Tracked-resource lifecycle operations must use resource-group scope. Lists are not subject to this tracked-scope check, but still undergo the resource type/name path validation above.

Provider namespace checks apply to every ARM HTTP path, including operations not bound to a resource. Split a provider namespace on literal `.` characters; each component must begin with an uppercase letter and contain only letters and digits. Subsequent letters may be uppercase or lowercase. The final provider namespace must match the ARM service namespace. If the service namespace declaration has invalid casing, report that declaration once.

## Impact

- **Area:** API, SDK

Nonstandard resource paths can make ARM requests target inconsistent resource identities or scopes, while provider namespace mismatches can make endpoints inconsistent with the declared service namespace.

## ❌ Incorrect

### Resource type and name pairs

The path ends with `wrongParts/{partName}` instead of `parts/{partName}`, the type/name pair for the bound `Part` model:

```tsp
@armProviderNamespace
namespace Microsoft.Contoso;

model Widget is TrackedResource<{}> {
  ...ResourceNameParameter<Widget>;
}

@parentResource(Widget)
model Part is ProxyResource<{}> {
  ...ResourceNameParameter<Part>;
}

interface Parts {
  @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Contoso/widgets/{widgetName}/wrongParts/{partName}")
  @get
  @armResourceRead(Part)
  read(
    @path subscriptionId: string,
    @path resourceGroupName: string,
    @path widgetName: string,
    @path partName: string,
  ): Part;
}
```

### Singleton names

A path like `/widgets/fixed` is invalid if `fixed` is not a declared `@singleton` name on the bound `Widget` model.

### Tracked resource scope

The model has a `location` property, so its lifecycle route must use resource-group scope:

```tsp
model Widget is ProxyResource<{}> {
  location: string;
  ...ResourceNameParameter<Widget>;
}

interface Widgets {
  @route("/subscriptions/{subscriptionId}/providers/Microsoft.Contoso/widgets/{widgetName}")
  @get
  @armResourceRead(Widget)
  read(@path subscriptionId: string, @path widgetName: string): Widget;
}
```

### Provider namespace casing

The provider components must start with uppercase letters and the final provider must match the declared ARM namespace:

```tsp
@armProviderNamespace("Microsoft.Contoso")
namespace Microsoft.Contoso {
  @route("/providers/Microsoft.contoso/widgets")
  @post
  op create(): void;
}
```

## ✅ Correct

### Nested resource paths

Use the model's generated resource operations to produce the complete parent/child type and name pairs:

```tsp
@armResourceOperations
interface Parts {
  read is ArmResourceRead<Part>;
}
```

A singleton ancestor such as `main` counts as a name segment in `/parents/main/children/{childName}`.

### Tracked-resource scope

Use resource-group scope for tracked-resource lifecycle operations. List paths are checked for resource type/name structure but are not subject to the tracked-scope requirement:

```tsp
model Widget is TrackedResource<{}> {
  ...ResourceNameParameter<Widget>;
}

@armResourceOperations
interface Widgets {
  read is ArmResourceRead<Widget>;
  listBySubscription is ArmListBySubscription<Widget>;
}
```

### Provider namespace

Start each provider component with an uppercase letter and match the final provider namespace to the service:

```tsp
@armProviderNamespace("Microsoft.Contoso")
namespace Microsoft.Contoso {
  @route("/providers/Microsoft.Contoso/widgets")
  @post
  op create(): void;
}
```

## Suppression

Prefer correcting the path. Suppress only an existing API path that cannot change without breaking compatibility and has an approved exception. Place the directive before the affected operation:

```tsp
#suppress "@azure-tools/typespec-azure-resource-manager/use-standard-resource-path" "Preserved for compatibility with the approved published ARM route."
@route("/providers/Microsoft.Contoso/widgets")
@get
op read(): void;
```

## LintDiff Equivalent

This rule combines [PathContainsResourceType](https://github.com/Azure/azure-openapi-validator/blob/main/docs/path-contains-resource-type.md), [PathForNestedResource](https://github.com/Azure/azure-openapi-validator/blob/main/docs/path-for-nested-resource.md), [PathForTrackedResourceTypes](https://github.com/Azure/azure-openapi-validator/blob/main/docs/path-for-tracked-resource-types.md), [PathResourceProviderNamePascalCase](https://github.com/Azure/azure-openapi-validator/blob/main/docs/path-resource-provider-name-pascal-case.md), and [PathResourceProviderMatchNamespace](https://github.com/Azure/azure-openapi-validator/blob/main/docs/path-resource-provider-match-namespace.md).
