ARM resources must provide a GET list operation at their containing scope. A child resource must have a list operation under its immediate parent, and an extension resource must have a list operation at each scope where it is defined. These requirements also apply to singleton resources.

An additional subscription-wide list operation is not required for a resource-group resource.

## Impact

- **Area:** API

Without a list operation at the containing or parent scope, clients cannot discover existing resources.

## ❌ Incorrect

In this example, `Widget` has a list operation, but its child resource `Part` does not have a list operation under `Widget`:

```typespec
model WidgetProperties {
  displayName?: string;
}

model Widget is TrackedResource<WidgetProperties> {
  ...ResourceNameParameter<Widget>;
}

model PartProperties {
  description?: string;
}

@parentResource(Widget)
model Part is ProxyResource<PartProperties> {
  ...ResourceNameParameter<Part>;
}

@armResourceOperations
interface Widgets {
  get is ArmResourceRead<Widget>;
  list is ArmResourceListByParent<Widget>;
}

@armResourceOperations
interface Parts {
  get is ArmResourceRead<Part>;
}
```

## ✅ Correct

Add a parent-scoped list operation for `Part` using `ArmResourceListByParent`:

```typespec
@armResourceOperations
interface Widgets {
  get is ArmResourceRead<Widget>;
  list is ArmResourceListByParent<Widget>;
}

@armResourceOperations
interface Parts {
  get is ArmResourceRead<Part>;
  list is ArmResourceListByParent<Part>;
}
```

## Suppression

Add the required list operation rather than suppressing this warning. Suppress this rule only for a documented exception approved by an ARM reviewer by placing `#suppress "@azure-tools/typespec-azure-resource-manager/resource-missing-list" "<justification>"` on the line above the resource model.

## LintDiff Equivalent

- [NestedResourcesMustHaveListOperation](https://github.com/Azure/azure-openapi-validator/blob/main/docs/nested-resources-must-have-list-operation.md)
- [TopLevelResourcesListByResourceGroup](https://github.com/Azure/azure-openapi-validator/blob/main/docs/top-level-resources-list-by-resource-group.md)
- [TopLevelResourcesListBySubscription](https://github.com/Azure/azure-openapi-validator/blob/main/docs/top-level-resources-list-by-subscription.md)
