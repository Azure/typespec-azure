---
title: Resolving OpenAPI Breaking Change Violations
---

The OpenAPI Converter cannot perfectly represent every aspect of every API in TypeSpec. This document outlines common changes you may need to make to a converted TypeSpec to ensure compatibility with your existing service API and to pass check-in validations.

## Migrating ARM Specifications

### Migrating Private Link, Private Endpoint, and NSP APIs

For new APIs, use the standard resource models and operation templates described in the guides for
[private links](../../howtos/ARM/private-links.mdx),
[private endpoints](../../howtos/ARM/private-endpoints.mdx), and
[NSP configurations](../../howtos/ARM/network-security-perimeter.mdx).

When migrating an existing API, use these same templates and customize them for resource-specific
details, such as the child-resource name, using the template parameters documented in those guides.
Deviate from the standard templates only for very non-standard legacy APIs; this is not appropriate
for new APIs.

### Customizing Route for Action (POST) Operations

By default, the last segment of a POST action operation route is the operation name. For example:

```tsp
move is ArmResourceActionSync<Employee, MoveRequest, MoveResponse>;
```

This produces the route:  
`/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/move`

To customize the action segment, use the `@action` decorator:

```tsp
@action("customizedAction")
move is ArmResourceActionSync<Employee, MoveRequest, MoveResponse>;
```

This produces the route:  
`/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/customizedAction`

### Customizing Request Payload Parameter Names

For operations with request bodies (PUT, POST, PATCH), TypeSpec operation templates provide **standardized request body names** by default. You can use augment decorators to customize these parameter names and other parts of the operation signature.

#### Migration Decision: Preserving vs. Standardizing Parameter Names

Request body parameter names affect generated SDK method signatures. While parameter names do not impact the API, changing them is an SDK breaking change, which may break existing SDK consumers.

When migrating from Swagger with named body parameters, use the following guidance to make your **migration decision**:

- **Preserve existing names to avoid breaking changes (recommended for SDK backward compatibility):** If your SDK is already released as GA, use `@@clientName` to keep the original Swagger named body parameters. This ensures SDK compatibility for existing consumers.
- **Use standardized TypeSpec names:** Acceptable only when a breaking change is already planned, or the SDK surface is unreleased or in preview.

The following sections show how to do this for each operation template.

#### CreateOrUpdate (PUT) APIs

Given a PUT operation, for example:

```tsp
interface Widgets {
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Widget>;
}
```

TypeSpec uses `resource` as the standardized request body parameter name. If your existing Swagger used a different name, use `@@clientName` to preserve the original Swagger named body parameter and avoid a breaking change in SDK method signatures:

```tsp
@@clientName(Widgets.createOrUpdate::parameters.resource, "<original-swagger-body-parameter-name>");
```

This works for any PUT operation template.

#### Update (PATCH) APIs

Given a PATCH operation, for example:

```tsp
interface Widgets {
  update is ArmCustomPatchAsync<Widget, WidgetPatch>;
}
```

TypeSpec uses `properties` as the standardized request body parameter name. If your existing Swagger used a different name, use `@@clientName` to preserve the original Swagger named body parameter and avoid a breaking change in SDK method signatures:

```tsp
@@clientName(Widgets.update::parameters.properties, "<original-swagger-body-parameter-name>");
```

This works for any PATCH operation template.

#### Action (POST) APIs

Given a POST operation, for example:

```tsp
interface Widgets {
  mungeWidget is ArmResourceActionAsync<Widget, MungeRequest, MungeResponse>;
}
```

TypeSpec uses `body` as the standardized request body parameter name. If your existing Swagger used a different name, use `@@clientName` to preserve the original Swagger named body parameter and avoid a breaking change in SDK method signatures:

```tsp
@@clientName(Widgets.mungeWidget::parameters.body, "<original-swagger-body-parameter-name>");
```

This works for any POST operation template.

### Adding Request Query or Header Parameters

The `Parameters` template parameter allows you to specify additional parameters after the operation path (for example, query and header parameters) in the form of a model, with each model property corresponding to a parameter. You may use intersection to combine multiple separate parameters.

```tsp
// All list query params
op listBySubscription is ArmListBySubscription<
  Widget,
  Parameters = Azure.Core.StandardListQueryParameters
>;

// Intersecting individual parameters
op listBySubscription is ArmListBySubscription<
  Widget,
  Parameters = Azure.Core.TopQueryParameter & Azure.Core.SkipQueryParameter
>;
```

### Changing Response Types

