---
title: "Decorators"
description: "Decorators exported by @azure-tools/typespec-azure-resource-manager"
toc_min_heading_level: 2
toc_max_heading_level: 3
llmstxt: true
---

## Azure.ResourceManager

### `@armCommonTypesVersion` {#@Azure.ResourceManager.armCommonTypesVersion}

This decorator is used either on a namespace or a version enum value to indicate
the version of the Azure Resource Manager common-types to use for refs in emitted Swagger files.

```typespec
@Azure.ResourceManager.armCommonTypesVersion(version: valueof string | EnumMember)
```

#### Target

`Namespace | EnumMember`

#### Parameters

| Name    | Type                           | Description                                                                                                                  |
| ------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| version | `valueof string \| EnumMember` | The Azure.ResourceManager.CommonTypes.Versions for the desired common-types version or an equivalent string value like "v5". |

### `@armLibraryNamespace` {#@Azure.ResourceManager.armLibraryNamespace}

`@armLibraryNamespace` designates a namespace as containing Azure Resource Manager Provider information.
This is used for library namespaces that define reusable ARM resource types that can be shared
across multiple provider specifications.

```typespec
@Azure.ResourceManager.armLibraryNamespace
```

#### Target

`Namespace`

#### Parameters

None

#### Examples

```typespec
@armLibraryNamespace
 namespace Microsoft.Contoso;
```

### `@armProviderNamespace` {#@Azure.ResourceManager.armProviderNamespace}

`@armProviderNamespace` sets the Azure Resource Manager provider name. It will default to use the
Namespace element value unless an override value is specified.

```typespec
@Azure.ResourceManager.armProviderNamespace(providerNamespace?: valueof string)
```

#### Target

`Namespace`

#### Parameters

| Name              | Type             | Description        |
| ----------------- | ---------------- | ------------------ |
| providerNamespace | `valueof string` | Provider namespace |

#### Examples

```typespec
@armProviderNamespace
 namespace Microsoft.Contoso;
```

```typespec
@armProviderNamespace("Microsoft.Contoso")
 namespace Microsoft.ContosoService;
```

### `@armProviderNameValue` {#@Azure.ResourceManager.armProviderNameValue}

`@armProviderNameValue` sets the provider namespace value on operations.
It is used internally to inject the correct provider namespace path segment
for resource operations in auto-generated routes.

```typespec
@Azure.ResourceManager.armProviderNameValue
```

#### Target

`Operation`

#### Parameters

None

### `@armResourceAction` {#@Azure.ResourceManager.armResourceAction}

Marks the operation as a custom action on a specific Azure Resource Manager resource type.
This decorator associates a POST action operation with its resource,
identifying the semantics of the operation as a resource action over a specific resource for documentation,
resource validation, and use by downstream emitters.

```typespec
@Azure.ResourceManager.armResourceAction(resourceModel: Model, resourceName?: valueof string)
```

#### Target

`Operation`

#### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

### `@armResourceCheckExistence` {#@Azure.ResourceManager.armResourceCheckExistence}

Marks the operation as being a check existence (HEAD) operation

```typespec
@Azure.ResourceManager.armResourceCheckExistence(resourceModel: Model, resourceName?: valueof string)
```

#### Target

`Operation`

#### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

### `@armResourceCollectionAction` {#@Azure.ResourceManager.armResourceCollectionAction}

Marks the operation as being a collection action that is not associated with a specific resource instance.
Collection actions are operations that act on a resource collection rather than a single resource,
such as `checkNameAvailability` or provider-level actions.

```typespec
@Azure.ResourceManager.armResourceCollectionAction
```

#### Target

`Operation`

#### Parameters

None

### `@armResourceCreateOrUpdate` {#@Azure.ResourceManager.armResourceCreateOrUpdate}

Marks the operation as a create or update (PUT) operation for a specific Azure Resource Manager resource type.
This decorator identifies the semantics of the operation as a CreateOrReplace lifecycle operation over a particular resource,
for use in documentation, resource validation, and downstream emitters.

```typespec
@Azure.ResourceManager.armResourceCreateOrUpdate(resourceModel: Model, resourceName?: valueof string)
```

#### Target

`Operation`

#### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

### `@armResourceDelete` {#@Azure.ResourceManager.armResourceDelete}

