Synchronous ARM resource and provider-action POST operations returning 200 must return a response body. This includes custom operations in ARM provider namespaces. Long-running operations are excluded.

Use a 204 response when the operation completes without a payload. Response headers
are metadata, not a response body. An explicitly declared empty model payload is
still a body, but an explicit `@body` of type `void` carries no payload and must
also use 204.

## Resource actions

### ❌ Incorrect

For an `Employee` ARM resource, the following response customization returns 200
without a payload:

```tsp
@armResourceOperations
interface Employees {
  hire is ArmResourceActionSync<
    Employee,
    void,
    Response = {
      @statusCode _: 200;
    }
  >;
}
```

### ✅ Correct

Use the same synchronous action template with a 204 response:

```tsp
@armResourceOperations
interface Employees {
  hire is ArmResourceActionSync<Employee, void, Response = ArmNoContentResponse>;
}
```

Alternatively, retain 200 and provide a response payload.

## Provider actions

### ❌ Incorrect

The synchronous provider action template also requires a payload for a 200 response. `OkResponse` declares the status code but no payload:

```tsp
@armResourceOperations
interface ProviderActions {
  start is ArmProviderActionSync<Response = OkResponse>;
}
```

### ✅ Correct

Use the same provider action template with a 204 response when there is no payload:

```tsp
@armResourceOperations
interface ProviderActions {
  start is ArmProviderActionSync<Response = ArmNoContentResponse>;
}
```

## Impact

- **Area:** API
- **Impact:** A 200 success response without the expected payload makes the response
  contract inconsistent and can confuse clients. A 204 response explicitly
  communicates that there is no content to consume.

## Suppression

Suppress this rule only when preserving an existing API's approved response
contract requires a bodyless 200 response. For a new API, use 204 instead.

## LintDiff Equivalent

This rule covers the synchronous ARM resource and provider-action POST 200 missing-body check from
[`PostResponseCodes`](https://github.com/Azure/azure-openapi-validator/blob/main/docs/post-response-codes.md).
The mapping is partial: this rule does not validate allowed status-code combinations or long-running response contracts.
