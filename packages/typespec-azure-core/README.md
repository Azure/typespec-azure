# @azure-tools/typespec-azure-core

TypeSpec Azure Core library

## Install

```bash
npm install @azure-tools/typespec-azure-core
```

## Usage

Add the following in `tspconfig.yaml`:

```yaml
linter:
  extends:
    - "@azure-tools/typespec-azure-core/all"
```

## RuleSets

Available ruleSets:

- `@azure-tools/typespec-azure-core/all`
- `@azure-tools/typespec-azure-core/canonical-versioning`

## Rules

| Name                                                                                                                                                                                         | Description                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@azure-tools/typespec-azure-core/operation-missing-api-version`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/operation-missing-api-version)                     | Operations need an api version parameter.                                                                                                            |
| [`@azure-tools/typespec-azure-core/auth-required`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/auth-required)                                                     | Enforce service authentication.                                                                                                                      |
| [`@azure-tools/typespec-azure-core/request-body-problem`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/request-body-problem)                                       | Request body should not be of raw array type.                                                                                                        |
| [`@azure-tools/typespec-azure-core/byos`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/byos)                                                                       | Use the BYOS pattern recommended for Azure Services.                                                                                                 |
| [`@azure-tools/typespec-azure-core/casing-style`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/casing-style)                                                       | Ensure proper casing style.                                                                                                                          |
| [`@azure-tools/typespec-azure-core/composition-over-inheritance`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/composition-over-inheritance)                       | Check that if a model is used in an operation and has derived models that it has a discriminator or recommend to use composition via spread or `is`. |
| [`@azure-tools/typespec-azure-core/use-known-enum-default`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/use-known-enum-default)                                   | Defaults for extensible enums should be one of their declared values.                                                                                |
| [`@azure-tools/typespec-azure-core/no-boolean`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-boolean)                                                           | Boolean properties should use descriptive extensible enums when semantic values matter.                                                              |
| [`@azure-tools/typespec-azure-core/known-encoding`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/known-encoding)                                                   | Check for supported encodings.                                                                                                                       |
| [`@azure-tools/typespec-azure-core/long-running-polling-operation-required`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/long-running-polling-operation-required) | Long-running operations should have a linked polling operation.                                                                                      |
| [`@azure-tools/typespec-azure-core/no-case-mismatch`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-case-mismatch)                                               | Validate that no two types have the same name with different casing.                                                                                 |
| [`@azure-tools/typespec-azure-core/no-closed-literal-union`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-closed-literal-union)                                 | Unions of literals should include the base scalar type to mark them as open enum.                                                                    |
| [`@azure-tools/typespec-azure-core/no-enum`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-enum)                                                                 | Azure services should not use enums.                                                                                                                 |
| [`@azure-tools/typespec-azure-core/no-error-status-codes`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-error-status-codes)                                     | Recommend using the error response defined by Azure REST API guidelines.                                                                             |
| [`@azure-tools/typespec-azure-core/no-explicit-routes-resource-ops`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-explicit-routes-resource-ops)                 | The @route decorator should not be used on standard resource operation signatures.                                                                   |
| [`@azure-tools/typespec-azure-core/non-breaking-versioning`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/non-breaking-versioning)                                 | Check that only backward compatible versioning change are done to a service.                                                                         |
| [`@azure-tools/typespec-azure-core/no-generic-numeric`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-generic-numeric)                                           | Don't use generic types. Use more specific types instead.                                                                                            |
| [`@azure-tools/typespec-azure-core/no-nullable`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-nullable)                                                         | Use `?` for optional properties.                                                                                                                     |
| [`@azure-tools/typespec-azure-core/no-offsetdatetime`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-offsetdatetime)                                             | Prefer using `utcDateTime` when representing a datetime unless an offset is necessary.                                                               |
| [`@azure-tools/typespec-azure-core/no-response-body`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-response-body)                                               | Ensure that the body is set correctly for the response type.                                                                                         |
| [`@azure-tools/typespec-azure-core/no-rpc-path-params`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-rpc-path-params)                                           | Operations defined using RpcOperation should not have path parameters.                                                                               |
| [`@azure-tools/typespec-azure-core/no-openapi`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-openapi)                                                           | Azure specs should not be using decorators from @typespec/openapi or @azure-tools/typespec-autorest                                                  |
| [`@azure-tools/typespec-azure-core/no-unnamed-types`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-unnamed-types)                                               | Azure services should not have anonymous models, union expressions, enum expressions, or scalar expressions. Define them as named declarations.      |
| [`@azure-tools/typespec-azure-core/no-header-explode`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-header-explode)                                             | It is recommended to serialize header parameter without explode: true                                                                                |
| [`@azure-tools/typespec-azure-core/no-localized-doc-links`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-localized-doc-links)                                   | Documentation links must not force a locale.                                                                                                         |
| [`@azure-tools/typespec-azure-core/no-redundant-summary`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-redundant-summary)                                       | Summary must not repeat the documentation.                                                                                                           |
| [`@azure-tools/typespec-azure-core/no-request-body`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-request-body)                                                 | GET and DELETE operations must not have a request body.                                                                                              |
| [`@azure-tools/typespec-azure-core/no-format`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-format)                                                             | Azure services should not use the `@format` decorator.                                                                                               |
| [`@azure-tools/typespec-azure-core/no-multiple-discriminator`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-multiple-discriminator)                             | Classes should have at most one discriminator.                                                                                                       |
| [`@azure-tools/typespec-azure-core/no-rest-library-interfaces`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-rest-library-interfaces)                           | Resource interfaces from the TypeSpec.Rest.Resource library are incompatible with Azure.Core.                                                        |
| [`@azure-tools/typespec-azure-core/no-unknown`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-unknown)                                                           | Azure services must not have properties of type `unknown`.                                                                                           |
| [`@azure-tools/typespec-azure-core/bad-record-type`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/bad-record-type)                                                 | Identify bad record definitions.                                                                                                                     |
| [`@azure-tools/typespec-azure-core/documentation-required`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/documentation-required)                                   | Require meaningful documentation over enums, models, and operations.                                                                                 |
| [`@azure-tools/typespec-azure-core/key-visibility-required`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/key-visibility-required)                                 | Key properties need to have a Lifecycle visibility setting.                                                                                          |
| [`@azure-tools/typespec-azure-core/response-schema-problem`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/response-schema-problem)                                 | Warn about operations having multiple non-error response schemas.                                                                                    |
| [`@azure-tools/typespec-azure-core/rpc-operation-request-body`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/rpc-operation-request-body)                           | Warning for RPC body problems.                                                                                                                       |
| [`@azure-tools/typespec-azure-core/spread-discriminated-model`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/spread-discriminated-model)                           | Check a model with a discriminator has not been used in composition.                                                                                 |
| [`@azure-tools/typespec-azure-core/use-standard-names`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/use-standard-names)                                           | Use recommended names for operations.                                                                                                                |
| [`@azure-tools/typespec-azure-core/use-standard-operations`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/use-standard-operations)                                 | Operations should be defined using a signature from the Azure.Core namespace.                                                                        |
| [`@azure-tools/typespec-azure-core/no-string-discriminator`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-string-discriminator)                                 | Azure services discriminated models should define the discriminated property as an extensible union.                                                 |
| [`@azure-tools/typespec-azure-core/require-versioned`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/require-versioned)                                             | Azure services should use the versioning library.                                                                                                    |
| [`@azure-tools/typespec-azure-core/friendly-name`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/friendly-name)                                                     | Ensures that @friendlyName is used as intended.                                                                                                      |
| [`@azure-tools/typespec-azure-core/no-private-usage`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-private-usage)                                               | Verify that elements inside Private namespace are not referenced.                                                                                    |
| [`@azure-tools/typespec-azure-core/no-legacy-usage`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-legacy-usage)                                                 | Linter warning against using elements from the Legacy namespace                                                                                      |
| [`@azure-tools/typespec-azure-core/no-query-explode`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-query-explode)                                               | It is recommended to serialize query parameter without explode: true                                                                                 |
| [`@azure-tools/typespec-azure-core/no-route-parameter-name-mismatch`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-route-parameter-name-mismatch)               | Ensure that operations with the same path use consistent path parameter names.                                                                       |
| [`@azure-tools/typespec-azure-core/no-openapi-client-extensions`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-openapi-client-extensions)                       | Azure specs should not use @typespec/openapi @extension to emit client-altering x-ms-* extensions                                                    |
| [`@azure-tools/typespec-azure-core/list-operation-missing-200-response`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/list-operation-missing-200-response)         | List operations must define a 200 response.                                                                                                          |

## Decorators

### Azure.Core

- [`@azureServiceConfigurations`](#@azureserviceconfigurations)
- [`@breakingChangeJustification`](#@breakingchangejustification)
- [`@finalLocation`](#@finallocation)
- [`@finalOperation`](#@finaloperation)
- [`@lroCanceled`](#@lrocanceled)
- [`@lroErrorResult`](#@lroerrorresult)
- [`@lroFailed`](#@lrofailed)
- [`@lroResult`](#@lroresult)
- [`@lroStatus`](#@lrostatus)
- [`@lroSucceeded`](#@lrosucceeded)
- [`@operationLink`](#@operationlink)
- [`@pollingLocation`](#@pollinglocation)
- [`@pollingOperation`](#@pollingoperation)
- [`@pollingOperationParameter`](#@pollingoperationparameter)
- [`@previewVersion`](#@previewversion)
- [`@uniqueItems`](#@uniqueitems)
- [`@useFinalStateVia`](#@usefinalstatevia)

#### `@azureServiceConfigurations`

Pairs named HTTP server endpoints with OAuth authentication configurations.

Requires a `public` configuration, which is always the default regardless of declaration order. Calls `@server` for each configuration, with `public` first, and exposes the combined OR of HTTP authentication requirements. Existing AND groups and credential alternatives are preserved.

The HTTP view exposes servers and auth alternatives independently. Azure Core metadata retains their pairing and the `public` default for SDK generation.

Every configuration must include OAuth2, but OAuth flows, URLs, scopes, and authentication requirements may differ between configurations. Use ordinary HTTP authentication models. Do not combine this decorator with `@server` or `@useAuth` on the same namespace.

OAuth URL metadata does not change a caller-owned credential's authority or tenant.

Use `AzureServiceConfigurations` for standard Azure clouds (`public`, `government`, and `china`), or `Record<AzureServiceConfiguration>` when declaring custom or sovereign clouds. Use `typeref(...)` to reference authentication types and endpoint parameter models. Enable the experimental `typeref` compiler feature in the consuming project's `tspconfig.yaml`:

```yaml
kind: project
features:
  - typeref
