ARM resources must provide a GET list operation at their containing scope. A child resource's list belongs to the child and must be under its immediate parent. Extension resources must provide a list at each scope where they are defined. These requirements also apply to singleton resources.

An additional subscription-wide list is not required for a resource-group resource.

The check uses resource and operation declarations and does not evaluate individual API versions. A matching list counts for a shared resource at the same path; each distinct collection path needs its own list.

The check requires an identifiable instance read or create operation and collection path. Resources described only by list or update operations, or by a generic `/{resourceId}` path, cannot be checked.

## Impact

- **Area:** API

Without a list operation, clients cannot discover the resources available at the containing scope or under a parent.

The examples below use these resource models:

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
```

## ❌ Incorrect

The parent has a list, but the child does not have a list under its parent:

```typespec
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

Add a parent-scoped list for the child:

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

Add the required list operation rather than suppressing this warning. Suppression is appropriate only for a documented exception approved by an ARM reviewer.

## LintDiff Equivalent

- [NestedResourcesMustHaveListOperation](https://github.com/Azure/azure-openapi-validator/blob/main/docs/nested-resources-must-have-list-operation.md)
- [TopLevelResourcesListByResourceGroup](https://github.com/Azure/azure-openapi-validator/blob/main/docs/top-level-resources-list-by-resource-group.md)
- [TopLevelResourcesListBySubscription](https://github.com/Azure/azure-openapi-validator/blob/main/docs/top-level-resources-list-by-subscription.md)