Marks the operation as a delete (DELETE) operation for a specific Azure Resource Manager resource type.
This decorator identifies the operation as a Delete lifecycle operation over the resource for us in documentation,
resource validation, and downstream emitters.

```typespec
@Azure.ResourceManager.armResourceDelete(resourceModel: Model, resourceName?: valueof string)
```

#### Target

`Operation`

#### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

### `@armResourceList` {#@Azure.ResourceManager.armResourceList}

Marks the operation as a list (GET collection) operation for a specific Azure Resource Manager resource type.
This decorator identifies the semantics of the operation as a collection list operation over a resource type and a particular scope for documentation,
resource validation, and downstream emitters.

```typespec
@Azure.ResourceManager.armResourceList(resourceModel: Model, resourceName?: valueof string)
```

#### Target

`Operation`

#### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

### `@armResourceOperations` {#@Azure.ResourceManager.armResourceOperations}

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

#### Target

`Interface`

#### Parameters

| Name                     | Type                                                                                                              | Description                                                                                       |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| resourceOperationOptions | `unknown` \| [valueof `ResourceOperationOptions`](./data-types.md#Azure.ResourceManager.ResourceOperationOptions) | Options for routing the operations in the interface and associating them with a specific resource |

### `@armResourceRead` {#@Azure.ResourceManager.armResourceRead}

Marks the operation as a read (GET) operation for a specific Azure Resource Manager resource type.
This decorator identifies the semantics of the operation as a Read lifecycle operation over a particular resource,
for use in documentation, resource validation, and downstream emitters.

```typespec
@Azure.ResourceManager.armResourceRead(resourceModel: Model, resourceName?: valueof string)
```

#### Target

`Operation`

#### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

### `@armResourceUpdate` {#@Azure.ResourceManager.armResourceUpdate}

Marks the operation as an update (PATCH) operation for a specific Azure Resource Manager resource type.
This decorator identifies the operation as an Update lifecycle operation over the resource for use in documentation,
resource validation, and downstream emitters.

```typespec
@Azure.ResourceManager.armResourceUpdate(resourceModel: Model, resourceName?: valueof string)
```

#### Target

`Operation`

#### Parameters

| Name          | Type             | Description                                                                                       |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| resourceModel | `Model`          | Resource model                                                                                    |
| resourceName  | `valueof string` | Optional. The name of the resource. If not provided, the name of the resource model will be used. |

### `@armVirtualResource` {#@Azure.ResourceManager.armVirtualResource}

This decorator is used on Azure Resource Manager resources that are not based on
Azure.ResourceManager common types. It marks a model as an ARM virtual resource,
which is useful for defining the scope of resources used only as parents for child resources, or scopes for extension resources.

```typespec
@Azure.ResourceManager.armVirtualResource(provider?: valueof string)
```

#### Target

`Model`

#### Parameters

| Name     | Type             | Description                                                         |
| -------- | ---------------- | ------------------------------------------------------------------- |
| provider | `valueof string` | Optional. The resource provider namespace for the virtual resource. |

### `@extensionResource` {#@Azure.ResourceManager.extensionResource}

`@extensionResource` marks an Azure Resource Manager resource model as an Extension resource.
Extension resource extends other resource types. URL path is appended
to another segment {scope} which refers to another Resource URL.

`{resourceUri}/providers/Microsoft.Contoso/accessPermissions`

See more details on [different Azure Resource Manager resource type here.](https://azure.github.io/typespec-azure/docs/howtos/ARM/resource-type)

```typespec
@Azure.ResourceManager.extensionResource
```

#### Target

`Model`

#### Parameters

None

### `@featureFile` {#@Azure.ResourceManager.featureFile}

Decorator to associate a feature file with a model, interface, or namespace

```typespec
@Azure.ResourceManager.featureFile(featureName: EnumMember)
```

#### Target

The target to associate the feature file with
`Model | Operation | Interface | Namespace`

#### Parameters

| Name        | Type         | Description                              |
| ----------- | ------------ | ---------------------------------------- |
| featureName | `EnumMember` | The feature to associate with the target |

### `@featureFileOptions` {#@Azure.ResourceManager.featureFileOptions}

Decorator to define options for a specific feature file

```typespec
@Azure.ResourceManager.featureFileOptions(options: valueof Azure.ResourceManager.ArmFeatureFileOptions)
```

#### Target

The enum member that represents the feature
`EnumMember`

#### Parameters

| Name    | Type                                                                                           | Description                      |
| ------- | ---------------------------------------------------------------------------------------------- | -------------------------------- |
| options | [valueof `ArmFeatureFileOptions`](./data-types.md#Azure.ResourceManager.ArmFeatureFileOptions) | The options for the feature file |

### `@featureFiles` {#@Azure.ResourceManager.featureFiles}

Decorator to define a set of feature files for splitting output

```typespec
@Azure.ResourceManager.featureFiles(features: Enum)
```

#### Target

The service namespace
`Namespace`

#### Parameters

| Name     | Type   | Description                         |
| -------- | ------ | ----------------------------------- |
| features | `Enum` | The enum that contains the features |

### `@identifiers` {#@Azure.ResourceManager.identifiers}

This decorator is used to indicate the identifying properties of objects in the array, e.g. size
The properties that are used as identifiers for the object needs to be provided as a list of strings.

```typespec
@Azure.ResourceManager.identifiers(properties: valueof string[])
```

#### Target

`ModelProperty | unknown[]`

#### Parameters

| Name       | Type               | Description                                                                                                         |
| ---------- | ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| properties | `valueof string[]` | The list of properties that are used as identifiers for the object. This needs to be provided as a list of strings. |

#### Examples

```typespec
model Pet {
 @identifiers(#["size"])
 dog: Dog;
}
```

### `@locationResource` {#@Azure.ResourceManager.locationResource}

`@locationResource` marks an Azure Resource Manager resource model as a location based resource.

**Deprecated**: This decorator is deprecated. Use `@parentResource` with `ArmLocationResource` instead.
See the [Location Resource sample](https://azure.github.io/typespec-azure/docs/samples/resource-manager/resource-types/location/)
for the recommended approach.

See more details on [different Azure Resource Manager resource type here.](https://azure.github.io/typespec-azure/docs/howtos/ARM/resource-type)

```typespec
@Azure.ResourceManager.locationResource
```

#### Target

`Model`

#### Parameters

None

### `@providerOperation` {#@Azure.ResourceManager.providerOperation}

Marks an operation as a provider operation rather than an operation on a resource.
Standard provider action and operations list templates apply this decorator automatically.
Use resource operation templates or decorators for operations on registered resource models.

```typespec
@Azure.ResourceManager.providerOperation
```

#### Target

`Operation`

#### Parameters

None

### `@resourceBaseType` {#@Azure.ResourceManager.resourceBaseType}

This decorator sets the base type of the given resource, indicating where in the
Azure Resource Manager hierarchy the resource is located.

```typespec
@Azure.ResourceManager.resourceBaseType(baseType: "Tenant" | "Subscription" | "ResourceGroup" | "Location" | "Extension")
```

#### Target

`Model`

#### Parameters

| Name     | Type                                                                         | Description                                                                                                            |
| -------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| baseType | `"Tenant" \| "Subscription" \| "ResourceGroup" \| "Location" \| "Extension"` | The built-in parent of the resource, this can be "Tenant", "Subscription", "ResourceGroup", "Location", or "Extension" |

### `@resourceGroupResource` {#@Azure.ResourceManager.resourceGroupResource}

`@resourceGroupResource` marks an Azure Resource Manager resource model as a resource group level resource.
This is the default option for Azure Resource Manager resources. It is provided for symmetry and clarity, and
you typically do not need to specify it.

`/subscription/{id}/resourcegroups/{rg}/providers/Microsoft.Contoso/employees`

See more details on [different Azure Resource Manager resource type here.](https://azure.github.io/typespec-azure/docs/howtos/ARM/resource-type)

```typespec
@Azure.ResourceManager.resourceGroupResource
```

#### Target

`Model`

#### Parameters

None

### `@singleton` {#@Azure.ResourceManager.singleton}

`@singleton` marks an Azure Resource Manager resource model as a singleton resource.

Singleton resources only have a single instance with a fixed key name.
`.../providers/Microsoft.Contoso/monthlyReports/default`

See more details on [different Azure Resource Manager resource type here.](https://azure.github.io/typespec-azure/docs/howtos/ARM/resource-type)

```typespec
@Azure.ResourceManager.singleton(keyValue?: valueof string | "default")
```

#### Target

`Model`

#### Parameters

| Name     | Type                          | Description                                                    |
| -------- | ----------------------------- | -------------------------------------------------------------- |
| keyValue | `valueof string \| "default"` | The name of the singleton resource. Default name is "default". |

### `@subscriptionResource` {#@Azure.ResourceManager.subscriptionResource}

`@subscriptionResource` marks an Azure Resource Manager resource model as a subscription resource.

Subscription resources have REST API paths like:
`/subscription/{id}/providers/Microsoft.Contoso/employees`

See more details on [different Azure Resource Manager resource type here.](https://azure.github.io/typespec-azure/docs/howtos/ARM/resource-type)

```typespec
@Azure.ResourceManager.subscriptionResource
```

#### Target

`Model`

#### Parameters

None

### `@tenantResource` {#@Azure.ResourceManager.tenantResource}

`@tenantResource` marks an Azure Resource Manager resource model as a Tenant resource/Root resource/Top-Level resource.

Tenant resources have REST API paths like:
`/provider/Microsoft.Contoso/FooResources`

See more details on [different Azure Resource Manager resource type here.](https://azure.github.io/typespec-azure/docs/howtos/ARM/resource-type)

```typespec
@Azure.ResourceManager.tenantResource
```

#### Target

`Model`

#### Parameters

None

### `@useLibraryNamespace` {#@Azure.ResourceManager.useLibraryNamespace}

Declare the Azure Resource Manager library namespaces used in this provider.
This allows sharing Azure Resource Manager resource types across specifications

```typespec
@Azure.ResourceManager.useLibraryNamespace(...namespaces: Namespace[])
```

#### Target

`Namespace`

#### Parameters

| Name       | Type          | Description                                                              |
| ---------- | ------------- | ------------------------------------------------------------------------ |
| namespaces | `Namespace[]` | The namespaces of Azure Resource Manager libraries used in this provider |

## Azure.ResourceManager.BaseTypes

### `@azureBaseType` {#@Azure.ResourceManager.BaseTypes.azureBaseType}

`@azureBaseType` marks an Azure Resource Manager resource properties model as implementing
a base type. Base types define structured constraints including required and
optional properties that conforming resources must implement.

This decorator may be applied multiple times to indicate conformance to
multiple base types. Duplicate entries are ignored.

```typespec
@Azure.ResourceManager.BaseTypes.azureBaseType(baseType: valueof Azure.ResourceManager.BaseTypes.BaseTypeInfo)
```

#### Target

`Model`

#### Parameters

| Name     | Type                                                                                   | Description                                           |
| -------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| baseType | [valueof `BaseTypeInfo`](./data-types.md#Azure.ResourceManager.BaseTypes.BaseTypeInfo) | The base type specification this resource implements. |

#### Examples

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

## Azure.ResourceManager.Legacy

### `@armExternalType` {#@Azure.ResourceManager.Legacy.armExternalType}

Signifies that a Resource is represented using a library type in generated SDKs.

```typespec
@Azure.ResourceManager.Legacy.armExternalType
```

#### Target

The model to that is an external resource
`Model`

#### Parameters

None

### `@armOperationRoute` {#@Azure.ResourceManager.Legacy.armOperationRoute}

Signifies that an operation is an Azure Resource Manager operation
and optionally associates the operation with a route template.

```typespec
@Azure.ResourceManager.Legacy.armOperationRoute(route?: valueof Azure.ResourceManager.Legacy.ArmOperationOptions)
```

#### Target

The operation to associate the model with
`Operation`

#### Parameters

| Name  | Type                                                                                              | Description                                    |
| ----- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| route | [valueof `ArmOperationOptions`](./data-types.md#Azure.ResourceManager.Legacy.ArmOperationOptions) | Optional route to associate with the operation |

### `@customAzureResource` {#@Azure.ResourceManager.Legacy.customAzureResource}

This decorator is used on resources that do not satisfy the definition of a resource
but need to be identified as such.

```typespec
@Azure.ResourceManager.Legacy.customAzureResource(options?: valueof Azure.ResourceManager.Legacy.CustomResourceOptions)
```

#### Target

`Model`

#### Parameters

| Name    | Type                                                                                                  | Description                                          |
| ------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| options | [valueof `CustomResourceOptions`](./data-types.md#Azure.ResourceManager.Legacy.CustomResourceOptions) | Options for customizing the behavior of the resource |

### `@externalTypeRef` {#@Azure.ResourceManager.Legacy.externalTypeRef}

Specify an external reference that should be used when emitting this type.

```typespec
@Azure.ResourceManager.Legacy.externalTypeRef(jsonRef: valueof string)
```

#### Target

`Model | ModelProperty`

#### Parameters

| Name    | Type             | Description                                                   |
| ------- | ---------------- | ------------------------------------------------------------- |
| jsonRef | `valueof string` | External reference(e.g. "../../common.json#/definitions/Foo") |

### `@feature` {#@Azure.ResourceManager.Legacy.feature}

Decorator to associate a feature with a model, interface, or namespace

```typespec
@Azure.ResourceManager.Legacy.feature(featureName: EnumMember)
```

#### Target

The target to associate the feature with
`Model | Operation | Interface | Namespace`

#### Parameters

| Name        | Type         | Description                              |
| ----------- | ------------ | ---------------------------------------- |
| featureName | `EnumMember` | The feature to associate with the target |

### `@featureOptions` {#@Azure.ResourceManager.Legacy.featureOptions}

Decorator to define options for a specific feature

```typespec
@Azure.ResourceManager.Legacy.featureOptions(options: valueof Azure.ResourceManager.Legacy.ArmFeatureOptions)
```

#### Target

The enum member that represents the feature
`EnumMember`

#### Parameters

| Name    | Type                                                                                          | Description                 |
| ------- | --------------------------------------------------------------------------------------------- | --------------------------- |
| options | [valueof `ArmFeatureOptions`](./data-types.md#Azure.ResourceManager.Legacy.ArmFeatureOptions) | The options for the feature |

### `@features` {#@Azure.ResourceManager.Legacy.features}

Decorator to define a set of features

```typespec
@Azure.ResourceManager.Legacy.features(features: Enum)
```

#### Target

The service namespace
`Namespace`

#### Parameters

| Name     | Type   | Description                         |
| -------- | ------ | ----------------------------------- |
| features | `Enum` | The enum that contains the features |

### `@nonStandardResource` {#@Azure.ResourceManager.Legacy.nonStandardResource}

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

#### Target

The model to register as a resource
`Model`

#### Parameters

| Name    | Type                                                                                                            | Description                                          |
| ------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| options | [valueof `NonStandardResourceOptions`](./data-types.md#Azure.ResourceManager.Legacy.NonStandardResourceOptions) | Options for customizing the behavior of the resource |

#### Examples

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

### `@nonStandardResourceOperation` {#@Azure.ResourceManager.Legacy.nonStandardResourceOperation}

Overrides the ARM resource metadata associated with an operation.

```typespec
@Azure.ResourceManager.Legacy.nonStandardResourceOperation(resourceType: Model, options: valueof Azure.ResourceManager.Legacy.NonStandardResourceOperationOptions)
```

#### Target

The operation to associate with the resource.
`Operation`

#### Parameters

| Name         | Type                                                                                                                              | Description                      |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| resourceType | `Model`                                                                                                                           | The associated resource model.   |
| options      | [valueof `NonStandardResourceOperationOptions`](./data-types.md#Azure.ResourceManager.Legacy.NonStandardResourceOperationOptions) | ARM resource operation metadata. |

### `@renamePathParameter` {#@Azure.ResourceManager.Legacy.renamePathParameter}

Renames a path parameter in an Azure Resource Manager operation.

```typespec
@Azure.ResourceManager.Legacy.renamePathParameter(sourceParameterName: valueof string, targetParameterName: valueof string)
```

#### Target

The operation or interface to modify
`Operation`

#### Parameters

| Name                | Type             | Description                         |
| ------------------- | ---------------- | ----------------------------------- |
| sourceParameterName | `valueof string` | The name of the parameter to rename |
| targetParameterName | `valueof string` | The new name for the parameter      |
