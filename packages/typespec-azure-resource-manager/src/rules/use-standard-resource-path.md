ARM resource paths must use valid resource-type/name pairs and scopes. Provider namespace components in every ARM HTTP path must start with an uppercase letter and contain only letters and digits. The final provider namespace must match the service's ARM provider namespace.

Resource path checks apply to lifecycle and list operations associated with resolved ARM resources. Malformed lifecycle routes and unmatched lists may not be checked if the ARM resource resolver omits them. Diagnostics are reported on each checked operation; operations that share a path are not deduplicated.

After the final `providers/{namespace}` segment, lifecycle paths must contain a complete resource-type/name pair for each resource level. List paths must contain complete pairs for ancestor resources and end at the listed collection type. Resource-type segments must be literal. Name segments must be path parameters, except that a resource may use its declared `@singleton` name at any level of the hierarchy.

Tracked-resource scope is determined from the resource model: a top-level `location` property, including an inherited property, marks the resource as tracked. Tracked-resource lifecycle operations must use resource-group scope. Lists are not subject to this tracked-scope check, but still undergo the resource type/name path validation above.

Provider namespace checks apply to every ARM HTTP path, including operations not bound to a resource. Split a provider namespace on literal `.` characters; each component must begin with an uppercase letter and contain only letters and digits. Subsequent letters may be uppercase or lowercase. The final provider namespace must match the ARM service namespace. If the service namespace declaration has invalid casing, report that declaration once.

## Impact

- **Area:** API, SDK

Nonstandard resource paths can make ARM requests target inconsistent resource identities or scopes, while provider namespace mismatches can make endpoints inconsistent with the declared service namespace.

## ❌ Incorrect

### Resource type and name pairs

The path uses `wrongWidgets` instead of the declared `widgets` resource type. Each lifecycle resource level must use the declared type/name pair:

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
  @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Contoso/wrongWidgets/{widgetName}/parts/{partName}")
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

A literal name is valid only when it is declared by `@singleton` on the resource at that hierarchy level. This allows singleton ancestors such as `main`, while an undeclared fixed name is invalid.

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

A singleton ancestor remains a declared resource level: for example, `@singleton("main")` on the parent permits `/parents/main/children/{childName}`.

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
