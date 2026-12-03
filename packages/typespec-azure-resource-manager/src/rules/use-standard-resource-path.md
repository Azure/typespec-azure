ARM resource paths must use valid resource-type/name pairs and scopes. Provider namespace components in every ARM HTTP path must start with an uppercase letter and contain only letters and digits. The final provider namespace must match the service's ARM provider namespace.

Resource path checks apply to lifecycle and list operations associated with resolved ARM resources. Operations whose paths cannot be resolved into resource instances are not checked. Operations marked with REST `@action` are excluded from resource-path shape checks. Diagnostics are reported on each checked operation; operations that share a path are not deduplicated.

After the final `providers/{namespace}` segment, lifecycle paths (including PATCH) must have an even number of segments, with literal resource-type segments alternating with name segments. List paths must have an odd number of segments and end in a literal collection type. The rule does not compare the path to the model's full parent hierarchy because an operation binding may not identify which path layer is its resource. When the final type segment matches the bound model's collection, a literal final name must be a declared singleton name; a literal at another name position is treated as an opaque segment rather than rejected based on uncertain hierarchy.

Tracked-resource scope is determined from the resource model: a top-level `location` property, including an inherited property, marks the resource as tracked. Tracked-resource lifecycle operations must use resource-group scope. Lists are not subject to this tracked-scope check, but still undergo the resource type/name path validation above.

Provider namespace checks apply to every ARM HTTP path, including operations not bound to a resource. Split a provider namespace on literal `.` characters; each component must begin with an uppercase letter and contain only letters and digits. Subsequent letters may be uppercase or lowercase. The final provider namespace must match the ARM service namespace. If the service namespace declaration has invalid casing, report that declaration once.

## Impact

- **Area:** API, SDK

Nonstandard resource paths can make ARM requests target inconsistent resource identities or scopes, while provider namespace mismatches can make endpoints inconsistent with the declared service namespace.

## ❌ Incorrect

### Resource type and name pairs

The path uses `{partType}` in a resource-type position. Resource-type positions must be literal:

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
  @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Contoso/widgets/{widgetName}/{partType}/{partName}")
  @get
  @armResourceRead(Part)
  read(
    @path subscriptionId: string,
    @path resourceGroupName: string,
    @path widgetName: string,
    @path partType: string,
    @path partName: string,
  ): Part;
}
```

### Singleton names

Literal names are accepted when declared by `@singleton` or a literal key property. The rule checks a literal final name only when it can associate the final type segment with the bound model; it does not infer singleton status for ancestor layers it cannot reliably identify.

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

A singleton ancestor such as `main` counts as a name segment in `/parents/main/children/{childName}`. The path-shape check does not require the ancestor hierarchy or its singleton metadata to match a particular model.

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