```

```typespec
@Azure.Core.azureServiceConfigurations(configurations: valueof Azure.Core.AzureServiceConfigurations | Record<Azure.Core.AzureServiceConfiguration>)
```

##### Target

The namespace using these configurations.
`Namespace`

##### Parameters

| Name           | Type                                                                                            | Description                                                                                                                                                                                                                               |
| -------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| configurations | `valueof Azure.Core.AzureServiceConfigurations \| Record<Azure.Core.AzureServiceConfiguration>` | The named endpoint and authentication configurations. Use `AzureServiceConfigurations` for standard Azure clouds (`public`, `government`, and `china`), or `Record<AzureServiceConfiguration>` when declaring custom or sovereign clouds. |

##### Examples

```typespec
model PublicAuth is AadOauth2Auth<
  ["https://api.loganalytics.io/.default"],
  "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
  "https://login.microsoftonline.com/common/oauth2/v2.0/token"
>;
model GovernmentAuth is AadOauth2Auth<
  ["https://api.loganalytics.us/.default"],
  "https://login.microsoftonline.us/common/oauth2/v2.0/authorize",
  "https://login.microsoftonline.us/common/oauth2/v2.0/token"
>;

const Configurations: AzureServiceConfigurations = #{
  public: #{ endpoint: "https://api.loganalytics.io", authentication: typeref(PublicAuth) },
  government: #{ endpoint: "https://api.loganalytics.us", authentication: typeref(GovernmentAuth) },
};