The `Response` parameter allows you to specify non-error responses to the operation.

```tsp
op listBySubscription is ArmListBySubscription<Widget, Response = MyCustomCollectionType>;
```

### Changing Error Types

The `Error` parameter allows you to change the default error type used in an operation.

```tsp
op listBySubscription is ArmListBySubscription<Widget, Error = MyCustomError>;
```

### Converting Synchronous Operations to LROs

You can generally choose an asynchronous operation template that matches your operation.

#### Templates for Async PUT Operations

- `ArmResourceCreateOrReplaceAsync` is a PUT operation that uses the 'resource' definition in the request body, and returns a `200` response and a `201` response, both of which contain the created/updated resource in the response payload. The 201 response contains a `Location` LRO header.

  ```tsp
  op createOrUpdate is ArmResourceCreateOrReplaceAsync<Resource>;
  ```

- `ArmResourceCreateOrUpdateAsync` is a PUT operation that uses the 'resource' definition in the request body, and returns a `200` response and a `201` response, both of which contain the created/updated resource in the response payload. The 201 response contains an `Azure-AsyncOperation` LRO header.

  ```tsp
  op createOrUpdate is ArmResourceCreateOrUpdateAsync<Resource>;
  ```

#### Templates for Async PATCH Operations

- `ArmTagsPatchAsync` is a PATCH operation that only allows changing the resource tags (the minimum for Azure Resource Manager).

  ```tsp
  op update is ArmTagsPatchAsync<Resource>;
  ```

- `ArmCustomPatchAsync` is a PATCH operation that allows you to customize the PATCH request body. It follows the required 202 pattern to resolve the LRO via location, although this can be customized using the `LroHeaders` parameter.

  ```tsp
  op update is ArmCustomPatchAsync<Resource, PatchRequestBody>;
  ```

#### Templates for Async POST (Action) Operations

- `ArmResourceActionAsync` is a POST operation that allows you to specify the request and response body for a resource action operation. It follows the required 202 pattern to resolve the LRO via location, although this can be customized using the `LroHeaders` parameter.

  ```tsp
  op doStuff is ArmResourceActionAsync<Resource, ActionRequest, ActionResponse>;

  // With no request body
  op doStuffNoRequest is ArmResourceActionAsync<Resource, void, ActionResponse>;

  // With no response body
  op doStuffCommand is ArmResourceActionAsync<Resource, ActionRequest, void>;
  ```

#### Templates for Async DELETE Operations

- `ArmResourceDeleteWithoutOKAsync` is a DELETE operation that uses no request body, will return a `202` response in the case of an asynchronous delete operation, and a `204` response in case the resource does not exist.

  ```tsp
  op delete is ArmResourceDeleteWithoutOKAsync<Resource>;
  ```

- `ArmResourceDeleteAsync` is a DELETE operation that uses no request body, and returns a `200` response in the case of a successful synchronous delete, a `202` response in the case of an asynchronous delete operation, and a `204` response in case the resource does not exist.

  ```tsp
  op delete is ArmResourceDeleteAsync<Resource>;
  ```

### Visibility Changes for `nextLink` and `value` Properties

For the `nextLink` and `value` properties of pageable operation response model, some older specifications marked these values as `readOnly`. This has no impact on the API or on SDKs, you can safely ignore this difference in the spec, and any resulting breaking change violation.

### Required `value` in Pageable Responses

By default, ARM pageable operation templates use [`Azure.ResourceManager.ResourceListResult`](./mustread.md#using-page-model-from-library), which defines the `value` property as required, whereas some older specifications left `value` optional. Unlike `readOnly`, this difference can affect both the API and generated SDKs, so you cannot automatically ignore the resulting breaking change violation. Assess both areas when making your migration decision:

- **API contract and service behavior:** Check actual service responses and the API contract. If the service always returns `value`, a required `value` property may more accurately describe existing behavior. If valid responses can omit `value`, a required `value` property does not match the service behavior and needs correction in TypeSpec.
- **SDK compatibility:** Assess generated SDK compatibility separately. The service always returning `value` is not sufficient to conclude that there is no breaking change or to automatically ignore breaking change validation failures.

When `value` needs to remain optional, define a custom pageable response model and pass it with the `Response` parameter (see [Changing Response Types](#changing-response-types)):

```tsp
model WidgetListResult {
  @pageItems
  value?: Widget[];

  @nextLink
  nextLink?: url;
}

op listBySubscription is ArmListBySubscription<Widget, Response = ArmResponse<WidgetListResult>>;
```
