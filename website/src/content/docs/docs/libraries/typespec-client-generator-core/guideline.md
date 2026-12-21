---
title: Guideline for Client Emitter
---

This document provides guidance on using the TypeSpec Client Generator Core (TCGC) in client emitters.  
TCGC introduces a client type graph and provides helper functions for generating client code.  
Client emitters can rely on the client type graph instead of directly interacting with the TypeSpec core API.

## TCGC Library

TCGC abstracts common logic for client emitters across languages, allowing emitters to focus solely on language-specific code generation.

### Usage

To use TCGC, add it to your `package.json`:

```json
{
  "dependencies": {
    "@azure-tools/typespec-client-generator-core": "latest"
  }
}
```

In your emitter's `$onEmit` function, use [`createSdkContext`](../reference/js-api/functions/createsdkcontext/) to convert [`EmitContext`](https://typespec.io/docs/standard-library/reference/js-api/interfaces/emitcontext/) into [`SdkContext`](../reference/js-api/interfaces/sdkcontext/). The [`SdkContext.SdkPackage`](../reference/js-api/interfaces/sdkpackage/) contains the client type graph. See ["Client Type Graph"](#client-type-graph) for details.

If your client emitter has options or global variables, extend [`SdkContext`](../reference/js-api/interfaces/sdkcontext/) with your custom emitter context. Example:

```ts
import { EmitContext } from "@typespec/compiler";
import { createSdkContext } from "@azure-tools/typespec-client-generator-core";

interface PythonEmitterOptions extends SdkEmitterOptions {
  // Options specific to the client emitter
}

interface PythonSdkContext extends SdkContext<PythonEmitterOptions> {
  // Global variables for the client emitter
}

export async function $onEmit(context: EmitContext<PythonEmitterOptions>) {
  const emitterContext: PythonSdkContext = {
    ...createSdkContext(context),
    // Initialize global variables
  };
}
```

### Exporting TCGC Type Graph

TCGC can be used as a standalone emitter to export the type graph for debugging. Run:  
`tsp compile . --emit=@azure-tools/typespec-client-generator-core --options=@azure-tools/typespec-client-generator-core.emitter-name="<emitter-name>"`  
Replace `<emitter-name>` with your emitter name to generate the type graph file.

Alternatively, pass the [`exportTCGCoutput`](../reference/js-api/interfaces/createsdkcontextoptions/) option to [`createSdkContext`](../reference/js-api/functions/createsdkcontext/) to generate the type graph file (`<output-dir>/tcgc-output.yaml`) alongside client code.

### TCGC Playground

