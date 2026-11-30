---
title: "Interfaces and Operations"
description: "Interfaces and Operations exported by @azure-tools/typespec-azure-resource-manager"
llmstxt: true
---

## Azure.ResourceManager

### `ExtensionResourceCollectionOperations` {#Azure.ResourceManager.ExtensionResourceCollectionOperations}

A composite interface for resource collections that include a paginated list operation.

```typespec
interface Azure.ResourceManager.ExtensionResourceCollectionOperations<Resource>
```

#### Template Parameters

| Name     | Description                                    |
| -------- | ---------------------------------------------- |
| Resource | The ArmResource that provides these operations |

#### `ExtensionResourceCollectionOperations.listByParent` {#Azure.ResourceManager.ExtensionResourceCollectionOperations<Resource>.listByParent}

List resources by parent.

```typespec
op Azure.ResourceManager.ExtensionResourceCollectionOperations<Resource>.listByParent(apiVersion: string, resourceUri: string, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.ResourceListResult<Resource>> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ExtensionResourceInstanceOperations` {#Azure.ResourceManager.ExtensionResourceInstanceOperations}

A composite interface for resources that includes CRUD operations.

```typespec
interface Azure.ResourceManager.ExtensionResourceInstanceOperations<Resource, Properties>
```

#### Template Parameters

| Name       | Description                                    |
| ---------- | ---------------------------------------------- |
| Resource   | The ArmResource that provides these operations |
| Properties | RP-specific property bag for the resource      |

#### `ExtensionResourceInstanceOperations.get` {#Azure.ResourceManager.ExtensionResourceInstanceOperations<Resource, Properties>.get}

Retrieve a resource. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.ExtensionResourceInstanceOperations<Resource, Properties>.get(apiVersion: string, resourceUri: string, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ExtensionResourceInstanceOperations.createOrUpdate` {#Azure.ResourceManager.ExtensionResourceInstanceOperations<Resource, Properties>.createOrUpdate}

Create or update a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.ExtensionResourceInstanceOperations<Resource, Properties>.createOrUpdate(apiVersion: string, resourceUri: string, provider: "Microsoft.ThisWillBeReplaced", resource: Resource): Azure.ResourceManager.ArmResourceUpdatedResponse<Resource> | Azure.ResourceManager.ArmResourceCreatedResponse<Resource, LroHeaders> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ExtensionResourceInstanceOperations.update` {#Azure.ResourceManager.ExtensionResourceInstanceOperations<Resource, Properties>.update}

Update a resource using the synchronous call pattern. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.ExtensionResourceInstanceOperations<Resource, Properties>.update(apiVersion: string, resourceUri: string, provider: "Microsoft.ThisWillBeReplaced", properties: Azure.ResourceManager.Foundations.ResourceUpdateModel<Resource, Properties>): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ExtensionResourceInstanceOperations.delete` {#Azure.ResourceManager.ExtensionResourceInstanceOperations<Resource, Properties>.delete}

Delete a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.ExtensionResourceInstanceOperations<Resource, Properties>.delete(apiVersion: string, resourceUri: string, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmDeletedResponse | Azure.ResourceManager.ArmDeleteAcceptedLroResponse<{ location: string, retryAfter: int32 }> | Azure.ResourceManager.ArmDeletedNoContentResponse | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ExtensionResourceOperations` {#Azure.ResourceManager.ExtensionResourceOperations}

A composite interface for resources that include CRUD and list operations.

```typespec
interface Azure.ResourceManager.ExtensionResourceOperations<Resource, Properties>
```

#### Template Parameters

| Name       | Description                                    |
| ---------- | ---------------------------------------------- |
| Resource   | The ArmResource that provides these operations |
| Properties | RP-specific property bag for the resource      |

#### `ExtensionResourceOperations.get` {#Azure.ResourceManager.ExtensionResourceOperations<Resource, Properties>.get}

Retrieve a resource. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.ExtensionResourceOperations<Resource, Properties>.get(apiVersion: string, resourceUri: string, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ExtensionResourceOperations.createOrUpdate` {#Azure.ResourceManager.ExtensionResourceOperations<Resource, Properties>.createOrUpdate}

Create or update a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.ExtensionResourceOperations<Resource, Properties>.createOrUpdate(apiVersion: string, resourceUri: string, provider: "Microsoft.ThisWillBeReplaced", resource: Resource): Azure.ResourceManager.ArmResourceUpdatedResponse<Resource> | Azure.ResourceManager.ArmResourceCreatedResponse<Resource, LroHeaders> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ExtensionResourceOperations.update` {#Azure.ResourceManager.ExtensionResourceOperations<Resource, Properties>.update}

Update a resource using the synchronous call pattern. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.ExtensionResourceOperations<Resource, Properties>.update(apiVersion: string, resourceUri: string, provider: "Microsoft.ThisWillBeReplaced", properties: Azure.ResourceManager.Foundations.ResourceUpdateModel<Resource, Properties>): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ExtensionResourceOperations.delete` {#Azure.ResourceManager.ExtensionResourceOperations<Resource, Properties>.delete}

Delete a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.ExtensionResourceOperations<Resource, Properties>.delete(apiVersion: string, resourceUri: string, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmDeletedResponse | Azure.ResourceManager.ArmDeleteAcceptedLroResponse<{ location: string, retryAfter: int32 }> | Azure.ResourceManager.ArmDeletedNoContentResponse | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ExtensionResourceOperations.listByParent` {#Azure.ResourceManager.ExtensionResourceOperations<Resource, Properties>.listByParent}

List resources by parent.

```typespec
op Azure.ResourceManager.ExtensionResourceOperations<Resource, Properties>.listByParent(apiVersion: string, resourceUri: string, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.ResourceListResult<Resource>> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `Operations` {#Azure.ResourceManager.Operations}

This is the interface that implements the standard Azure Resource Manager operation that returns
all supported RP operations. You should have exactly one declaration for each
Azure Resource Manager service. It implements
GET "/providers/Microsoft.ContosoProviderHub/operations"

```typespec
interface Azure.ResourceManager.Operations<>
```

#### `Operations.list` {#Azure.ResourceManager.Operations.list}

List the operations for the provider.

```typespec
op Azure.ResourceManager.Operations.list(apiVersion: string, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.CommonTypes.OperationListResult> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `PrivateEndpoints` {#Azure.ResourceManager.PrivateEndpoints}

Operations over private endpoint connection resources.

```typespec
interface Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>
```

#### Template Parameters

| Name                    | Description                                                                                                                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PrivateEndpointResource | The type of the private endpoint connection resource. You must declare a private endpoint connection resource type in your provider namespace.                                |
| ResourceName            | Optional. The name of the private endpoint connection resource in this context, by default, the parent and private endpoint connection resource model names are concatenated. |
| ResourceParameter       | Optional. The name parameter model for the private endpoint connection resource. By default, this parameter has no constraints                                                |

#### `PrivateEndpoints.ListByParent` {#Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.ListByParent}

List the private endpoint connections over a resource

```typespec
op Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.ListByParent(provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                       |
| -------------------- | --------------------------------------------------------------------------------- |
| ParentResource       | the parent resource of the PrivateEndpointConnection                              |
| Resource             | Optional. The PrivateEndpointConnection resource being listed                     |
| BaseParameters       | Optional. Allows overriding the operation parameters                              |
| Parameters           | Optional. Additional parameters after the path parameters                         |
| Response             | Optional. The success response for the list operation                             |
| Error                | Optional. The error response, if non-standard.                                    |
| OverrideResourceName | Optional. The name of the private endpoint connection resource being operated on. |

#### `PrivateEndpoints.Read` {#Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.Read}

GET a private endpoint connection for a particular resource

```typespec
op Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.Read(provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                       |
| -------------------- | --------------------------------------------------------------------------------- |
| ParentResource       | the parent resource of the PrivateEndpointConnection                              |
| Resource             | the PrivateEndpointConnection resource being read                                 |
| BaseParameters       | Optional. Allows overriding the operation parameters                              |
| Parameters           | Optional. Additional parameters after the path parameters                         |
| Response             | Optional. The success response for the read operation                             |
| Error                | Optional. The error response, if non-standard.                                    |
| OverrideResourceName | Optional. The name of the private endpoint connection resource being operated on. |

#### `PrivateEndpoints.CreateOrUpdateAsync` {#Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.CreateOrUpdateAsync}

A long-running resource CreateOrUpdate (PUT) for a PrivateEndpointConnection to a resource

```typespec
op Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.CreateOrUpdateAsync(provider: "Microsoft.ThisWillBeReplaced", resource: Resource): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                       |
| -------------------- | --------------------------------------------------------------------------------- |
| ParentResource       | the parent resource of the PrivateEndpointConnection                              |
| Resource             | the PrivateEndpointConnection resource being created or updated                   |
| BaseParameters       | Optional. Allows overriding the operation parameters                              |
| LroHeaders           | Optional. Allows overriding the lro headers returned on resource create           |
| Parameters           | Optional. Additional parameters after the path parameters                         |
| Response             | Optional. The success response for the createOrUpdate operation                   |
| Error                | Optional. The error response, if non-standard.                                    |
| OverrideResourceName | Optional. The name of the private endpoint connection resource being operated on. |

#### `PrivateEndpoints.CreateOrReplaceSync` {#Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.CreateOrReplaceSync}

Synchronous PUT operation for a Private endpoint connection to a resource

```typespec
op Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.CreateOrReplaceSync(provider: "Microsoft.ThisWillBeReplaced", resource: Resource): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                       |
| -------------------- | --------------------------------------------------------------------------------- |
| ParentResource       | the parent resource of the PrivateEndpointConnection                              |
| Resource             | the PrivateEndpointConnection resource being created or replaced                  |
| BaseParameters       | Optional. Allows overriding the operation parameters                              |
| Parameters           | Optional. Additional parameters after the path parameters                         |
| Response             | Optional. The success response for the createOrReplace operation                  |
| Error                | Optional. The error response, if non-standard.                                    |
| OverrideResourceName | Optional. The name of the private endpoint connection resource being operated on. |

#### `PrivateEndpoints.CreateOrReplaceAsync` {#Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.CreateOrReplaceAsync}

A long-running resource CreateOrReplace (PUT) for a PrivateEndpointConnection to a resource

```typespec
op Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.CreateOrReplaceAsync(provider: "Microsoft.ThisWillBeReplaced", resource: Resource): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                       |
| -------------------- | --------------------------------------------------------------------------------- |
| ParentResource       | the parent resource of the PrivateEndpointConnection                              |
| Resource             | the PrivateEndpointConnection resource being created or replaced                  |
| BaseParameters       | Optional. Allows overriding the operation parameters                              |
| LroHeaders           | Optional. Allows overriding the lro headers returned on resource create           |
| Parameters           | Optional. Additional parameters after the path parameters                         |
| Response             | Optional. The success response for the createOrReplace operation                  |
| Error                | Optional. The error response, if non-standard.                                    |
| OverrideResourceName | Optional. The name of the private endpoint connection resource being operated on. |

#### `PrivateEndpoints.CustomPatchAsync` {#Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.CustomPatchAsync}

A long-running resource update using a custom PATCH payload (Asynchronous) to update a PrivateEndpointConnection to a resource.

```typespec
op Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.CustomPatchAsync(provider: "Microsoft.ThisWillBeReplaced", properties: PatchModel): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                       |
| -------------------- | --------------------------------------------------------------------------------- |
| ParentResource       | the parent resource of the PrivateEndpointConnection                              |
| Resource             | the PrivateEndpointConnection resource being updated                              |
| PatchModel           | The input model for the PATCH request                                             |
| BaseParameters       | Optional. Allows overriding the operation parameters                              |
| LroHeaders           | Optional. Allows overriding the lro headers returned in the Accepted response     |
| Parameters           | Optional. Additional parameters after the path parameters                         |
| Response             | Optional. The success response for the patch operation                            |
| Error                | Optional. The error response, if non-standard.                                    |
| OverrideResourceName | Optional. The name of the private endpoint connection resource being operated on. |

#### `PrivateEndpoints.CustomPatchSync` {#Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.CustomPatchSync}

A resource update using a custom PATCH payload (synchronous) to update a PrivateEndpointConnection to a resource

```typespec
op Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.CustomPatchSync(provider: "Microsoft.ThisWillBeReplaced", properties: PatchModel): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                       |
| -------------------- | --------------------------------------------------------------------------------- |
| ParentResource       | The parent resource of the PrivateEndpointConnection                              |
| Resource             | Optional. The PrivateEndpointConnection resource being patched                    |
| PatchModel           | The input model for the PATCH request                                             |
| BaseParameters       | Optional. Allows overriding the operation parameters                              |
| Parameters           | Optional. Additional parameters after the path parameters                         |
| Response             | Optional. The success response for the patch operation                            |
| Error                | Optional. The error response, if non-standard.                                    |
| OverrideResourceName | Optional. The name of the private endpoint connection resource being operated on. |

#### `PrivateEndpoints.DeleteAsync` {#Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.DeleteAsync}

Delete a PrivateEndpointConnection to a resource asynchronously

```typespec
op Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.DeleteAsync(provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                       |
| -------------------- | --------------------------------------------------------------------------------- |
| ParentResource       | The parent resource of the PrivateEndpointConnection                              |
| Resource             | Optional. The PrivateEndpointConnection resource being deleted                    |
| BaseParameters       | Optional. Allows overriding the parameters for the operation                      |
| LroHeaders           | Optional. Allows overriding the headers returned in the Accepted response         |
| Parameters           | Optional. Additional parameters after the path parameters                         |
| Response             | Optional. The success response(s) for the delete operation                        |
| Error                | Optional. The error response, if non-standard.                                    |
| OverrideResourceName | Optional. The name of the private endpoint connection resource being operated on. |

#### `PrivateEndpoints.DeleteSync` {#Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.DeleteSync}

Delete a PrivateEndpointConnection to a resource synchronously

```typespec
op Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.DeleteSync(provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                       |
| -------------------- | --------------------------------------------------------------------------------- |
| ParentResource       | The parent resource of the PrivateEndpointConnection                              |
| Resource             | The PrivateEndpointConnection resource being deleted                              |
| BaseParameters       | Optional. Allows overriding the parameters for the operation                      |
| Parameters           | Optional. Additional parameters after the path parameters                         |
| Response             | Optional. The success response(s) for the delete operation                        |
| Error                | Optional. The error response, if non-standard.                                    |
| OverrideResourceName | Optional. The name of the private endpoint connection resource being operated on. |

#### `PrivateEndpoints.DeleteAsyncBase` {#Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.DeleteAsyncBase}

Delete a PrivateEndpointConnection to a resource asynchronously

```typespec
op Azure.ResourceManager.PrivateEndpoints<PrivateEndpointResource, ResourceName, ResourceParameter>.DeleteAsyncBase(provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                       |
| -------------------- | --------------------------------------------------------------------------------- |
| ParentResource       | The parent resource of the PrivateEndpointConnection                              |
| Response             | The response type for the operation                                               |
| Resource             | Optional. The PrivateEndpointConnection resource being deleted                    |
| BaseParameters       | Optional. Allows overriding the parameters for the operation                      |
| Parameters           | Optional. Additional parameters after the path parameters                         |
| Error                | Optional. The error response, if non-standard.                                    |
| OverrideResourceName | Optional. The name of the private endpoint connection resource being operated on. |

#### Examples

```typespec
namespace Microsoft.Contoso;
model PrivateEndpointConnection is PrivateEndpointConnectionResource;
alias EmployeeConnectionOps = PrivateEndpoints<PrivateEndpointConnection>;
@armResourceOperations
interface Employees {
  @doc("get a private endpoint connection for resource employee")
  getPrivateEndpointConnection is EmployeeConnectionOps.Read<Employee>;
}
```

### `PrivateLinks` {#Azure.ResourceManager.PrivateLinks}

Operations over private link resources.

```typespec
interface Azure.ResourceManager.PrivateLinks<PrivateLinkResourceModel, ResourceName, ResourceParameter>
```

#### Template Parameters

| Name                     | Description                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PrivateLinkResourceModel | The type of the private link resource. You must declare a private link resource type in your provider namespace.                                                                                                                                                                                                                                                     |
| ResourceName             | Optional. The name of the private link resource in this context, by default, the parent and private link resource model names are concatenated.                                                                                                                                                                                                                      |
| ResourceParameter        | Optional. The name parameter model for the private link resource. By default, this is `PrivateLinkResourceParameter`, which has a required path parameter for the private link resource name. You can use this template parameter to specify a different parameter type if needed, but it must include at least a path parameter for the private link resource name. |

#### `PrivateLinks.ListByParent` {#Azure.ResourceManager.PrivateLinks<PrivateLinkResourceModel, ResourceName, ResourceParameter>.ListByParent}

List the private links to a resource

```typespec
op Azure.ResourceManager.PrivateLinks<PrivateLinkResourceModel, ResourceName, ResourceParameter>.ListByParent(provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

##### Template Parameters

| Name                 | Description                                                        |
| -------------------- | ------------------------------------------------------------------ |
| ParentResource       | the parent resource of the PrivateLink                             |
| Resource             | Optional. The PrivateLink resource being listed                    |
| BaseParameters       | Optional. Allows overriding the operation parameters               |
| Parameters           | Optional. Additional parameters after the path parameters          |
| Response             | Optional. The success response for the list operation              |
| Error                | Optional. The error response, if non-standard.                     |
| OverrideResourceName | Optional. The name of the private link resource being operated on. |

#### `PrivateLinks.ListSinglePageByParent` {#Azure.ResourceManager.PrivateLinks<PrivateLinkResourceModel, ResourceName, ResourceParameter>.ListSinglePageByParent}

List the private links to a resource - this should only be used for legacy operations

```typespec
op Azure.ResourceManager.PrivateLinks<PrivateLinkResourceModel, ResourceName, ResourceParameter>.ListSinglePageByParent(provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

##### Template Parameters

| Name                 | Description                                                        |
| -------------------- | ------------------------------------------------------------------ |
| ParentResource       | the parent resource of the PrivateLink                             |
| Resource             | Optional. The PrivateLink resource being listed                    |
| BaseParameters       | Optional. Allows overriding the operation parameters               |
| Parameters           | Optional. Additional parameters after the path parameters          |
| Response             | Optional. The success response for the list operation              |
| Error                | Optional. The error response, if non-standard.                     |
| OverrideResourceName | Optional. The name of the private link resource being operated on. |

#### `PrivateLinks.Read` {#Azure.ResourceManager.PrivateLinks<PrivateLinkResourceModel, ResourceName, ResourceParameter>.Read}

GET a private link to a particular resource

```typespec
op Azure.ResourceManager.PrivateLinks<PrivateLinkResourceModel, ResourceName, ResourceParameter>.Read(provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

##### Template Parameters

| Name                 | Description                                                        |
| -------------------- | ------------------------------------------------------------------ |
| ParentResource       | the parent resource of the PrivateLink                             |
| Resource             | the PrivateLink resource being read                                |
| BaseParameters       | Optional. Allows overriding the operation parameters               |
| Parameters           | Optional. Additional parameters after the path parameters          |
| Response             | Optional. The success response for the read operation              |
| Error                | Optional. The error response, if non-standard.                     |
| OverrideResourceName | Optional. The name of the private link resource being operated on. |

#### Examples

```typespec
namespace Microsoft.Contoso;
model ContosoPrivateLink is Azure.ResourceManager.PrivateLink;
alias EmployeeConnectionOps = PrivateLinks<ContosoPrivateLink>;
@armResourceOperations
interface Employees {
  @doc("get a private link for resource employee")
  getPrivateLink is EmployeeConnectionOps.Read<Employee>;
}
```

### `ProxyResourceOperations` {#Azure.ResourceManager.ProxyResourceOperations}

A composite interface for Proxy resources that includes `ResourceRead<Resource>`, `ResourceCreate<Resource>`,
`ResourceDelete<Resource>`, and `ResourceListByParent<Resource>`. It includes `GET`, `PUT`, `DELETE`, and ListByParent operations.

The actual route depends on the resource model but would have started with
`/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.XXX/...`

This is the most common API pattern for Proxy Resources to use.

```typespec
interface Azure.ResourceManager.ProxyResourceOperations<Resource, BaseParameters>
```

#### Template Parameters

| Name           | Description                                      |
| -------------- | ------------------------------------------------ |
| Resource       | the ArmResource that provides these operations   |
| BaseParameters | The http parameters that are part of the request |

#### `ProxyResourceOperations.get` {#Azure.ResourceManager.ProxyResourceOperations<Resource, BaseParameters>.get}

Retrieve a resource. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.ProxyResourceOperations<Resource, BaseParameters>.get(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ProxyResourceOperations.createOrUpdate` {#Azure.ResourceManager.ProxyResourceOperations<Resource, BaseParameters>.createOrUpdate}

Create or update a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.ProxyResourceOperations<Resource, BaseParameters>.createOrUpdate(provider: "Microsoft.ThisWillBeReplaced", resource: Resource): Azure.ResourceManager.ArmResourceUpdatedResponse<Resource> | Azure.ResourceManager.ArmResourceCreatedResponse<Resource, LroHeaders> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ProxyResourceOperations.delete` {#Azure.ResourceManager.ProxyResourceOperations<Resource, BaseParameters>.delete}

Delete a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.ProxyResourceOperations<Resource, BaseParameters>.delete(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmDeletedResponse | Azure.ResourceManager.ArmDeleteAcceptedLroResponse<{ location: string, retryAfter: int32 }> | Azure.ResourceManager.ArmDeletedNoContentResponse | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ProxyResourceOperations.listByParent` {#Azure.ResourceManager.ProxyResourceOperations<Resource, BaseParameters>.listByParent}

List resources by parent.

```typespec
op Azure.ResourceManager.ProxyResourceOperations<Resource, BaseParameters>.listByParent(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.ResourceListResult<Resource>> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ResourceCollectionOperations` {#Azure.ResourceManager.ResourceCollectionOperations}

A composite interface for resource collections.

```typespec
interface Azure.ResourceManager.ResourceCollectionOperations<Resource, BaseParameters>
```

#### Template Parameters

| Name           | Description                                      |
| -------------- | ------------------------------------------------ |
| Resource       | The ArmResource that provides these operations   |
| BaseParameters | The http parameters that are part of the request |

#### `ResourceCollectionOperations.listByParent` {#Azure.ResourceManager.ResourceCollectionOperations<Resource, BaseParameters>.listByParent}

List resources by parent.

```typespec
op Azure.ResourceManager.ResourceCollectionOperations<Resource, BaseParameters>.listByParent(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.ResourceListResult<Resource>> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ResourceCollectionOperations.listBySubscription` {#Azure.ResourceManager.ResourceCollectionOperations<Resource, BaseParameters>.listBySubscription}

List resources by subscription.

```typespec
op Azure.ResourceManager.ResourceCollectionOperations<Resource, BaseParameters>.listBySubscription(apiVersion: string, subscriptionId: Azure.Core.uuid, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.ResourceListResult<Resource>> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ResourceCreateAsync` {#Azure.ResourceManager.ResourceCreateAsync}

A composite interface for resources that include a long-running create or update operation.

```typespec
interface Azure.ResourceManager.ResourceCreateAsync<Resource, BaseParameters>
```

#### Template Parameters

| Name           | Description                                      |
| -------------- | ------------------------------------------------ |
| Resource       | The ArmResource that provides these operations   |
| BaseParameters | The http parameters that are part of the request |

#### `ResourceCreateAsync.createOrUpdate` {#Azure.ResourceManager.ResourceCreateAsync<Resource, BaseParameters>.createOrUpdate}

Create or update a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.ResourceCreateAsync<Resource, BaseParameters>.createOrUpdate(provider: "Microsoft.ThisWillBeReplaced", resource: Resource): Azure.ResourceManager.ArmResourceUpdatedResponse<Resource> | Azure.ResourceManager.ArmResourceCreatedResponse<Resource, LroHeaders> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ResourceCreateSync` {#Azure.ResourceManager.ResourceCreateSync}

A composite interface for resources that include a synchronous create or update operation.

```typespec
interface Azure.ResourceManager.ResourceCreateSync<Resource, BaseParameters>
```

#### Template Parameters

| Name           | Description                                      |
| -------------- | ------------------------------------------------ |
| Resource       | The ArmResource that provides these operations   |
| BaseParameters | The http parameters that are part of the request |

#### `ResourceCreateSync.createOrUpdate` {#Azure.ResourceManager.ResourceCreateSync<Resource, BaseParameters>.createOrUpdate}

Create or update a resource using the synchronous call pattern.

```typespec
op Azure.ResourceManager.ResourceCreateSync<Resource, BaseParameters>.createOrUpdate(provider: "Microsoft.ThisWillBeReplaced", resource: Resource): Azure.ResourceManager.ArmResourceUpdatedResponse<Resource> | Azure.ResourceManager.ArmResourceCreatedSyncResponse<Resource> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ResourceDeleteAsync` {#Azure.ResourceManager.ResourceDeleteAsync}

:::caution
**Deprecated**: This should be deprecated in a future release
:::

A composite interface for resources that include a long-running delete operation.
DEPRECATED: Use ResourceDeleteWithoutOkAsync instead

```typespec
interface Azure.ResourceManager.ResourceDeleteAsync<Resource, BaseParameters>
```

#### Template Parameters

| Name           | Description                                      |
| -------------- | ------------------------------------------------ |
| Resource       | The ArmResource that provides these operations   |
| BaseParameters | The http parameters that are part of the request |

#### `ResourceDeleteAsync.delete` {#Azure.ResourceManager.ResourceDeleteAsync<Resource, BaseParameters>.delete}

Delete a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.ResourceDeleteAsync<Resource, BaseParameters>.delete(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmDeletedResponse | Azure.ResourceManager.ArmDeleteAcceptedLroResponse<{ location: string, retryAfter: int32 }> | Azure.ResourceManager.ArmDeletedNoContentResponse | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ResourceDeleteSync` {#Azure.ResourceManager.ResourceDeleteSync}

A composite interface for resources that include a synchronous delete operation.

```typespec
interface Azure.ResourceManager.ResourceDeleteSync<Resource, BaseParameters>
```

#### Template Parameters

| Name           | Description                                      |
| -------------- | ------------------------------------------------ |
| Resource       | The ArmResource that provides these operations   |
| BaseParameters | The http parameters that are part of the request |

#### `ResourceDeleteSync.delete` {#Azure.ResourceManager.ResourceDeleteSync<Resource, BaseParameters>.delete}

Delete a resource using the synchronous call pattern.

```typespec
op Azure.ResourceManager.ResourceDeleteSync<Resource, BaseParameters>.delete(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmDeletedResponse | Azure.ResourceManager.ArmDeletedNoContentResponse | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ResourceDeleteWithoutOkAsync` {#Azure.ResourceManager.ResourceDeleteWithoutOkAsync}

A composite interface for resources that include a long-running delete operation
without returning a final OK response.

```typespec
interface Azure.ResourceManager.ResourceDeleteWithoutOkAsync<Resource, BaseParameters>
```

#### Template Parameters

| Name           | Description                                      |
| -------------- | ------------------------------------------------ |
| Resource       | The ArmResource that provides these operations   |
| BaseParameters | The http parameters that are part of the request |

#### `ResourceDeleteWithoutOkAsync.delete` {#Azure.ResourceManager.ResourceDeleteWithoutOkAsync<Resource, BaseParameters>.delete}

Delete a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.ResourceDeleteWithoutOkAsync<Resource, BaseParameters>.delete(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmDeleteAcceptedLroResponse<{ location: string, retryAfter: int32 }> | Azure.ResourceManager.ArmDeletedNoContentResponse | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ResourceInstanceOperations` {#Azure.ResourceManager.ResourceInstanceOperations}

A composite interface for resources that have CRUD operations.

```typespec
interface Azure.ResourceManager.ResourceInstanceOperations<Resource, Properties, BaseParameters, PatchModel>
```

#### Template Parameters

| Name           | Description                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------- |
| Resource       | The ArmResource that provides these operations                                                              |
| Properties     | RP-specific property bag for the resource                                                                   |
| BaseParameters | The http parameters that are part of the request                                                            |
| PatchModel     | A compatibility parameter that is currently unused. PATCH uses `ResourceUpdateModel<Resource, Properties>`. |

#### `ResourceInstanceOperations.get` {#Azure.ResourceManager.ResourceInstanceOperations<Resource, Properties, BaseParameters, PatchModel>.get}

Retrieve a resource. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.ResourceInstanceOperations<Resource, Properties, BaseParameters, PatchModel>.get(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ResourceInstanceOperations.createOrUpdate` {#Azure.ResourceManager.ResourceInstanceOperations<Resource, Properties, BaseParameters, PatchModel>.createOrUpdate}

Create or update a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.ResourceInstanceOperations<Resource, Properties, BaseParameters, PatchModel>.createOrUpdate(provider: "Microsoft.ThisWillBeReplaced", resource: Resource): Azure.ResourceManager.ArmResourceUpdatedResponse<Resource> | Azure.ResourceManager.ArmResourceCreatedResponse<Resource, LroHeaders> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ResourceInstanceOperations.update` {#Azure.ResourceManager.ResourceInstanceOperations<Resource, Properties, BaseParameters, PatchModel>.update}

Update a resource using the synchronous call pattern. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.ResourceInstanceOperations<Resource, Properties, BaseParameters, PatchModel>.update(provider: "Microsoft.ThisWillBeReplaced", properties: Azure.ResourceManager.Foundations.ResourceUpdateModel<Resource, Properties>): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ResourceInstanceOperations.delete` {#Azure.ResourceManager.ResourceInstanceOperations<Resource, Properties, BaseParameters, PatchModel>.delete}

Delete a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.ResourceInstanceOperations<Resource, Properties, BaseParameters, PatchModel>.delete(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmDeletedResponse | Azure.ResourceManager.ArmDeleteAcceptedLroResponse<{ location: string, retryAfter: int32 }> | Azure.ResourceManager.ArmDeletedNoContentResponse | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ResourceListByParent` {#Azure.ResourceManager.ResourceListByParent}

An interface for resources which can be listed by parent.

```typespec
interface Azure.ResourceManager.ResourceListByParent<Resource, BaseParameters, ParentName, ParentFriendlyName>
```

#### Template Parameters

| Name               | Description                                      |
| ------------------ | ------------------------------------------------ |
| Resource           | The ArmResource that provides these operations   |
| BaseParameters     | The http parameters that are part of the request |
| ParentName         | The name of the parent resource                  |
| ParentFriendlyName | The friendly name of the parent resource         |

#### `ResourceListByParent.listByParent` {#Azure.ResourceManager.ResourceListByParent<Resource, BaseParameters, ParentName, ParentFriendlyName>.listByParent}

List resources by parent.

```typespec
op Azure.ResourceManager.ResourceListByParent<Resource, BaseParameters, ParentName, ParentFriendlyName>.listByParent(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.ResourceListResult<Resource>> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ResourceListBySubscription` {#Azure.ResourceManager.ResourceListBySubscription}

An interface for resources which can be listed by subscription.

```typespec
interface Azure.ResourceManager.ResourceListBySubscription<Resource>
```

#### Template Parameters

| Name     | Description                                    |
| -------- | ---------------------------------------------- |
| Resource | The ArmResource that provides these operations |

#### `ResourceListBySubscription.listBySubscription` {#Azure.ResourceManager.ResourceListBySubscription<Resource>.listBySubscription}

List resources by subscription.

```typespec
op Azure.ResourceManager.ResourceListBySubscription<Resource>.listBySubscription(apiVersion: string, subscriptionId: Azure.Core.uuid, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.ResourceListResult<Resource>> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ResourceOperations` {#Azure.ResourceManager.ResourceOperations}

:::caution
**Deprecated**: Use Azure.ResourceManager.TrackedResourceOperations instead
:::

A composite interface for resources that include `ResourceInstanceOperations<Resource, Properties>`
and `ResourceCollectionOperations<Resource>`. It includes: `GET`, `PUT`, `PATCH`, `DELETE`, ListByParent,
ListBySubscription operations. The actual route depends on the resource model.
This is the most common API pattern for Tracked Resources to use.

Deprecated: use `Azure.ResourceManager.TrackedResourceOperations` instead.

```typespec
interface Azure.ResourceManager.ResourceOperations<Resource, Properties, BaseParameters>
```

#### Template Parameters

| Name           | Description                                      |
| -------------- | ------------------------------------------------ |
| Resource       | the ArmResource that provides these operations   |
| Properties     | RP-specific property bag for the resource        |
| BaseParameters | The http parameters that are part of the request |

#### `ResourceOperations.get` {#Azure.ResourceManager.ResourceOperations<Resource, Properties, BaseParameters>.get}

Retrieve a resource. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.ResourceOperations<Resource, Properties, BaseParameters>.get(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ResourceOperations.createOrUpdate` {#Azure.ResourceManager.ResourceOperations<Resource, Properties, BaseParameters>.createOrUpdate}

Create or update a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.ResourceOperations<Resource, Properties, BaseParameters>.createOrUpdate(provider: "Microsoft.ThisWillBeReplaced", resource: Resource): Azure.ResourceManager.ArmResourceUpdatedResponse<Resource> | Azure.ResourceManager.ArmResourceCreatedResponse<Resource, LroHeaders> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ResourceOperations.update` {#Azure.ResourceManager.ResourceOperations<Resource, Properties, BaseParameters>.update}

Update a resource using the synchronous call pattern. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.ResourceOperations<Resource, Properties, BaseParameters>.update(provider: "Microsoft.ThisWillBeReplaced", properties: Azure.ResourceManager.Foundations.ResourceUpdateModel<Resource, Properties>): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ResourceOperations.delete` {#Azure.ResourceManager.ResourceOperations<Resource, Properties, BaseParameters>.delete}

Delete a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.ResourceOperations<Resource, Properties, BaseParameters>.delete(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmDeletedResponse | Azure.ResourceManager.ArmDeleteAcceptedLroResponse<{ location: string, retryAfter: int32 }> | Azure.ResourceManager.ArmDeletedNoContentResponse | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ResourceOperations.listByParent` {#Azure.ResourceManager.ResourceOperations<Resource, Properties, BaseParameters>.listByParent}

List resources by parent.

```typespec
op Azure.ResourceManager.ResourceOperations<Resource, Properties, BaseParameters>.listByParent(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.ResourceListResult<Resource>> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `ResourceOperations.listBySubscription` {#Azure.ResourceManager.ResourceOperations<Resource, Properties, BaseParameters>.listBySubscription}

List resources by subscription.

```typespec
op Azure.ResourceManager.ResourceOperations<Resource, Properties, BaseParameters>.listBySubscription(apiVersion: string, subscriptionId: Azure.Core.uuid, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.ResourceListResult<Resource>> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ResourceRead` {#Azure.ResourceManager.ResourceRead}

A composite interface for resources that include a GET operation.

```typespec
interface Azure.ResourceManager.ResourceRead<Resource, BaseParameters>
```

#### Template Parameters

| Name           | Description                                      |
| -------------- | ------------------------------------------------ |
| Resource       | The ArmResource that provides these operations   |
| BaseParameters | The http parameters that are part of the request |

#### `ResourceRead.get` {#Azure.ResourceManager.ResourceRead<Resource, BaseParameters>.get}

Retrieve a resource. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.ResourceRead<Resource, BaseParameters>.get(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ResourceUpdateAsync` {#Azure.ResourceManager.ResourceUpdateAsync}

A composite interface for resources that include a long-running update operation.

```typespec
interface Azure.ResourceManager.ResourceUpdateAsync<Resource, Properties, BaseParameters>
```

#### Template Parameters

| Name           | Description                                      |
| -------------- | ------------------------------------------------ |
| Resource       | The ArmResource that provides these operations   |
| Properties     | RP-specific property bag for the resource        |
| BaseParameters | The http parameters that are part of the request |

#### `ResourceUpdateAsync.update` {#Azure.ResourceManager.ResourceUpdateAsync<Resource, Properties, BaseParameters>.update}

Update a resource using the asynchronous call pattern. The default success responses are HTTP 200 with the resource model as its body, or HTTP 202 with polling headers.

```typespec
op Azure.ResourceManager.ResourceUpdateAsync<Resource, Properties, BaseParameters>.update(provider: "Microsoft.ThisWillBeReplaced", properties: Azure.ResourceManager.Foundations.ResourceUpdateModel<Resource, Properties>): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.ArmAcceptedLroResponse<"Resource update request accepted.", { location: string, retryAfter: int32 }> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ResourceUpdateSync` {#Azure.ResourceManager.ResourceUpdateSync}

A composite interface for resources that include a synchronous update operation.

```typespec
interface Azure.ResourceManager.ResourceUpdateSync<Resource, Properties, BaseParameters>
```

#### Template Parameters

| Name           | Description                                      |
| -------------- | ------------------------------------------------ |
| Resource       | The ArmResource that provides these operations   |
| Properties     | RP-specific property bag for the resource        |
| BaseParameters | The http parameters that are part of the request |

#### `ResourceUpdateSync.update` {#Azure.ResourceManager.ResourceUpdateSync<Resource, Properties, BaseParameters>.update}

Update a resource using the synchronous call pattern. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.ResourceUpdateSync<Resource, Properties, BaseParameters>.update(provider: "Microsoft.ThisWillBeReplaced", properties: Azure.ResourceManager.Foundations.ResourceUpdateModel<Resource, Properties>): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `TenantResourceOperations` {#Azure.ResourceManager.TenantResourceOperations}

A composite interface for Tenant resources that include `ResourceInstanceOperations<Resource, Properties>`
and `ResourceListByParent<Resource>`. It includes: `GET`, `PUT`, `PATCH`, `DELETE`, ListByParent operations.

The routes are always start at root level:
`/providers/Microsoft.XXX/...`

This is the most common API pattern for Tenant Resources to use.

```typespec
interface Azure.ResourceManager.TenantResourceOperations<Resource, Properties>
```

#### Template Parameters

| Name       | Description                                    |
| ---------- | ---------------------------------------------- |
| Resource   | the ArmResource that provides these operations |
| Properties | RP-specific property bag for the resource      |

#### `TenantResourceOperations.get` {#Azure.ResourceManager.TenantResourceOperations<Resource, Properties>.get}

Retrieve a resource. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.TenantResourceOperations<Resource, Properties>.get(apiVersion: string, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `TenantResourceOperations.createOrUpdate` {#Azure.ResourceManager.TenantResourceOperations<Resource, Properties>.createOrUpdate}

Create or update a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.TenantResourceOperations<Resource, Properties>.createOrUpdate(apiVersion: string, provider: "Microsoft.ThisWillBeReplaced", resource: Resource): Azure.ResourceManager.ArmResourceUpdatedResponse<Resource> | Azure.ResourceManager.ArmResourceCreatedResponse<Resource, LroHeaders> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `TenantResourceOperations.update` {#Azure.ResourceManager.TenantResourceOperations<Resource, Properties>.update}

Update a resource using the synchronous call pattern. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.TenantResourceOperations<Resource, Properties>.update(apiVersion: string, provider: "Microsoft.ThisWillBeReplaced", properties: Azure.ResourceManager.Foundations.ResourceUpdateModel<Resource, Properties>): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `TenantResourceOperations.delete` {#Azure.ResourceManager.TenantResourceOperations<Resource, Properties>.delete}

Delete a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.TenantResourceOperations<Resource, Properties>.delete(apiVersion: string, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmDeletedResponse | Azure.ResourceManager.ArmDeleteAcceptedLroResponse<{ location: string, retryAfter: int32 }> | Azure.ResourceManager.ArmDeletedNoContentResponse | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `TenantResourceOperations.listByParent` {#Azure.ResourceManager.TenantResourceOperations<Resource, Properties>.listByParent}

List resources by parent.

```typespec
op Azure.ResourceManager.TenantResourceOperations<Resource, Properties>.listByParent(apiVersion: string, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.ResourceListResult<Resource>> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `TrackedResourceOperations` {#Azure.ResourceManager.TrackedResourceOperations}

A composite interface for resources that include `ResourceInstanceOperations<Resource, Properties>`
and `ResourceCollectionOperations<Resource>`. It includes: `GET`, `PUT`, `PATCH`, `DELETE`, ListByParent,
ListBySubscription operations. The actual route depends on the resource model.
This is the most common API pattern for Tracked Resources to use.

```typespec
interface Azure.ResourceManager.TrackedResourceOperations<Resource, Properties, BaseParameters>
```

#### Template Parameters

| Name           | Description                                      |
| -------------- | ------------------------------------------------ |
| Resource       | the ArmResource that provides these operations   |
| Properties     | RP-specific property bag for the resource        |
| BaseParameters | The http parameters that are part of the request |

#### `TrackedResourceOperations.get` {#Azure.ResourceManager.TrackedResourceOperations<Resource, Properties, BaseParameters>.get}

Retrieve a resource. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.TrackedResourceOperations<Resource, Properties, BaseParameters>.get(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `TrackedResourceOperations.createOrUpdate` {#Azure.ResourceManager.TrackedResourceOperations<Resource, Properties, BaseParameters>.createOrUpdate}

Create or update a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.TrackedResourceOperations<Resource, Properties, BaseParameters>.createOrUpdate(provider: "Microsoft.ThisWillBeReplaced", resource: Resource): Azure.ResourceManager.ArmResourceUpdatedResponse<Resource> | Azure.ResourceManager.ArmResourceCreatedResponse<Resource, LroHeaders> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `TrackedResourceOperations.update` {#Azure.ResourceManager.TrackedResourceOperations<Resource, Properties, BaseParameters>.update}

Update a resource using the synchronous call pattern. The default success response is HTTP 200 with the resource model as its body.

```typespec
op Azure.ResourceManager.TrackedResourceOperations<Resource, Properties, BaseParameters>.update(provider: "Microsoft.ThisWillBeReplaced", properties: Azure.ResourceManager.Foundations.ResourceUpdateModel<Resource, Properties>): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `TrackedResourceOperations.delete` {#Azure.ResourceManager.TrackedResourceOperations<Resource, Properties, BaseParameters>.delete}

Delete a resource using the asynchronous call pattern.

```typespec
op Azure.ResourceManager.TrackedResourceOperations<Resource, Properties, BaseParameters>.delete(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmDeletedResponse | Azure.ResourceManager.ArmDeleteAcceptedLroResponse<{ location: string, retryAfter: int32 }> | Azure.ResourceManager.ArmDeletedNoContentResponse | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `TrackedResourceOperations.listByParent` {#Azure.ResourceManager.TrackedResourceOperations<Resource, Properties, BaseParameters>.listByParent}

List resources by parent.

```typespec
op Azure.ResourceManager.TrackedResourceOperations<Resource, Properties, BaseParameters>.listByParent(provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.ResourceListResult<Resource>> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### `TrackedResourceOperations.listBySubscription` {#Azure.ResourceManager.TrackedResourceOperations<Resource, Properties, BaseParameters>.listBySubscription}

List resources by subscription.

```typespec
op Azure.ResourceManager.TrackedResourceOperations<Resource, Properties, BaseParameters>.listBySubscription(apiVersion: string, subscriptionId: Azure.Core.uuid, provider: "Microsoft.ThisWillBeReplaced"): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.ResourceListResult<Resource>> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

### `ActionAsync` {#Azure.ResourceManager.ActionAsync}

The _standard_ long-running resource action.

```typespec
op Azure.ResourceManager.ActionAsync(body: Request): Azure.ResourceManager.ArmAcceptedLroResponse<Description, LroHeaders> | Error
```

#### Template Parameters

| Name                | Description                                                                          |
| ------------------- | ------------------------------------------------------------------------------------ |
| Resource            | The resource being acted upon                                                        |
| Request             | The request model for the action                                                     |
| Response            | The response model for the action, returned after polling the long-running operation |
| BaseParameters      | Optional. Allows overriding the parameters for the operation                         |
| LroHeaders          | Optional. Allows overriding the headers returned in the Accepted response            |
| Parameters          | Optional. Additional parameters after the path parameters                            |
| Error               | Optional. The error response, if non-standard.                                       |
| OptionalRequestBody | Optional. Indicates whether the body parameter is optional.                          |
| Provider            | Optional. The provider namespace model for the resource.                             |

### `ArmCustomPatchAsync` {#Azure.ResourceManager.ArmCustomPatchAsync}

A long-running resource update using a custom PATCH payload (Asynchronous)

```typespec
op Azure.ResourceManager.ArmCustomPatchAsync(properties: PatchModel): Response | Error
```

#### Template Parameters

| Name           | Description                                                                   |
| -------------- | ----------------------------------------------------------------------------- |
| Resource       | the resource being patched                                                    |
| PatchModel     | The input model for the PATCH request                                         |
| BaseParameters | Optional. Allows overriding the operation parameters                          |
| LroHeaders     | Optional. Allows overriding the lro headers returned in the Accepted response |
| Parameters     | Optional. Additional parameters after the path parameters                     |
| Response       | Optional. The success response for the patch operation                        |
| Error          | Optional. The error response, if non-standard.                                |
| Provider       | Optional. The provider namespace model for the resource.                      |

### `ArmCustomPatchSync` {#Azure.ResourceManager.ArmCustomPatchSync}

A resource update using a custom PATCH payload (synchronous)

```typespec
op Azure.ResourceManager.ArmCustomPatchSync(properties: PatchModel): Response | Error
```

#### Template Parameters

| Name           | Description                                               |
| -------------- | --------------------------------------------------------- |
| Resource       | the resource being patched                                |
| PatchModel     | The input model for the PATCH request                     |
| BaseParameters | Optional. Allows overriding the operation parameters      |
| Parameters     | Optional. Additional parameters after the path parameters |
| Response       | Optional. The success response for the patch operation    |
| Error          | Optional. The error response, if non-standard.            |
| Provider       | Optional. The provider namespace model for the resource.  |

### `ArmListBySubscription` {#Azure.ResourceManager.ArmListBySubscription}

A resource list operation, at the subscription scope

```typespec
op Azure.ResourceManager.ArmListBySubscription(apiVersion: string, subscriptionId: Azure.Core.uuid, provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

#### Template Parameters

| Name       | Description                                               |
| ---------- | --------------------------------------------------------- |
| Resource   | the resource being listed                                 |
| Parameters | Optional. Additional parameters after the path parameters |
| Response   | Optional. The success response for the list operation     |
| Error      | Optional. The error response, if non-standard.            |

### `ArmListBySubscriptionScope` {#Azure.ResourceManager.ArmListBySubscriptionScope}

A resource list operation, at the subscription scope, for any resource.
This template generates a standard resource list operation at the subscription level,

```typespec
op Azure.ResourceManager.ArmListBySubscriptionScope(apiVersion: string, subscriptionId: Azure.Core.uuid, provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

#### Template Parameters

| Name       | Description                                           |
| ---------- | ----------------------------------------------------- |
| Resource   | the resource being listed                             |
| Parameters | Optional. Additional query or header parameters       |
| Response   | Optional. The success response for the list operation |
| Error      | Optional. The error response, if non-standard.        |

### `ArmProviderActionAsync` {#Azure.ResourceManager.ArmProviderActionAsync}

A long-running provider action.

```typespec
op Azure.ResourceManager.ArmProviderActionAsync(apiVersion: string, subscriptionId: Azure.Core.uuid, location: string, resourceGroupName: string, resourceUri: string, provider: "Microsoft.ThisWillBeReplaced", body: Request): Azure.ResourceManager.ArmAcceptedLroResponse<Description, LroHeaders> | Response | Error
```

#### Template Parameters

| Name                | Description                                                                                           |
| ------------------- | ----------------------------------------------------------------------------------------------------- |
| Request             | The request model for the action                                                                      |
| Response            | The response type for the action                                                                      |
| Scope               | The scope of the action (SubscriptionActionScope, TenantActionScope, or ExtensionResourceActionScope) |
| Parameters          | Optional. Additional parameters after the path parameters (e.g. Location)                             |
| LroHeaders          | Optional. Allows overriding the lro headers returned in the Accepted response                         |
| Error               | Optional. The error response, if non-standard.                                                        |
| OptionalRequestBody | Optional. Indicates whether the request body is optional.                                             |

### `ArmProviderActionSync` {#Azure.ResourceManager.ArmProviderActionSync}

A provider action performed over a tenant

```typespec
op Azure.ResourceManager.ArmProviderActionSync(apiVersion: string, subscriptionId: Azure.Core.uuid, location: string, resourceGroupName: string, resourceUri: string, provider: "Microsoft.ThisWillBeReplaced", body: Request): Response | Error
```

#### Template Parameters

| Name                | Description                                                                                           |
| ------------------- | ----------------------------------------------------------------------------------------------------- |
| Request             | The request model for the action                                                                      |
| Response            | The response type for the action                                                                      |
| Scope               | The scope of the action (SubscriptionActionScope, TenantActionScope, or ExtensionResourceActionScope) |
| Parameters          | Optional. Additional parameters after the path parameters (e.g. Location)                             |
| Error               | Optional. The error response, if non-standard.                                                        |
| OptionalRequestBody | Optional. Indicates whether the request body is optional.                                             |

### `ArmResourceActionAsync` {#Azure.ResourceManager.ArmResourceActionAsync}

A long-running resource action.

```typespec
op Azure.ResourceManager.ArmResourceActionAsync(body: Request): Azure.ResourceManager.ArmAcceptedLroResponse<Description, LroHeaders> | Response | Error
```

#### Template Parameters

| Name                | Description                                                               |
| ------------------- | ------------------------------------------------------------------------- |
| Resource            | The resource being acted upon                                             |
| Request             | The request model for the action                                          |
| Response            | The response model for the action                                         |
| BaseParameters      | Optional. Allows overriding the parameters for the operation              |
| LroHeaders          | Optional. Allows overriding the headers returned in the Accepted response |
| Parameters          | Optional. Additional parameters after the path parameters                 |
| Error               | Optional. The error response, if non-standard.                            |
| OptionalRequestBody | Optional. Indicates whether the body parameter is optional.               |
| Provider            | Optional. The provider namespace model for the resource.                  |

### `ArmResourceActionAsyncBase` {#Azure.ResourceManager.ArmResourceActionAsyncBase}

A long-running resource action.

```typespec
op Azure.ResourceManager.ArmResourceActionAsyncBase(body: Request): Response | Error
```

#### Template Parameters

| Name                | Description                                               |
| ------------------- | --------------------------------------------------------- |
| Resource            | The resource being acted upon                             |
| Request             | The request model for the action                          |
| Response            | The response type for the action                          |
| BaseParameters      | The required base parameters for the operation            |
| Parameters          | Optional. Additional parameters after the path parameters |
| Error               | Optional. The error response, if non-standard.            |
| OptionalRequestBody | Optional. Indicates whether the request body is optional. |
| Provider            | Optional. The provider namespace model for the resource.  |

### `ArmResourceActionNoContentAsync` {#Azure.ResourceManager.ArmResourceActionNoContentAsync}

A long-running resource action that returns no content. DEPRECATED: Use 'ArmResourceActionNoResponseContentAsync' instead

```typespec
op Azure.ResourceManager.ArmResourceActionNoContentAsync(body: Request): Azure.ResourceManager.ArmAcceptedLroResponse<Description, LroHeaders> | Azure.ResourceManager.ArmNoContentResponse<"Action completed successfully."> | Error
```

#### Template Parameters

| Name                | Description                                                               |
| ------------------- | ------------------------------------------------------------------------- |
| Resource            | The resource being acted upon                                             |
| Request             | The request model for the action                                          |
| BaseParameters      | Optional. Allows overriding the parameters for the operation              |
| LroHeaders          | Optional. Allows overriding the headers returned in the Accepted response |
| Parameters          | Optional. Additional parameters after the path parameters                 |
| Error               | Optional. The error response, if non-standard.                            |
| OptionalRequestBody | Optional. Indicates whether the body parameter is optional.               |
| Provider            | Optional. The provider namespace model for the resource.                  |

### `ArmResourceActionNoContentSync` {#Azure.ResourceManager.ArmResourceActionNoContentSync}

A synchronous resource action that returns no content.

```typespec
op Azure.ResourceManager.ArmResourceActionNoContentSync(body: Request): Azure.ResourceManager.ArmNoContentResponse<"Action completed successfully."> | Error
```

#### Template Parameters

| Name                | Description                                                  |
| ------------------- | ------------------------------------------------------------ |
| Resource            | The resource being acted upon                                |
| Request             | The request model for the action                             |
| BaseParameters      | Optional. Allows overriding the parameters for the operation |
| Parameters          | Optional. Additional parameters after the path parameters    |
| Error               | Optional. The error response, if non-standard.               |
| OptionalRequestBody | Optional. Indicates whether the request body is optional.    |
| Provider            | Optional. The provider namespace model for the resource.     |

### `ArmResourceActionNoResponseContentAsync` {#Azure.ResourceManager.ArmResourceActionNoResponseContentAsync}

A long-running resource action that returns no content.

```typespec
op Azure.ResourceManager.ArmResourceActionNoResponseContentAsync(body: Request): Azure.ResourceManager.ArmAcceptedLroResponse<Description, LroHeaders> | Error
```

#### Template Parameters

| Name                | Description                                                               |
| ------------------- | ------------------------------------------------------------------------- |
| Resource            | The resource being acted upon                                             |
| Request             | The request model for the action                                          |
| BaseParameters      | Optional. Allows overriding the parameters for the operation              |
| LroHeaders          | Optional. Allows overriding the headers returned in the Accepted response |
| Parameters          | Optional. Additional parameters after the path parameters                 |
| Error               | Optional. The error response, if non-standard.                            |
| OptionalRequestBody | Optional. Indicates whether the body parameter is optional.               |
| Provider            | Optional. The provider namespace model for the resource.                  |

### `ArmResourceActionSync` {#Azure.ResourceManager.ArmResourceActionSync}

A synchronous resource action.

```typespec
op Azure.ResourceManager.ArmResourceActionSync(body: Request): Response | Error
```

#### Template Parameters

| Name                | Description                                                  |
| ------------------- | ------------------------------------------------------------ |
| Resource            | The resource being acted upon                                |
| Request             | The request model for the action                             |
| Response            | The response model for the action                            |
| BaseParameters      | Optional. Allows overriding the parameters for the operation |
| Parameters          | Optional. Additional parameters after the path parameters    |
| Error               | Optional. The error response, if non-standard.               |
| OptionalRequestBody | Optional. Indicates whether the body parameter is optional.  |
| Provider            | Optional. The provider namespace model for the resource.     |

### `ArmResourceCheckExistence` {#Azure.ResourceManager.ArmResourceCheckExistence}

Check a resource's existence via HEAD operation

```typespec
op Azure.ResourceManager.ArmResourceCheckExistence(): Response | Error
```

#### Template Parameters

| Name           | Description                                               |
| -------------- | --------------------------------------------------------- |
| Resource       | the resource being checked                                |
| BaseParameters | Optional. Allows overriding the operation parameters      |
| Parameters     | Optional. Additional parameters after the path parameters |
| Response       | Optional. The success response for the read operation     |
| Error          | Optional. The error response, if non-standard.            |
| Provider       | Optional. The provider namespace model for the resource.  |

### `ArmResourceCreateOrReplaceAsync` {#Azure.ResourceManager.ArmResourceCreateOrReplaceAsync}

A long-running resource CreateOrReplace (PUT)

```typespec
op Azure.ResourceManager.ArmResourceCreateOrReplaceAsync(resource: Resource): Response | Error
```

#### Template Parameters

| Name           | Description                                                             |
| -------------- | ----------------------------------------------------------------------- |
| Resource       | the resource being created or replaced                                  |
| BaseParameters | Optional. Allows overriding the operation parameters                    |
| LroHeaders     | Optional. Allows overriding the lro headers returned on resource create |
| Parameters     | Optional. Additional parameters after the path parameters               |
| Response       | Optional. The success response for the createOrReplace operation        |
| Error          | Optional. The error response, if non-standard.                          |
| Provider       | Optional. The provider namespace model for the resource.                |

### `ArmResourceCreateOrReplaceSync` {#Azure.ResourceManager.ArmResourceCreateOrReplaceSync}

Synchronous PUT operation for Azure Resource Manager resources

```typespec
op Azure.ResourceManager.ArmResourceCreateOrReplaceSync(resource: Resource): Response | Error
```

#### Template Parameters

| Name           | Description                                                      |
| -------------- | ---------------------------------------------------------------- |
| Resource       | the resource being created or replaced                           |
| BaseParameters | Optional. Allows overriding the operation parameters             |
| Parameters     | Optional. Additional parameters after the path parameters        |
| Response       | Optional. The success response for the createOrReplace operation |
| Error          | Optional. The error response, if non-standard.                   |
| Provider       | Optional. The provider namespace model for the resource.         |

### `ArmResourceCreateOrUpdateAsync` {#Azure.ResourceManager.ArmResourceCreateOrUpdateAsync}

A long-running resource CreateOrUpdate (PUT)

```typespec
op Azure.ResourceManager.ArmResourceCreateOrUpdateAsync(resource: Resource): Response | Error
```

#### Template Parameters

| Name           | Description                                                             |
| -------------- | ----------------------------------------------------------------------- |
| Resource       | the resource being created or updated                                   |
| BaseParameters | Optional. Allows overriding the operation parameters                    |
| LroHeaders     | Optional. Allows overriding the lro headers returned on resource create |
| Parameters     | Optional. Additional parameters after the path parameters               |
| Response       | Optional. The success response for the createOrUpdate operation         |
| Error          | Optional. The error response, if non-standard.                          |
| Provider       | Optional. The provider namespace model for the resource.                |

### `ArmResourceCreateOrUpdateSync` {#Azure.ResourceManager.ArmResourceCreateOrUpdateSync}

:::caution
**Deprecated**: Please use ArmResourceCreateOrReplaceSync instead
:::

DEPRECATED: Please use ArmResourceCreateOrReplaceSync instead

```typespec
op Azure.ResourceManager.ArmResourceCreateOrUpdateSync(resource: Resource): Response | Error
```

#### Template Parameters

| Name           | Description                                                     |
| -------------- | --------------------------------------------------------------- |
| Resource       | the resource being created or updated                           |
| BaseParameters | Optional. Allows overriding the operation parameters            |
| Parameters     | Optional. Additional parameters after the path parameters       |
| Response       | Optional. The success response for the createOrUpdate operation |
| Error          | Optional. The error response, if non-standard.                  |
| Provider       | Optional. The provider namespace model for the resource.        |

### `ArmResourceDeleteAsync` {#Azure.ResourceManager.ArmResourceDeleteAsync}

:::caution
**Deprecated**: Use 'ArmResourceDeleteWithoutOkAsync' instead
:::

Delete a resource asynchronously. DEPRECATED: Use ArmResourceDeleteWithoutOkAsync instead

```typespec
op Azure.ResourceManager.ArmResourceDeleteAsync(): Response | Error
```

#### Template Parameters

| Name           | Description                                                      |
| -------------- | ---------------------------------------------------------------- |
| Resource       | The resource being deleted                                       |
| BaseParameters | Optional. Allows overriding the parameters for the operation     |
| LroHeaders     | Optional. Allows overriding the headers in the Accepted response |
| Parameters     | Optional. Additional parameters after the path parameters        |
| Response       | Optional. The success response(s) for the delete operation       |
| Error          | Optional. The error response, if non-standard.                   |
| Provider       | Optional. The provider namespace model for the resource.         |

### `ArmResourceDeleteAsyncBase` {#Azure.ResourceManager.ArmResourceDeleteAsyncBase}

Delete a resource asynchronously

```typespec
op Azure.ResourceManager.ArmResourceDeleteAsyncBase(): Response | Error
```

#### Template Parameters

| Name           | Description                                                  |
| -------------- | ------------------------------------------------------------ |
| Resource       | The resource being deleted                                   |
| Response       | The response type for the operation                          |
| BaseParameters | Optional. Allows overriding the parameters for the operation |
| Parameters     | Optional. Additional parameters after the path parameters    |
| Error          | Optional. The error response, if non-standard.               |
| Provider       | Optional. The provider namespace model for the resource.     |

### `ArmResourceDeleteSync` {#Azure.ResourceManager.ArmResourceDeleteSync}

Delete a resource synchronously

```typespec
op Azure.ResourceManager.ArmResourceDeleteSync(): Response | Error
```

#### Template Parameters

| Name           | Description                                                  |
| -------------- | ------------------------------------------------------------ |
| Resource       | The resource being deleted                                   |
| BaseParameters | Optional. Allows overriding the parameters for the operation |
| Parameters     | Optional. Additional parameters after the path parameters    |
| Response       | Optional. The success response(s) for the delete operation   |
| Error          | Optional. The error response, if non-standard.               |
| Provider       | Optional. The provider namespace model for the resource.     |

### `ArmResourceDeleteWithoutOkAsync` {#Azure.ResourceManager.ArmResourceDeleteWithoutOkAsync}

Delete a resource asynchronously

```typespec
op Azure.ResourceManager.ArmResourceDeleteWithoutOkAsync(): Response | Error
```

#### Template Parameters

| Name           | Description                                                               |
| -------------- | ------------------------------------------------------------------------- |
| Resource       | The resource being deleted                                                |
| BaseParameters | Optional. Allows overriding the parameters for the operation              |
| LroHeaders     | Optional. Allows overriding the headers returned in the Accepted response |
| Parameters     | Optional. Additional parameters after the path parameters                 |
| Response       | Optional. The success response(s) for the delete operation                |
| Error          | Optional. The error response, if non-standard.                            |
| Provider       | Optional. The provider namespace model for the resource.                  |

### `ArmResourceListAtScope` {#Azure.ResourceManager.ArmResourceListAtScope}

A resource list operation, with scope determined by BaseParameters

```typespec
op Azure.ResourceManager.ArmResourceListAtScope(): Response | Error
```

#### Template Parameters

| Name           | Description                                               |
| -------------- | --------------------------------------------------------- |
| Resource       | the resource being listed                                 |
| BaseParameters | Optional. Allows overriding the operation parameters      |
| Parameters     | Optional. Additional parameters after the path parameters |
| Response       | Optional. The success response for the list operation     |
| Error          | Optional. The error response, if non-standard.            |
| Provider       | Optional. The provider namespace model for the resource.  |

### `ArmResourceListByParent` {#Azure.ResourceManager.ArmResourceListByParent}

A resource list operation, at the scope of the resource's parent

```typespec
op Azure.ResourceManager.ArmResourceListByParent(): Response | Error
```

#### Template Parameters

| Name               | Description                                               |
| ------------------ | --------------------------------------------------------- |
| Resource           | the resource being listed                                 |
| BaseParameters     | Optional. Allows overriding the operation parameters      |
| ParentName         | Optional. The name of the parent resource                 |
| ParentFriendlyName | Optional. The friendly name of the parent resource        |
| Parameters         | Optional. Additional parameters after the path parameters |
| Response           | Optional. The success response for the list operation     |
| Error              | Optional. The error response, if non-standard.            |
| Provider           | Optional. The provider namespace model for the resource.  |

### `ArmResourcePatchAsync` {#Azure.ResourceManager.ArmResourcePatchAsync}

A long-running resource update using the items from the resource marked with Lifecycle.Update visibility

```typespec
op Azure.ResourceManager.ArmResourcePatchAsync(properties: Resource): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.ArmAcceptedLroResponse<Description, LroHeaders> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### Template Parameters

| Name           | Description                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------- |
| Resource       | the resource being patched                                                                                  |
| Properties     | A required compatibility parameter that is currently unused; the resource model supplies the PATCH payload. |
| BaseParameters | Optional. Allows overriding the operation parameters                                                        |
| LroHeaders     | Optional. Allows overriding the lro headers returned in the Accepted response                               |
| Parameters     | Optional. Additional parameters after the path parameters                                                   |
| Provider       | Optional. The provider namespace model for the resource.                                                    |

### `ArmResourcePatchSync` {#Azure.ResourceManager.ArmResourcePatchSync}

A resource update using the items from the resource marked with Lifecycle.Update visibility

```typespec
op Azure.ResourceManager.ArmResourcePatchSync(properties: Resource): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### Template Parameters

| Name           | Description                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------- |
| Resource       | the resource being patched                                                                                  |
| Properties     | A required compatibility parameter that is currently unused; the resource model supplies the PATCH payload. |
| BaseParameters | Optional. Allows overriding the operation parameters                                                        |
| Parameters     | Optional. Additional parameters after the path parameters                                                   |
| Provider       | Optional. The provider namespace model for the resource.                                                    |

### `ArmResourceRead` {#Azure.ResourceManager.ArmResourceRead}

A resource GET operation

```typespec
op Azure.ResourceManager.ArmResourceRead(): Response | Error
```

#### Template Parameters

| Name           | Description                                               |
| -------------- | --------------------------------------------------------- |
| Resource       | the resource being read                                   |
| BaseParameters | Optional. Allows overriding the operation parameters      |
| Parameters     | Optional. Additional parameters after the path parameters |
| Response       | Optional. The success response for the read operation     |
| Error          | Optional. The error response, if non-standard.            |
| Provider       | Optional. The provider namespace model for the resource.  |

### `ArmTagsPatchAsync` {#Azure.ResourceManager.ArmTagsPatchAsync}

A long-running resource update that only allows updating resource tags (the minimum)

```typespec
op Azure.ResourceManager.ArmTagsPatchAsync(properties: Azure.ResourceManager.Foundations.TagsUpdateModel<Resource>): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.ArmAcceptedLroResponse<Description, LroHeaders> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### Template Parameters

| Name           | Description                                                                                           |
| -------------- | ----------------------------------------------------------------------------------------------------- |
| Resource       | the resource being patched                                                                            |
| Properties     | Optional. A compatibility parameter that is currently unused; the PATCH payload always contains tags. |
| BaseParameters | Optional. Allows overriding the operation parameters                                                  |
| LroHeaders     | Optional. Allows overriding the lro headers that appear in the Accepted response                      |
| Parameters     | Optional. Additional parameters after the path parameters                                             |
| Provider       | Optional. The provider namespace model for the resource.                                              |

### `ArmTagsPatchSync` {#Azure.ResourceManager.ArmTagsPatchSync}

A resource update that only allows updating resource tags (the minimum)

```typespec
op Azure.ResourceManager.ArmTagsPatchSync(properties: Azure.ResourceManager.Foundations.TagsUpdateModel<Resource>): Azure.ResourceManager.ArmResponse<ResponseBody> | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### Template Parameters

| Name           | Description                                               |
| -------------- | --------------------------------------------------------- |
| Resource       | the resource being patched                                |
| BaseParameters | Optional. Allows overriding the operation parameters      |
| Parameters     | Optional. Additional parameters after the path parameters |
| Provider       | Optional. The provider namespace model for the resource.  |

### `checkGlobalNameAvailability` {#Azure.ResourceManager.checkGlobalNameAvailability}

Adds check global name availability operation, normally used if
a resource name must be globally unique (for example, if the resource
exposes an endpoint that uses the resource name in the url)

```typespec
op Azure.ResourceManager.checkGlobalNameAvailability(apiVersion: string, subscriptionId: Azure.Core.uuid, provider: "Microsoft.ThisWillBeReplaced", body: Request): Response | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### Template Parameters

| Name             | Description                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------------- |
| Request          | the availability request, defaults to the standard request, containing name and resource type |
| Response         | the availability response, default to the standard response                                   |
| AdditionalParams | A model specifying additional non-path parameters to the availability request                 |

### `checkLocalNameAvailability` {#Azure.ResourceManager.checkLocalNameAvailability}

Adds check location-specific name availability operation, normally used if
a resource name must be globally unique (for example, if the resource
exposes an endpoint that uses the resource name in the url)

```typespec
op Azure.ResourceManager.checkLocalNameAvailability(apiVersion: string, subscriptionId: Azure.Core.uuid, provider: "Microsoft.ThisWillBeReplaced", location: Azure.Core.azureLocation, body: Request): Response | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### Template Parameters

| Name             | Description                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------------- |
| Request          | the availability request, defaults to the standard request, containing name and resource type |
| Response         | the availability response, default to the standard response                                   |
| AdditionalParams | A model specifying additional non-path parameters to the availability request                 |

### `GetResourceOperationStatus` {#Azure.ResourceManager.GetResourceOperationStatus}

A resource GET operation template for an Azure Resource Manager Operation Status endpoint.
The path is determined by the `Scope` parameter. Use one of the four standard scope models:

- `TenantActionScope` (default): `GET /providers/{providerNamespace}/operationStatuses/{operationId}`
- `SubscriptionActionScope`: `GET /subscriptions/{subscriptionId}/providers/{providerNamespace}/operationStatuses/{operationId}`
- `TenantLocationActionScope`: `GET /providers/{providerNamespace}/locations/{location}/operationStatuses/{operationId}`
- `SubscriptionLocationActionScope`: `GET /subscriptions/{subscriptionId}/providers/{providerNamespace}/locations/{location}/operationStatuses/{operationId}`

```typespec
op Azure.ResourceManager.GetResourceOperationStatus(apiVersion: string, subscriptionId: Azure.Core.uuid, location: string, resourceGroupName: string, resourceUri: string, provider: "Microsoft.ThisWillBeReplaced", operationId: string): Azure.ResourceManager.ArmResponse<ResponseBody> | Error
```

#### Template Parameters

| Name       | Description                                                                 |
| ---------- | --------------------------------------------------------------------------- |
| Response   | The type of the response body. Defaults to ArmOperationStatus.              |
| Scope      | The scope of the operation. Defaults to TenantActionScope.                  |
| Parameters | Optional. Additional non-path parameters (e.g. query or header parameters). |
| Error      | Optional. The error response, if non-standard.                              |

## Azure.ResourceManager.CommonTypes

### `NspConfigurationOperations` {#Azure.ResourceManager.CommonTypes.NspConfigurationOperations}

Operations over network security perimeter resources.

```typespec
interface Azure.ResourceManager.CommonTypes.NspConfigurationOperations<NspConfigurationResourceModel, NspConfigurationKeyName, ResourceName, ResourceParameter>
```

#### Template Parameters

| Name                          | Description                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NspConfigurationResourceModel | The type of the network security perimeter configuration resource. You must declare a network security perimeter configuration resource type in your provider namespace.                                                                                                                                                                                                                                                                                  |
| NspConfigurationKeyName       | Optional. The NSP configuration resource name parameter. By default, this is `networkSecurityPerimeterConfigurationName`.                                                                                                                                                                                                                                                                                                                                 |
| ResourceName                  | Optional. The name of the network security perimeter configuration resource in this context, by default, the parent and NSP configuration resource model names are concatenated.                                                                                                                                                                                                                                                                          |
| ResourceParameter             | Optional. The name parameter model for the network security perimeter configuration resource. By default, this is `NspConfigurationNameParameter`, which has a required path parameter for the network security perimeter configuration resource name. You can use this template parameter to specify a different parameter type if needed, but it must include at least a path parameter for the network security perimeter configuration resource name. |

#### `NspConfigurationOperations.ListByParent` {#Azure.ResourceManager.CommonTypes.NspConfigurationOperations<NspConfigurationResourceModel, NspConfigurationKeyName, ResourceName, ResourceParameter>.ListByParent}

List the network security perimeter configurations to a resource

```typespec
op Azure.ResourceManager.CommonTypes.NspConfigurationOperations<NspConfigurationResourceModel, NspConfigurationKeyName, ResourceName, ResourceParameter>.ListByParent(provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------- |
| ParentResource       | the parent resource of the NspConfiguration                                                    |
| Resource             | Optional. The NspConfiguration resource being listed                                           |
| BaseParameters       | Optional. Allows overriding the operation parameters                                           |
| Parameters           | Optional. Additional parameters after the path parameters                                      |
| Response             | Optional. The success response for the list operation                                          |
| Error                | Optional. The error response, if non-standard.                                                 |
| OverrideResourceName | Optional. The name of the network security perimeter configuration resource being operated on. |

#### `NspConfigurationOperations.ListSinglePageByParent` {#Azure.ResourceManager.CommonTypes.NspConfigurationOperations<NspConfigurationResourceModel, NspConfigurationKeyName, ResourceName, ResourceParameter>.ListSinglePageByParent}

List the network security perimeter configuration for a resource without pagination - this should only be used for legacy operations

```typespec
op Azure.ResourceManager.CommonTypes.NspConfigurationOperations<NspConfigurationResourceModel, NspConfigurationKeyName, ResourceName, ResourceParameter>.ListSinglePageByParent(provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------- |
| ParentResource       | the parent resource of the NspConfiguration                                                    |
| Resource             | Optional. The NspConfiguration resource being listed                                           |
| BaseParameters       | Optional. Allows overriding the operation parameters                                           |
| Parameters           | Optional. Additional parameters after the path parameters                                      |
| Response             | Optional. The success response for the list operation                                          |
| Error                | Optional. The error response, if non-standard.                                                 |
| OverrideResourceName | Optional. The name of the network security perimeter configuration resource being operated on. |

#### `NspConfigurationOperations.Read` {#Azure.ResourceManager.CommonTypes.NspConfigurationOperations<NspConfigurationResourceModel, NspConfigurationKeyName, ResourceName, ResourceParameter>.Read}

GET a network security perimeter configuration for a particular resource

```typespec
op Azure.ResourceManager.CommonTypes.NspConfigurationOperations<NspConfigurationResourceModel, NspConfigurationKeyName, ResourceName, ResourceParameter>.Read(provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------------------- |
| ParentResource       | the parent resource of the NspConfiguration                                                                    |
| Resource             | the NspConfiguration resource being read                                                                       |
| BaseParameters       | Optional. Allows overriding the operation parameters                                                           |
| KeyName              | Optional. The NSP configuration resource name parameter. Defaults to the interface's `NspConfigurationKeyName` |
| Parameters           | Optional. Additional parameters after the path parameters                                                      |
| Response             | Optional. The success response for the read operation                                                          |
| Error                | Optional. The error response, if non-standard.                                                                 |
| OverrideResourceName | Optional. The name of the network security perimeter configuration resource being operated on.                 |

#### `NspConfigurationOperations.Action` {#Azure.ResourceManager.CommonTypes.NspConfigurationOperations<NspConfigurationResourceModel, NspConfigurationKeyName, ResourceName, ResourceParameter>.Action}

Perform an action on a network security perimeter configuration for a particular resource

```typespec
op Azure.ResourceManager.CommonTypes.NspConfigurationOperations<NspConfigurationResourceModel, NspConfigurationKeyName, ResourceName, ResourceParameter>.Action(provider: "Microsoft.ThisWillBeReplaced", body: Request): Response | Error
```

##### Template Parameters

| Name                 | Description                                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------------------- |
| ParentResource       | the parent resource of the NspConfiguration                                                                    |
| Request              | The request body type                                                                                          |
| Response             | The success response for the action                                                                            |
| Resource             | the NspConfiguration resource being acted upon                                                                 |
| BaseParameters       | Optional. Allows overriding the operation parameters                                                           |
| KeyName              | Optional. The NSP configuration resource name parameter. Defaults to the interface's `NspConfigurationKeyName` |
| Parameters           | Optional. Additional parameters after the path parameters                                                      |
| Error                | Optional. The error response, if non-standard.                                                                 |
| OverrideResourceName | Optional. The name of the network security perimeter configuration resource being operated on.                 |
| OptionalRequestBody  | Optional. Indicates if the request body is optional.                                                           |

#### `NspConfigurationOperations.ActionAsync` {#Azure.ResourceManager.CommonTypes.NspConfigurationOperations<NspConfigurationResourceModel, NspConfigurationKeyName, ResourceName, ResourceParameter>.ActionAsync}

Perform an action on a network security perimeter configuration for a particular resource

```typespec
op Azure.ResourceManager.CommonTypes.NspConfigurationOperations<NspConfigurationResourceModel, NspConfigurationKeyName, ResourceName, ResourceParameter>.ActionAsync(provider: "Microsoft.ThisWillBeReplaced", body: Request): Azure.ResourceManager.ArmAcceptedLroResponse<Description, LroHeaders> | Response | Error
```

##### Template Parameters

| Name                 | Description                                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------------------- |
| ParentResource       | the parent resource of the NspConfiguration                                                                    |
| Request              | The request body type                                                                                          |
| Response             | The success response for the action                                                                            |
| Resource             | the NspConfiguration resource being acted upon                                                                 |
| BaseParameters       | Optional. Allows overriding the operation parameters                                                           |
| KeyName              | Optional. The NSP configuration resource name parameter. Defaults to the interface's `NspConfigurationKeyName` |
| Parameters           | Optional. Additional parameters after the path parameters                                                      |
| LroHeaders           | Optional. The LRO headers for the accepted response                                                            |
| Error                | Optional. The error response, if non-standard.                                                                 |
| OverrideResourceName | Optional. The name of the network security perimeter configuration resource being operated on.                 |
| OptionalRequestBody  | Optional. Indicates if the request body is optional.                                                           |

#### Examples

```typespec
@armProviderNamespace
@TypeSpec.Versioning.versioned(Versions)
namespace Microsoft.Contoso;

enum Versions {
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v6)
  v1: "2024-01-01",
}

model NspConfiguration is Azure.ResourceManager.NspConfiguration;
alias EmployeeNspConfigurationOps = NspConfigurations<NspConfiguration>;
@armResourceOperations
interface Employees {
  @doc("get a network security perimeter configuration for resource employee")
  getNspConfiguration is EmployeeNspConfigurationOps.Read<Employee>;
}
```

## Azure.ResourceManager.Extension

### `ActionAsync` {#Azure.ResourceManager.Extension.ActionAsync}

A long-running resource action.

```typespec
op Azure.ResourceManager.Extension.ActionAsync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", body: Request): Azure.ResourceManager.ArmAcceptedLroResponse<Description, LroHeaders> | Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | The target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | The resource being acted upon                                                                                                  |
| Request              | The request model for the action                                                                                               |
| Response             | The response model for the action                                                                                              |
| LroHeaders           | Optional. Allows overriding the headers returned in the Accepted response                                                      |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OptionalRequestBody  | Optional. Indicates whether the body parameter is optional.                                                                    |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                             |

### `ActionAsyncBase` {#Azure.ResourceManager.Extension.ActionAsyncBase}

A long-running resource action.

```typespec
op Azure.ResourceManager.Extension.ActionAsyncBase(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", body: Request): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | The target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | The resource being acted upon                                                                                                  |
| Request              | The request model for the action                                                                                               |
| Response             | The response type for the action                                                                                               |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional.                                                                      |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                             |

### `ActionNoContentSync` {#Azure.ResourceManager.Extension.ActionNoContentSync}

A synchronous resource action that returns no content.

```typespec
op Azure.ResourceManager.Extension.ActionNoContentSync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", body: Request): Azure.ResourceManager.ArmNoContentResponse<"Action completed successfully."> | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | The target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | The resource being acted upon                                                                                                  |
| Request              | The request model for the action                                                                                               |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional.                                                                      |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                             |

### `ActionNoResponseContentAsync` {#Azure.ResourceManager.Extension.ActionNoResponseContentAsync}

A long-running resource action that returns no content.

```typespec
op Azure.ResourceManager.Extension.ActionNoResponseContentAsync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", body: Request): Azure.ResourceManager.ArmAcceptedLroResponse<Description, LroHeaders> | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | The target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | The resource being acted upon                                                                                                  |
| Request              | The request model for the action                                                                                               |
| LroHeaders           | Optional. Allows overriding the headers returned in the Accepted response                                                      |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OptionalRequestBody  | Optional. Indicates whether the body parameter is optional.                                                                    |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                             |

### `ActionSync` {#Azure.ResourceManager.Extension.ActionSync}

A synchronous resource action.

```typespec
op Azure.ResourceManager.Extension.ActionSync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", body: Request): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | The target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | The resource being acted upon                                                                                                  |
| Request              | The request model for the action                                                                                               |
| Response             | The response model for the action                                                                                              |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OptionalRequestBody  | Optional. Indicates whether the body parameter is optional.                                                                    |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                             |

### `CheckExistence` {#Azure.ResourceManager.Extension.CheckExistence}

Check a resource's existence via HEAD operation

```typespec
op Azure.ResourceManager.Extension.CheckExistence(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace"): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | The target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | the extension resource being checked                                                                                           |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response for the read operation                                                                          |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                             |

### `CreateOrReplaceAsync` {#Azure.ResourceManager.Extension.CreateOrReplaceAsync}

A long-running resource CreateOrReplace (PUT)

```typespec
op Azure.ResourceManager.Extension.CreateOrReplaceAsync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", resource: ExtensionResource): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | the target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | the resource being created or replaced                                                                                         |
| LroHeaders           | Optional. Allows overriding the lro headers returned on resource create                                                        |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response for the createOrReplace operation                                                               |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients                                              |

### `CreateOrReplaceSync` {#Azure.ResourceManager.Extension.CreateOrReplaceSync}

Synchronous PUT operation for Azure Resource Manager resources

```typespec
op Azure.ResourceManager.Extension.CreateOrReplaceSync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", resource: ExtensionResource): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | the target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | the resource being created or replaced                                                                                         |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response for the createOrReplace operation                                                               |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                             |

### `CreateOrUpdateAsync` {#Azure.ResourceManager.Extension.CreateOrUpdateAsync}

A long-running resource CreateOrUpdate (PUT)

```typespec
op Azure.ResourceManager.Extension.CreateOrUpdateAsync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", resource: ExtensionResource): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | the target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | the resource being created or updated                                                                                          |
| LroHeaders           | Optional. Allows overriding the lro headers returned on resource create                                                        |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response for the createOrUpdate operation                                                                |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients                                              |

### `CustomPatchAsync` {#Azure.ResourceManager.Extension.CustomPatchAsync}

A long-running resource update using a custom PATCH payload (Asynchronous)

```typespec
op Azure.ResourceManager.Extension.CustomPatchAsync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", properties: PatchModel): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | the target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | the resource being patched                                                                                                     |
| PatchModel           | The input model for the PATCH request                                                                                          |
| LroHeaders           | Optional. Allows overriding the lro headers returned in the Accepted response                                                  |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response for the patch operation                                                                         |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients                                              |

### `CustomPatchSync` {#Azure.ResourceManager.Extension.CustomPatchSync}

A resource update using a custom PATCH payload (synchronous)

```typespec
op Azure.ResourceManager.Extension.CustomPatchSync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", properties: PatchModel): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | the target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | the resource being patched                                                                                                     |
| PatchModel           | The input model for the PATCH request                                                                                          |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response for the patch operation                                                                         |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                             |

### `DeleteAsync` {#Azure.ResourceManager.Extension.DeleteAsync}

:::caution
**Deprecated**: Use 'DeleteWithoutOkAsync' instead
:::

Delete a resource asynchronously.

```typespec
op Azure.ResourceManager.Extension.DeleteAsync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace"): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | The target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | The resource being deleted                                                                                                     |
| LroHeaders           | Optional. Allows overriding the headers in the Accepted response                                                               |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response(s) for the delete operation                                                                     |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                             |

### `DeleteAsyncBase` {#Azure.ResourceManager.Extension.DeleteAsyncBase}

Delete a resource asynchronously

```typespec
op Azure.ResourceManager.Extension.DeleteAsyncBase(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace"): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | The target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | The resource being deleted                                                                                                     |
| Response             | The response type for the operation                                                                                            |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                             |

### `DeleteSync` {#Azure.ResourceManager.Extension.DeleteSync}

Delete a resource synchronously

```typespec
op Azure.ResourceManager.Extension.DeleteSync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace"): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | The target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | The resource being deleted                                                                                                     |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response(s) for the delete operation                                                                     |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                             |

### `DeleteWithoutOkAsync` {#Azure.ResourceManager.Extension.DeleteWithoutOkAsync}

Delete a resource asynchronously

```typespec
op Azure.ResourceManager.Extension.DeleteWithoutOkAsync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace"): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | The target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | The resource being deleted                                                                                                     |
| LroHeaders           | Optional. Allows overriding the headers returned in the Accepted response                                                      |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response(s) for the delete operation                                                                     |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                             |

### `ListByTarget` {#Azure.ResourceManager.Extension.ListByTarget}

List an extension resource at the given target scope

```typespec
op Azure.ResourceManager.Extension.ListByTarget(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace"): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                      |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| TargetResource       | The target to list at, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | the resource being listed                                                                                                        |
| Parameters           | Optional. Additional parameters after the path parameters                                                                        |
| Response             | Optional. The success response for the list operation                                                                            |
| Error                | Optional. The error response, if non-standard.                                                                                   |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                               |

### `Read` {#Azure.ResourceManager.Extension.Read}

A resource GET operation

```typespec
op Azure.ResourceManager.Extension.Read(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace"): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | The target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | the resource being read                                                                                                        |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response for the read operation                                                                          |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OverrideResourceName | Optional. Allows overriding the resource name for this scope in generated clients.                                             |

## Azure.ResourceManager.Foundations

### `ArmCreateOperation` {#Azure.ResourceManager.Foundations.ArmCreateOperation}

The base template for Azure Resource Manager PUT Operations.

```typespec
op Azure.ResourceManager.Foundations.ArmCreateOperation(resource: BodyParameter): Response | ErrorResponse
```

#### Template Parameters

| Name           | Description                                     |
| -------------- | ----------------------------------------------- |
| HttpParameters | The parameter object for the operation.         |
| BodyParameter  | The body parameter                              |
| Response       | The response or union of responses for success. |
| ErrorResponse  | The error response.                             |

### `ArmReadOperation` {#Azure.ResourceManager.Foundations.ArmReadOperation}

The base template for Azure Resource Manager GET and HEAD Operations.

```typespec
op Azure.ResourceManager.Foundations.ArmReadOperation(): Response | ErrorResponse
```

#### Template Parameters

| Name          | Description                                     |
| ------------- | ----------------------------------------------- |
| Parameters    | The parameter object for the operation.         |
| Response      | The response or union of responses for success. |
| ErrorResponse | The error response.                             |

### `ArmUpdateOperation` {#Azure.ResourceManager.Foundations.ArmUpdateOperation}

The base template for Azure Resource Manager PATCH Operations.

```typespec
op Azure.ResourceManager.Foundations.ArmUpdateOperation(properties: BodyParameter): Response | ErrorResponse
```

#### Template Parameters

| Name           | Description                                     |
| -------------- | ----------------------------------------------- |
| HttpParameters | The parameter object for the operation.         |
| BodyParameter  | The body parameter                              |
| Response       | The response or union of responses for success. |
| ErrorResponse  | The error response.                             |

### `checkNameAvailability` {#Azure.ResourceManager.Foundations.checkNameAvailability}

Adds check name availability operation, normally used if
a resource name must be globally unique (for example, if the resource
exposes an endpoint that uses the resource name in the url)

```typespec
op Azure.ResourceManager.Foundations.checkNameAvailability(apiVersion: string, body: Request): Response | Azure.ResourceManager.CommonTypes.ErrorResponse
```

#### Template Parameters

| Name             | Description                                                              |
| ---------------- | ------------------------------------------------------------------------ |
| ScopeParameters  | A parameter model with properties representing the scope of the resource |
| Request          | The operation request body                                               |
| Response         | The operation response                                                   |
| AdditionalParams | A parameter model with properties representing non-path parameters       |

## Azure.ResourceManager.Legacy

### `ExtensionOperations` {#Azure.ResourceManager.Legacy.ExtensionOperations}

An operation template used to build extension resource operations using non-standard paths.

```typespec
interface Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>
```

#### Template Parameters

| Name                        | Description                                                       |
| --------------------------- | ----------------------------------------------------------------- |
| TargetParameters            | The path parameters for the target resource                       |
| ExtensionParentParameters   | Parent parameters of the extension resource                       |
| ExtensionInstanceParameters | The instance parameters of the extension resource                 |
| ResourceName                | Optional. The name of the resource type at this scope in clients. |

#### `ExtensionOperations.CreateOrUpdateAsync` {#Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.CreateOrUpdateAsync}

A long-running resource CreateOrUpdate (PUT)

```typespec
op Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.CreateOrUpdateAsync(resource: Request): Response | ErrorType
```

##### Template Parameters

| Name                 | Description                                                             |
| -------------------- | ----------------------------------------------------------------------- |
| Resource             | the resource being created or updated                                   |
| LroHeaders           | Optional. Allows overriding the lro headers returned on resource create |
| Parameters           | Optional. Additional parameters after the path parameters               |
| Response             | Optional. The success response(s) for the PUT operation                 |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional                |
| ErrorType            | Optional. The error response, if non-standard.                          |
| OperationOptions     | Optional. The route options for the operation.                          |
| Request              | Optional. The request body for the createOrUpdate operation.            |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients.       |

#### `ExtensionOperations.CreateOrUpdateSync` {#Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.CreateOrUpdateSync}

A synchronous resource CreateOrUpdate (PUT)

```typespec
op Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.CreateOrUpdateSync(resource: Request): Response | ErrorType
```

##### Template Parameters

| Name                 | Description                                                       |
| -------------------- | ----------------------------------------------------------------- |
| Resource             | the resource being created or updated                             |
| Parameters           | Optional. Additional parameters after the path parameters         |
| Response             | Optional. The success response(s) for the PUT operation           |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional          |
| ErrorType            | Optional. The error response, if non-standard.                    |
| OperationOptions     | Optional. The route options for the operation.                    |
| Request              | Optional. The request body for the createOrUpdate operation.      |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients. |

#### `ExtensionOperations.CustomPatchAsync` {#Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.CustomPatchAsync}

A long-running resource Update (PATCH)

```typespec
op Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.CustomPatchAsync(properties: PatchModel): Response | ErrorType
```

##### Template Parameters

| Name                 | Description                                                             |
| -------------------- | ----------------------------------------------------------------------- |
| Resource             | the resource being updated                                              |
| PatchModel           | the PATCH request model                                                 |
| LroHeaders           | Optional. Allows overriding the lro headers returned on resource create |
| Parameters           | Optional. Additional parameters after the path parameters               |
| Response             | Optional. The success response(s) for the PATCH operation               |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional                |
| ErrorType            | Optional. The error response, if non-standard.                          |
| OperationOptions     | Optional. The route options for the operation.                          |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients.       |

#### `ExtensionOperations.CustomPatchSync` {#Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.CustomPatchSync}

A synchronous resource Update (PATCH)

```typespec
op Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.CustomPatchSync(properties: PatchModel): Response | ErrorType
```

##### Template Parameters

| Name                 | Description                                                       |
| -------------------- | ----------------------------------------------------------------- |
| Resource             | the resource being updated                                        |
| PatchModel           | the PATCH request model                                           |
| Parameters           | Optional. Additional parameters after the path parameters         |
| Response             | Optional. The success response(s) for the PATCH operation         |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional          |
| ErrorType            | Optional. The error response, if non-standard.                    |
| OperationOptions     | Optional. The route options for the operation.                    |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients. |

#### `ExtensionOperations.DeleteWithoutOkAsync` {#Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.DeleteWithoutOkAsync}

Delete a resource asynchronously

```typespec
op Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.DeleteWithoutOkAsync(): Response | ErrorType
```

##### Template Parameters

| Name                 | Description                                                       |
| -------------------- | ----------------------------------------------------------------- |
| Resource             | The resource being deleted                                        |
| LroHeaders           | The lro headers for the operation                                 |
| Parameters           | Optional. Additional parameters after the path parameters         |
| Response             | Optional. The success response(s) for the delete operation        |
| ErrorType            | Optional. The error response, if non-standard.                    |
| OperationOptions     | Optional. The route options for the operation.                    |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients. |

#### `ExtensionOperations.DeleteSync` {#Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.DeleteSync}

Delete a resource synchronously

```typespec
op Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.DeleteSync(): Response | ErrorType
```

##### Template Parameters

| Name                 | Description                                                       |
| -------------------- | ----------------------------------------------------------------- |
| Resource             | The resource being deleted                                        |
| Parameters           | Optional. Additional parameters after the path parameters         |
| Response             | Optional. The success response(s) for the delete operation        |
| ErrorType            | Optional. The error response, if non-standard.                    |
| OperationOptions     | Optional. The route options for the operation.                    |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients. |

#### `ExtensionOperations.Read` {#Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.Read}

Get a resource

```typespec
op Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.Read(): Response | ErrorType
```

##### Template Parameters

| Name                 | Description                                                       |
| -------------------- | ----------------------------------------------------------------- |
| Resource             | The resource being read                                           |
| Parameters           | Optional. Additional parameters after the path parameters         |
| Response             | Optional. The success response for a get operation.               |
| ErrorType            | Optional. The error response, if non-standard.                    |
| OperationOptions     | Optional. The route options for the operation.                    |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients. |

#### `ExtensionOperations.CheckExistence` {#Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.CheckExistence}

Check a resource's existence via HEAD operation

```typespec
op Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.CheckExistence(): Response | ErrorType
```

##### Template Parameters

| Name                 | Description                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| Resource             | The resource being checked                                                                       |
| Parameters           | Optional. Additional parameters after the path parameters                                        |
| Response             | Optional. The success response for a head operation (by default NoContent or NotFound response). |
| ErrorType            | Optional. The error response, if non-standard.                                                   |
| OperationOptions     | Optional. The route options for the operation.                                                   |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients.                                |

#### `ExtensionOperations.List` {#Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.List}

List a resource

```typespec
op Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.List(): Response | ErrorType
```

##### Template Parameters

| Name                 | Description                                                       |
| -------------------- | ----------------------------------------------------------------- |
| Resource             | The resource being listed                                         |
| Parameters           | Optional. Additional parameters after the path parameters         |
| Response             | Optional. The response returned by the list                       |
| ErrorType            | Optional. The error response, if non-standard.                    |
| OperationOptions     | Optional. The route options for the operation.                    |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients. |

#### `ExtensionOperations.ListSinglePage` {#Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.ListSinglePage}

List a resource, without pagination

```typespec
op Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.ListSinglePage(): Response | ErrorType
```

##### Template Parameters

| Name                 | Description                                                       |
| -------------------- | ----------------------------------------------------------------- |
| Resource             | The resource being listed                                         |
| Parameters           | Optional. Additional parameters after the path parameters         |
| Response             | Optional. The response returned by the list                       |
| ErrorType            | Optional. The error response, if non-standard.                    |
| OperationOptions     | Optional. The route options for the operation.                    |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients. |

#### `ExtensionOperations.ActionSync` {#Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.ActionSync}

A synchronous resource action.

```typespec
op Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.ActionSync(body: Request): Response | ErrorType
```

##### Template Parameters

| Name                 | Description                                                       |
| -------------------- | ----------------------------------------------------------------- |
| Resource             | The resource being acted upon                                     |
| Request              | The request model for the action                                  |
| Response             | The response model for the action                                 |
| Parameters           | Optional. Additional parameters after the path parameters         |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional          |
| ErrorType            | Optional. The error response, if non-standard.                    |
| OperationOptions     | Optional. The route options for the operation.                    |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients. |

#### `ExtensionOperations.ActionAsync` {#Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.ActionAsync}

A long-running resource action.

```typespec
op Azure.ResourceManager.Legacy.ExtensionOperations<TargetParameters, ExtensionParentParameters, ExtensionInstanceParameters, ResourceName>.ActionAsync(body: Request): Response | ErrorType
```

##### Template Parameters

| Name                 | Description                                                               |
| -------------------- | ------------------------------------------------------------------------- |
| Resource             | The resource being acted upon                                             |
| Request              | The request model for the action                                          |
| Result               | The result model for the action                                           |
| LroHeaders           | Optional. Allows overriding the headers returned in the Accepted response |
| Parameters           | Optional. Additional parameters after the path parameters                 |
| Response             | The full response union of the action                                     |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional                  |
| ErrorType            | Optional. The error response, if non-standard.                            |
| OperationOptions     | Optional. The route options for the operation.                            |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients.         |

### `LegacyOperations` {#Azure.ResourceManager.Legacy.LegacyOperations}

An operation template used to build resource operations in which the same resource type
is accessible at multiple, fixed resource paths.

```typespec
interface Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>
```

#### Template Parameters

| Name                  | Description                                                                      |
| --------------------- | -------------------------------------------------------------------------------- |
| ParentParameters      | The path parameters for the resource parent                                      |
| ResourceTypeParameter | The path parameter for the resource name                                         |
| ErrorType             | Optional. The type of error models used in operations created from this template |
| ResourceName          | Optional. The name of the resource type described in this template               |

#### `LegacyOperations.CreateOrUpdateAsync` {#Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.CreateOrUpdateAsync}

A long-running resource CreateOrUpdate (PUT)

```typespec
op Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.CreateOrUpdateAsync(resource: Request): Response | OverrideErrorType
```

#### `LegacyOperations.CreateOrUpdateSync` {#Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.CreateOrUpdateSync}

A synchronous resource CreateOrUpdate (PUT)

```typespec
op Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.CreateOrUpdateSync(resource: Request): Response | OverrideErrorType
```

#### `LegacyOperations.CustomPatchAsync` {#Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.CustomPatchAsync}

A long-running resource Update (PATCH)

```typespec
op Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.CustomPatchAsync(properties: PatchModel): Response | OverrideErrorType
```

#### `LegacyOperations.CustomPatchSync` {#Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.CustomPatchSync}

A synchronous resource Update (PATCH)

```typespec
op Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.CustomPatchSync(properties: PatchModel): Response | OverrideErrorType
```

#### `LegacyOperations.DeleteWithoutOkAsync` {#Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.DeleteWithoutOkAsync}

Delete a resource asynchronously

```typespec
op Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.DeleteWithoutOkAsync(): Response | OverrideErrorType
```

#### `LegacyOperations.DeleteSync` {#Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.DeleteSync}

Delete a resource synchronously

```typespec
op Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.DeleteSync(): Response | OverrideErrorType
```

#### `LegacyOperations.Read` {#Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.Read}

Get a resource

```typespec
op Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.Read(): Response | OverrideErrorType
```

#### `LegacyOperations.CheckExistence` {#Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.CheckExistence}

Check a resource's existence via HEAD operation

```typespec
op Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.CheckExistence(): Response | OverrideErrorType
```

#### `LegacyOperations.List` {#Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.List}

List a resource

```typespec
op Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.List(): Response | OverrideErrorType
```

#### `LegacyOperations.ListSinglePage` {#Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.ListSinglePage}

List a single page of the resource

```typespec
op Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.ListSinglePage(): Response | OverrideErrorType
```

#### `LegacyOperations.ActionSync` {#Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.ActionSync}

A synchronous resource action.

```typespec
op Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.ActionSync(body: Request): Response | OverrideErrorType
```

#### `LegacyOperations.ActionAsync` {#Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.ActionAsync}

A long-running resource action.

```typespec
op Azure.ResourceManager.Legacy.LegacyOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceName>.ActionAsync(body: Request): Response | OverrideErrorType
```

### `Operations` {#Azure.ResourceManager.Legacy.Operations}

This is the interface that implements the standard Azure Resource Manager operation that returns
all supported RP operations. You should have exactly one declaration for each
Azure Resource Manager service. It implements
GET "/providers/{provider-namespace}/operations"

```typespec
interface Azure.ResourceManager.Legacy.Operations<Response, Error, Parameters, Tag>
```

#### Template Parameters

| Name       | Description                                           |
| ---------- | ----------------------------------------------------- |
| Response   | The response returned by the operation list.          |
| Error      | the error response returned by the operation list.    |
| Parameters | Additional request parameters for the list operation. |
| Tag        | Optional. The openapi tag for the operation.          |

#### `Operations.list` {#Azure.ResourceManager.Legacy.Operations<Response, Error, Parameters, Tag>.list}

List the operations supported by the provider.

```typespec
op Azure.ResourceManager.Legacy.Operations<Response, Error, Parameters, Tag>.list(apiVersion: string, provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

### `RoutedOperations` {#Azure.ResourceManager.Legacy.RoutedOperations}

An operation template used to build resource operations in which the same resource type
is accessible at multiple, fixed resource paths. Can be used with static routes.

```typespec
interface Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>
```

#### Template Parameters

| Name                  | Description                                                                      |
| --------------------- | -------------------------------------------------------------------------------- |
| ParentParameters      | The path parameters for the resource parent                                      |
| ResourceTypeParameter | The path parameter for the resource name                                         |
| ErrorType             | Optional. The type of error models used in operations created from this template |
| ResourceRoute         | Optional. The resource route to use for operations in the interface.             |
| RoutedResourceName    | Optional. The name of the resource type described in this template               |

#### `RoutedOperations.CreateOrUpdateAsync` {#Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.CreateOrUpdateAsync}

A long-running resource CreateOrUpdate (PUT)

```typespec
op Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.CreateOrUpdateAsync(resource: Request): Response | OverrideErrorType
```

##### Template Parameters

| Name                 | Description                                                             |
| -------------------- | ----------------------------------------------------------------------- |
| Resource             | the resource being created or updated                                   |
| LroHeaders           | Optional. Allows overriding the lro headers returned on resource create |
| Parameters           | Optional. Additional parameters after the path parameters               |
| Response             | Optional. The success response(s) for the PUT operation                 |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional                |
| OverrideErrorType    | Optional. The error response, if non-standard.                          |
| OverrideRouteOptions | Optional. The route options for the operation.                          |
| Request              | Optional. The request body for the createOrUpdate operation.            |
| OverrideResourceName | Optional. The name of the resource type being acted upon.               |

#### `RoutedOperations.CreateOrUpdateSync` {#Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.CreateOrUpdateSync}

A synchronous resource CreateOrUpdate (PUT)

```typespec
op Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.CreateOrUpdateSync(resource: Request): Response | OverrideErrorType
```

##### Template Parameters

| Name                 | Description                                                  |
| -------------------- | ------------------------------------------------------------ |
| Resource             | the resource being created or updated                        |
| Parameters           | Optional. Additional parameters after the path parameters    |
| Response             | Optional. The success response(s) for the PUT operation      |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional     |
| OverrideErrorType    | Optional. The error response, if non-standard.               |
| OverrideRouteOptions | Optional. The route options for the operation.               |
| Request              | Optional. The request body for the createOrUpdate operation. |
| OverrideResourceName | Optional. The name of the resource type being acted upon.    |

#### `RoutedOperations.CustomPatchAsync` {#Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.CustomPatchAsync}

A long-running resource Update (PATCH)

```typespec
op Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.CustomPatchAsync(properties: PatchModel): Response | OverrideErrorType
```

##### Template Parameters

| Name                 | Description                                                             |
| -------------------- | ----------------------------------------------------------------------- |
| Resource             | the resource being updated                                              |
| PatchModel           | the PATCH request model                                                 |
| LroHeaders           | Optional. Allows overriding the lro headers returned on resource create |
| Parameters           | Optional. Additional parameters after the path parameters               |
| Response             | Optional. The success response(s) for the PATCH operation               |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional                |
| OverrideErrorType    | Optional. The error response, if non-standard.                          |
| OverrideRouteOptions | Optional. The route options for the operation.                          |
| OverrideResourceName | Optional. The name of the resource type being acted upon.               |

#### `RoutedOperations.CustomPatchSync` {#Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.CustomPatchSync}

A synchronous resource Update (PATCH)

```typespec
op Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.CustomPatchSync(properties: PatchModel): Response | OverrideErrorType
```

##### Template Parameters

| Name                 | Description                                               |
| -------------------- | --------------------------------------------------------- |
| Resource             | the resource being created or updated                     |
| PatchModel           | the PATCH request model                                   |
| Parameters           | Optional. Additional parameters after the path parameters |
| Response             | Optional. The success response(s) for the PATCH operation |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional  |
| OverrideErrorType    | Optional. The error response, if non-standard.            |
| OverrideRouteOptions | Optional. The route options for the operation.            |
| OverrideResourceName | Optional. The name of the resource type being acted upon. |

#### `RoutedOperations.DeleteWithoutOkAsync` {#Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.DeleteWithoutOkAsync}

Delete a resource asynchronously

```typespec
op Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.DeleteWithoutOkAsync(): Response | OverrideErrorType
```

##### Template Parameters

| Name                 | Description                                                |
| -------------------- | ---------------------------------------------------------- |
| Resource             | The resource being deleted                                 |
| LroHeaders           | The lro headers for the operation                          |
| Parameters           | Optional. Additional parameters after the path parameters  |
| Response             | Optional. The success response(s) for the delete operation |
| OverrideErrorType    | Optional. The error response, if non-standard.             |
| OverrideRouteOptions | Optional. The route options for the operation.             |
| OverrideResourceName | Optional. The name of the resource type being acted upon.  |

#### `RoutedOperations.DeleteSync` {#Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.DeleteSync}

Delete a resource synchronously

```typespec
op Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.DeleteSync(): Response | OverrideErrorType
```

##### Template Parameters

| Name                 | Description                                                |
| -------------------- | ---------------------------------------------------------- |
| Resource             | The resource being deleted                                 |
| Parameters           | Optional. Additional parameters after the path parameters  |
| Response             | Optional. The success response(s) for the delete operation |
| OverrideErrorType    | Optional. The error response, if non-standard.             |
| OverrideRouteOptions | Optional. The route options for the operation.             |
| OverrideResourceName | Optional. The name of the resource type being acted upon.  |

#### `RoutedOperations.Read` {#Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.Read}

Get a resource

```typespec
op Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.Read(): Response | OverrideErrorType
```

##### Template Parameters

| Name                 | Description                                               |
| -------------------- | --------------------------------------------------------- |
| Resource             | The resource being read                                   |
| Parameters           | Optional. Additional parameters after the path parameters |
| Response             | Optional. The success response for a get operation.       |
| OverrideErrorType    | Optional. The error response, if non-standard.            |
| OverrideRouteOptions | Optional. The route options for the operation.            |
| OverrideResourceName | Optional. The name of the resource type being acted upon. |

#### `RoutedOperations.CheckExistence` {#Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.CheckExistence}

Check a resource's existence via HEAD operation

```typespec
op Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.CheckExistence(): Response | OverrideErrorType
```

##### Template Parameters

| Name                 | Description                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| Resource             | The resource being checked                                                                       |
| Parameters           | Optional. Additional parameters after the path parameters                                        |
| Response             | Optional. The success response for a head operation (by default NoContent or NotFound response). |
| OverrideErrorType    | Optional. The error response, if non-standard.                                                   |
| OverrideRouteOptions | Optional. The route options for the operation.                                                   |
| OverrideResourceName | Optional. The name of the resource type being acted upon.                                        |

#### `RoutedOperations.List` {#Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.List}

List a resource

```typespec
op Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.List(): Response | OverrideErrorType
```

##### Template Parameters

| Name                 | Description                                               |
| -------------------- | --------------------------------------------------------- |
| Resource             | The resource being listed                                 |
| Parameters           | Optional. Additional parameters after the path parameters |
| Response             | Optional. The response returned by the list               |
| OverrideErrorType    | Optional. The error response, if non-standard.            |
| OverrideRouteOptions | Optional. The route options for the operation.            |
| OverrideResourceName | Optional. The name of the resource type being acted upon. |

#### `RoutedOperations.ListSinglePage` {#Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.ListSinglePage}

List a single page of the resource

```typespec
op Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.ListSinglePage(): Response | OverrideErrorType
```

##### Template Parameters

| Name                 | Description                                               |
| -------------------- | --------------------------------------------------------- |
| Resource             | The resource being listed                                 |
| Parameters           | Optional. Additional parameters after the path parameters |
| Response             | Optional. The response returned by the list               |
| OverrideErrorType    | Optional. The error response, if non-standard.            |
| OverrideRouteOptions | Optional. The route options for the operation.            |
| OverrideResourceName | Optional. The name of the resource type being acted upon. |

#### `RoutedOperations.ActionSync` {#Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.ActionSync}

A synchronous resource action.

```typespec
op Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.ActionSync(body: Request): Response | OverrideErrorType
```

##### Template Parameters

| Name                 | Description                                               |
| -------------------- | --------------------------------------------------------- |
| Resource             | The resource being acted upon                             |
| Request              | The request model for the action                          |
| Response             | The response model for the action                         |
| Parameters           | Optional. Additional parameters after the path parameters |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional  |
| OverrideErrorType    | Optional. The error response, if non-standard.            |
| OverrideRouteOptions | Optional. The route options for the operation.            |
| OverrideResourceName | Optional. The name of the resource type being acted upon. |

#### `RoutedOperations.ActionAsync` {#Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.ActionAsync}

A long-running resource action.

```typespec
op Azure.ResourceManager.Legacy.RoutedOperations<ParentParameters, ResourceTypeParameter, ErrorType, ResourceRoute, RoutedResourceName>.ActionAsync(body: Request): Response | OverrideErrorType
```

##### Template Parameters

| Name                 | Description                                                               |
| -------------------- | ------------------------------------------------------------------------- |
| Resource             | The resource being acted upon                                             |
| Request              | The request model for the action                                          |
| Result               | The result model for the action when the operation is successful          |
| LroHeaders           | Optional. Allows overriding the headers returned in the Accepted response |
| Parameters           | Optional. Additional parameters after the path parameters                 |
| Response             | The union of successful responses for the action                          |
| OptionalRequestBody  | Optional. Indicates whether the request body is optional                  |
| OverrideErrorType    | Optional. The error response, if non-standard.                            |
| OverrideRouteOptions | Optional. The route options for the operation.                            |
| OverrideResourceName | Optional. The name of the resource type being acted upon.                 |

### `ArmListSinglePageByParent` {#Azure.ResourceManager.Legacy.ArmListSinglePageByParent}

A resource list operation, at the scope of the resource's parent that lists only a single page.

```typespec
op Azure.ResourceManager.Legacy.ArmListSinglePageByParent(provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

#### Template Parameters

| Name               | Description                                               |
| ------------------ | --------------------------------------------------------- |
| Resource           | the resource being listed                                 |
| BaseParameters     | Optional. Allows overriding the operation parameters      |
| ParentName         | Optional. The name of the parent resource                 |
| ParentFriendlyName | Optional. The friendly name of the parent resource        |
| Parameters         | Optional. Additional parameters after the path parameters |
| Response           | Optional. The success response for the list operation     |
| Error              | Optional. The error response, if non-standard.            |

### `ArmListSinglePageBySubscription` {#Azure.ResourceManager.Legacy.ArmListSinglePageBySubscription}

A resource list operation, at the subscription scope, that lists only a single page

```typespec
op Azure.ResourceManager.Legacy.ArmListSinglePageBySubscription(apiVersion: string, subscriptionId: Azure.Core.uuid, provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

#### Template Parameters

| Name       | Description                                               |
| ---------- | --------------------------------------------------------- |
| Resource   | the resource being listed                                 |
| Parameters | Optional. Additional parameters after the path parameters |
| Response   | Optional. The success response for the list operation     |
| Error      | Optional. The error response, if non-standard.            |

### `CreateOperation` {#Azure.ResourceManager.Legacy.CreateOperation}

The base template for Azure Resource Manager PUT Operations.

```typespec
op Azure.ResourceManager.Legacy.CreateOperation(resource: BodyParameter): Response | ErrorResponse
```

#### Template Parameters

| Name                | Description                                              |
| ------------------- | -------------------------------------------------------- |
| HttpParameters      | The parameter object for the operation.                  |
| BodyParameter       | The body parameter                                       |
| Response            | The response or union of responses for success.          |
| ErrorResponse       | The error response.                                      |
| OptionalRequestBody | Optional. Indicates whether the request body is optional |

### `CreateOrReplaceAsync` {#Azure.ResourceManager.Legacy.CreateOrReplaceAsync}

A long-running resource CreateOrUpdate (PUT)

```typespec
op Azure.ResourceManager.Legacy.CreateOrReplaceAsync(provider: "Microsoft.ThisWillBeReplaced", resource: Request): Response | Error
```

#### Template Parameters

| Name                | Description                                                             |
| ------------------- | ----------------------------------------------------------------------- |
| Resource            | the resource being created or updated                                   |
| Request             | The request body for the operation                                      |
| BaseParameters      | Optional. Allows overriding the operation parameters                    |
| LroHeaders          | Optional. Allows overriding the lro headers returned on resource create |
| Parameters          | Optional. Additional parameters after the path parameters               |
| Response            | Optional. The success response for the createOrUpdate operation         |
| Error               | Optional. The error response, if non-standard.                          |
| OptionalRequestBody | Optional. Indicates whether the request body is optional                |

### `CreateOrReplaceSync` {#Azure.ResourceManager.Legacy.CreateOrReplaceSync}

Synchronous PUT operation for Azure Resource Manager resources

```typespec
op Azure.ResourceManager.Legacy.CreateOrReplaceSync(provider: "Microsoft.ThisWillBeReplaced", resource: Request): Response | Error
```

#### Template Parameters

| Name                | Description                                                     |
| ------------------- | --------------------------------------------------------------- |
| Resource            | the resource being created or replaced                          |
| Request             | The request body for the operation                              |
| BaseParameters      | Optional. Allows overriding the operation parameters            |
| Parameters          | Optional. Additional parameters after the path parameters       |
| Response            | Optional. The success response for the createOrUpdate operation |
| Error               | Optional. The error response, if non-standard.                  |
| OptionalRequestBody | Optional. Indicates whether the request body is optional        |

### `CustomPatchAsync` {#Azure.ResourceManager.Legacy.CustomPatchAsync}

A long-running resource update using a custom PATCH payload (Asynchronous)

```typespec
op Azure.ResourceManager.Legacy.CustomPatchAsync(provider: "Microsoft.ThisWillBeReplaced", properties: PatchModel): Response | Error
```

#### Template Parameters

| Name                | Description                                                                   |
| ------------------- | ----------------------------------------------------------------------------- |
| Resource            | the resource being patched                                                    |
| PatchModel          | The input model for the PATCH request                                         |
| BaseParameters      | Optional. Allows overriding the operation parameters                          |
| LroHeaders          | Optional. Allows overriding the lro headers returned in the Accepted response |
| Parameters          | Optional. Additional parameters after the path parameters                     |
| Response            | Optional. The success response for the patch operation                        |
| Error               | Optional. The error response, if non-standard.                                |
| OptionalRequestBody | Optional. Indicates whether the request body is optional                      |

### `CustomPatchSync` {#Azure.ResourceManager.Legacy.CustomPatchSync}

A resource update using a custom PATCH payload (synchronous)

```typespec
op Azure.ResourceManager.Legacy.CustomPatchSync(provider: "Microsoft.ThisWillBeReplaced", properties: PatchModel): Response | Error
```

#### Template Parameters

| Name                | Description                                               |
| ------------------- | --------------------------------------------------------- |
| Resource            | the resource being patched                                |
| PatchModel          | The input model for the PATCH request                     |
| BaseParameters      | Optional. Allows overriding the operation parameters      |
| Parameters          | Optional. Additional parameters after the path parameters |
| Response            | Optional. The success response for the patch operation    |
| Error               | Optional. The error response, if non-standard.            |
| OptionalRequestBody | Optional. Indicates whether the request body is optional  |

### `UpdateOperation` {#Azure.ResourceManager.Legacy.UpdateOperation}

The base template for Legacy Azure Resource Manager PATCH Operations.

```typespec
op Azure.ResourceManager.Legacy.UpdateOperation(properties: BodyParameter): Response | ErrorResponse
```

#### Template Parameters

| Name                | Description                                              |
| ------------------- | -------------------------------------------------------- |
| HttpParameters      | The parameter object for the operation.                  |
| BodyParameter       | The body parameter                                       |
| Response            | The response or union of responses for success.          |
| ErrorResponse       | The error response.                                      |
| OptionalRequestBody | Optional. Indicates whether the request body is optional |

## Azure.ResourceManager.Legacy.Extension

### `CreateOrReplaceAsync` {#Azure.ResourceManager.Legacy.Extension.CreateOrReplaceAsync}

A long-running resource CreateOrUpdate (PUT)

```typespec
op Azure.ResourceManager.Legacy.Extension.CreateOrReplaceAsync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", resource: Request): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | the target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | the resource being created or updated                                                                                          |
| Request              | Optional. The request body for the createOrUpdate operation                                                                    |
| LroHeaders           | Optional. Allows overriding the lro headers returned on resource create                                                        |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response for the createOrUpdate operation                                                                |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OptionalRequestBody  | Optional. If true, the request body is optional                                                                                |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients.                                                              |

### `CreateOrReplaceSync` {#Azure.ResourceManager.Legacy.Extension.CreateOrReplaceSync}

Synchronous PUT operation for Azure Resource Manager resources

```typespec
op Azure.ResourceManager.Legacy.Extension.CreateOrReplaceSync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", resource: Request): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | the target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | the resource being created or replaced                                                                                         |
| Request              | Optional. The request body for the createOrUpdate operation                                                                    |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response for the createOrUpdate operation                                                                |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OptionalRequestBody  | Optional. If true, the request body is optional                                                                                |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients.                                                              |

### `CustomPatchAsync` {#Azure.ResourceManager.Legacy.Extension.CustomPatchAsync}

A long-running resource update using a custom PATCH payload (Asynchronous)

```typespec
op Azure.ResourceManager.Legacy.Extension.CustomPatchAsync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", properties: PatchModel): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | the target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | the resource being patched                                                                                                     |
| PatchModel           | The input model for the PATCH request                                                                                          |
| LroHeaders           | Optional. Allows overriding the lro headers returned in the Accepted response                                                  |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response for the patch operation                                                                         |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OptionalRequestBody  | Optional. Whether the request body is optional.                                                                                |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients.                                                              |

### `CustomPatchSync` {#Azure.ResourceManager.Legacy.Extension.CustomPatchSync}

A resource update using a custom PATCH payload (synchronous)

```typespec
op Azure.ResourceManager.Legacy.Extension.CustomPatchSync(apiVersion: string, subscriptionId: Azure.Core.uuid, resourceGroupName: string, provider: "Microsoft.TargetProviderNamespace", extensionProvider: "Microsoft.ExtensionProviderNamespace", properties: PatchModel): Response | Error
```

#### Template Parameters

| Name                 | Description                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TargetResource       | the target resource, e.g. Extension.Subscription, Extension.ManagementGroup, Extension.ServiceGroup or Extension.ResourceGroup |
| ExtensionResource    | the resource being patched                                                                                                     |
| PatchModel           | The input model for the PATCH request                                                                                          |
| Parameters           | Optional. Additional parameters after the path parameters                                                                      |
| Response             | Optional. The success response for the patch operation                                                                         |
| Error                | Optional. The error response, if non-standard.                                                                                 |
| OptionalRequestBody  | Optional. Whether the request body is optional.                                                                                |
| OverrideResourceName | Optional. The name of the resource type at this scope in clients.                                                              |

## Azure.ResourceManager.Legacy.PrivateEndpoints

### `CreateOrReplaceAsync` {#Azure.ResourceManager.Legacy.PrivateEndpoints.CreateOrReplaceAsync}

A long-running resource CreateOrUpdate (PUT) for a PrivateEndpointConnection to a resource

```typespec
op Azure.ResourceManager.Legacy.PrivateEndpoints.CreateOrReplaceAsync(provider: "Microsoft.ThisWillBeReplaced", privateEndpointConnectionName: string, resource: Request): Response | Error
```

#### Template Parameters

| Name                | Description                                                             |
| ------------------- | ----------------------------------------------------------------------- |
| ParentResource      | the parent resource of the PrivateEndpointConnection                    |
| Resource            | the PrivateEndpointConnection resource being created or updated         |
| BaseParameters      | Optional. Allows overriding the operation parameters                    |
| LroHeaders          | Optional. Allows overriding the lro headers returned on resource create |
| Parameters          | Optional. Additional parameters after the path parameters               |
| Response            | Optional. The success response for the createOrReplace operation        |
| Error               | Optional. The error response, if non-standard.                          |
| OptionalRequestBody | Optional. Indicates whether the request body is optional.               |
| Request             | Optional. The request body for the operation.                           |

### `CreateOrReplaceSync` {#Azure.ResourceManager.Legacy.PrivateEndpoints.CreateOrReplaceSync}

Synchronous PUT operation for a Private endpoint connection to a resource

```typespec
op Azure.ResourceManager.Legacy.PrivateEndpoints.CreateOrReplaceSync(provider: "Microsoft.ThisWillBeReplaced", privateEndpointConnectionName: string, resource: Request): Response | Error
```

#### Template Parameters

| Name                | Description                                                     |
| ------------------- | --------------------------------------------------------------- |
| ParentResource      | the parent resource of the PrivateEndpointConnection            |
| Resource            | the PrivateEndpointConnection resource being created or updated |
| BaseParameters      | Optional. Allows overriding the operation parameters            |
| Parameters          | Optional. Additional parameters after the path parameters       |
| Response            | Optional. The success response for the createOrUpdate operation |
| Error               | Optional. The error response, if non-standard.                  |
| OptionalRequestBody | Optional. Indicates whether the request body is optional.       |
| Request             | Optional. The request body for the operation.                   |

### `CustomPatchAsync` {#Azure.ResourceManager.Legacy.PrivateEndpoints.CustomPatchAsync}

A long-running resource update using a custom PATCH payload (Asynchronous) to update a PrivateEndpointConnection to a resource.

```typespec
op Azure.ResourceManager.Legacy.PrivateEndpoints.CustomPatchAsync(provider: "Microsoft.ThisWillBeReplaced", privateEndpointConnectionName: string, properties: PatchModel): Response | Error
```

#### Template Parameters

| Name                | Description                                                                   |
| ------------------- | ----------------------------------------------------------------------------- |
| ParentResource      | the parent resource of the PrivateEndpointConnection                          |
| Resource            | the PrivateEndpointConnection resource being updated                          |
| PatchModel          | The input model for the PATCH request                                         |
| BaseParameters      | Optional. Allows overriding the operation parameters                          |
| LroHeaders          | Optional. Allows overriding the lro headers returned in the Accepted response |
| Parameters          | Optional. Additional parameters after the path parameters                     |
| Response            | Optional. The success response for the patch operation                        |
| Error               | Optional. The error response, if non-standard.                                |
| OptionalRequestBody | Optional. Indicates whether the request body is optional.                     |

### `CustomPatchSync` {#Azure.ResourceManager.Legacy.PrivateEndpoints.CustomPatchSync}

A resource update using a custom PATCH payload (synchronous) to update a PrivateEndpointConnection to a resource

```typespec
op Azure.ResourceManager.Legacy.PrivateEndpoints.CustomPatchSync(provider: "Microsoft.ThisWillBeReplaced", privateEndpointConnectionName: string, properties: PatchModel): Response | Error
```

#### Template Parameters

| Name                | Description                                                   |
| ------------------- | ------------------------------------------------------------- |
| ParentResource      | The parent resource of the PrivateEndpointConnection          |
| Resource            | The required PrivateEndpointConnection resource being patched |
| PatchModel          | The input model for the PATCH request                         |
| BaseParameters      | Optional. Allows overriding the operation parameters          |
| Parameters          | Optional. Additional parameters after the path parameters     |
| Response            | Optional. The success response for the patch operation        |
| Error               | Optional. The error response, if non-standard.                |
| OptionalRequestBody | Optional. Indicates whether the request body is optional.     |

### `ListSinglePageByParent` {#Azure.ResourceManager.Legacy.PrivateEndpoints.ListSinglePageByParent}

List the private endpoint connections over a resource

```typespec
op Azure.ResourceManager.Legacy.PrivateEndpoints.ListSinglePageByParent(provider: "Microsoft.ThisWillBeReplaced"): Response | Error
```

#### Template Parameters

| Name           | Description                                                  |
| -------------- | ------------------------------------------------------------ |
| ParentResource | the parent resource of the PrivateEndpointConnection         |
| Resource       | The required PrivateEndpointConnection resource being listed |
| BaseParameters | Optional. Allows overriding the operation parameters         |
| Parameters     | Optional. Additional parameters after the path parameters    |
| Response       | Optional. The success response for the list operation        |
| Error          | Optional. The error response, if non-standard.               |
