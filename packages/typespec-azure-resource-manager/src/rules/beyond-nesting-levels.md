Deeply nested resources make the API harder to use and are discouraged by ARM guidelines.

## Impact

- **Area:** API

Nesting resources beyond three levels violates the RPC contract.

## LintDiff Equivalent

This rule corresponds to the LintDiff rule [TrackedResourceBeyondThirdLevel](https://github.com/Azure/azure-openapi-validator/blob/main/docs/tracked-resource-beyond-thrid-level.md).

## ❌ Incorrect

```tsp
@armProviderNamespace
namespace MyService;

// 4 levels of nesting: A > B > C > D — too deep
model A is TrackedResource<{}> {
  ...ResourceNameParameter<A>;
}

@parentResource(A)
model B is TrackedResource<{}> {
  ...ResourceNameParameter<B>;
}

@parentResource(B)
model C is TrackedResource<{}> {
  ...ResourceNameParameter<C>;
}

@parentResource(C)
model D is TrackedResource<{}> {
  ...ResourceNameParameter<D>;
}

@armResourceOperations
interface Ds {
  get is ArmResourceRead<D>;
}
```

## ✅ Correct

```tsp
@armProviderNamespace
namespace MyService;

// 3 levels of nesting: A > B > C
model A is TrackedResource<{}> {
  ...ResourceNameParameter<A>;
}

@parentResource(A)
model B is TrackedResource<{}> {
  ...ResourceNameParameter<B>;
}

@parentResource(B)
model C is TrackedResource<{}> {
  ...ResourceNameParameter<C>;
}

@armResourceOperations
interface Cs {
  get is ArmResourceRead<C>;
}
```

## Suppression

Suppress per the RPC guidelines; otherwise restructure so the resource layout has no more than three levels of nesting.
