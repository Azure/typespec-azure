Use the associated resource model consistently in resource operation bodies:

- **GET:** Return the resource model in the `200` response body.
- **LIST:** Return a collection of the resource model in the `200` response body.
- **PUT:** Use the resource model in the request body and in the `200` and `201` response bodies.
- **PATCH:** Return the resource model in the `200` response body.

Prefer standard resource and operation templates. For customized operations, use the appropriate ARM resource operation decorators.

PUT response models must derive from a standard ARM resource model or use `Azure.ResourceManager.Legacy.CustomAzureResource<true>` for a custom resource.

:::note
ARM RPC rule: [`RPC-008`](https://armwiki.azurewebsites.net/api_contracts/guidelines/rpc.html)
:::

## Impact

- **Area:** API

The resource operation returns a response schema that violates the RPC contract.

The examples assume `Widget` is a registered ARM resource in an ARM provider namespace.

## ❌ Incorrect

```tsp
model WidgetResult {
  value?: string;
}

@armResourceOperations
interface Widgets {
  create is ArmResourceCreateOrReplaceSync<
    Widget,
    Response = ArmResponse<WidgetResult> | ArmCreatedResponse<WidgetResult>
  >;
}
```

## ✅ Correct

```tsp
@armResourceOperations
interface Widgets {
  create is ArmResourceCreateOrReplaceSync<Widget>;
}
```

## Suppression

Suppress only when required to match an existing API; otherwise use the standard operation templates and do not override the response parameter.

For existing APIs with a distinct PUT request model, suppress `@azure-tools/typespec-azure-resource-manager/arm-resource-operation-response` on the operation with a reason.

## LintDiff Equivalent

Partial native coverage of the following Swagger checks:

- [PutGetPatchResponseSchema](https://github.com/Azure/azure-rest-api-specs/blob/main/documentation/openapi-authoring-automated-guidelines.md#r3007)
- [PutRequestResponseSchemeArm](https://github.com/Azure/azure-openapi-validator/blob/main/docs/put-request-response-scheme-arm.md)
- [XmsResourceInPutResponse](https://github.com/Azure/azure-openapi-validator/blob/main/docs/xms-resource-in-put-response.md)
- [ConsistentResponseSchemaForPut](https://github.com/Azure/azure-openapi-validator/blob/main/docs/consistent-response-schema-for-put.md), together with Azure Core `response-schema-problem`.
- [GetCollectionResponseSchema](https://github.com/Azure/azure-openapi-validator/blob/main/docs/get-collection-response-schema.md), together with `list-response-envelope` for the collection envelope.
