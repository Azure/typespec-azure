ARM point operations using GET, PUT, PATCH, or DELETE must not define query parameters other than `api-version`.

A point operation targets one specific ARM resource instance. Its path contains the provider namespace followed by one or more resource type and resource name pairs, such as `/providers/Microsoft.Contoso/widgets/{widgetName}`. Collection and action operations are not point operations.

## Impact

- **Area:** API, SDK

Additional query parameters on point operations make the resource contract inconsistent with ARM RPC guidance and can complicate generated SDK method signatures.

#### ❌ Incorrect

```tsp
model Widget is TrackedResource<WidgetProperties> {
  ...ResourceNameParameter<Widget>;
}

model WidgetProperties {}

model ExtraReadParameters {
  @query expand?: string;
}

@armResourceOperations
interface Widgets {
  get is ArmResourceRead<Widget, Parameters = ExtraReadParameters>;
}
```

#### ✅ Correct

```tsp
model Widget is TrackedResource<WidgetProperties> {
  ...ResourceNameParameter<Widget>;
}

model WidgetProperties {}

@armResourceOperations
interface Widgets {
  get is ArmResourceRead<Widget>;
}
```

Query parameters remain valid on collection operations because they are outside this rule's scope:

```tsp
model Widget is TrackedResource<WidgetProperties> {
  ...ResourceNameParameter<Widget>;
}

model WidgetProperties {}

@armResourceOperations
interface Widgets {
  list is ArmResourceListByParent<Widget, Parameters = ArmTopParameter>;
}
```

## Suppression

Do not suppress this rule unless the operation is intentionally exempt from ARM RPC guidance. Remove the additional query parameter or model the API as a collection or action operation when that better reflects its semantics.

## LintDiff Equivalent

This rule covers the GET policy of [ParametersInPointGet](https://github.com/Azure/azure-openapi-validator/blob/main/docs/parameters-in-point-get.md) and the GET, PUT, PATCH, and DELETE policy of [ValidQueryParametersForPointOperations](https://github.com/Azure/azure-openapi-validator/blob/main/docs/valid-query-parameters-for-point-operations.md). Unlike these Swagger rules, the native rule accepts `api-version` case-insensitively.
