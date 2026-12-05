Use standard ARM paths so clients and ARM tooling can identify the resource, its scope, and the provider that serves it. This rule reports paths with an invalid resource-path shape, tracked-resource lifecycle paths outside resource-group scope, or provider namespaces that do not match the service.

Resource-path and tracked-scope checks apply only to lifecycle and list operations that resolve to an ARM resource. An operation the resolver cannot associate with a resource is not checked for path shape or tracked scope. Provider namespace checks apply to all ARM HTTP operations.

For a single-resource operation (GET, PUT, PATCH, or DELETE), the path after the provider namespace must contain resource-type/name pairs. Resource-type segments must be literal names, not path parameters. For a collection operation, the path must end with a literal resource-type segment after its parent type/name pairs.

The rule checks the overall path shape; it does not verify that each ancestor segment matches a declared parent model. When the final type segment matches the operation's resource model, a literal final name must be a declared singleton name. Use the ARM resource-operation helpers to generate standard paths where possible.

A resource model with a `location` property is treated as tracked by this rule. Its single-resource lifecycle paths must be under a subscription and resource group. List paths are not checked for tracked-resource scope.

Use PascalCase provider namespace components and make the last provider namespace in the path match the service's ARM provider namespace. This check also applies to ARM HTTP operations that are not resource-bound. Operations marked with REST `@action` are excluded from resource-path and tracked-scope checks, but not from provider namespace checks.

## Impact

- **Area:** API, SDK

Nonstandard resource paths can make ARM requests target inconsistent resource identities or scopes, while provider namespace mismatches can make endpoints inconsistent with the declared service namespace.

## ❌ Incorrect

### Resource type and name pairs

Here `{partType}` appears where the child resource type should be a literal segment:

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

### Tracked-resource scope

This route is missing the resource group scope required for a tracked-resource lifecycle operation:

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

### Provider namespace

The path uses `Microsoft.contoso`, which does not match the service namespace:

```tsp
@armProviderNamespace("Microsoft.Contoso")
namespace Microsoft.Contoso {
  @route("/providers/Microsoft.contoso/widgets")
  @post
  op create(): void;
}
```

## ✅ Correct

### Resource type and name pairs

Use the resource-operation helpers to generate the resource path:

```tsp
@armResourceOperations
interface Parts {
  read is ArmResourceRead<Part>;
}
```

A singleton ancestor such as `main` is a name segment in `/parents/main/children/{childName}`. The rule checks path shape, not whether that ancestor matches a particular model declaration.

### Tracked-resource scope

Include the resource group in the lifecycle path:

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

```tsp
@armProviderNamespace("Microsoft.Contoso")
namespace Microsoft.Contoso {
  @route("/providers/Microsoft.Contoso/widgets")
  @post
  op create(): void;
}
```

## Suppression

Correct the path when possible. Suppress only when a published route cannot change without breaking compatibility and an exception is approved. Put the directive before the affected operation:

```tsp
#suppress "@azure-tools/typespec-azure-resource-manager/use-standard-resource-path" "Preserved for compatibility with the approved published ARM route."
@route("/providers/Microsoft.Contoso/widgets")
@get
op read(): void;
```

## LintDiff Equivalent

This rule combines [PathContainsResourceType](https://github.com/Azure/azure-openapi-validator/blob/main/docs/path-contains-resource-type.md), [PathForNestedResource](https://github.com/Azure/azure-openapi-validator/blob/main/docs/path-for-nested-resource.md), [PathForTrackedResourceTypes](https://github.com/Azure/azure-openapi-validator/blob/main/docs/path-for-tracked-resource-types.md), [PathResourceProviderNamePascalCase](https://github.com/Azure/azure-openapi-validator/blob/main/docs/path-resource-provider-name-pascal-case.md), and [PathResourceProviderMatchNamespace](https://github.com/Azure/azure-openapi-validator/blob/main/docs/path-resource-provider-match-namespace.md).
