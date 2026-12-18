---
title: "Decorators"
description: "Decorators exported by @azure-tools/typespec-azure-core"
toc_min_heading_level: 2
toc_max_heading_level: 3
llmstxt: true
---

## Azure.Core

### `@azureServiceConfigurations` {#@Azure.Core.azureServiceConfigurations}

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

#### Target

The namespace using these configurations.
`Namespace`

#### Parameters

| Name           | Type                                                                                            | Description                                                                                                                                                                                                                               |
| -------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| configurations | `valueof Azure.Core.AzureServiceConfigurations \| Record<Azure.Core.AzureServiceConfiguration>` | The named endpoint and authentication configurations. Use `AzureServiceConfigurations` for standard Azure clouds (`public`, `government`, and `china`), or `Record<AzureServiceConfiguration>` when declaring custom or sovereign clouds. |

#### Examples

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

##### Parameterized endpoint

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

### `@breakingChangeJustification` {#@Azure.Core.breakingChangeJustification}

Records an in-code justification for a breaking change that has already been approved.

The decorator does not grant approval. When comparing different API versions,
the breaking-change tool uses the justification to suppress matching findings.

```typespec
@Azure.Core.breakingChangeJustification(reason: valueof string, options?: valueof Azure.Core.BreakingChangeJustificationOptions)
```

#### Target

`Model | ModelProperty | Operation | Enum | EnumMember | Union | UnionVariant | Scalar | Interface | Namespace`

#### Parameters

