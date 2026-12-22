# @azure-tools/typespec-azure-resource-manager

TypeSpec Azure Resource Manager library

## Install

```bash
npm install @azure-tools/typespec-azure-resource-manager
```

## Usage

Add the following in `tspconfig.yaml`:

```yaml
linter:
  extends:
    - "@azure-tools/typespec-azure-resource-manager/all"
```

## RuleSets

Available ruleSets:

- `@azure-tools/typespec-azure-resource-manager/all`

## Rules

| Name                                                                                                                                                                                                                     | Description                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@azure-tools/typespec-azure-resource-manager/arm-agent-base-type-child-resources`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-agent-base-type-child-resources)             | Resources decorated with @azureBaseType for the Agent base type must have both a Conversation and a Response child resource.                                                                                                                          |
| [`@azure-tools/typespec-azure-resource-manager/arm-agent-base-type-lifecycle-operations`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-agent-base-type-lifecycle-operations)   | Conversation and Response child resources of an Agent must define create, read, update, and delete lifecycle operations.                                                                                                                              |
| [`@azure-tools/typespec-azure-resource-manager/use-relationship-required-properties`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-relationship-required-properties)           | Resources decorated with @azureBaseType for the Relationship base type must be extension resources with the required Relationship schema.                                                                                                             |
| [`@azure-tools/typespec-azure-resource-manager/arm-no-record`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-no-record)                                                         | Don't use Record types for ARM resources.                                                                                                                                                                                                             |
| [`@azure-tools/typespec-azure-resource-manager/arm-no-path-casing-conflicts`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-no-path-casing-conflicts)                           | Operation paths must be unique when compared case-insensitively.                                                                                                                                                                                      |
| [`@azure-tools/typespec-azure-resource-manager/scope-path-segment-casing`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/scope-path-segment-casing)                                 | ARM paths must use the canonical subscriptions and resourceGroups segment casing.                                                                                                                                                                     |
| [`@azure-tools/typespec-azure-resource-manager/no-override-props`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-override-props)                                                 | Disallow redefining properties already defined in a base type.                                                                                                                                                                                        |
| [`@azure-tools/typespec-azure-resource-manager/arm-common-types-version`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-common-types-version)                                   | Specify the ARM common-types version using @armCommonTypesVersion.                                                                                                                                                                                    |
| [`@azure-tools/typespec-azure-resource-manager/arm-delete-operation-response-codes`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-delete-operation-response-codes)             | Ensure delete operations have the appropriate status codes.                                                                                                                                                                                           |
| [`@azure-tools/typespec-azure-resource-manager/arm-put-operation-response-codes`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-put-operation-response-codes)                   | Ensure put operations have the appropriate status codes.                                                                                                                                                                                              |
| [`@azure-tools/typespec-azure-resource-manager/arm-post-operation-response-codes`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-post-operation-response-codes)                 | Ensure post operations have the appropriate status codes.                                                                                                                                                                                             |
| [`@azure-tools/typespec-azure-resource-manager/lro-response-mismatch`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/lro-response-mismatch)                                         | Ensure that the final result of a long-running operation matches the response.                                                                                                                                                                        |
| [`@azure-tools/typespec-azure-resource-manager/missing-error-response`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/missing-error-response)                                       | ARM operations must include a generic @error response for otherwise undeclared failure status codes.                                                                                                                                                  |
| [`@azure-tools/typespec-azure-resource-manager/use-standard-error`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-standard-error)                                               | Non-HEAD operations must define a response marked with @error and use ErrorResponse from ARM common types for marked error payloads.                                                                                                                  |
| [`@azure-tools/typespec-azure-resource-manager/use-standard-operations-response`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-standard-operations-response)                   | Provider operations endpoints must return the standard Azure.ResourceManager.CommonTypes.OperationListResult model.                                                                                                                                   |
| [`@azure-tools/typespec-azure-resource-manager/arm-resource-action-attachment`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-action-attachment)                       | Resource actions should be attached to the resource identified by the full operation path.                                                                                                                                                            |
| [`@azure-tools/typespec-azure-resource-manager/arm-resource-action-no-segment`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-action-no-segment)                       | `@armResourceAction` should not be used with `@segment`.                                                                                                                                                                                              |
| [`@azure-tools/typespec-azure-resource-manager/arm-resource-duplicate-property`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-duplicate-property)                     | Warn about duplicate properties in resources.                                                                                                                                                                                                         |
| [`@azure-tools/typespec-azure-resource-manager/arm-resource-invalid-envelope-property`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-invalid-envelope-property)       | Check for invalid resource envelope properties.                                                                                                                                                                                                       |
| [`@azure-tools/typespec-azure-resource-manager/arm-resource-invalid-version-format`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-invalid-version-format)             | Check for valid versions.                                                                                                                                                                                                                             |
| [`@azure-tools/typespec-azure-resource-manager/arm-resource-key-invalid-chars`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-key-invalid-chars)                       | Arm resource key must contain only alphanumeric characters.                                                                                                                                                                                           |
| [`@azure-tools/typespec-azure-resource-manager/arm-resource-name-pattern`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-name-pattern)                                 | The resource name parameter should be defined with a 'pattern' restriction.                                                                                                                                                                           |
| [`@azure-tools/typespec-azure-resource-manager/arm-resource-operation-response`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-operation-response)                     | [RPC 008]: Resource operations must use consistent resource schemas, and ARM PUT success responses must return a resource model.                                                                                                                      |
| [`@azure-tools/typespec-azure-resource-manager/use-api-version`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-api-version)                                                     | Validate ARM Resource operations include the api-version parameter referencing Azure.ResourceManager.CommonTypes.ApiVersionParameter.                                                                                                                 |
| [`@azure-tools/typespec-azure-resource-manager/use-application-json-content-type`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-application-json-content-type)                 | ARM operations must only use application/json content types in request and response bodies.                                                                                                                                                           |
| [`@azure-tools/typespec-azure-resource-manager/use-operation-decorator`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-operation-decorator)                                     | Validate ARM Resource operations use the correct decorator for the HTTP verb.                                                                                                                                                                         |
| [`@azure-tools/typespec-azure-resource-manager/use-provider-operation-verb`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-provider-operation-verb)                             | Require GET or POST for ARM provider operations.                                                                                                                                                                                                      |
| [`@azure-tools/typespec-azure-resource-manager/arm-resource-path-segment-invalid-chars`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-path-segment-invalid-chars)     | Arm resource name must contain only alphanumeric characters.                                                                                                                                                                                          |
| [`@azure-tools/typespec-azure-resource-manager/arm-resource-provisioning-state`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-provisioning-state)                     | Check for properly configured provisioningState property.                                                                                                                                                                                             |
| [`@azure-tools/typespec-azure-resource-manager/version-progression`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/version-progression)                                             | Validate that ARM service versions all use unique dates and are declared in strictly increasing chronological order.                                                                                                                                  |
| [`@azure-tools/typespec-azure-resource-manager/arm-custom-resource-no-key`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-custom-resource-no-key)                               | Validate that custom resource contains a key property.                                                                                                                                                                                                |
| [`@azure-tools/typespec-azure-resource-manager/arm-custom-resource-usage-discourage`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-custom-resource-usage-discourage)           | Verify the usage of @customAzureResource decorator.                                                                                                                                                                                                   |
| [`@azure-tools/typespec-azure-resource-manager/arm-feature-file-usage-discourage`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-feature-file-usage-discourage)                 | Verify the usage of @featureFiles decorator.                                                                                                                                                                                                          |
| [`@azure-tools/typespec-azure-resource-manager/beyond-nesting-levels`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/beyond-nesting-levels)                                         | Tracked Resources must use 3 or fewer levels of nesting.                                                                                                                                                                                              |
| [`@azure-tools/typespec-azure-resource-manager/list-response-envelope`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/list-response-envelope)                                       | ARM list operations must declare paging metadata and use the standard response envelope.                                                                                                                                                              |
| [`@azure-tools/typespec-azure-resource-manager/no-query-in-collection`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-query-in-collection)                                       | ARM collection GET and list operations must not declare query parameters beyond api-version and $filter.                                                                                                                                              |
| [`@azure-tools/typespec-azure-resource-manager/use-interface`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-interface)                                                         | Validate ARM Resource operations are defined inside an interface declaration.                                                                                                                                                                         |
| [`@azure-tools/typespec-azure-resource-manager/no-resource-delete-operation`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-resource-delete-operation)                           | Check for resources that must have a delete operation.                                                                                                                                                                                                |
| [`@azure-tools/typespec-azure-resource-manager/empty-updateable-properties`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/empty-updateable-properties)                             | Should have updateable properties.                                                                                                                                                                                                                    |
| [`@azure-tools/typespec-azure-resource-manager/arm-resource-interface-requires-decorator`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-interface-requires-decorator) | Each resource interface must have an @armResourceOperations decorator.                                                                                                                                                                                |
| [`@azure-tools/typespec-azure-resource-manager/arm-resource-invalid-action-verb`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-invalid-action-verb)                   | Actions must be HTTP Post or Get operations.                                                                                                                                                                                                          |
| [`@azure-tools/typespec-azure-resource-manager/improper-subscription-list-operation`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/improper-subscription-list-operation)           | Tenant and Extension resources should not define a list by subscription operation.                                                                                                                                                                    |
| [`@azure-tools/typespec-azure-resource-manager/lro-location-header`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/lro-location-header)                                             | A 202 response should include a Location response header.                                                                                                                                                                                             |
| [`@azure-tools/typespec-azure-resource-manager/lro-missing-polling-metadata`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/lro-missing-polling-metadata)                           | ARM operations indicating asynchronous processing must have native polling metadata.                                                                                                                                                                  |
| [`@azure-tools/typespec-azure-resource-manager/missing-x-ms-identifiers`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/missing-x-ms-identifiers)                                   | Array properties should describe their identifying properties with x-ms-identifiers. Decorate the property with @OpenAPI.extension("x-ms-identifiers", #[id-prop]) where "id-prop" is a list of the names of identifying properties in the item type. |
| [`@azure-tools/typespec-azure-resource-manager/no-response-body`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-response-body)                                                   | Check that 202, 204 and DELETE 200 responses have no body, and other success (2xx) responses have a body except for HEAD and POST 200.                                                                                                                |
| [`@azure-tools/typespec-azure-resource-manager/no-query-in-post`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-query-in-post)                                                   | ARM POST operations must not declare query parameters other than api-version.                                                                                                                                                                         |
| [`@azure-tools/typespec-azure-resource-manager/no-repeated-path-info`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-repeated-path-info)                                         | ARM PUT request bodies must not repeat path or query parameters in the resource properties bag.                                                                                                                                                       |
| [`@azure-tools/typespec-azure-resource-manager/missing-operations-endpoint`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/missing-operations-endpoint)                             | Check for missing Operations interface.                                                                                                                                                                                                               |
| [`@azure-tools/typespec-azure-resource-manager/no-unsafe-patch-body-properties`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-unsafe-patch-body-properties)                     | ARM PATCH request bodies should use partial resource shapes with compatible types, optional fields, no immutable properties, and no defaults.                                                                                                         |
| [`@azure-tools/typespec-azure-resource-manager/patch-envelope`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/patch-envelope)                                                       | Patch envelope properties should match the resource properties.                                                                                                                                                                                       |
| [`@azure-tools/typespec-azure-resource-manager/arm-resource-patch`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-patch)                                               | Validate ARM PATCH operations.                                                                                                                                                                                                                        |
| [`@azure-tools/typespec-azure-resource-manager/private-endpoint-apis-missing`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/private-endpoint-apis-missing)                         | Services that expose private endpoint APIs must implement the private endpoint connection collection, point, and private link resource collection APIs together.                                                                                      |
| [`@azure-tools/typespec-azure-resource-manager/private-link-resource-schema`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/private-link-resource-schema)                           | Private endpoint connection and private link resource responses must contain the expected properties.                                                                                                                                                 |
| [`@azure-tools/typespec-azure-resource-manager/resource-name`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/resource-name)                                                         | Check the resource name.                                                                                                                                                                                                                              |
| [`@azure-tools/typespec-azure-resource-manager/resource-envelope-schema`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/resource-envelope-schema)                                   | Validate identity properties and tags in the ARM resource envelope.                                                                                                                                                                                   |
| [`@azure-tools/typespec-azure-resource-manager/resource-missing-read`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/resource-missing-read)                                         | ARM resources with create or update operations must define a read operation.                                                                                                                                                                          |
| [`@azure-tools/typespec-azure-resource-manager/retry-after`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/retry-after)                                                             | Check if retry-after header appears in response body.                                                                                                                                                                                                 |
| [`@azure-tools/typespec-azure-resource-manager/unsupported-type`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/unsupported-type)                                                   | Check for unsupported ARM types.                                                                                                                                                                                                                      |
| [`@azure-tools/typespec-azure-resource-manager/use-model-request-body`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-model-request-body)                                       | Request bodies must use plain models.                                                                                                                                                                                                                 |
| [`@azure-tools/typespec-azure-resource-manager/use-standard-response-codes`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-standard-response-codes)                             | Use standard ARM response codes, including method-specific requirements for service GET and ARM PATCH operations.                                                                                                                                     |
| [`@azure-tools/typespec-azure-resource-manager/secret-prop`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/secret-prop)                                                             | RPC-v1-13: Check that property with names indicating sensitive information(e.g. contains auth, password, token, secret, etc.) are marked with @secret decorator.                                                                                      |
| [`@azure-tools/typespec-azure-resource-manager/no-empty-model`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-empty-model)                                                       | ARM Properties with type:object that don't reference a model definition are not allowed. ARM doesn't allow generic type definitions as this leads to bad customer experience.                                                                         |
| [`@azure-tools/typespec-azure-resource-manager/no-empty-post-response`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-empty-post-response)                                       | Synchronous ARM resource POST responses with status 200 must have a body.                                                                                                                                                                             |
| [`@azure-tools/typespec-azure-resource-manager/no-reserved-resource-property`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-reserved-resource-property)                         | Reserved property names must not be present in a resource's property bag. The property name is matched case-insensitively.                                                                                                                            |
| [`@azure-tools/typespec-azure-resource-manager/no-tags-on-proxy-resource`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-tags-on-proxy-resource)                                 | Non-tracked ARM resources must not declare a tags property on the resource envelope.                                                                                                                                                                  |
| [`@azure-tools/typespec-azure-resource-manager/no-tenant-level-apis`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-tenant-level-apis)                                           | ARM PUT operations whose resolved paths begin with '/providers' are not allowed, except paths ending in '/operations'.                                                                                                                                |
| [`@azure-tools/typespec-azure-resource-manager/no-query-in-point-op`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-query-in-point-op)                                           | Point operations must not declare query parameters beyond api-version.                                                                                                                                                                                |
| [`@azure-tools/typespec-azure-resource-manager/use-resource-path-for-put`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-resource-path-for-put)                                 | ARM PUT paths must end in resource type and resource name pairs.                                                                                                                                                                                      |
| [`@azure-tools/typespec-azure-resource-manager/use-standard-resource-path`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-standard-resource-path)                               | ARM resource paths must use valid resource, provider, and scope segments.                                                                                                                                                                             |
| [`@azure-tools/typespec-azure-resource-manager/use-scope-for-extension-routing`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-scope-for-extension-routing/)                    | Require scope-based paths when explicitly enabled for RPaaS extension routing.                                                                                                                                                                        |
| [`@azure-tools/typespec-azure-resource-manager/use-scope-path-standard-name`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-scope-path-standard-name)                           | ARM scope paths must use the resourceGroupName and subscriptionId path parameters.                                                                                                                                                                    |
| [`@azure-tools/typespec-azure-resource-manager/no-resource-name-conflict`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-resource-name-conflict)                                 | ARM resources must have unique logical resource names.                                                                                                                                                                                                |
| [`@azure-tools/typespec-azure-resource-manager/no-resource-duplicates`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-resource-duplicates)                                       | ARM resource instances must resolve to a single resource per resource type and instance path.                                                                                                                                                         |
| [`@azure-tools/typespec-azure-resource-manager/require-error-decorator`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/require-error-decorator)                                     | Require @error on 4xx and 5xx response models, except HEAD 404 responses.                                                                                                                                                                             |
| [`@azure-tools/typespec-azure-resource-manager/tracked-resource-required-operations`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/tracked-resource-required-operations)           | Tracked ARM resources must define PUT and PATCH lifecycle operations.                                                                                                                                                                                 |
| [`@azure-tools/typespec-azure-resource-manager/resource-missing-list`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/resource-missing-list)                                         | ARM resources must have a list operation at their containing or parent scope.                                                                                                                                                                         |
| [`@azure-tools/typespec-azure-resource-manager/model-as-resource`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/model-as-resource)                                                 | Model resource-shaped ARM operations as resource operations.                                                                                                                                                                                          |
| [`@azure-tools/typespec-azure-resource-manager/provider-or-resource-operation`](https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/provider-or-resource-operation)                       | Ensure ARM operations are associated with registered resources or explicitly marked as provider operations.                                                                                                                                           |

## Decorators

### Azure.ResourceManager

- [`@armCommonTypesVersion`](#@armcommontypesversion)
- [`@armLibraryNamespace`](#@armlibrarynamespace)
- [`@armProviderNamespace`](#@armprovidernamespace)
- [`@armProviderNameValue`](#@armprovidernamevalue)
- [`@armResourceAction`](#@armresourceaction)
- [`@armResourceCheckExistence`](#@armresourcecheckexistence)
- [`@armResourceCollectionAction`](#@armresourcecollectionaction)
- [`@armResourceCreateOrUpdate`](#@armresourcecreateorupdate)
- [`@armResourceDelete`](#@armresourcedelete)
- [`@armResourceList`](#@armresourcelist)
- [`@armResourceOperations`](#@armresourceoperations)
- [`@armResourceRead`](#@armresourceread)
- [`@armResourceUpdate`](#@armresourceupdate)
- [`@armVirtualResource`](#@armvirtualresource)
- [`@extensionResource`](#@extensionresource)
- [`@featureFile`](#@featurefile)
- [`@featureFileOptions`](#@featurefileoptions)
- [`@featureFiles`](#@featurefiles)
- [`@identifiers`](#@identifiers)
- [`@locationResource`](#@locationresource)
- [`@providerOperation`](#@provideroperation)
- [`@resourceBaseType`](#@resourcebasetype)
- [`@resourceGroupResource`](#@resourcegroupresource)
- [`@singleton`](#@singleton)
- [`@subscriptionResource`](#@subscriptionresource)
- [`@tenantResource`](#@tenantresource)
- [`@useLibraryNamespace`](#@uselibrarynamespace)

#### `@armCommonTypesVersion`

This decorator is used either on a namespace or a version enum value to indicate
the version of the Azure Resource Manager common-types to use for refs in emitted Swagger files.

```typespec
@Azure.ResourceManager.armCommonTypesVersion(version: valueof string | EnumMember)
```

##### Target

`Namespace | EnumMember`

##### Parameters

| Name    | Type                           | Description                                                                                                                  |
| ------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| version | `valueof string \| EnumMember` | The Azure.ResourceManager.CommonTypes.Versions for the desired common-types version or an equivalent string value like "v5". |

#### `@armLibraryNamespace`

`@armLibraryNamespace` designates a namespace as containing Azure Resource Manager Provider information.
This is used for library namespaces that define reusable ARM resource types that can be shared
across multiple provider specifications.

```typespec
@Azure.ResourceManager.armLibraryNamespace
```

##### Target

`Namespace`

##### Parameters

None

##### Examples

```typespec
@armLibraryNamespace
 namespace Microsoft.Contoso;