@service
@azureServiceConfigurations(Configurations)
namespace Logs {
  @get op query(): string;
}
```

###### Parameterized endpoint

Declare endpoint parameters inline with `parameters: typeref({ ... })`, using the same property types and defaults as `@server`. Here, `account` is required and `region` defaults to `"westus"`.

```typespec
import "@typespec/http";
import "@azure-tools/typespec-azure-core";

using TypeSpec.Http;
using Azure.Core;

model ServiceAuth is AadOauth2Auth<["https://example.com/.default"]>;

const Configurations: AzureServiceConfigurations = #{
  public: #{
    endpoint: "https://{account}.{region}.example.com",
    authentication: typeref(ServiceAuth),
    parameters: typeref({
      @doc("Account name.")
      account: string,

      @doc("Deployment region.")
      region?: string = "westus",
    }),
    description: "Regional service endpoint",
  },
};

@service
@azureServiceConfigurations(Configurations)
namespace RegionalService {
  @get op read(): string;
}
```

#### `@breakingChangeJustification`

Records an in-code justification for a breaking change that has already been approved.

The decorator does not grant approval. When comparing different API versions,
the breaking-change tool uses the justification to suppress matching findings.

```typespec
@Azure.Core.breakingChangeJustification(reason: valueof string, options?: valueof Azure.Core.BreakingChangeJustificationOptions)
```

##### Target

`Model | ModelProperty | Operation | Enum | EnumMember | Union | UnionVariant | Scalar | Interface | Namespace`

##### Parameters

| Name    | Type                                                                                | Description                                                                                            |
| ------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| reason  | `valueof string`                                                                    | A required explanation of why the breaking change was approved.                                        |
| options | [valueof `BreakingChangeJustificationOptions`](#breakingchangejustificationoptions) | Optional filters (`kind`, `since`, and `path`) that limit which findings the justification applies to. |

#### `@finalLocation`

Identifies a ModelProperty as containing the final location for the operation result.

```typespec
@Azure.Core.finalLocation(finalResult?: Model | unknown | void)
```

##### Target

`ModelProperty`

##### Parameters

| Name        | Type                       | Description                                                                                                                                                        |
| ----------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| finalResult | `Model \| unknown \| void` | Sets the expected return value for the final result. Overrides<br />any value provided in the decorated property, if the property uses ResourceLocation<Resource>. |

#### `@finalOperation`

Identifies that an operation is the final operation for an LRO.

```typespec
@Azure.Core.finalOperation(linkedOperation: Operation, parameters?: {})
```

##### Target

`Operation`

##### Parameters

| Name            | Type        | Description                                                                                                               |
| --------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------- |
| linkedOperation | `Operation` | The linked Operation                                                                                                      |
| parameters      | `{}`        | Map of `RequestParameter<Name>` and/or `ResponseProperty<Name>` that will<br />be passed to the linked operation request. |

#### `@lroCanceled`

Used for custom StatusMonitor implementation.
Identifies an EnumMember as a long-running "Canceled" terminal state.

```typespec
@Azure.Core.lroCanceled
```

##### Target

`EnumMember | UnionVariant`

##### Parameters

None

#### `@lroErrorResult`

Used for custom StatusMonitor implementation.
Identifies a model property of a StatusMonitor as containing the result
of a long-running operation that terminates unsuccessfully (Failed).

```typespec
@Azure.Core.lroErrorResult
```

##### Target

`ModelProperty`

##### Parameters

None

#### `@lroFailed`

Used for custom StatusMonitor implementation.
Identifies an enum member as a long-running "Failed" terminal state.

```typespec
@Azure.Core.lroFailed
```

##### Target

`EnumMember | UnionVariant`

##### Parameters

None

#### `@lroResult`

Used for custom StatusMonitor implementation.
Identifies a model property of a StatusMonitor as containing the result
of a long-running operation that terminates successfully (Succeeded).

```typespec
@Azure.Core.lroResult
```

##### Target

`ModelProperty`

##### Parameters

None

#### `@lroStatus`

Used for custom StatusMonitor implementation.
Identifies an Enum or ModelProperty as containing long-running operation
status.

```typespec
@Azure.Core.lroStatus
```

##### Target

`Enum | Union | ModelProperty`

##### Parameters

None

#### `@lroSucceeded`

Used for custom StatusMonitor implementation.
Identifies an EnumMember as a long-running "Succeeded" terminal state.

```typespec
@Azure.Core.lroSucceeded
```

##### Target

`EnumMember | UnionVariant`

##### Parameters

None

#### `@operationLink`

Identifies an operation that is linked to the target operation.

```typespec
@Azure.Core.operationLink(linkedOperation: Operation, linkType: valueof string, parameters?: {})
```

##### Target

`Operation`

##### Parameters

| Name            | Type             | Description                                                                                                               |
| --------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| linkedOperation | `Operation`      | The linked Operation                                                                                                      |
| linkType        | `valueof string` | A string indicating the role of the linked operation                                                                      |
| parameters      | `{}`             | Map of `RequestParameter<Name>` and/or `ResponseProperty<Name>` that will<br />be passed to the linked operation request. |

#### `@pollingLocation`

Identifies a model property as containing the location to poll for operation state.

```typespec
@Azure.Core.pollingLocation(options?: Azure.Core.PollingOptions)
```

##### Target

`ModelProperty`

##### Parameters

| Name    | Type                                | Description                                                                                                                                                                                  |
| ------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| options | [`PollingOptions`](#pollingoptions) | PollingOptions for the poller pointed to by this link. Overrides<br />settings derived from property value it is decorating, if the value of the<br />property is ResourceLocation<Resource> |

#### `@pollingOperation`

Identifies that an operation is a polling operation for an LRO.

```typespec
@Azure.Core.pollingOperation(linkedOperation: Operation, parameters?: {})
```

##### Target

`Operation`

##### Parameters

| Name            | Type        | Description                                                                                                               |
| --------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------- |
| linkedOperation | `Operation` | The linked Operation                                                                                                      |
| parameters      | `{}`        | Map of `RequestParameter<Name>` and/or `ResponseProperty<Name>` that will<br />be passed to the linked operation request. |

#### `@pollingOperationParameter`

Used to define how to call custom polling operations for long-running operations.

```typespec
@Azure.Core.pollingOperationParameter(targetParameter?: ModelProperty | string)
```

##### Target

`ModelProperty`

##### Parameters

| Name            | Type                      | Description                                                                                                                                                                                        |
| --------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| targetParameter | `ModelProperty \| string` | A reference to the polling operation parameter this parameter<br />provides a value for, or the name of that parameter. The default value is the name of<br />the decorated parameter or property. |

#### `@previewVersion`

Decorator that marks a Version EnumMember as a preview version.
This is used to indicate that the version is not yet stable and may change in future releases.

```typespec
@Azure.Core.previewVersion
```

##### Target

The EnumMember that represents the preview version.
`EnumMember`

##### Parameters

None

##### Examples

```typespec
@versioned(Versions)
@service(#{ title: "Widget Service" })
namespace DemoService;

enum Versions {
  v1,
  v2,

  @previewVersion
  v3Preview,
}
```

#### `@uniqueItems`

Specifies that an array model or array-typed property should contain only unique items.

```typespec
@Azure.Core.uniqueItems
```

##### Target

`ModelProperty | Model`

##### Parameters

None

#### `@useFinalStateVia`

Overrides the final state value for an operation

Header-based values require the corresponding header in an operation response.
Add it through the operation template's header customization parameter or the response model.

```typespec
@Azure.Core.useFinalStateVia(finalState: valueof "original-uri" | "operation-location" | "location" | "azure-async-operation")
```

##### Target

`Operation`

##### Parameters

| Name       | Type                                                                                      | Description                   |
| ---------- | ----------------------------------------------------------------------------------------- | ----------------------------- |
| finalState | `valueof "original-uri" \| "operation-location" \| "location" \| "azure-async-operation"` | The desired final state value |

### Azure.Core.Foundations

- [`@omitKeyProperties`](#@omitkeyproperties)
- [`@requestParameter`](#@requestparameter)
- [`@responseProperty`](#@responseproperty)

#### `@omitKeyProperties`

Deletes any key properties from the model.

```typespec
@Azure.Core.Foundations.omitKeyProperties
```

##### Target

`Model`

##### Parameters

None

#### `@requestParameter`

Identifies a property on a request model that serves as a linked operation parameter.

```typespec
@Azure.Core.Foundations.requestParameter(name: valueof string)
```

##### Target

`Model`

##### Parameters

| Name | Type             | Description                 |
| ---- | ---------------- | --------------------------- |
| name | `valueof string` | Property name on the target |

#### `@responseProperty`

Identifies a property on _all_ non-error response models that serve as a linked operation parameter.

```typespec
@Azure.Core.Foundations.responseProperty(name: valueof string)
```

##### Target

`Model`

##### Parameters

| Name | Type             | Description                 |
| ---- | ---------------- | --------------------------- |
| name | `valueof string` | Property name on the target |

### Azure.Core.Legacy

- [`@overrideApiVersion`](#@overrideapiversion)

#### `@overrideApiVersion`

Overrides the API-version wire value used for operations within a namespace or interface.

The value is opaque and does not need to be declared by the service version enum. The override
is inherited by enclosed namespaces, interfaces, and operations, with the nearest override taking
precedence.

This decorator is considered legacy functionality and should only be used to preserve
compatibility with an existing SDK.

```typespec
@Azure.Core.Legacy.overrideApiVersion(version: valueof string)
```

##### Target

The namespace or interface whose operations use the API-version override.
`Namespace | Interface`

##### Parameters

| Name    | Type             | Description                           |
| ------- | ---------------- | ------------------------------------- |
| version | `valueof string` | The non-empty API-version wire value. |

##### Examples

###### Override an interface API version

```typespec
@Azure.Core.Legacy.overrideApiVersion("2021-11-01")
interface Widgets {
  get(): void;
}
```

### Azure.Core.Traits

- [`@trait`](#@trait)
- [`@traitAdded`](#@traitadded)
- [`@traitContext`](#@traitcontext)
- [`@traitLocation`](#@traitlocation)

#### `@trait`

`@trait` marks a model type as representing a 'trait' and performs basic validation
checks.

```typespec
@Azure.Core.Traits.trait(traitName?: valueof string)
```

##### Target

The model type to mark as a trait.
`Model`

##### Parameters

| Name      | Type             | Description                                                                                        |
| --------- | ---------------- | -------------------------------------------------------------------------------------------------- |
| traitName | `valueof string` | An optional name to uniquely identify the trait. If unspecified,<br />the model type name is used. |

#### `@traitAdded`

Sets the version for when the trait was added to the specification. Can be applied
to either a trait model type or its envelope property.

```typespec
@Azure.Core.Traits.traitAdded(addedVersion: EnumMember | null)
```

##### Target

`Model | ModelProperty`

##### Parameters

| Name         | Type                 | Description                                       |
| ------------ | -------------------- | ------------------------------------------------- |
| addedVersion | `EnumMember \| null` | The enum member representing the service version. |

#### `@traitContext`

`@traitContext` sets the applicable context for a trait on its envelope property.

```typespec
@Azure.Core.Traits.traitContext(contexts: EnumMember | Union | unknown)
```

##### Target

The trait envelope property where the context will be applied.
`ModelProperty`

##### Parameters

| Name     | Type                             | Description                                                                                |
| -------- | -------------------------------- | ------------------------------------------------------------------------------------------ |
| contexts | `EnumMember \| Union \| unknown` | An enum member or union of enum members representing the trait's<br />applicable contexts. |

#### `@traitLocation`

`@traitLocation` sets the applicable location for a trait on its envelope property.

```typespec
@Azure.Core.Traits.traitLocation(contexts: EnumMember)
```

##### Target

The trait envelope property where the context will be applied.
`ModelProperty`

##### Parameters

| Name     | Type         | Description                                                                                |
| -------- | ------------ | ------------------------------------------------------------------------------------------ |
| contexts | `EnumMember` | An enum member or union of enum members representing the trait's<br />applicable contexts. |
