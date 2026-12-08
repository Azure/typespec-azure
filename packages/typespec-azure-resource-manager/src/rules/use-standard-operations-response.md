Use the standard `Azure.ResourceManager.Operations` interface or return
`Azure.ResourceManager.CommonTypes.OperationListResult` for the provider operations endpoint.

This rule checks `GET /providers/{providerNamespace}/operations` endpoints and verifies that
every `200` response body references the canonical
`Azure.ResourceManager.CommonTypes.OperationListResult` model rather than a custom model or copy.

Using `interface Operations extends Azure.ResourceManager.Operations {}` supplies the canonical
`OperationListResult` response automatically.

## Impact

- **Area:** API design and generated SDKs

Using the standard `OperationListResult` contract keeps the provider operations payload aligned
with Azure Resource Manager guidelines and ensures consistent SDK generation.

## Suppression

Suppress only when required to match an existing released API; otherwise use
`Azure.ResourceManager.Operations` or return `Azure.ResourceManager.CommonTypes.OperationListResult`.

## ❌ Incorrect

```tsp
model CustomOperation {
  name?: string;
}

model CustomOperationListResult is Azure.Core.Page<CustomOperation>;

interface Operations
  extends Azure.ResourceManager.Legacy.Operations<ArmResponse<CustomOperationListResult>> {}
```

## ✅ Correct

```tsp
interface Operations extends Azure.ResourceManager.Operations {}
```

`Azure.ResourceManager.Operations` uses `Azure.ResourceManager.CommonTypes.OperationListResult`
by default.

## LintDiff Equivalent

This rule migrates the Swagger validator rules
[OperationsApiResponseSchema](https://github.com/Azure/azure-openapi-validator/blob/405e6f094fa8280e05af23327845f6202a8edc65/docs/operations-api-response-schema.md)
and
[OperationsApiSchemaUsesCommonTypes](https://github.com/Azure/azure-openapi-validator/blob/405e6f094fa8280e05af23327845f6202a8edc65/docs/operations-api-schema-uses-common-types.md).
