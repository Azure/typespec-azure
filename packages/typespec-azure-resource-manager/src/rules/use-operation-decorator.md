A resource operation must use the ARM operation template or decorator that matches its HTTP method. For custom resource operations, use the matching decorator below. If you use a generic ARM resource operation decorator, set its `operationType` to a matching value.

| HTTP method | Resource operation decorator             | Generic `operationType` |
| ----------- | ---------------------------------------- | ----------------------- |
| PUT         | `@armResourceCreateOrUpdate`             | `createOrUpdate`        |
| GET         | `@armResourceRead` or `@armResourceList` | `read` or `list`        |
| PATCH       | `@armResourceUpdate`                     | `update`                |
| DELETE      | `@armResourceDelete`                     | `delete`                |
| POST        | `@armResourceAction`                     | `action`                |

#### ❌ Incorrect

```tsp
@armResourceOperations
interface FooResources {
  @get
  get(...ResourceInstanceParameters<FooResource>): ArmResponse<FooResource>;
}
```

#### ✅ Correct

Use the standard template when it fits the operation:

```tsp
@armResourceOperations
interface FooResources {
  get is ArmResourceRead<FooResource>;
}
```

For a custom operation, add the matching decorator:

```tsp
@armResourceOperations
interface FooResources {
  @armResourceRead(FooResource)
  @get
  get(...ResourceInstanceParameters<FooResource>): ArmResponse<FooResource>;
}
```

## Impact

- **Area:** API, SDK, Emitters

A missing or mismatched decorator can prevent tools from associating the operation with its resource, which can affect generated clients.

## Suppression

Suppress only when the matching template or decorator would change an existing API contract. Place the directive directly above the operation and state why the existing contract must be preserved:

```tsp
#suppress "@azure-tools/typespec-azure-resource-manager/use-operation-decorator" "<reason the existing API contract must be preserved>"
```