Use the [TCGC Playground](https://azure.github.io/typespec-azure/playground/?e=%40azure-tools%2Ftypespec-client-generator-core) to experiment with how specifications translate to the TCGC client type graph. Include the playground link when asking questions or reporting issues.

### TCGC Flags

TCGC provides flags to control the client type graph style, such as enabling or disabling convenience and protocol APIs for Java and C# emitters. Other emitters should not set `generate-convenience-methods` or `generate-protocol-methods`; TCGC reports an `unnecessary-emitter-option` warning when either option is explicitly set for another language. See the [documentation](../reference/emitter/#emitter-options) for details.

By default, `createSdkContext` converts eligible inline-discriminated unions to the existing polymorphic model representation. Emitters that use native discriminated unions, such as Rust, can opt out with `{ convertDiscriminatedUnionsToModels: false }` in the third argument to `createSdkContext`.

## TCGC Raw Types and Helpers

In order to introduce the client concept, TCGC introduces some new raw types and helper functions.

[`SdkClient`](../reference/js-api/interfaces/sdkclient/) represents a client. Sub clients are also represented as `SdkClient` with the `subClients` property providing the client hierarchy. Emitters can use [`listClients`](../reference/js-api/functions/listclients/) to get all the root clients calculated from the current spec. Each `SdkClient` has a `subClients` array containing its child clients.

For these helper functions, the return type is either TCGC raw types or TypeSpec core types.

## Client Type Graph

Unlike TCGC raw types and helpers, the client type graph is a calculated complete type graph that represents your spec. Emitters can use it to get all client info without calling any extra functions. It is recommended to use this type graph instead of calculating all client-related logic with TCGC raw types or TypeSpec core types.

### Common Properties

Most TCGC types share the following common properties:

- **`namespace`**: Indicates the type's namespace.
- **`doc` and `summary`**: Contain documentation-related information.
- **`apiVersions`**: Indicates which API versions the type exists in.
- **`decorators`**: Stores TypeSpec decorator information for advanced use cases. Model-reference arguments are converted to TCGC SDK types only for `@clientOption`, preserving scoped transformations such as `@alternateType`. Model-reference arguments on other decorators are unsupported: TCGC reports `unsupported-generic-decorator-arg-type` and records the argument as `undefined`.
- **`crossLanguageDefinitionId`**: A unique ID for a TCGC type that can be used for output mapping across different emitters. When `@alternateType` replaces a union, model, enum, scalar, or model property, the original type uses the replacement type's ID. This is resolved recursively, so a chain of alternate types has one identity.
- **`name`** and **`isGeneratedName`**: The type's name and whether the name was created by TCGC.
- **`isExactName`**: Indicates that the name was set via `@clientName` with the `exact()` function and must be used as-is by language emitters, without applying any casing transformations (e.g., no snake_case for Python, no camelCase for JavaScript).
- **`access`**: Indicates whether the type has public or private accessibility.
- **`usage`**: Indicates the type's usage information; its value is a bitmap of [`UsageFlags`](../reference/js-api/enumerations/usageflags/) enumeration. The flags are:
  - `Input` (2): Type is used as input (in a request body).
  - `Output` (4): Type is used as output (in a response body).
  - `ApiVersionEnum` (8): Type is an API version enum.
  - `JsonMergePatch` (16): Type is used in a JSON merge patch request.
  - `MultipartFormData` (32): Type is used in a multipart form data request.
  - `Spread` (64): Type is used in a spread operation.
  - `Json` (256): Type is serialized as JSON.
  - `Xml` (512): Type is serialized as XML.
  - `Exception` (1024): Type is used as an error/exception model.
  - `LroInitial` (2048): Type is used in the initial response of an LRO.
  - `LroPolling` (4096): Type is used in a polling response of an LRO.
  - `LroFinalEnvelope` (8192): Type is used in the final envelope of an LRO.
  - `External` (16384): Type is only referenced through external alternate types. When a type has the `External` flag and no `Input` or `Output` flags, it means emitters do not need to generate serialization/deserialization code for it — the external package handles that. TCGC blocks propagation of non-`External` usage flags (such as `Input`, `Output`, `Json`) through types marked as external.
- **`deprecation`**: Indicates whether the type is deprecated and provides the deprecation message.
- **`clientDefaultValue`**: The type's default value if provided. Set via the `@clientDefaultValue` decorator or auto-set for endpoint and API version parameters. For an API-version parameter, an effective `@Azure.Core.Legacy.overrideApiVersion` value takes precedence over the selected service version. TCGC resolves the override from the operation's declaration scope, including its source-operation chain, rather than from a client to which `@clientLocation` moved the operation. The override changes the parameter default only; it does not change the client's `apiVersions` metadata.

To consume the shared `@dynamicModel` decorator, opt in through `CreateSdkContextOptions.additionalDecorators`, matching `Azure.ClientGenerator.Core.@dynamicModel`. TCGC preserves scoped metadata on the decorated SDK model or namespace; it does not copy namespace annotations to individual models or alter their property shapes. Emitters own the interpretation. The decorator requires an explicit positive `csharp` scope and is distinct from the legacy C# decorator.

### Package

[`SdkPackage`](../reference/js-api/interfaces/sdkpackage/) represents a client package, containing all clients, operations, and types.

Clients, models, enums, and unions include namespace information. Emitters can use either:

- A flattened structure (`SdkPackage.clients`, `SdkPackage.enums`, `SdkPackage.models`, `SdkPackage.unions`)
- A hierarchical structure (`SdkPackage.namespaces`) requiring iteration through nested namespaces.

### Package Metadata

Emitters can get package metadata from `SdkPackage.metadata`. The metadata contains API version information and, for ARM management-plane packages, resource provider metadata:

- **`apiVersion`** _(deprecated)_: A single string representing the resolved API version for single-service packages. For multi-service packages this is `undefined`. Use `apiVersions` instead.
- **`apiVersions`**: A `Map<string, string>` where each key is a service namespace's full qualified name and each value is the resolved API version for that service. For single-service packages, the map has one entry. For multi-service packages, each service has its own entry. If the `api-version` config is set to `"all"` (single-service only), the value is the string `"all"`.
- **`resourceProviders`**: An optional `SdkResourceProviderMetadata[]` array populated for ARM management-plane packages and omitted (`undefined`) for non-ARM packages. Each entry contains `providerNamespace`, optional `apiVersion` (omitted when unversioned), and sorted, deduplicated `resourceTypes` relative to the provider (or `[]` when a provider defines only non-resource operations). Multi-service packages that share one provider across different API versions produce one entry per `(providerNamespace, apiVersion)` pair.

For a multi-service package, the `api-version` emitter option accepts a nested map. Each namespace segment must be represented as a nested object in `tspconfig.yaml`; omitted services resolve to their latest version. TCGC uses the resolved version both for the generated API surface and when loading versioned example files.

### License Information

Emitters can get package license info from `SdkPackage.licenseInfo`. The [`LicenseInfo`](../reference/js-api/interfaces/licenseinfo/) contains license details for client code comments or license file generation.

If `licenseInfo` is `undefined`, omit license information in the generated code or files.

Use `LicenseInfo.name` (license name), `LicenseInfo.company` (company name), `LicenseInfo.link` (license document link), `LicenseInfo.header` (header comments), and `LicenseInfo.description` (license file content) directly when generating license-related content.

For Azure services, emitters should hard-code the license configuration as follows:

```typescript
export async function $onEmit(context: EmitContext<SdkEmitterOptions>) {
  context.options.license = {
    name: "MIT License",
    company: "Microsoft Corporation",
  };
  const sdkContext = await createSdkContext(context);
  // ...
}
```

### Client

Emitters can get first-level clients of a client package from `SdkPackage.clients`. An [`SdkClientType`](../reference/js-api/interfaces/sdkclienttype/) represents a client in the package. Emitters can use `SdkClientType.children` to get nested sub clients, and use `SdkClientType.parent` to trace back.

`SdkClientType.versionsEnum` is the [`SdkEnumType`](../reference/js-api/interfaces/sdkenumtype/) describing the API versions supported by this client's service (its `usage` includes the `ApiVersionEnum` flag, and it is the same object that appears in `SdkPackage.enums`). It is `undefined` for unversioned services and for multi-service root clients (which span more than one service). Sub clients that map to a single service still expose their own service's `versionsEnum`.

`SdkClientType.authentication` preserves the service's HTTP authentication requirements as an `Authentication` object. Each entry in `authentication.options` is an alternative authentication option (OR), while every scheme within one option is required together (AND). `NoAuth` remains an explicit scheme, including when it is the only option. The property is `undefined` when the client has no associated service or the service does not declare authentication. For a client that combines multiple services, it describes the first service, consistent with the client's endpoint and credential metadata.

When `exportTCGCoutput` generates `tcgc-output.yaml`, the serialized authentication value preserves the option and scheme grouping but omits each scheme's compiler `model` reference.

`SdkClientType.clientInitialization` tells emitters how to initialize the client. [`SdkClientInitializationType`](../reference/js-api/interfaces/sdkclientinitializationtype/) contains info about the client's initialization parameters and how the client can be initialized, controlled by the `initializedBy` flags:

- `Individually` (1): The client can be instantiated directly by the user.
- `Parent` (2): The client is created through a parent client's accessor method.
- `CustomizeCode` (4): Initialization is omitted from generated code and handled manually in custom code (cannot be combined with other flags).

When a service declares `@azureServiceConfigurations`, `SdkClientInitializationType.serviceConfigurations` exposes the paired endpoint and authentication catalog. If every configuration uses a single `/.default` OAuth2 scope, `serviceConfigurations.audience` also exposes a shared service-level extensible `SdkEnumType` (not added to `SdkPackage.enums`) whose type and member names can be customized per language via `@clientServiceAudience`.

The initialization parameter can be either [`SdkEndpointParameter`](../reference/js-api/interfaces/sdkendpointparameter/), [`SdkCredentialParameter`](../reference/js-api/interfaces/sdkcredentialparameter/) or [`SdkMethodParameter`](../reference/js-api/interfaces/sdkmethodparameter/).

**SdkEndpointParameter** is a parameter for the client API endpoint. `SdkEndpointParameter.type` tells how to compose the endpoint. It can be an [`SdkEndpointType`](../reference/js-api/interfaces/sdkendpointtype/) type or union of `SdkEndpointType` types if there are multiple ways to compose the endpoint. `SdkEndpointType.serverUrl` is the base string of the endpoint while `SdkEndpointType.templateArguments` contains the template arguments used in the `SdkEndpointType.serverUrl` if they exist.

**SdkCredentialParameter** is a parameter for how to authorize the client. `SdkCredentialParameter.type` contains the details of the authorizations. It can be an [`SdkCredentialType`](../reference/js-api/interfaces/sdkcredentialtype/) type or union of `SdkCredentialType` types if there are multiple ways to authorize the client. `SdkCredentialType.scheme` is the scheme of the authorization method. Currently, TCGC only supports [`HttpAuth`](https://typespec.io/docs/libraries/http/reference/js-api/type-aliases/httpauth/).

**SdkMethodParameter** is a normal client-level parameter that can be used in some of the methods belonging to the client. For type details, refer to the next section.

#### Paired service configurations

`SdkClientInitializationType.serviceConfigurations` optionally exposes the deployment catalog declared with Azure.Core's `@azureServiceConfigurations`. `defaultConfiguration` names the default entry (`public`), and `configurations` contains `SdkServiceConfiguration` entries with a `name`, an `SdkEndpointType` in `endpoint`, the configuration's `Authentication` in `authentication`, and an optional projected `SdkCredentialParameter` in `credential`. Endpoint template parameters preserve their types and defaults; authentication preserves each configuration's OR-of-AND scheme requirements and OAuth URLs and scopes.

Choose the endpoint and authentication from the same entry rather than inferring a pairing from matching OAuth scopes. This catalog is separate from, and does not change, `clientInitialization.parameters` or client-level `authentication`, which retain the first service's combined HTTP metadata. Child clients use their own first service, and merged clients do not compare other services' settings or fall back to a later service's catalog. The property is absent when that service has no catalog. Serialized `tcgc-output.yaml` omits authentication compiler `model` references, including inside configurations. Language emitters must implement configuration selection; the metadata alone does not add a constructor option. See [Endpoint and OAuth Configurations](../../howtos/Generate%20client%20libraries/14authentication.mdx) for authoring and runtime boundaries.

Audience eligibility uses the distinct OAuth2 scopes across all flows and authentication alternatives in each configuration. Multiple flows with the same `<audience>/.default` scope are eligible, including catalogs with API-key alternatives. If any configuration has multiple distinct OAuth2 scopes or a scope without the `/.default` suffix, the audience enum is omitted while the configuration catalog remains available. Values remove only the final `/.default`, preserving any preceding trailing slash.

The generated enum is public, extensible (`isFixed: false`), string-valued, and has input usage. It is shared by clients and sub-clients of the same service, but is not included in `SdkPackage.enums`. Canonical keys map to `AzurePublicCloud`, `AzureGovernment`, and `AzureChina`; other keys supply their own member names. `@clientServiceAudience` resolves `name` and `members` independently using the usual language scopes: a scoped member override can coexist with an unscoped type-name override. A nonempty type-name override sets `isGeneratedName: false`; `exact()` on type or member names sets `isExactName: true`. Naming overrides preserve the service-derived `crossLanguageDefinitionId` and configuration-key-based member identities, and do not force enum creation for an ineligible catalog.

### Method

Emitters get all methods belonging to a client with `SdkClientType.methods`. An [`SdkServiceMethod`](../reference/js-api/type-aliases/sdkservicemethod/) represents a client's method.

TCGC supports four kinds of methods: [`SdkBasicServiceMethod`](../reference/js-api/interfaces/sdkbasicservicemethod/), [`SdkPagingServiceMethod`](../reference/js-api/interfaces/sdkpagingservicemethod/), [`SdkLroServiceMethod`](../reference/js-api/interfaces/sdklroservicemethod/), and [`SdkLroPagingServiceMethod`](../reference/js-api/interfaces/sdklropagingservicemethod/).

**SdkBasicServiceMethod** is a basic method that calls a synchronous server-side API. It contains flags to indicate how the client signature should be generated, and the input and output of the method.

`SdkBasicServiceMethod.parameters` is the method's input. Its type [`SdkMethodParameter`](../reference/js-api/interfaces/sdkmethodparameter/) contains the type of the parameter along with some attributes of the parameter.

`SdkBasicServiceMethod.response` is the method's normal response while `SdkBasicServiceMethod.exceptions` contains the method's error responses.

**SdkPagingServiceMethod** is a paging method that has pageable responses. It extends `SdkBasicServiceMethod` and contains extra paging information.

**SdkLroServiceMethod** is an LRO method that calls a long-running server-side API. It extends `SdkBasicServiceMethod` and contains extra LRO information.

**SdkLroPagingServiceMethod** is an LRO method that calls a long-running server-side API and has pageable responses. It extends `SdkBasicServiceMethod`, `SdkPagingServiceMethod` and `SdkLroServiceMethod`.

### Operation

TCGC separates the client-level operation from the protocol-level operation. This way, TCGC can abstract away the protocol used to call the service (i.e. `HTTP` or `gRPC`).
Emitters can get the protocol-level operation from `SdkServiceMethod.operation`. An [`SdkServiceOperation`](../reference/js-api/type-aliases/sdkserviceoperation/) represents a protocol operation.

TCGC currently supports one kind of operation: [`SdkHttpOperation`](../reference/js-api/interfaces/sdkhttpoperation/).

`SdkHttpOperation` contains verb, path, URI template, query/header/path/cookie/body parameters, responses, and exceptions of an HTTP operation.

Each parameter for an HTTP operation has a `methodParameterSegments` property to indicate the mapping of one payload parameter with the path of one or more method-level parameters or model properties. This helps emitters determine how to compose the underlying payload with the method's parameters. One body parameter can have several method-level parameter or model property mapping paths because of the implicit body parameter resolving from the TypeSpec HTTP library.

#### Streaming and Server-Sent Events

When the request body or a response is a streaming type, TCGC sets `streamMetadata` (an [`SdkStreamMetadata`](../reference/js-api/interfaces/sdkstreammetadata/)) on the corresponding `SdkBodyParameter` or `SdkMethodResponse`, describing the stream's content types.

For server-sent event (SSE, `text/event-stream`) streams specifically, TCGC additionally sets `sseMetadata` (an [`SdkSseMetadata`](../reference/js-api/interfaces/sdkssemetadata/)) alongside `streamMetadata`. It is `undefined` for non-event streams such as JSONL. `SdkSseMetadata.events` has one [`SdkSseEventMetadata`](../reference/js-api/interfaces/sdksseeventmetadata/) entry per variant of the streamed `@events` union, giving emitters everything they need to (de)serialize each event without re-deriving it from raw TypeSpec:

- `eventType`: the SSE `event:` field name (from the named union variant); `undefined` for unnamed variants, which are `message` events with no `event:` field.
- `isTerminalEvent`: whether receiving this event terminates the stream (from `@terminalEvent`), so the client should disconnect.
- `isEventEnvelope`: whether `type` describes an envelope wrapping a separate `@data` payload. When `false`, `type`/`payloadType` (and their content types) are identical.
- `type` / `contentType`: the event type and its content type (the envelope when `isEventEnvelope` is `true`).
- `payloadType` / `payloadContentType`: the event payload type and its content type.

### Type

For types in TypeSpec, TCGC provides several client types to represent them in a way that's more similar to client languages.

**Built-in Types:**

- [`SdkBuiltInType`](../reference/js-api/interfaces/sdkbuiltintype/) represents a [built-in TypeSpec type](https://typespec.io/docs/language-basics/built-in-types/) or a [`scalar`](https://typespec.io/docs/language-basics/scalars/) type that derives from a built-in TypeSpec type, excluding `utcDateTime`, `offsetDateTime` and `duration`. The `encode` property indicates how to encode when sending to the service. It is set when the `@encode` decorator exists, or when the context determines a specific encoding — for example, `bytes` in a `multipart/form-data` part get `encode: "bytes"` (raw binary) rather than the default `"base64"`. When `@encode` specifies an `encodedAs` target type (for example encoding an `int32` as a `string`, or a `string` as an `int32`), the target wire type is exposed on the `wireType` property as its own `SdkBuiltInType`. Emitters should serialize the value using `wireType` while keeping the client-facing type unchanged.

**Date and Time Types:**

- [`SdkDateTimeType`](../reference/js-api/type-aliases/sdkdatetimetype/) and [`SdkDurationType`](../reference/js-api/interfaces/sdkdurationtype/) are converted from TypeSpec `utcDateTime`, `offsetDateTime` and `duration` types. The datetime encoding info is in the `encode` property.

**Collection Types:**

- [`SdkArrayType`](../reference/js-api/interfaces/sdkarraytype/), [`SdkTupleType`](../reference/js-api/interfaces/sdktupletype/) and [`SdkDictionaryType`](../reference/js-api/interfaces/sdkdictionarytype/) are converted from TypeSpec [`Array`](https://typespec.io/docs/language-basics/models/#array), [`Tuple`](https://typespec.io/docs/standard-library/reference/js-api/interfaces/tuple/) and [`Record`](https://typespec.io/docs/language-basics/models/#record) types. `SdkArrayType` and `SdkDictionaryType` also expose an optional `serializationOptions` property. It is only set when the collection is a named model that carries explicit serialization decorators — for example `@Xml.name("SignedIdentifiers") model SignedIdentifiers is SignedIdentifier[];` — in which case the wrapping element name comes from the collection model itself. For anonymous or inline arrays/records the property is left `undefined`, and the wrapping name is taken from the referencing property or model instead.

**Nullable Types:**

- [`SdkNullableType`](../reference/js-api/interfaces/sdknullabletype/) represents a type whose value can be null. The actual type is in `SdkNullableType.type`.

**Enumeration Types:**

- [`SdkEnumType`](../reference/js-api/interfaces/sdkenumtype/) and [`SdkEnumValueType`](../reference/js-api/interfaces/sdkenumvaluetype/) represent TCGC enumeration types. They are typically converted from TypeSpec [`Enum`](https://typespec.io/docs/language-basics/enums/) types or [`Union`](https://typespec.io/docs/language-basics/unions/) types (for extensible enumeration cases).
- `SdkEnumValueType.value` retains the original member value, or its TypeSpec name when no value is specified. `@encodedName` names are exposed separately as `serializationOptions.json.name` and `serializationOptions.xml.name`; an unset option falls back to `value`. `SdkEnumType.valueType` and member `valueType` retain the client-facing type. Member options use the shared `SerializationOptions` type and follow the same content-type propagation as models and properties, including explicit serialization metadata on orphan types. This also applies to enum members flattened into unions. Emitters can use the options for the protocol being serialized without replacing client-facing enum values or defaults. Discriminator tags and subtype mapping keys retain their original spec values independently of encoded names; JSON example matching uses the JSON wire value.
- For a union converted to an enum, an explicit scalar `extends` constraint determines `SdkEnumType.valueType` and the value type of its known variants, taking precedence over scalar variants and literal-based inference. For example, `union Priority extends int64 { low: 1, high: 2 }` has an `int64` value type rather than an inferred `int32`. The constraint does not make the enum extensible: `isFixed` remains `true` unless the union includes an open scalar variant, directly or through a nested union.

**Literal Types:**

- [`SdkConstantType`](../reference/js-api/interfaces/sdkconstanttype/) represents a literal type in TypeSpec ([`StringLiteral`](https://typespec.io/docs/language-basics/type-literals/#string-literals), [`NumericLiteral`](https://typespec.io/docs/language-basics/type-literals/#numeric-literal), or [`BooleanLiteral`](https://typespec.io/docs/language-basics/type-literals/#boolean-literal)).

**Union Types:**

- [`SdkUnionType`](../reference/js-api/interfaces/sdkuniontype/) represents a TCGC union type. It is typically converted from a TypeSpec [`Union`](https://typespec.io/docs/language-basics/unions/) type.
- `SdkUnionType.variants` maps original TypeSpec variant keys to SDK types in declaration order. Named keys are unchanged strings, not client-cased names; unnamed or default alternatives have symbol keys. Synthesized alternatives also receive unique symbol keys. `variantTypes` contains the same values in the same order, but only the map preserves distinct tags that refer to the same SDK type. Explicit `null` alternatives are represented by an `SdkNullableType` wrapper rather than map entries. Exported `tcgc-output.yaml` preserves symbol-keyed alternatives; emitters should not assume every variant has a string name.
- When a TypeSpec union declares an `extends` constraint, `SdkUnionType.baseType` preserves that explicit constraint. TCGC does not infer `baseType` merely because all variants share a common ancestor. Usage, access, and serialization information propagate from the union to its explicit base type, including through nullable wrappers and other union constraints. This propagation does not include unrelated discriminated subtypes of a base model.

#### Inline-discriminated union conversion

An inline-discriminated union handled by the SDK context is converted when it uses `@discriminated(#{ envelope: "none" })`, explicitly extends a named model, and every alternative is a named variant whose model nominally inherits from that base, directly or transitively. Unhandled unions do not reshape otherwise-used models.

```tsp
model PetBase {
  name: string;
}
model Cat extends PetBase {
  meows: boolean;
}
model Dog extends PetBase {
  barks: boolean;
}

@discriminated(#{ envelope: "none" })
union Pet extends PetBase {
  cat: Cat,
  dog: Dog,
}

@post op echo(@body pet: Pet): Pet;
```

References to `Pet` resolve to the existing `PetBase` SDK model, including operation parameters/responses, model properties, containers, and nullable uses. The base's `discriminatorProperty` and `discriminatedSubtypes`, plus each variant's `discriminatorValue` and discriminator property, describe the inline tags. Missing discriminator properties are synthesized; the compiler type graph is not changed. The projected model retains the base model's name and identity rather than introducing a model named after the union.

Ordinary unions, object-envelope unions, structural-only variants, unions without a model constraint, and unions containing defaults or the base model itself as an alternative are not converted. Alternate types and legacy hierarchy rebasing retain their existing handling. Eligible unions always resolve to their base SDK model. Conflicting discriminator metadata produces a `union-model-conversion-conflict` error rather than overwriting an existing hierarchy or falling back to a union representation.

Compatible unions sharing the same base share its SDK model and combined subtype map; the polymorphic representation does not enforce each union's subset separately. Synthesized inline discriminator properties also appear on directly used SDK variants. Disable conversion when an emitter needs union-specific serialization or exact alternative-set information.

Do not combine `@discriminated` unions with `@discriminator` on their variant models or ancestors. Conversion reports `union-model-discriminator-conflict` for such hierarchies, including when both decorators use the same property name. Use one discriminator mechanism, or disable union conversion.

**Model Types:**

- [`SdkModelType`](../reference/js-api/interfaces/sdkmodeltype/) represents a TCGC model type. It is typically converted from a TypeSpec [`Model`](https://typespec.io/docs/language-basics/models/) type.

**Model Property Types:**

- [`SdkModelPropertyType`](../reference/js-api/interfaces/sdkmodelpropertytype/) represents a TCGC model property type. It is typically converted from a TypeSpec [`ModelProperty`](https://typespec.io/docs/standard-library/reference/js-api/interfaces/modelproperty/) type. It represents a property of a model and has the following key properties:
  - `flatten`: Indicates if the property can be flattened
  - `additionalProperties`: Indicates if the model can accept additional properties with a specific type
  - For discriminated models:
    - `discriminatorProperty`: The property used as a discriminator
    - `discriminatedSubtypes`: List of all subtypes of this discriminated model
  - For subtypes of discriminated models:
    - `discriminatorValue`: The instance value for the discriminator for this subtype
  - For array properties:
    - `arrayEncode`: Indicates the encoding style for array properties (if specified).

### Example types

Example types help model the examples that TypeSpec authors define to help users understand how to use the API. TCGC currently only supports examples based on HTTP payload, so the examples are available in `SdkHttpOperation.examples`.

#### Loading YAML and legacy JSON examples

When `examples-dir` is unset, TCGC discovers unified YAML examples in `examples.yaml` and the immediate `examples/*.yaml` or `examples/*.yml` files. For multi-service packages, discovery uses each service's simple-name directory under the project root. Resolution uses that service's selected API version and complete declared version order, choosing applicable lineage entries and omitting future examples. Setting `examples-dir` explicitly disables YAML discovery and retains legacy JSON loading. Without unified files, each service independently falls back to legacy JSON examples; YAML and JSON are not merged for the same service. See [Author API examples in YAML](https://azure.github.io/typespec-azure/docs/howtos/examples/) for the file format and placement rules.

YAML examples go through the same typed-value pipeline as JSON examples. Operation matching uses the language-independent `autorest` scope, honors operation IDs, and follows source operations after client customization. `SdkHttpOperationExample.name` and `doc` use the resolved title, made unique within the operation. `filePath` is relative to the project root and appends `#id` for a YAML entry with an explicit ID; there is no separate SDK `id` property. `rawExample` is the materialized legacy-shaped HTTP example, not the original YAML document. The actual API-version wire parameter name is used when populating request parameters. Invalid or unreadable YAML reports `example-loading` diagnostics instead of silently falling back to JSON.

Materialization decodes doubled braces in request and response string values: `{{upload-token}}` becomes the literal `{upload-token}`, and `{{api-version}}` remains the literal `{api-version}` even for an unversioned service. Only an unescaped `{api-version}` is substituted and requires a versioned service. Migration from legacy JSON escapes literal braces before inserting version placeholders and retains the `title` or `id` needed to preserve legacy example names and filenames; do not discard those fields merely because an operation has only one example.

#### Typed example values

[`SdkHttpOperationExample`](../reference/js-api/interfaces/sdkhttpoperationexample/) represents an example. [`SdkHttpParameterExampleValue`](../reference/js-api/interfaces/sdkhttpparameterexamplevalue/), [`SdkHttpResponseExampleValue`](../reference/js-api/interfaces/sdkhttpresponseexamplevalue/), and [`SdkHttpResponseHeaderExampleValue`](../reference/js-api/interfaces/sdkhttpresponseheaderexamplevalue/) represent HTTP parameter, response body, and response header examples. Each type contains the example value and its corresponding definition type.

[`SdkExampleValue`](../reference/js-api/type-aliases/sdkexamplevalue/) represents an example value of different types. All related types are used to represent the example value of a definition type. One definition type may have different example value types.

For [`SdkUnionExampleValue`](../reference/js-api/interfaces/sdkunionexamplevalue/), since it is difficult to determine which union variant the example value should belong to, TCGC preserves the raw value and leaves this determination to the emitter.

For [`SdkModelExampleValue`](../reference/js-api/interfaces/sdkmodelexamplevalue/), TCGC helps map the example type to the correct subtype for discriminated types and separates additional property values from property values. However, for models with inheritance, TCGC does not break down the type graph but instead places all example values in the child model.

## Client Type Calculation Logic

### Client Detection

The clients depend on the combination usage of `Namespace`, `Interface`, `@service`, `@client`, and `@moveTo`.

If there is no explicitly defined `@client`, then each namespace with `@service` is a separate root client. The nested namespaces and interfaces under each service namespace are sub clients with hierarchy. Meanwhile, any operations with `@moveTo` a `string` type target, is a sub client under the root client.

If there is any `@client` definition, then each top-level `@client` is a root client and each nested `@client` is a sub client with hierarchy.

When multiple services are merged into the same client (via `@client({service: [ServiceA, ServiceB]})`), TCGC checks whether the services depend on different versions of a shared library dependency. If they do, the `inconsistent-multiple-service-dependency` diagnostic is emitted as a warning. For example, if `ServiceA` uses `SharedLib.v1` and `ServiceB` uses `SharedLib.v2`, and they are both merged into `CombineClient`, the warning message is: `Services merged into client "CombineClient" depend on different versions of "SharedLib": "v1", "v2".`

If a detected client or sub client does not contain any sub client or operation, then this client is ignored.

### Client Initialization Creation

Normally, a client's initialization parameters include:

1. **Endpoint parameter**: Converted from `@server` definition on the service the client belongs to.
   - If the server URL is a constant, TCGC returns a templated endpoint with a default value of the constant server URL.
   - When the endpoint has additional template arguments, the type is a union of a completely-overridable endpoint and an endpoint that accepts template arguments.
   - If there are multiple servers, TCGC returns the union of all possibilities.

2. **Credential parameter**: Converted from `@useAuth` definition on the service the client belongs to.

3. **API version parameter**: If the service is versioned, then the API version parameter on method is elevated to client.
   - The API version parameter is detected by parameter name (`api-version` or `apiversion`) or parameter type (API version enum type used in `@versioned` decorator).

4. **Subscription ID parameter**: If the service is an ARM service, then the subscription ID parameter on method is elevated to client.

The client's initialization way is `undefined`. Emitters can choose how to initialize all the clients.

With `@clientInitialization` decorator, the default behavior may change. New client-level parameters are added. Client initialization way can be specified with initializing by parent client, initializing individually or both.

### Method Detection

The methods depend on the combination usage of `Operation`, `@scope`, and `@moveTo`.

A client's operations include the `Operation` under the client's `Namespace` or `Interface`, adding any operations with `@moveTo` current client, deducting any operations with `@scope` out of current emitter or `@moveTo` another client.

### Method Parameters Handling

If `@override` is used for the method, the parameters are handled by the target method.

Parameters used in client (either API version parameter or client parameter defined in `@clientInitialization`) are filtered from method parameter list.

`@scope` can also be applied to individual operation parameters (which are `ModelProperty` types). When a parameter is scoped out for a given emitter, it is excluded from both the method signature and the HTTP operation parameters. If a required parameter is scoped out, a warning diagnostic is emitted.

### Method Return Type Calculation

The method's return type is determined by the underlying operation's normal responses:

- If `@responseAsBool` is on the method, then the response is a `boolean` (never optional). In this case, the underlying HTTP response objects have `type: undefined` — the boolean return type is a client-side concept handled at the method response level, not at the HTTP response level.
- If `@override` uses `replaceResponseWithVoid` or `replaceResponseWithBytes`, the method response is respectively empty or raw `bytes` with `encode: "bytes"`, while the underlying HTTP responses and exceptions keep their original wire types and metadata, including any base64 encoding on a JSON bytes response. Either replacement disables pageable-method classification and reports `override-response-replacement`. For any other override operation, TCGC ignores its declared return type, preserves the response calculated from the original operation, and does not perform response compatibility validation.
- If the responses contain multiple return types, the return type is a union of all the types.
- If the responses contain empty return type, the return type is wrapped with a nullable type.

The paging method's return type is an array type of the page items type. It is inferred from `@pageItems` or `@items` decorator.

The LRO method's return type is `lroMetadata.finalResponse.result`, or absent when there is no final response. For native LROs, TCGC selects this client result from Azure.Core's `getLroProtocolMetadata` facts, then translates the selected types into the SDK type graph. The same TCGC selection supplies native LRO model usage, access, and naming.

`LroProtocolMetadata` keeps `operation` at the top level and groups facts into required `initial`, `polling`, and `completion` objects. `initial` contains `initialResponse`, `resourceOperation?`, and `isAction`; `polling` contains `statusMonitorStep?`, `pollingInfo`, and `statusMonitorResult?`; `completion` contains `finalStateVia`, `finalStep?`, and `originalUriHasGetOperation?`. This grouping preserves every leaf's type and semantics; the combined `LroMetadata` and raw compatibility projections remain flat.

Azure.Core remains responsible for polling links, parameter bindings, terminal states, `finalStateVia`, and required final HTTP requests. Client-result selection must not replace or discard a `finalOperationLink` or `finalOperationReference`. The `finalStep` union also retains success-property and no-result variants.

`lroMetadata.finalResponse.envelopeResult` is the intact response type and `resultSegments` describes extraction of the client result. Existing LRO-only extraction uses a single result property; nested paging paths belong to the paging metadata and remain separate when an operation combines LRO and paging.

The Core `getLroMetadata` API, `lroMetadata.__raw`, and the method's `__raw_lro_metadata` retain their existing shapes. TCGC assembles the raw-compatible fields from protocol facts and its client-result policy; new emitter logic should use the SDK metadata rather than assume raw compatibility fields are an independent client contract. Existing result-type defaults are preserved, but inconsistent resource PUT result/envelope/path combinations are corrected.

The legacy `@markAsLro` synthetic fallback remains TCGC-only. It is not native Core protocol metadata and is not included in the native-only LRO usage calculation.

#### Polling and final response links

`SdkOperationLink` is discriminated by `location`. For `"ResponseHeader"`, `property` is an `SdkServiceResponseHeader` (`kind: "responseheader"`), and `property.serializedName` supplies the HTTP header name, such as `Operation-Location` or `Location`. For `"ResponseBody"` and `"Self"`, `property` remains an `SdkModelPropertyType`. Narrow the link by `location` before reading its property; do not treat a header link as a model property or recover its wire name through `__raw`.

Response-body links expose JSON wire names through `property.serializationOptions.json.name`, including when convenience methods are disabled and the polling model is not otherwise emitted. The same guarantee applies to selected status-monitor operation-ID properties. A C#- or other language-specific client name does not replace the JSON name used to read a raw polling response.

Header metadata, including `apiVersions`, belongs to the operation that declares the response. Shared header declarations do not combine versions across operations, and a final-location header on a polling response is attributed to the polling operation rather than the initiating operation. These metadata guarantees support emitter implementations; they do not change polling or implement public poller accessors.

#### Customizing LRO Results

TCGC applies `@clientLroResult` when calculating the SDK-facing result without changing polling, parameter binding, or required final requests. A model selection must be the status-monitor response model or the response model containing the default final result. A property selection must be a direct property of the status-monitor model, including inherited properties, and have a model or scalar type, or `unknown`. The property does not need `@lroResult`. Unrelated and nested selections report `invalid-client-lro-result`. The decorator supports the existing language scopes and overrides.

TCGC derives the default result from the discovered protocol. When the result is a complete response body, no status-monitor extraction path is retained. Selecting a non-resource result on a resource LRO (or any result on a resource DELETE LRO) reports the suppressible `use-valid-client-lro-result` warning, which can be suppressed to preserve an existing SDK contract.

`finalResponse.result` is the selected SDK type, `finalResponse.envelopeResult` is the response body containing it, and `resultSegments` identifies the selected direct property when one exists. The raw result paths likewise contain a name only for a direct property selection. Emitters must process `finalStep` independently because a required final request can return a different body from the selected result envelope.

#### LRO status metadata

The TCGC-only `@lroStatusMetadata` decorator lets an SDK expose auxiliary status-monitor metadata without changing Azure.Core polling protocol semantics or the normal method response:

```typespec
model OperationStatus {
  status: OperationState;

  @lroStatusMetadata
  percentComplete?: int32;

  @lroStatusMetadata
  requestId?: string;
}

@route("/operations/{operationId}")
@get
op getOperationStatus(@path operationId: string): OperationStatus;

@pollingOperation(getOperationStatus)
op begin is MyLongRunningOperation;
```

`SdkLroServiceMetadata.statusMetadata` contains wrappers around the exact cached `SdkModelPropertyType` objects from the polling response model, in deterministic direct-then-inherited model/property order. Consequently, client and wire names, optionality, decorators, serialization, and property types are preserved. These properties are auxiliary operation or poller state and do not affect polling, status evaluation, error handling, final-result extraction, or polling and final locations. TCGC diagnoses attempts to decorate those structural LRO properties. An auxiliary `errors` array containing per-item diagnostics may be selected, but a property designated as the structural LRO error by `@lroErrorResult` or Azure.Core conventions may not.

Each active decorated direct or inherited property applies to every LRO that uses that status-monitor model. Decorate each property to expose several values; the decorator is property-level only. Nested properties are not scanned; decorate the direct property to expose its typed graph. A decorated property unused by an LRO has no generation effect. TCGC retains only decorated type graphs for output and continues to honor scoped `@usage`, `@access`, and inclusion or negation on each property.

Each entry also provides `propertySegments`, following the typed segment convention used by paging and LRO final results. The path is rooted at `pollingInfo.responseModel`, not the final result or HTTP response wrapper. Currently it contains a single segment identical to `property`, including for inherited properties; hierarchy reconciliation updates both to the retained SDK property. Segments carry SDK names in `name` and JSON wire names in `serializationOptions.json.name`. The path does not describe an arbitrary replacement model supplied by `@alternateType` through `pollingStep.responseBody`.

Values come from the most recent status-monitor response the SDK has received, including the initial response when it contains the status-monitor model. Any value may be absent until a response containing it arrives. Metadata remains exposed on failed or canceled terminal responses, independently of whether a logical final result is available. Emitters expose these values on their idiomatic poller or operation object and should keep them current after each poll. Metadata is not part of the continuation token; after rehydration, it is populated again by the next poll.

TCGC describes the selected properties, not runtime response values. Language emitters must implement this lifecycle and their public accessor shape; Spector HTTP scenarios alone do not demonstrate generated poller access or removal of SDK customizations. An emitter that already exposes a typed status-monitor response may satisfy this contract through its existing operation or poller API, provided it reflects the latest received response and remains accessible after failure or cancellation.

Separate `@lroStatusMetadata` declarations on one property use the standard TCGC scope rules, including overlapping scopes. Each selected property appears only once in the metadata collection. Projected client-name conflicts are handled by the existing `duplicate-client-name` validation, not a separate LRO metadata diagnostic.

Status metadata requires native Azure.Core LRO discovery. An operation detected only through the legacy `@markAsLro` fallback does not acquire status metadata selections. A decorator on a model unused by native LROs has no generation effect.

#### Legacy LRO operation identity

TCGC-only `@lroOperationId` lets an SDK preserve an operation-identity API for a legacy service that returns a server-issued identifier in its status-monitor URI, response body, or both:

```typespec
model OperationStatus {
  @lroOperationId
  id: string;

  status: OperationState;
}

@route("/operations/{operationId}")
@get
op getOperationStatus(
  @lroOperationId
  @path
  operationId: string,
): OperationStatus;

@pollingOperation(getOperationStatus)
op begin is MyLongRunningOperation;
```

`SdkLroServiceMetadata.operationId` contains ordered, source-tagged metadata: the exact `SdkOperationLink` and `SdkPathParameter` for the polling URI first, followed by the exact `SdkModelPropertyType` for the status-monitor body. The path form is available from the initial response and must remain derivable after poller rehydration from the stored polling URL. The property form becomes available only after a status-monitor response is received.

For `kind: "property"`, `propertySegments` gives the access path from `pollingInfo.responseModel` to the ID, following the segment representation used by paging metadata. Currently only direct or inherited properties are selectable, so the path is `[property]`; inheritance does not add a JSON nesting level. Each segment is the exact effective SDK property, carrying its client name and `serializationOptions.json.name` for emitters reading a typed model or raw JSON. An overridden base property is not a second source, and `@hierarchyBuilding` replacements use the retained SDK property's names and serialization metadata.

TCGC validates active operation ID selections while processing each LRO. A selected response property must be string-like; invalid selections are diagnosed and omitted. Annotations on models not used by the LRO, or excluded by emitter scope or response visibility, have no effect.

For example, after the body-only Translation scenario returns `{ id: "translation-123", status: "Running" }`, an emitter reads the selected `id` using `propertySegments` and exposes `"translation-123"` through its operation or poller accessor. No ID is available before that response in the body-only case. When both sources are selected, the URI-derived value is available first and the body value becomes available after polling. These scenarios supply HTTP fixtures; each emitter must implement and test the public accessor.

This metadata does not drive polling and is distinct from a caller-supplied `Operation-Id` API parameter. Emitters choose their idiomatic accessor and lifecycle; expected homes include .NET `Operation.Id`, a Java poll-result or poller accessor, a Python poller property, JavaScript poller state, and a Go poller method. An LRO with a path selection but only an opaque polling URI and no modeled polling operation cannot expose operation-ID metadata.

Conforming Azure services expose operation identity through their request and response API, including `Operation-Id` and the status-monitor body's `id`, and do not need this decorator. `@lroOperationId` is a compatibility opt-in for an established nonconforming wire contract; it is not a standard polling mechanism. A resource's own identifier or name, such as a Key Vault secret URI or a delete-until-gone resource name, is not an operation identifier.

### HTTP Operation Parameters Handling

The HTTP operation's parameters are inferred from TypeSpec HTTP lib type [`HttpOperationParameters`](https://typespec.io/docs/libraries/http/reference/js-api/interfaces/httpoperationparameters/). Different HTTP parameters are handled by specific logic based on the info from TypeSpec HTTP lib type [`HttpOperationParameter`](https://typespec.io/docs/libraries/http/reference/js-api/type-aliases/httpoperationparameter/).

For path, query, header, and cookie parameters, `name` is the SDK-facing name while `serializedName` is the wire name. An explicit HTTP decorator name takes precedence, followed by the resolved HTTP parameter name, then the original TypeSpec parameter name, not a `@clientName` override. This also applies to parameters inferred from URI templates and to endpoint template arguments: renaming `service_url` to SDK `endpoint` leaves the `{service_url}` server placeholder unchanged. Use `serializedName` when binding URLs or serializing HTTP parameters.

Renaming does not change parameter optionality. HTTP parameter `optional` reflects the TypeSpec declaration; a defaulted client initialization parameter can be optional even while its corresponding HTTP parameter remains required. Do not infer the wire parameter's optionality from its SDK name or constructor default.

TCGC infers the body parameter type from TypeSpec HTTP lib type [`HttpOperationBody`](https://typespec.io/docs/libraries/http/reference/js-api/interfaces/httpoperationbody/). If the body is explicitly defined (with `@body` or `@bodyRoot`), TCGC uses the type directly as the body type. If not, TCGC treats the body parameter as a spread case. For such body types, TCGC tries to get back the original model if all the spread properties are from one model. Otherwise, TCGC creates a new model type for the body parameter.

TCGC creates the `Content-Type` header parameter for any operation with body parameter if it doesn't exist, and creates the `Accept` header parameter for any operation with response that contains body. TCGC also creates corresponding method parameters for the operation's upper layer method for each case.

For request bodies with multiple content types, the `Content-Type` parameter is modeled as an enum with one value per content type. For responses with multiple content types, the `Accept` header parameter is modeled as a single constant whose value is a comma-joined string of all response content types. Structured content types (JSON, XML, `text/plain`) are sorted before unstructured ones. For example, if a response can return `image/png` or `application/json`, the `Accept` constant value is `"application/json, image/png"`.

For a `File` request body without an explicit content type, the HTTP library reports the unconstrained marker `*/*`. TCGC exposes the generated method and HTTP `Content-Type` parameters as optional strings with `clientDefaultValue: "application/octet-stream"` rather than generating a required `"*/*"` constant. This special case applies only to uploads; a `File` response without an explicit content type still has a constant `Accept: "*/*"` parameter.

TCGC uses several ways to find an HTTP operation's parameter's corresponding method parameter or model property:

- Check if the parameter is a client-level method parameter.
- Check if the parameter is an API version parameter that has been elevated to client.
- Check if the parameter is a subscription parameter that has been elevated to client (only for ARM services).
- Check if the parameter is a method parameter or a nested model property of a method parameter (nested HTTP metadata case when using `@bodyRoot`).
- Check if all properties of the parameter can be mapped to a method parameter or a nested model property of a method parameter (spread).

Body parameters include a `serializationOptions` property that indicates how to serialize the body. TCGC automatically populates this from the operation's content types — for example, if the content type is `application/json`, the `json` option is set with the serialized name of the body parameter. This provides a consistent way for emitters to determine the serialization format, regardless of whether the body type is a model or a basic type.

Types used by query, path, header, or cookie parameters also retain explicitly declared serialization metadata, including `@encodedName` on enum members and inherited model properties. This does not imply JSON or XML body usage: TCGC does not synthesize default serialization names or set the corresponding usage flags just because a type is used as a non-body parameter. When mapping model example values without a JSON serialization name, TCGC falls back to the original TypeSpec property name, then the SDK property name.

### HTTP Operation Response Calculation

The response is inferred from TypeSpec HTTP lib type [`HttpOperationResponse`](https://typespec.io/docs/libraries/http/reference/js-api/interfaces/httpoperationresponse/).

For each response, TCGC will check the response's content. If contents from different responses are not equal, TCGC takes the last one as the response type. Any response with `*` status code or response content type that has `@error` decorator, TCGC puts them into the exception response list. Others are put in the response list.

If `@responseAsBool` is on the operation's upper level method, the `404` status code is always recognized as a normal response.

HTTP responses include a `serializationOptions` property that indicates how to deserialize the response body. TCGC automatically populates this from the response's content types — for example, if the response content type is `application/json`, the `json` option is set. Responses without a body have empty serialization options.

### Type Detection

TCGC uses the following steps to detect all the types in one spec:

1. Starts from the root clients and iterates all nested clients to find the methods.
2. For all methods, iterates all method's parameters to find types.
3. For all methods' underlying operations, iterates all operation's parameters, body parameter, response body, response header to find types.
4. If type is a `Union`, iterates all union variants to find types.
5. If type is a `Model`, iterates all model properties to find types, finds types for additional properties if they exist and finds types for model's base model.
6. If type is a `Model` with `@discriminator`, iterates all sub-types belonging to it.
7. If type is an `Array` or `Record`, finds types for the value type.
8. If type is a `Tuple`, iterates all values to find types.
9. If type is an `EnumMember`, finds types for the enum the member belongs to.
10. If type is a `UnionVariant`, finds types for the union the variant belongs to.
11. Iterates parameters defined in `@server` and finds types.
12. Finds orphan types (`Model`, `Enum`, and `Union` not referred by any `Operation`) by scanning all types and namespaces that have an explicit `@usage` decorator, including types in imported libraries.
13. Handles API version `Enum` used in `@versioned`.

### Access Calculation

If there is no `@access` used in the spec, all model properties, types, and methods in TCGC have `public` accessibility.
If `@access` is decorated on either `Namespace`, `Operation`, types, or model properties, the accessibility is overridden with the new [logic](../reference/decorators/#@Azure.ClientGenerator.Core.access).

### Usage Calculation

If there is no `@usage` used in the spec, all types' usage in TCGC is calculated by the place where the type is used. The `@usage` decorator can extend the usage for one type or all types under one namespace. The calculation logic is [here](../reference/decorators/#@Azure.ClientGenerator.Core.usage).

#### Usage Flag Propagation for Readonly Properties

When TCGC propagates usage flags through model properties, readonly properties receive special handling. The `Input` flag is stripped from the propagation value for readonly properties, but other flags (such as `Output`, `Json`, `Xml`) still propagate through. For example:

- If propagating `Input | Output | Json` through a readonly property, only `Output | Json` propagates to the property's type.
- If propagating only `Input`, the readonly property is skipped entirely (since stripping `Input` leaves no flags to propagate).

This ensures that types reachable only through readonly properties are not incorrectly marked as input types.

### Naming Logic for Anonymous Types

`SdkModelType`, `SdkEnumType`, `SdkUnionType`, and `SdkConstantType` always have names. If the original TypeSpec type does not have a name, TCGC creates a name for it. The naming logic follows these steps:

1. **Find the place where the type is used:**
   - Find if the type is used in the method's underlying operation: either in parameters, body parameter, response header, or response body.
   - Find if the type is used in the method's parameters.
   - Find if the type is used in orphan types.

2. **With the path of where the type is used:**
   - Reversely look up the first path segment whose name is not empty and the segment is a model, union, or method.
   - Create the name with the model, union, or method's name, concatenating with all segments' names starting after that segment.
   - If a segment is an HTTP parameter, the concatenated name is `Request` + parameter name in PascalCase.
   - If a segment is an HTTP body parameter, the concatenated name is `Request`.
   - If a segment is an HTTP response header, the concatenated name is `Response` + header name in PascalCase.
   - If a segment is an HTTP response body, the concatenated name is `Response`.
   - If a segment is a method's parameter, the concatenated name is `Parameter` + parameter name in PascalCase.
   - If a segment is a model's additional property, the concatenated name is `AdditionalProperty`.
   - If a segment is a model's property, the concatenated name is the property name in PascalCase, and the property name is converted to singular if the property type is an array or dictionary.

### Extending the decorator allowlist (additionalDecorators)

By default, TCGC only includes decorators that are on a safe allowlist when populating the `decorators` arrays on the client type graph. Language emitters that need to include extra decorators (for example to enable core/custom decorators in the generated SDK model) can append regular-expression strings to that allowlist using the `additionalDecorators` option passed to `createSdkContext`.

Each entry should be a string containing a regular expression matched against the fully-qualified decorator name (for example: `Azure.ClientGenerator.Core.@override`). Because these are provided as JavaScript strings, backslashes must be escaped (see example).

Example (inside an emitter or emitter class):

```ts
this.sdkContext = await createSdkContext(this.emitterContext, LIB_NAME, {
  additionalDecorators: ["Azure\\.ClientGenerator\\.Core\\.@override"],
  versioning: { previewStringRegex: /$/ },
}); // include all versions and do the filter by ourselves
```

These patterns are appended to the default allowlist used by TCGC; matched decorators will be included on the resulting `Sdk*` types' `decorators` lists.
