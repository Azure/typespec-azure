A provider operation must use GET or POST. Use GET to retrieve information without changing state, and POST to perform an action.

#### ❌ Incorrect

```tsp
interface ProviderOperations {
  @put
  checkCapacity is ArmProviderActionSync;
}
```

#### ✅ Correct

```tsp
interface ProviderOperations {
  @post
  checkCapacity is ArmProviderActionSync;
}
```

## Impact

- **Area:** API

A different HTTP method can mislead callers about whether an operation retrieves information or performs an action.

## Suppression

Suppress only when changing the method would break an existing API contract. Place the directive directly above the operation and explain why the method must stay:

```tsp
#suppress "@azure-tools/typespec-azure-resource-manager/use-provider-operation-verb" "Existing clients call this operation with PUT."
@put
checkCapacity is ArmProviderActionSync;
```
