---
title: "use-operation-decorator"
---

```text title="Full name"
@azure-tools/typespec-azure-resource-manager/use-operation-decorator
```

Validate that ARM Resource operations use the correct decorator for the HTTP verb.

:::note
Use standard ARM resource operation templates (e.g. `ArmResourceRead`, `ArmResourceCreateOrReplaceAsync`) or the matching ARM resource operation decorators. Overriding a template's HTTP verb must still satisfy the requirements for that verb.
:::

| HTTP Verb | Required decorator(s)                                           |
| --------- | --------------------------------------------------------------- |
| PUT       | `@armResourceCreateOrUpdate`                                    |
| GET       | `@armResourceRead`, `@armResourceList`, or `@armResourceAction` |
| PATCH     | `@armResourceUpdate`                                            |
| DELETE    | `@armResourceDelete`                                            |
| POST      | `@armResourceAction`                                            |
| HEAD      | `@armResourceCheckExistence`                                    |

Provider operations must use GET or POST and be decorated with `@providerOperation`. A provider-scoped path alone does not satisfy this requirement.

Resource operations must use a resource operation decorator from the table above or a generic ARM resource operation decorator. Provider-only decorators do not satisfy this requirement, including when applied to an operation with resource key parameters.

Private extension, legacy, and built-in resource operation decorators are also accepted when their `operationType` matches the HTTP verb: `createOrUpdate` for PUT, `read`, `list`, or `action` for GET, `update` for PATCH, `delete` for DELETE, `action` for POST, and `checkExistence` for HEAD.

For HEAD, `@extensionResourceOperation`, `@legacyResourceOperation`, `@builtInResourceOperation`, and `@legacyExtensionResourceOperation` must each specify `operationType: "checkExistence"`. This is required even if `@armResourceCheckExistence` is also present.

## Impact

- **Area:** API, SDK, Emitters

Missing or mismatched decorators prevent resource operations from being associated with the correct resource, which can break SDK generation and resource-aware tooling.

#### ❌ Incorrect

Operations must use the correct ARM resource decorator for the HTTP verb:

```tsp
@armResourceOperations
interface FooResources {
  // Missing @armResourceCreateOrUpdate decorator
  @put
  createOrUpdate(
    ...ResourceInstanceParameters<FooResource>,
    @bodyRoot resource: FooResource,
  ): ArmResponse<FooResource>;

  // Missing @armResourceRead or @armResourceList decorator
  @get
  get(...ResourceInstanceParameters<FooResource>): ArmResponse<FooResource>;
}
```

#### ✅ Correct

Using standard ARM resource operation templates (recommended):

```tsp
@armResourceOperations
interface FooResources {
  get is ArmResourceRead<FooResource>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<FooResource>;
  update is ArmResourcePatchAsync<FooResource, FooResourceProperties>;
  delete is ArmResourceDeleteWithoutOkAsync<FooResource>;
  list is ArmResourceListByParent<FooResource>;
}
```

Or adding the correct decorator for each HTTP verb explicitly:

```tsp
@armResourceOperations
interface FooResources {
  @armResourceRead(FooResource)
  @get
  get(...ResourceInstanceParameters<FooResource>): ArmResponse<FooResource>;

  @armResourceCreateOrUpdate(FooResource)
  @put
  createOrUpdate(
    ...ResourceInstanceParameters<FooResource>,
    @bodyRoot resource: FooResource,
  ): ArmResponse<FooResource>;

  @armResourceDelete(FooResource)
  @delete
  delete(...ResourceInstanceParameters<FooResource>): void;

  @armResourceList(FooResource)
  @get
  list(...SubscriptionIdParameter, ...ResourceGroupParameter): ArmResponse<FooResourceListResult>;

  @armResourceAction(FooResource)
  @action("myAction")
  @post
  myAction(...ResourceInstanceParameters<FooResource>): ArmResponse<FooResource>;
}
```

## Suppression

Suppress only when required to match an existing API; otherwise use the correct ARM decorator for the operation's HTTP verb.