```

#### `@armProviderNamespace`

`@armProviderNamespace` sets the Azure Resource Manager provider name. It will default to use the
Namespace element value unless an override value is specified.

```typespec
@Azure.ResourceManager.armProviderNamespace(providerNamespace?: valueof string)
```

##### Target

`Namespace`

##### Parameters

| Name              | Type             | Description        |
| ----------------- | ---------------- | ------------------ |
| providerNamespace | `valueof string` | Provider namespace |

##### Examples

```typespec
@armProviderNamespace
 namespace Microsoft.Contoso;
```

```typespec
@armProviderNamespace("Microsoft.Contoso")
 namespace Microsoft.ContosoService;
```

#### `@armProviderNameValue`

`@armProviderNameValue` sets the provider namespace value on operations.
It is used internally to inject the correct provider namespace path segment
for resource operations in auto-generated routes.

```typespec
@Azure.ResourceManager.armProviderNameValue
```

##### Target

`Operation`

##### Parameters

None

#### `@armResourceAction`

Marks the operation as a custom action on a specific Azure Resource Manager resource type.
This decorator associates a POST action operation with its resource,
identifying the semantics of the operation as a resource action over a specific resource for documentation,
resource validation, and use by downstream emitters.

```typespec
@Azure.ResourceManager.armResourceAction(resourceModel: Model, resourceName?: valueof string)
```

##### Target

`Operation`

##### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

#### `@armResourceCheckExistence`

Marks the operation as being a check existence (HEAD) operation

```typespec
@Azure.ResourceManager.armResourceCheckExistence(resourceModel: Model, resourceName?: valueof string)
```

##### Target

`Operation`

##### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

#### `@armResourceCollectionAction`

Marks the operation as being a collection action that is not associated with a specific resource instance.
Collection actions are operations that act on a resource collection rather than a single resource,
such as `checkNameAvailability` or provider-level actions.

```typespec
@Azure.ResourceManager.armResourceCollectionAction
```

##### Target

`Operation`

##### Parameters

None

#### `@armResourceCreateOrUpdate`

Marks the operation as a create or update (PUT) operation for a specific Azure Resource Manager resource type.
This decorator identifies the semantics of the operation as a CreateOrReplace lifecycle operation over a particular resource,
for use in documentation, resource validation, and downstream emitters.

```typespec
@Azure.ResourceManager.armResourceCreateOrUpdate(resourceModel: Model, resourceName?: valueof string)
```

##### Target

`Operation`

##### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

#### `@armResourceDelete`

Marks the operation as a delete (DELETE) operation for a specific Azure Resource Manager resource type.
This decorator identifies the operation as a Delete lifecycle operation over the resource for us in documentation,
resource validation, and downstream emitters.

```typespec
@Azure.ResourceManager.armResourceDelete(resourceModel: Model, resourceName?: valueof string)
```

##### Target

`Operation`

##### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

#### `@armResourceList`

Marks the operation as a list (GET collection) operation for a specific Azure Resource Manager resource type.
This decorator identifies the semantics of the operation as a collection list operation over a resource type and a particular scope for documentation,
resource validation, and downstream emitters.

```typespec
@Azure.ResourceManager.armResourceList(resourceModel: Model, resourceName?: valueof string)
```

##### Target

`Operation`

##### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

#### `@armResourceOperations`

This decorator is used to identify interfaces containing resource operations.
By default, it marks the interface with the `@autoRoute` decorator so that
all of its contained operations will have their routes generated
automatically.

The decorator also adds a `@tag` decorator bearing the name of the interface so that all
of the operations will be grouped based on the interface name in generated
clients.

The optional `resourceOperationOptions` parameter provides additional options.
`allowStaticRoutes` turns off autoRoute for the interface, so individual operations can
choose static (`@route`) or automatic (`@autoRoute`) routing.

`resourceType: Model` specifies the resource type for the operations in the interface

`omitTags: true`: turns off the default tagging of operations in the interface, so that individual operations must be
individually tagged

```typespec
@Azure.ResourceManager.armResourceOperations(resourceOperationOptions?: unknown | valueof Azure.ResourceManager.ResourceOperationOptions)
```

##### Target

`Interface`

##### Parameters

| Name                     | Type                                                                         | Description                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| resourceOperationOptions | `unknown` \| [valueof `ResourceOperationOptions`](#resourceoperationoptions) | Options for routing the operations in the interface and associating them with a specific resource |

#### `@armResourceRead`

Marks the operation as a read (GET) operation for a specific Azure Resource Manager resource type.
This decorator identifies the semantics of the operation as a Read lifecycle operation over a particular resource,
for use in documentation, resource validation, and downstream emitters.

```typespec
@Azure.ResourceManager.armResourceRead(resourceModel: Model, resourceName?: valueof string)
```

##### Target

`Operation`

##### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

#### `@armResourceUpdate`

Marks the operation as an update (PATCH) operation for a specific Azure Resource Manager resource type.
This decorator identifies the operation as an Update lifecycle operation over the resource for use in documentation,
resource validation, and downstream emitters.

```typespec
@Azure.ResourceManager.armResourceUpdate(resourceModel: Model, resourceName?: valueof string)
```

##### Target

`Operation`

##### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

#### `@armVirtualResource`

This decorator is used on Azure Resource Manager resources that are not based on
Azure.ResourceManager common types. It marks a model as an ARM virtual resource,
which is useful for defining the scope of resources used only as parents for child resources, or scopes for extension resources.

```typespec
@Azure.ResourceManager.armVirtualResource(provider?: valueof string)
```

##### Target

`Model`

##### Parameters

| Name     | Type             | Description                                                         |
| -------- | ---------------- | ------------------------------------------------------------------- |
| provider | `valueof string` | Optional. The resource provider namespace for the virtual resource. |

#### `@extensionResource`

`@extensionResource` marks an Azure Resource Manager resource model as an Extension resource.
Extension resource extends other resource types. URL path is appended
to another segment {scope} which refers to another Resource URL.

`{resourceUri}/providers/Microsoft.Contoso/accessPermissions`

See more details on [different Azure Resource Manager resource type here.](https://azure.github.io/typespec-azure/docs/howtos/ARM/resource-type)

```typespec
@Azure.ResourceManager.extensionResource
```

##### Target

`Model`

##### Parameters

None

#### `@featureFile`

Decorator to associate a feature file with a model, interface, or namespace

```typespec
@Azure.ResourceManager.featureFile(featureName: EnumMember)
```

##### Target

The target to associate the feature file with
`Model | Operation | Interface | Namespace`

##### Parameters

| Name        | Type         | Description                              |
| ----------- | ------------ | ---------------------------------------- |
| featureName | `EnumMember` | The feature to associate with the target |

#### `@featureFileOptions`

Decorator to define options for a specific feature file

```typespec
@Azure.ResourceManager.featureFileOptions(options: valueof Azure.ResourceManager.ArmFeatureFileOptions)
```

##### Target

The enum member that represents the feature
`EnumMember`

##### Parameters

| Name    | Type                                                      | Description                      |
| ------- | --------------------------------------------------------- | -------------------------------- |
| options | [valueof `ArmFeatureFileOptions`](#armfeaturefileoptions) | The options for the feature file |

#### `@featureFiles`

Decorator to define a set of feature files for splitting output

```typespec
@Azure.ResourceManager.featureFiles(features: Enum)
```

##### Target

The service namespace
`Namespace`

##### Parameters

| Name     | Type   | Description                         |
| -------- | ------ | ----------------------------------- |
| features | `Enum` | The enum that contains the features |

#### `@identifiers`

This decorator is used to indicate the identifying properties of objects in the array, e.g. size
The properties that are used as identifiers for the object needs to be provided as a list of strings.

```typespec
@Azure.ResourceManager.identifiers(properties: valueof string[])
```

##### Target

`ModelProperty | unknown[]`

##### Parameters

| Name       | Type               | Description                                                                                                         |
| ---------- | ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| properties | `valueof string[]` | The list of properties that are used as identifiers for the object. This needs to be provided as a list of strings. |

##### Examples

```typespec
model Pet {
 @identifiers(#["size"])
 dog: Dog;
}
```

#### `@locationResource`

`@locationResource` marks an Azure Resource Manager resource model as a location based resource.

**Deprecated**: This decorator is deprecated. Use `@parentResource` with `ArmLocationResource` instead.
See the [Location Resource sample](https://azure.github.io/typespec-azure/docs/samples/resource-manager/resource-types/location/)
for the recommended approach.

See more details on [different Azure Resource Manager resource type here.](https://azure.github.io/typespec-azure/docs/howtos/ARM/resource-type)

```typespec
@Azure.ResourceManager.locationResource
```

##### Target

`Model`

##### Parameters

None

#### `@providerOperation`

Marks an operation as a provider operation rather than an operation on a resource.
Standard provider action and operations list templates apply this decorator automatically.
Use resource operation templates or decorators for operations on registered resource models.

```typespec
@Azure.ResourceManager.providerOperation
```

##### Target

`Operation`

##### Parameters

None

#### `@resourceBaseType`

This decorator sets the base type of the given resource, indicating where in the
Azure Resource Manager hierarchy the resource is located.

```typespec
@Azure.ResourceManager.resourceBaseType(baseType: "Tenant" | "Subscription" | "ResourceGroup" | "Location" | "Extension")
```

##### Target

`Model`

##### Parameters

| Name     | Type                                                                         | Description                                                                                                            |
| -------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| baseType | `"Tenant" \| "Subscription" \| "ResourceGroup" \| "Location" \| "Extension"` | The built-in parent of the resource, this can be "Tenant", "Subscription", "ResourceGroup", "Location", or "Extension" |

#### `@resourceGroupResource`

`@resourceGroupResource` marks an Azure Resource Manager resource model as a resource group level resource.
This is the default option for Azure Resource Manager resources. It is provided for symmetry and clarity, and
you typically do not need to specify it.

`/subscription/{id}/resourcegroups/{rg}/providers/Microsoft.Contoso/employees`

See more details on [different Azure Resource Manager resource type here.](https://azure.github.io/typespec-azure/docs/howtos/ARM/resource-type)

```typespec
@Azure.ResourceManager.resourceGroupResource
```

##### Target

`Model`

##### Parameters

None

#### `@singleton`

`@singleton` marks an Azure Resource Manager resource model as a singleton resource.

Singleton resources only have a single instance with a fixed key name.
`.../providers/Microsoft.Contoso/monthlyReports/default`

See more details on [different Azure Resource Manager resource type here.](https://azure.github.io/typespec-azure/docs/howtos/ARM/resource-type)

```typespec
@Azure.ResourceManager.singleton(keyValue?: valueof string | "default")
```

##### Target

`Model`

##### Parameters

| Name     | Type                          | Description                                                    |
| -------- | ----------------------------- | -------------------------------------------------------------- |
| keyValue | `valueof string \| "default"` | The name of the singleton resource. Default name is "default". |

#### `@subscriptionResource`

`@subscriptionResource` marks an Azure Resource Manager resource model as a subscription resource.

Subscription resources have REST API paths like:
`/subscription/{id}/providers/Microsoft.Contoso/employees`

See more details on [different Azure Resource Manager resource type here.](https://azure.github.io/typespec-azure/docs/howtos/ARM/resource-type)

```typespec
@Azure.ResourceManager.subscriptionResource
```

##### Target

`Model`

##### Parameters

None

#### `@tenantResource`

`@tenantResource` marks an Azure Resource Manager resource model as a Tenant resource/Root resource/Top-Level resource.

Tenant resources have REST API paths like:
`/provider/Microsoft.Contoso/FooResources`

See more details on [different Azure Resource Manager resource type here.](https://azure.github.io/typespec-azure/docs/howtos/ARM/resource-type)

```typespec
@Azure.ResourceManager.tenantResource
```

##### Target

`Model`

##### Parameters

None

#### `@useLibraryNamespace`

Declare the Azure Resource Manager library namespaces used in this provider.
This allows sharing Azure Resource Manager resource types across specifications

```typespec
@Azure.ResourceManager.useLibraryNamespace(...namespaces: Namespace[])
```

##### Target

`Namespace`

##### Parameters

| Name       | Type          | Description                                                              |
| ---------- | ------------- | ------------------------------------------------------------------------ |
| namespaces | `Namespace[]` | The namespaces of Azure Resource Manager libraries used in this provider |

### Azure.ResourceManager.BaseTypes

- [`@azureBaseType`](#@azurebasetype)

#### `@azureBaseType`

`@azureBaseType` marks an Azure Resource Manager resource properties model as implementing
a base type. Base types define structured constraints including required and
optional properties that conforming resources must implement.

This decorator may be applied multiple times to indicate conformance to
multiple base types. Duplicate entries are ignored.

```typespec
@Azure.ResourceManager.BaseTypes.azureBaseType(baseType: valueof Azure.ResourceManager.BaseTypes.BaseTypeInfo)
```

##### Target

`Model`

##### Parameters

| Name     | Type                                    | Description                                           |
| -------- | --------------------------------------- | ----------------------------------------------------- |
| baseType | [valueof `BaseTypeInfo`](#basetypeinfo) | The base type specification this resource implements. |

##### Examples

```typespec
// Agent definition and properties using the Appliance deployment model
model ContosoApplianceDefinition is AgentDefinitionAppliance<true>;
model ContosoApplianceProperties is AgentPropertiesAppliance<ContosoApplianceDefinition> {
  ...DefaultProvisioningStateProperty;
}

// The @azureBaseType decorator marks the resource as conforming to the Agent base type.
// (The Agent template applies this automatically, but it can also be applied directly.)
@azureBaseType(#{ baseType: BaseType.Agent, version: "2026-04-01" })
model ContosoApplianceAgent is TrackedResource<ContosoApplianceProperties> {
  ...ResourceNameParameter<ContosoApplianceAgent>;
}
```

### Azure.ResourceManager.Legacy

- [`@armExternalType`](#@armexternaltype)
- [`@armOperationRoute`](#@armoperationroute)
- [`@customAzureResource`](#@customazureresource)
- [`@externalTypeRef`](#@externaltyperef)
- [`@feature`](#@feature)
- [`@featureOptions`](#@featureoptions)
- [`@features`](#@features)
- [`@nonStandardResource`](#@nonstandardresource)
- [`@nonStandardResourceOperation`](#@nonstandardresourceoperation)
- [`@renamePathParameter`](#@renamepathparameter)

#### `@armExternalType`

Signifies that a Resource is represented using a library type in generated SDKs.

```typespec
@Azure.ResourceManager.Legacy.armExternalType
```

##### Target

The model to that is an external resource
`Model`

##### Parameters

None

#### `@armOperationRoute`

Signifies that an operation is an Azure Resource Manager operation
and optionally associates the operation with a route template.

```typespec
@Azure.ResourceManager.Legacy.armOperationRoute(route?: valueof Azure.ResourceManager.Legacy.ArmOperationOptions)
```

##### Target

The operation to associate the model with
`Operation`

##### Parameters

| Name  | Type                                                  | Description                                    |
| ----- | ----------------------------------------------------- | ---------------------------------------------- |
| route | [valueof `ArmOperationOptions`](#armoperationoptions) | Optional route to associate with the operation |

#### `@customAzureResource`

This decorator is used on resources that do not satisfy the definition of a resource
but need to be identified as such.

```typespec
@Azure.ResourceManager.Legacy.customAzureResource(options?: valueof Azure.ResourceManager.Legacy.CustomResourceOptions)
```

##### Target

`Model`

##### Parameters

| Name    | Type                                                      | Description                                          |
| ------- | --------------------------------------------------------- | ---------------------------------------------------- |
| options | [valueof `CustomResourceOptions`](#customresourceoptions) | Options for customizing the behavior of the resource |

#### `@externalTypeRef`

Specify an external reference that should be used when emitting this type.

```typespec
@Azure.ResourceManager.Legacy.externalTypeRef(jsonRef: valueof string)
```

##### Target

`Model | ModelProperty`

##### Parameters

| Name    | Type             | Description                                                   |
| ------- | ---------------- | ------------------------------------------------------------- |
| jsonRef | `valueof string` | External reference(e.g. "../../common.json#/definitions/Foo") |

#### `@feature`

Decorator to associate a feature with a model, interface, or namespace

```typespec
@Azure.ResourceManager.Legacy.feature(featureName: EnumMember)
```

##### Target

The target to associate the feature with
`Model | Operation | Interface | Namespace`

##### Parameters

| Name        | Type         | Description                              |
| ----------- | ------------ | ---------------------------------------- |
| featureName | `EnumMember` | The feature to associate with the target |

#### `@featureOptions`

Decorator to define options for a specific feature

```typespec
@Azure.ResourceManager.Legacy.featureOptions(options: valueof Azure.ResourceManager.Legacy.ArmFeatureOptions)
```

##### Target

The enum member that represents the feature
`EnumMember`

##### Parameters

| Name    | Type                                              | Description                 |
| ------- | ------------------------------------------------- | --------------------------- |
| options | [valueof `ArmFeatureOptions`](#armfeatureoptions) | The options for the feature |

#### `@features`

Decorator to define a set of features

```typespec
@Azure.ResourceManager.Legacy.features(features: Enum)
```

##### Target

The service namespace
`Namespace`

##### Parameters

| Name     | Type   | Description                         |
| -------- | ------ | ----------------------------------- |
| features | `Enum` | The enum that contains the features |

#### `@nonStandardResource`

Registers a model as an Azure Resource Manager resource without requiring the model to follow
the standard resource shape. The model's properties, the visibility of its `name` property
and its emitted schema are left unchanged.

ARM operation templates can use a decorated model without requiring it to extend a
standard resource model. Other template requirements still apply.

This decorator should only be used to describe existing stable APIs whose resource models
cannot be expressed using the standard resource templates without a breaking change.
New resources should use `TrackedResource`, `ProxyResource` or `ExtensionResource`.

If the model has a `name` property with `@key` and `@segment` decorators, those are used as the
resource name parameter and resource type segment. Otherwise, this information comes from the
resource operations associated with the model.

```typespec
@Azure.ResourceManager.Legacy.nonStandardResource(options?: valueof Azure.ResourceManager.Legacy.NonStandardResourceOptions)
```

##### Target

The model to register as a resource
`Model`

##### Parameters

| Name    | Type                                                                | Description                                          |
| ------- | ------------------------------------------------------------------- | ---------------------------------------------------- |
| options | [valueof `NonStandardResourceOptions`](#nonstandardresourceoptions) | Options for customizing the behavior of the resource |

##### Examples

```typespec
@Azure.ResourceManager.Legacy.nonStandardResource(#{ isAzureResource: true })
model Widget {
  @key("widgetName")
  @segment("widgets")
  @path
  name: string;

  properties?: WidgetProperties;
}
```

#### `@nonStandardResourceOperation`

Overrides the ARM resource metadata associated with an operation.

```typespec
@Azure.ResourceManager.Legacy.nonStandardResourceOperation(resourceType: Model, options: valueof Azure.ResourceManager.Legacy.NonStandardResourceOperationOptions)
```

##### Target

The operation to associate with the resource.
`Operation`

##### Parameters

| Name         | Type                                                                                  | Description                      |
| ------------ | ------------------------------------------------------------------------------------- | -------------------------------- |
| resourceType | `Model`                                                                               | The associated resource model.   |
| options      | [valueof `NonStandardResourceOperationOptions`](#nonstandardresourceoperationoptions) | ARM resource operation metadata. |

#### `@renamePathParameter`

Renames a path parameter in an Azure Resource Manager operation.

```typespec
@Azure.ResourceManager.Legacy.renamePathParameter(sourceParameterName: valueof string, targetParameterName: valueof string)
```

##### Target

The operation or interface to modify
`Operation`

##### Parameters

| Name                | Type             | Description                         |
| ------------------- | ---------------- | ----------------------------------- |
| sourceParameterName | `valueof string` | The name of the parameter to rename |
| targetParameterName | `valueof string` | The new name for the parameter      |
