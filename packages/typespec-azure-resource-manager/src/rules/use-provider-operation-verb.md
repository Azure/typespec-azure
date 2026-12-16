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

Provider actions that use verbs other than POST or GET violate the [ARM RPC guidelines](https://eng.ms/docs/products/arm/api_contracts/guidelines/rpc).

## Suppression

Suppress only when changing the method would break an existing stable API contract.