| Name    | Type                                                                                                          | Description                                                                                            |
| ------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| reason  | `valueof string`                                                                                              | A required explanation of why the breaking change was approved.                                        |
| options | [valueof `BreakingChangeJustificationOptions`](./data-types.md#Azure.Core.BreakingChangeJustificationOptions) | Optional filters (`kind`, `since`, and `path`) that limit which findings the justification applies to. |

### `@finalLocation` {#@Azure.Core.finalLocation}

Identifies a ModelProperty as containing the final location for the operation result.

```typespec
@Azure.Core.finalLocation(finalResult?: Model | unknown | void)
```

#### Target

`ModelProperty`

#### Parameters

| Name        | Type                       | Description                                                                                                                                                        |
| ----------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| finalResult | `Model \| unknown \| void` | Sets the expected return value for the final result. Overrides<br />any value provided in the decorated property, if the property uses ResourceLocation<Resource>. |

### `@finalOperation` {#@Azure.Core.finalOperation}

Identifies that an operation is the final operation for an LRO.

```typespec
@Azure.Core.finalOperation(linkedOperation: Operation, parameters?: {})
```

#### Target

`Operation`

#### Parameters

| Name            | Type        | Description                                                                                                               |
| --------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------- |
| linkedOperation | `Operation` | The linked Operation                                                                                                      |
| parameters      | `{}`        | Map of `RequestParameter<Name>` and/or `ResponseProperty<Name>` that will<br />be passed to the linked operation request. |

### `@lroCanceled` {#@Azure.Core.lroCanceled}

Used for custom StatusMonitor implementation.
Identifies an EnumMember as a long-running "Canceled" terminal state.

```typespec
@Azure.Core.lroCanceled
```

#### Target

`EnumMember | UnionVariant`

#### Parameters

None

### `@lroErrorResult` {#@Azure.Core.lroErrorResult}

Used for custom StatusMonitor implementation.
Identifies a model property of a StatusMonitor as containing the result
of a long-running operation that terminates unsuccessfully (Failed).

```typespec
@Azure.Core.lroErrorResult
```

#### Target

`ModelProperty`

#### Parameters

None

### `@lroFailed` {#@Azure.Core.lroFailed}

Used for custom StatusMonitor implementation.
Identifies an enum member as a long-running "Failed" terminal state.

```typespec
@Azure.Core.lroFailed
```

#### Target

`EnumMember | UnionVariant`

#### Parameters

None

### `@lroResult` {#@Azure.Core.lroResult}

Used for custom StatusMonitor implementation.
Identifies a model property of a StatusMonitor as containing the result
of a long-running operation that terminates successfully (Succeeded).

```typespec
@Azure.Core.lroResult
```

#### Target

`ModelProperty`

#### Parameters

None

### `@lroStatus` {#@Azure.Core.lroStatus}

Used for custom StatusMonitor implementation.
Identifies an Enum or ModelProperty as containing long-running operation
status.

```typespec
@Azure.Core.lroStatus
```

#### Target

`Enum | Union | ModelProperty`

#### Parameters

None

### `@lroSucceeded` {#@Azure.Core.lroSucceeded}

Used for custom StatusMonitor implementation.
Identifies an EnumMember as a long-running "Succeeded" terminal state.

```typespec
@Azure.Core.lroSucceeded
```

#### Target

`EnumMember | UnionVariant`

#### Parameters

None

### `@operationLink` {#@Azure.Core.operationLink}

Identifies an operation that is linked to the target operation.

```typespec
@Azure.Core.operationLink(linkedOperation: Operation, linkType: valueof string, parameters?: {})
```

#### Target

`Operation`

#### Parameters

| Name            | Type             | Description                                                                                                               |
| --------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| linkedOperation | `Operation`      | The linked Operation                                                                                                      |
| linkType        | `valueof string` | A string indicating the role of the linked operation                                                                      |
| parameters      | `{}`             | Map of `RequestParameter<Name>` and/or `ResponseProperty<Name>` that will<br />be passed to the linked operation request. |

### `@pollingLocation` {#@Azure.Core.pollingLocation}

Identifies a model property as containing the location to poll for operation state.

```typespec
@Azure.Core.pollingLocation(options?: Azure.Core.PollingOptions)
```

#### Target

`ModelProperty`

#### Parameters

| Name    | Type                                                          | Description                                                                                                                                                                                  |
| ------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| options | [`PollingOptions`](./data-types.md#Azure.Core.PollingOptions) | PollingOptions for the poller pointed to by this link. Overrides<br />settings derived from property value it is decorating, if the value of the<br />property is ResourceLocation<Resource> |

### `@pollingOperation` {#@Azure.Core.pollingOperation}

Identifies that an operation is a polling operation for an LRO.

```typespec
@Azure.Core.pollingOperation(linkedOperation: Operation, parameters?: {})
```

#### Target

`Operation`

#### Parameters

| Name            | Type        | Description                                                                                                               |
| --------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------- |
| linkedOperation | `Operation` | The linked Operation                                                                                                      |
| parameters      | `{}`        | Map of `RequestParameter<Name>` and/or `ResponseProperty<Name>` that will<br />be passed to the linked operation request. |

### `@pollingOperationParameter` {#@Azure.Core.pollingOperationParameter}

Used to define how to call custom polling operations for long-running operations.

```typespec
@Azure.Core.pollingOperationParameter(targetParameter?: ModelProperty | string)
```

#### Target

`ModelProperty`

#### Parameters

| Name            | Type                      | Description                                                                                                                                                                                        |
| --------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| targetParameter | `ModelProperty \| string` | A reference to the polling operation parameter this parameter<br />provides a value for, or the name of that parameter. The default value is the name of<br />the decorated parameter or property. |

### `@previewVersion` {#@Azure.Core.previewVersion}

Decorator that marks a Version EnumMember as a preview version.
This is used to indicate that the version is not yet stable and may change in future releases.

```typespec
@Azure.Core.previewVersion
```

#### Target

The EnumMember that represents the preview version.
`EnumMember`

#### Parameters

None

#### Examples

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

### `@uniqueItems` {#@Azure.Core.uniqueItems}

Specifies that an array model or array-typed property should contain only unique items.

```typespec
@Azure.Core.uniqueItems
```

#### Target

`ModelProperty | Model`

#### Parameters

None

### `@useFinalStateVia` {#@Azure.Core.useFinalStateVia}

Overrides the final state value for an operation

Header-based values require the corresponding header in an operation response.
Add it through the operation template's header customization parameter or the response model.

```typespec
@Azure.Core.useFinalStateVia(finalState: valueof "original-uri" | "operation-location" | "location" | "azure-async-operation")
```

#### Target

`Operation`

#### Parameters

| Name       | Type                                                                                      | Description                   |
| ---------- | ----------------------------------------------------------------------------------------- | ----------------------------- |
| finalState | `valueof "original-uri" \| "operation-location" \| "location" \| "azure-async-operation"` | The desired final state value |

## Azure.Core.Foundations

### `@omitKeyProperties` {#@Azure.Core.Foundations.omitKeyProperties}

Deletes any key properties from the model.

```typespec
@Azure.Core.Foundations.omitKeyProperties
```

#### Target

`Model`

#### Parameters

None

### `@requestParameter` {#@Azure.Core.Foundations.requestParameter}

Identifies a property on a request model that serves as a linked operation parameter.

```typespec
@Azure.Core.Foundations.requestParameter(name: valueof string)
```

#### Target

`Model`

#### Parameters

| Name | Type             | Description                 |
| ---- | ---------------- | --------------------------- |
| name | `valueof string` | Property name on the target |

### `@responseProperty` {#@Azure.Core.Foundations.responseProperty}

Identifies a property on _all_ non-error response models that serve as a linked operation parameter.

```typespec
@Azure.Core.Foundations.responseProperty(name: valueof string)
```

#### Target

`Model`

#### Parameters

| Name | Type             | Description                 |
| ---- | ---------------- | --------------------------- |
| name | `valueof string` | Property name on the target |

## Azure.Core.Legacy

### `@overrideApiVersion` {#@Azure.Core.Legacy.overrideApiVersion}

Overrides the API-version wire value used for operations within a namespace or interface.

The value is opaque and does not need to be declared by the service version enum. The override
is inherited by enclosed namespaces, interfaces, and operations, with the nearest override taking
precedence.

This decorator is considered legacy functionality and should only be used to preserve
compatibility with an existing SDK.

```typespec
@Azure.Core.Legacy.overrideApiVersion(version: valueof string)
```

#### Target

The namespace or interface whose operations use the API-version override.
`Namespace | Interface`

#### Parameters

| Name    | Type             | Description                           |
| ------- | ---------------- | ------------------------------------- |
| version | `valueof string` | The non-empty API-version wire value. |

#### Examples

##### Override an interface API version

```typespec
@Azure.Core.Legacy.overrideApiVersion("2021-11-01")
interface Widgets {
  get(): void;
}
```

## Azure.Core.Traits

### `@trait` {#@Azure.Core.Traits.trait}

`@trait` marks a model type as representing a 'trait' and performs basic validation
checks.

```typespec
@Azure.Core.Traits.trait(traitName?: valueof string)
```

#### Target

The model type to mark as a trait.
`Model`

#### Parameters

| Name      | Type             | Description                                                                                        |
| --------- | ---------------- | -------------------------------------------------------------------------------------------------- |
| traitName | `valueof string` | An optional name to uniquely identify the trait. If unspecified,<br />the model type name is used. |

### `@traitAdded` {#@Azure.Core.Traits.traitAdded}

Sets the version for when the trait was added to the specification. Can be applied
to either a trait model type or its envelope property.

```typespec
@Azure.Core.Traits.traitAdded(addedVersion: EnumMember | null)
```

#### Target

`Model | ModelProperty`

#### Parameters

| Name         | Type                 | Description                                       |
| ------------ | -------------------- | ------------------------------------------------- |
| addedVersion | `EnumMember \| null` | The enum member representing the service version. |

### `@traitContext` {#@Azure.Core.Traits.traitContext}

`@traitContext` sets the applicable context for a trait on its envelope property.

```typespec
@Azure.Core.Traits.traitContext(contexts: EnumMember | Union | unknown)
```

#### Target

The trait envelope property where the context will be applied.
`ModelProperty`

#### Parameters

| Name     | Type                             | Description                                                                                |
| -------- | -------------------------------- | ------------------------------------------------------------------------------------------ |
| contexts | `EnumMember \| Union \| unknown` | An enum member or union of enum members representing the trait's<br />applicable contexts. |

### `@traitLocation` {#@Azure.Core.Traits.traitLocation}

`@traitLocation` sets the applicable location for a trait on its envelope property.

```typespec
@Azure.Core.Traits.traitLocation(contexts: EnumMember)
```

#### Target

The trait envelope property where the context will be applied.
`ModelProperty`

#### Parameters

| Name     | Type         | Description                                                                                |
| -------- | ------------ | ------------------------------------------------------------------------------------------ |
| contexts | `EnumMember` | An enum member or union of enum members representing the trait's<br />applicable contexts. |
