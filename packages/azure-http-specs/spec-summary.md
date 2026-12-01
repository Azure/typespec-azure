# Spec Project summary

### Azure_ClientGenerator_Core_Access_InternalOperation

- Endpoints:
  - `get /azure/client-generator-core/access/internalOperation/noDecoratorInInternal`
  - `get /azure/client-generator-core/access/internalOperation/internalDecoratorInInternal`
  - `get /azure/client-generator-core/access/internalOperation/publicDecoratorInInternal`

This scenario contains internal operations. All should be generated but not exposed.
Expected query parameter: name="sample"
Expected response body:

```json
{
  "name": "sample"
}
```

### Azure_ClientGenerator_Core_Access_PublicOperation

- Endpoints:
  - `get /azure/client-generator-core/access/publicOperation/noDecoratorInPublic`
  - `get /azure/client-generator-core/access/publicOperation/publicDecoratorInPublic`

This scenario contains public operations. It should be generated and exported.
Expected query parameter: name="sample"
Expected response body:

```json
{
  "name": "sample"
}
```

### Azure_ClientGenerator_Core_Access_RelativeModelInOperation

- Endpoints:
  - `get /azure/client-generator-core/access/relativeModelInOperation/operation`
  - `get /azure/client-generator-core/access/relativeModelInOperation/discriminator`

This scenario contains internal operations. All should be generated but not exposed.

### Azure_ClientGenerator_Core_Access_SharedModelInOperation

- Endpoints:
  - `get /azure/client-generator-core/access/sharedModelInOperation/public`
  - `get /azure/client-generator-core/access/sharedModelInOperation/internal`

This scenario contains two operations, one public, another internal. The public one should be generated and exported while the internal one should be generated but not exposed.
Expected query parameter: name="sample"
Expected response body:

```json
{
  "name": "sample"
}
```

### Azure_ClientGenerator_Core_AlternateType_ExternalType_getModel

- Endpoint: `get /azure/client-generator-core/alternate-type/external/model`

Input: None
Output: Feature object with geometry, properties, and optional id fields.
Example response:

```json
{
  "type": "Feature",
  "geometry": {
    "type": "Point",
    "coordinates": [-122.25, 37.87]
  },
  "properties": {
    "name": "A single point of interest",
    "category": "landmark",
    "elevation": 100
  },
  "id": "feature-1"
}
```

### Azure_ClientGenerator_Core_AlternateType_ExternalType_getProperty

- Endpoint: `get /azure/client-generator-core/alternate-type/external/property`

Input: None
Output: ModelWithFeatureProperty object with feature and additionalProperty fields.
Example response:

```json
{
  "feature": {
    "type": "Feature",
    "geometry": {
      "type": "Point",
      "coordinates": [-122.25, 37.87]
    },
    "properties": {
      "name": "A single point of interest",
      "category": "landmark",
      "elevation": 100
    },
    "id": "feature-1"
  },
  "additionalProperty": "extra"
}
```

### Azure_ClientGenerator_Core_AlternateType_ExternalType_putModel

- Endpoint: `put /azure/client-generator-core/alternate-type/external/model`

Input: Feature object in request body.
Example input:

```json
{
  "type": "Feature",
  "geometry": {
    "type": "Point",
    "coordinates": [-122.25, 37.87]
  },
  "properties": {
    "name": "A single point of interest",
    "category": "landmark",
    "elevation": 100
  },
  "id": "feature-1"
}
```

Output: None (204/empty response)

### Azure_ClientGenerator_Core_AlternateType_ExternalType_putProperty

- Endpoint: `put /azure/client-generator-core/alternate-type/external/property`

Input: ModelWithFeatureProperty object in request body.
Example input:

```json
{
  "feature": {
    "type": "Feature",
    "geometry": {
      "type": "Point",
      "coordinates": [-122.25, 37.87]
    },
    "properties": {
      "name": "A single point of interest",
      "category": "landmark",
      "elevation": 100
    },
    "id": "feature-1"
  },
  "additionalProperty": "extra"
}
```

Output: None (204/empty response)

### Azure_ClientGenerator_Core_ApiVersion_ClientApiVersions_sendApiVersion

- Endpoint: `post /azure/client-generator-core/api-version/client-api-versions`

Test that the client sends the api-version from @clientApiVersions decorator.
The client api version enum is extended with an older version "2022-10-01" not present in the service versions.
The client should be able to send "2022-10-01" as the api-version query parameter.

### Azure_ClientGenerator_Core_ClientDefaultValue_getHeaderParameter

- Endpoint: `get /azure/client-generator-core/client-default-value/header-parameter`

Test case 4: `@clientDefaultValue` for header parameters.
This scenario tests that client default values are correctly applied to header parameters.

Expected header parameters:
Accept: "application/json;odata.metadata=none" (default)
x-custom-header: "default-value" (default)

Expected response: 204 No Content

### Azure_ClientGenerator_Core_ClientDefaultValue_getOperationParameter

- Endpoint: `get /azure/client-generator-core/client-default-value/operation-parameter`

Test case 2: `@clientDefaultValue` for operation parameter.
This scenario tests that client default values are correctly applied to operation parameters.

Expected query parameter:
name: "test"
pageSize: 10 (default)
format: "json" (default)

Expected response: 204 No Content

### Azure_ClientGenerator_Core_ClientDefaultValue_getPathParameter

- Endpoint: `get /azure/client-generator-core/client-default-value/path-parameter/{segment1}/{segment2}`

Test case 3: `@clientDefaultValue` for first path segment.
This scenario has 2 path segments and tests client default value on the first segment.

Expected path parameters:
segment1: "default-segment1" (default)
segment2: "segment2"

Expected response: 204 No Content

### Azure_ClientGenerator_Core_ClientDefaultValue_putModelProperty

- Endpoint: `put /azure/client-generator-core/client-default-value/model-property`

Test case 1: `@clientDefaultValue` for model property.
This scenario tests that client default values are correctly applied to model properties.

Expected input body:

```json
{
  "name": "test",
  "timeout": 30,
  "tier": "standard",
  "retry": true
}
```

Expected response body:

```json
{
  "name": "test",
  "timeout": 30,
  "tier": "standard",
  "retry": true
}
```

### Azure_ClientGenerator_Core_ClientDoc_Documentation

- Endpoint: `post /azure/client-generator-core/client-doc/harvest`

This scenario tests the @clientDoc decorator which overrides documentation for types in client libraries.
The 'Plant' model has a base doc from TypeSpec and additional client-specific documentation appended via @clientDoc in append mode.
The 'harvest' operation has its documentation completely replaced by @clientDoc in replace mode.

Expected request body:

```json
{
  "name": "Rose",
  "species": "Rosa"
}
```

Expected response body:

```json
{
  "name": "Rose",
  "species": "Rosa"
}
```

### Azure_ClientGenerator_Core_ClientInitialization_DefaultClient_HeaderParam

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/default/header-param/with-query`
  - `get /azure/client-generator-core/client-initialization/default/header-param/with-body`

Client for testing header parameter moved to client level.

Parameters elevated to client level:

- name: "test-name-value" (header parameter)

Expected client usage:

```ts
const client = new HeaderParamClient({
  name: "test-name-value"
});

client.withQuery(id: "test-id");  // No need to pass name here
client.withBody({ name: "test-name" });  // No need to pass name here
```

### Azure_ClientGenerator_Core_ClientInitialization_DefaultClient_MixedParams

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/default/mixed-params/with-query`
  - `get /azure/client-generator-core/client-initialization/default/mixed-params/with-body`

Client for testing a mix of client-level and method-level parameters.

Parameters elevated to client level:

- name: "test-name-value" (header parameter)

Parameters remaining at method level:

- region: "us-west" (query parameter)

Expected client usage:

```ts
const client = new MixedParamsClient({
  name: "test-name-value"
});

client.withQuery(region: "us-west", id: "test-id");  // region stays as method param
client.withBody(region: "us-west", body: { name: "test-name" });  // region stays as method param
```

### Azure_ClientGenerator_Core_ClientInitialization_DefaultClient_MultipleParams

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/default/multiple-params/with-query`
  - `get /azure/client-generator-core/client-initialization/default/multiple-params/with-body`

Client for testing multiple parameters (header and query) moved to client level.

Parameters elevated to client level:

- name: "test-name-value" (header parameter)
- region: "us-west" (query parameter)

Expected client usage:

```ts
const client = new MultipleParamsClient({
  name: "test-name-value",
  region: "us-west"
});

client.withQuery(id: "test-id");  // No need to pass name or region here
client.withBody({ name: "test-name" });  // No need to pass name or region here
```

### Azure_ClientGenerator_Core_ClientInitialization_DefaultClient_ParamAlias

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/default/param-alias/{blob}/with-aliased-name`
  - `get /azure/client-generator-core/client-initialization/default/param-alias/{blobName}/with-original-name`

Client for testing the @paramAlias decorator for renaming parameters in client code.

Parameters elevated to client level:

- blobName: "sample-blob" (path parameter with @paramAlias("blob"))

Expected client usage:

```ts
const client = new ParamAliasClient({
  blobName: "sample-blob",
});

// Operations don't need blob/blobName parameter
client.withAliasedName();
client.withOriginalName();
```

### Azure_ClientGenerator_Core_ClientInitialization_DefaultClient_PathParam

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/default/path/{blobName}/with-query`
  - `get /azure/client-generator-core/client-initialization/default/path/{blobName}/get-standalone`
  - `get /azure/client-generator-core/client-initialization/default/path/{blobName}`

Client for testing a path parameter (blobName) moved to client level.

Parameters elevated to client level:

- blobName: "sample-blob" (path parameter)

Expected client usage:

```ts
const client = new PathParamClient({
  blobName: "sample-blob"
});

// No need to pass blobName to any operations
client.withQuery(format: "text");
client.getStandalone();
client.deleteStandalone();
```

### Azure_ClientGenerator_Core_ClientInitialization_DefaultClient_QueryParam

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/default/query/with-query`
  - `get /azure/client-generator-core/client-initialization/default/query/get-standalone`
  - `get /azure/client-generator-core/client-initialization/default/query/delete-resource`

Client for testing query parameter moved to client level.

Parameters elevated to client level:

- blobName: "test-blob" (query parameter)

Expected client usage:

```ts
const client = new QueryParamClient({
  blobName: "test-blob"
});

// Operations don't need blobName parameter
client.withQuery(format: "text");
client.getStandalone();
client.deleteStandalone();
```

### Azure_ClientGenerator_Core_ClientInitialization_IndividuallyClient_IndividuallyNestedWithHeader

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-header/with-query`
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-header/get-standalone`
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-header/delete-standalone`

Client for testing default -> individually header parameter nested initialization.

The parent client uses default initialization behavior,
and the child client moves header parameters to client level and uses individually initialization.

Parameters elevated to client level:

- name: "test-name-value" (header parameter)

Expected client usage:

```ts
// directly (individually initialized)
const client = new IndividuallyNestedWithHeaderClient({
  name: "test-name-value"
});

// Operations don't need name header parameter
client.withQuery(format: "text");
client.getStandalone();
client.deleteStandalone();
```

### Azure_ClientGenerator_Core_ClientInitialization_IndividuallyClient_IndividuallyNestedWithMixed

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-mixed/with-query`
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-mixed/get-standalone`
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-mixed/delete-standalone`

Client for testing default -> individually mixed parameters nested initialization.

The parent client uses default initialization behavior,
and the child client moves some parameters to client level while keeping others at method level with individually initialization.

Parameters elevated to client level:

- name: "test-name-value" (header parameter)

Parameters remaining at method level:

- region: "us-west" (query parameter)

Expected client usage:

```ts
// directly (individually initialized)
const client = new IndividuallyNestedWithMixedClient({
  name: "test-name-value"
});

// Operations still need region parameter
client.withQuery(region: "us-west", format: "text");
client.getStandalone(region: "us-west");
client.deleteStandalone(region: "us-west");
```

### Azure_ClientGenerator_Core_ClientInitialization_IndividuallyClient_IndividuallyNestedWithMultiple

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-multiple/with-query`
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-multiple/get-standalone`
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-multiple/delete-standalone`

Client for testing default -> individually multiple parameters nested initialization.

The parent client uses default initialization behavior,
and the child client moves multiple parameters (header and query) to client level with individually initialization.

Parameters elevated to client level:

- name: "test-name-value" (header parameter)
- region: "us-west" (query parameter)

Expected client usage:

```ts
// directly (individually initialized)
const client = new IndividuallyNestedWithMultipleClient({
  name: "test-name-value",
  region: "us-west"
});

// Operations don't need name or region parameters
client.withQuery(format: "text");
client.getStandalone();
client.deleteStandalone();
```

### Azure_ClientGenerator_Core_ClientInitialization_IndividuallyClient_IndividuallyNestedWithParamAlias

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-param-alias/{blob}/with-aliased-name`
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-param-alias/{blobName}/with-original-name`

Client for testing default -> individually param alias nested initialization.

The parent client uses default initialization behavior,
and the child client uses individually initialization with param alias.

Parameters elevated to client level:

- blobName: "sample-blob" (path parameter with @paramAlias("blob"))

Expected client usage:

```ts
// directly (individually initialized)
const client = new IndividuallyNestedWithParamAliasClient({
  blobName: "sample-blob",
});

// Operations don't need blob/blobName parameter
client.withAliasedName();
client.withOriginalName();
```

### Azure_ClientGenerator_Core_ClientInitialization_IndividuallyClient_IndividuallyNestedWithPath

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually/{blobName}/with-query`
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually/{blobName}/get-standalone`
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually/{blobName}`

Client for testing default -> individually nested initialization.

The parent client uses default initialization behavior,
and the child client uses individually initialization behavior.

Parameters elevated to client level:

- blobName: "test-resource" (path parameter)

Expected client usage:

```ts
// directly (individually initialized)
const client = new IndividuallyNestedWithPathClient({
  blobName: "test-resource"
});

// Operations don't need blobName parameter
client.withQuery(format: "text");
client.getStandalone();
client.deleteStandalone();
```

### Azure_ClientGenerator_Core_ClientInitialization_IndividuallyClient_IndividuallyNestedWithQuery

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-query/with-query`
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-query/get-standalone`
  - `get /azure/client-generator-core/client-initialization/individually/nested-default-individually-query/delete-resource`

Client for testing default -> individually nested initialization.

The parent client uses default initialization behavior,
and the child client uses individually initialization behavior.

Parameters elevated to client level:

- blobName: "test-blob" (query parameter)

Expected client usage:

```ts
// directly (individually initialized)
const client = new IndividuallyNestedWithQueryClient({
  blobName: "test-blob"
});

// Operations don't need blobName parameter
client.withQuery(format: "text");
client.getStandalone();
client.deleteStandalone();
```

### Azure_ClientGenerator_Core_ClientInitialization_IndividuallyParentClient_IndividuallyParentNestedWithHeaderClient

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-header/with-query`
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-header/get-standalone`
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-header/delete-standalone`

Client for testing default -> individually and parent header parameter nested initialization.

The parent client uses default initialization behavior,
and the child client moves header parameters to client level and uses both individually and parent initialization.

Parameters elevated to client level:

- name: "test-name-value" (header parameter)

Expected client usage:

```ts
// via IndividuallyParentClient (parent initialization)
const client = IndividuallyParentClient.getIndividuallyParentNestedWithHeaderClient({
  name: "test-name-value"
});

// directly (individually initialized)
const client = new IndividuallyParentNestedWithHeaderClient({
  name: "test-name-value"
});

// Operations don't need name header parameter
client.withQuery(format: "text");
client.getStandalone();
client.deleteStandalone();
```

### Azure_ClientGenerator_Core_ClientInitialization_IndividuallyParentClient_IndividuallyParentNestedWithMixedClient

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-mixed/with-query`
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-mixed/get-standalone`
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-mixed/delete-standalone`

Client for testing default -> individually and parent mixed parameters nested initialization.

The parent client uses default initialization behavior,
and the child client moves some parameters to client level while keeping others at method level with both individually and parent initialization.

Parameters elevated to client level:

- name: "test-name-value" (header parameter)

Parameters remaining at method level:

- region: "us-west" (query parameter)

Expected client usage:

```ts
// via IndividuallyParentClient (parent initialization)
const client = IndividuallyParentClient.getIndividuallyParentNestedWithMixedClient({
  name: "test-name-value"
});

// directly (individually initialized)
const client = new IndividuallyParentNestedWithMixedClient({
  name: "test-name-value"
});

// Operations still need region parameter
client.withQuery(region: "us-west", format: "text");
client.getStandalone(region: "us-west");
client.deleteStandalone(region: "us-west");
```

### Azure_ClientGenerator_Core_ClientInitialization_IndividuallyParentClient_IndividuallyParentNestedWithMultipleClient

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-multiple/with-query`
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-multiple/get-standalone`
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-multiple/delete-standalone`

Client for testing default -> individually and parent multiple parameters nested initialization.

The parent client uses default initialization behavior,
and the child client moves multiple parameters (header and query) to client level with both individually and parent initialization.

Parameters elevated to client level:

- name: "test-name-value" (header parameter)
- region: "us-west" (query parameter)

Expected client usage:

```ts
// via IndividuallyParentClient (parent initialization)
const client = IndividuallyParentClient.getIndividuallyParentNestedWithMultipleClient({
  name: "test-name-value",
  region: "us-west"
});

// directly (individually initialized)
const client = new IndividuallyParentNestedWithMultipleClient({
  name: "test-name-value",
  region: "us-west"
});

// Operations don't need name or region parameters
client.withQuery(format: "text");
client.getStandalone();
client.deleteStandalone();
```

### Azure_ClientGenerator_Core_ClientInitialization_IndividuallyParentClient_IndividuallyParentNestedWithParamAliasClient

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-param-alias/{blob}/with-aliased-name`
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-param-alias/{blobName}/with-original-name`

Client for testing default -> individually and parent parameter alias nested initialization.

The parent client uses default initialization behavior,
and the child client renames parameters at client level using @paramAlias with both individually and parent initialization.

Parameters elevated to client level:

- blobName: "test-blob" → renamed to "renamedBlobName" using @paramAlias (query parameter)

Expected client usage:

```ts
// via IndividuallyParentClient (parent initialization)
const client = IndividuallyParentClient.getIndividuallyParentNestedWithParamAliasClient({
  renamedBlobName: "test-blob"  // Renamed from blobName
});

// directly (individually initialized)
const client = new IndividuallyParentNestedWithParamAliasClient({
  renamedBlobName: "test-blob"  // Renamed from blobName
});

// Operations use blob or blobName at method level
client.withAliasedName(blob: "test-blob-path");
client.withOriginalName(blobName: "test-blob-path");
```

### Azure_ClientGenerator_Core_ClientInitialization_IndividuallyParentClient_IndividuallyParentNestedWithPathClient

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent/{blobName}/with-query`
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent/{blobName}/get-standalone`
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent/{blobName}`

Client for testing default -> individually and parent nested initialization.

The parent client uses default initialization behavior,
and the child client uses both individually and parent initialization behavior.

Parameters elevated to client level:

- blobName: "test-resource" (path parameter)

Expected client usage:

```ts
// via IndividuallyParentClient (parent initialization)
const client = IndividuallyParentClient.getIndividuallyParentNestedWithPathClient({
  blobName: "test-resource"
});

// directly (individually initialized)
const client = new IndividuallyParentNestedWithPathClient({
  blobName: "test-resource"
});

// Operations don't need blobName parameter
client.withQuery(format: "text");
client.getStandalone();
client.deleteStandalone();
```

### Azure_ClientGenerator_Core_ClientInitialization_IndividuallyParentClient_IndividuallyParentNestedWithQueryClient

- Endpoints:
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-query/with-query`
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-query/get-standalone`
  - `get /azure/client-generator-core/client-initialization/individually-parent/nested-default-individually-parent-query/delete-resource`

Client for testing default -> individually and parent nested initialization.

The parent client uses default initialization behavior,
and the child client uses both individually and parent initialization behavior.

Parameters elevated to client level:

- blobName: "test-blob" (query parameter)

Expected client usage:

```ts
// via IndividuallyParentClient (parent initialization)
const client = IndividuallyParentClient.getIndividuallyParentNestedWithQueryClient({
  blobName: "test-blob"
});

// directly (individually initialized)
const client = new IndividuallyParentNestedWithQueryClient({
  blobName: "test-blob"
});

// Operations don't need blobName parameter
client.withQuery(format: "text");
client.getStandalone();
client.deleteStandalone();
```

### Azure_ClientGenerator_Core_ClientLocation_MoveMethodParameterToClient_BlobOperations

- Endpoint: `get /azure/client-generator-core/client-location/move-method-parameter-to-client/blob`

Test moving a method parameter to client.

The parameter `storageAccount` from operation `getBlob` should be moved to the `MoveMethodParameterToClient` in the generated code.

Expected request:

- GET /blob?storageAccount=testaccount&container=testcontainer&blob=testblob.txt

Expected response:

- Status: 200
- Body: {"id": "blob-001", "name": "testblob.txt", "size": 1024, "path": "/testcontainer/testblob.txt"}

### Azure_ClientGenerator_Core_ClientLocation_MoveToExistingSubClient_UserOperations

- Endpoints:
  - `get /azure/client-generator-core/client-location/move-to-existing-sub-client/user`
  - `get /azure/client-generator-core/client-location/move-to-existing-sub-client/user`

Test moving an operation from one sub client to another existing sub client.

Operation `deleteUser` from interface `UserOperations` should be moved to interface `AdminOperations` using @clientLocation(AdminOperations).

Expected client structure:

- Interface UserOperations should contain only operation `getUser`
- Interface AdminOperations should contain operations `getAdminInfo` and `deleteUser` (moved from UserOperations)

### Azure_ClientGenerator_Core_ClientLocation_MoveToNewSubClient_ProductOperations

- Endpoints:
  - `get /azure/client-generator-core/client-location/move-to-new-sub-client/products`
  - `get /azure/client-generator-core/client-location/move-to-new-sub-client/products/archive`

Test moving an operation to a new sub client specified by string name.

Operation `archiveProduct` from interface `ProductOperations` should be moved to a new sub client named "ArchiveOperations" using @clientLocation("ArchiveOperations").

Expected client structure:

- Interface ProductOperations should contain only operation `listProducts`
- A new sub client "ArchiveOperations" should be created containing operation `archiveProduct`

### Azure_ClientGenerator_Core_ClientLocation_MoveToRootClient_ResourceOperations

- Endpoints:
  - `get /azure/client-generator-core/client-location/move-to-root-client/resource`
  - `get /azure/client-generator-core/client-location/move-to-root-client/health`

Test moving an operation to the root client.

Operation `getHealthStatus` from interface `ResourceOperations` should be moved to the root client using @clientLocation(service namespace).

Expected client structure:

- Interface ResourceOperations should contain only operation `getResource`
- Root client should contain operation `getHealthStatus` (moved from ResourceOperations)

### Azure_ClientGenerator_Core_DeserializeEmptyStringAsNull_get

- Endpoint: `get /azure/client-generator-core/deserialize-empty-string-as-null/responseModel`

This scenario will be used to test if client code can correctly deserializes an empty url as null.
Expected response body:

```json
{
  "serviceUrl": ""
}
```

### Azure_ClientGenerator_Core_EnumSerialization_discriminatedJsonRoundTrip

- Endpoint: `post /azure/client-generator-core/enum-serialization/discriminator/json`

Serialize and deserialize polymorphic models whose enum discriminator wire names differ from their spec tags.
Cat keeps the spec discriminator tag "cat" but sends "feline"; Dog keeps "dog" but receives "canine".
POST application/json with {"kind": "feline", "name": "Whiskers", "meows": true}.
Expect 200 with {"kind": "canine", "name": "Rex", "barks": false}, deserialized as Dog rather than the base Pet.

### Azure_ClientGenerator_Core_EnumSerialization_extensibleJsonRoundTrip

- Endpoint: `post /azure/client-generator-core/enum-serialization/extensible/json`

Preserve JSON encoded names when flattening an enum into an extensible union.
KnownStatus.ready retains client value "ready" but uses "wire-ready" on the wire.
KnownStatus.empty uses an explicitly empty JSON wire value, while unknown values remain unchanged.
POST application/json with {"known": "wire-ready", "empty": "", "unknown": "custom"}.
Expect 200 with the same application/json body.

### Azure_ClientGenerator_Core_EnumSerialization_extensibleXmlRoundTrip

- Endpoint: `post /azure/client-generator-core/enum-serialization/extensible/xml`

Preserve XML encoded names when flattening an enum into an extensible union.
Known values use Ready and Empty, independently of their JSON names, and unknown values remain unchanged.
POST application/xml with <ExtendedStatusPayload><known>Ready</known><empty>Empty</empty><unknown>custom</unknown></ExtendedStatusPayload>.
Expect 200 with the same application/xml body.

### Azure_ClientGenerator_Core_EnumSerialization_jsonRoundTrip

- Endpoint: `post /azure/client-generator-core/enum-serialization/json`

Serialize and deserialize numeric enum values using their JSON wire names, not their client names or numeric values.
Status.active has client value 1 and JSON wire value "active"; Status.unspecified has client value 0,
client name Unspecified and JSON wire value "unknown". The undecorated Status.other falls back to 2.
POST application/json with {"status": "active", "initial": "unknown", "fallback": 2}.
Expect 200 with the same application/json body.

### Azure_ClientGenerator_Core_EnumSerialization_xmlRoundTrip

- Endpoint: `post /azure/client-generator-core/enum-serialization/xml`

Serialize and deserialize the same numeric enum using XML-specific names rather than JSON names.
Status.active uses Active, Status.unspecified uses Unknown and the undecorated Status.other falls back to 2.
POST application/xml with <StatusPayload><status>Active</status><initial>Unknown</initial><fallback>2</fallback></StatusPayload>.
Expect 200 with the same application/xml body.

### Azure_ClientGenerator_Core_ExactName_EnumValue

- Endpoint: `post /azure/client-generator-core/exact-name/enum-value`

This scenario tests the exact() function applied to an enum value.
The union AgentEndpointProtocol has a member 'a2a' which is renamed using exact("A2A")
scoped per language. Emitters should preserve the exact enum value name 'A2A' without
applying their usual casing conventions (e.g., Python should NOT convert to 'A_2_A',
and C# should NOT convert to 'A2A' → 'A2a' or any other transformation).

Expected request body:

```json
{
  "protocol": "a2a"
}
```

Expected response body:

```json
{
  "protocol": "a2a"
}
```

### Azure_ClientGenerator_Core_ExactName_Model

- Endpoint: `post /azure/client-generator-core/exact-name/model`

This scenario tests the exact() function which prevents language emitters from applying
casing transformations to client names. The model 'ExactModel' is renamed to 'my_model'
using exact(), meaning all languages should preserve the name 'my_model' without any
casing conversion (e.g., Python should NOT convert to 'MyModel' class name,
and C# should NOT convert to 'MyModel').

Expected request body:

```json
{
  "name": "test"
}
```

Expected response body:

```json
{
  "name": "test"
}
```

### Azure_ClientGenerator_Core_ExactName_Operation

- Endpoint: `get /azure/client-generator-core/exact-name/operation`

This scenario tests the exact() function applied to an operation name.
The operation 'myOp' is renamed using exact("myOp") scoped per language.
Emitters should preserve the exact operation name without applying their usual
casing conventions (e.g., Python should NOT convert to 'my_op',
and C# should NOT convert to 'MyOp').

Expected response: 204 No Content

### Azure_ClientGenerator_Core_ExactName_Parameter

- Endpoint: `get /azure/client-generator-core/exact-name/parameter`

This scenario tests the exact() function applied to a parameter name.
The query parameter 'myParam' is renamed using exact("myParam") scoped per language.
Emitters should preserve the exact parameter name without applying their usual
casing conventions (e.g., Python should NOT convert to 'my_param',
and C# should NOT convert to 'MyParam').

Expected query parameter:
myParam: hello

Expected response: 204 No Content

### Azure_ClientGenerator_Core_ExactName_Property

- Endpoint: `post /azure/client-generator-core/exact-name/property`

This scenario tests the exact() function applied to a model property with language scoping.
The property 'name' on ScopedModel is renamed using exact() scoped to each language,
with names that include an underscore prefix to verify that language naming logic does not apply:

- Python: '_my_name' (should not be converted to 'my_name' or other casing)
- Java: '_myName' (should not be converted to remove the underscore prefix)
- C#: '_MyName' (should not be converted to remove the underscore prefix)
- JavaScript: '_myName' (should not be converted to remove the underscore prefix)
- Go: '_MyName' (should not be converted to remove the underscore prefix)
  Each language should preserve the specified exact name as-is without any further casing conversion.

Expected request body:

```json
{
  "name": "test"
}
```

Expected response body:

```json
{
  "name": "test"
}
```

### Azure_ClientGenerator_Core_FlattenProperty_putFlattenModel

- Endpoint: `put /azure/client-generator-core/flatten-property/flattenModel`

Update and receive model with 1 level of flattening.
Expected input body:

```json
{
  "name": "foo",
  "properties": {
    "description": "bar",
    "age": 10
  }
}
```

Expected response body:

```json
{
  "name": "test",
  "properties": {
    "description": "test",
    "age": 1
  }
}
```

### Azure_ClientGenerator_Core_FlattenProperty_putFlattenReadOnlyModel

- Endpoint: `put /azure/client-generator-core/flatten-property/flattenReadOnlyModel`

Test model with flatten property containing all read-only properties.

Expected behavior: When flattening a property that contains only read-only properties:

- For input (write): Read-only properties should not appear in the input model, regardless of flattening

The `properties` and `propertiesOptional` fields contain only read-only properties (`solutionId`,
`title`, `content`). These should be flattened into the parent `Solution` model in the response.

Expected input body:

```json
{
  "name": "foo"
}
```

Expected response body:

```json
{
  "name": "foo",
  "properties": {
    "solutionId": "solution1",
    "title": "Solution Title",
    "content": "Solution Content"
  }
}
```

### Azure_ClientGenerator_Core_FlattenProperty_putFlattenUnknownModel

- Endpoint: `put /azure/client-generator-core/flatten-property/flattenUnknownModel`

Update and receive model with flatten property of unknown type.

Note: `unknown` is a non-model type. The flatten decorator should be ignored for non-model types,
so whether flattened or not, the behavior should be the same. This test verifies that SDKs correctly
ignore flatten for non-model types.

Expected behavior: The `properties` field should NOT be flattened and should remain as-is in the model,
since flatten only applies to model types.

Expected input body:

```json
{
  "name": "foo"
}
```

Expected response body:

```json
{
  "name": "test",
  "properties": {
    "key1": "value1",
    "key2": "value2"
  }
}
```

### Azure_ClientGenerator_Core_FlattenProperty_putNestedFlattenModel

- Endpoint: `put /azure/client-generator-core/flatten-property/nestedFlattenModel`

Update and receive model with 2 levels of flattening.
Expected input body:

```json
{
  "name": "foo",
  "properties": {
    "summary": "bar",
    "properties": {
      "description": "test",
      "age": 10
    }
  }
}
```

Expected response body:

```json
{
  "name": "test",
  "properties": {
    "summary": "test",
    "properties": {
      "description": "foo",
      "age": 1
    }
  }
}
```

### Azure_ClientGenerator_Core_HierarchyBuilding_AnimalOperations_updateDogAsAnimal

- Endpoint: `put /azure/client-generator-core/hierarchy-building/dog/as-animal`

Test operation that accepts Animal input and returns Animal output.
Service expects Dog data and returns Dog data.
Due to @hierarchyBuilding(Pet), Dog should inherit from Pet rather than Animal directly.
Expected request body:

```json
{
  "kind": "dog",
  "name": "Rex",
  "trained": true,
  "breed": "German Shepherd"
}
```

Expected response body:

```json
{
  "kind": "dog",
  "name": "Rex",
  "trained": true,
  "breed": "German Shepherd"
}
```

### Azure_ClientGenerator_Core_HierarchyBuilding_AnimalOperations_updatePetAsAnimal

- Endpoint: `put /azure/client-generator-core/hierarchy-building/pet/as-animal`

Test operation that accepts Animal input and returns Animal output.
Service expects Pet data and returns Pet data.
Expected request body:

```json
{
  "kind": "pet",
  "name": "Buddy",
  "trained": true
}
```

Expected response body:

```json
{
  "kind": "pet",
  "name": "Buddy",
  "trained": true
}
```

### Azure_ClientGenerator_Core_HierarchyBuilding_DogOperations_updateDogAsDog

- Endpoint: `put /azure/client-generator-core/hierarchy-building/dog/as-dog`

Test operation that accepts Dog input and returns Dog output.
This operation validates Dog type directly.
Expected request body:

```json
{
  "kind": "dog",
  "name": "Rex",
  "trained": true,
  "breed": "German Shepherd"
}
```

Expected response body:

```json
{
  "kind": "dog",
  "name": "Rex",
  "trained": true,
  "breed": "German Shepherd"
}
```

### Azure_ClientGenerator_Core_HierarchyBuilding_PetOperations_updateDogAsPet

- Endpoint: `put /azure/client-generator-core/hierarchy-building/dog/as-pet`

Test operation that accepts Pet input and returns Pet output.
Service expects Dog data and returns Dog data.
This validates that Dog can be used as Pet due to @hierarchyBuilding decorator.
Expected request body:

```json
{
  "kind": "dog",
  "name": "Rex",
  "trained": true,
  "breed": "German Shepherd"
}
```

Expected response body:

```json
{
  "kind": "dog",
  "name": "Rex",
  "trained": true,
  "breed": "German Shepherd"
}
```

### Azure_ClientGenerator_Core_HierarchyBuilding_PetOperations_updatePetAsPet

- Endpoint: `put /azure/client-generator-core/hierarchy-building/pet/as-pet`

Test operation that accepts Pet input and returns Pet output.
This operation validates Pet type directly.
Expected request body:

```json
{
  "kind": "pet",
  "name": "Buddy",
  "trained": true
}
```

Expected response body:

```json
{
  "kind": "pet",
  "name": "Buddy",
  "trained": true
}
```

### Azure_ClientGenerator_Core_Lro_Metadata_analyzeJob

- Endpoint: `post /azure/client-generator-core/lro/metadata/jobs:analyze`

Declares a Language-shaped job with several property-level status metadata selections, including
inherited timestamps. Emitter tests should expose the latest received metadata on the poller or
operation rather than waiting for the logical final result.
Expected calls:

- POST `/jobs:analyze` returns 202 with the initial status-monitor body and polling URI;
  `statistics` and `errors` are absent
- GET `/jobs/job-success` returns Running with one succeeded document and an updated timestamp
- GET `/jobs/job-success` returns Succeeded with three succeeded documents, a newer timestamp,
  an empty auxiliary `errors` array, and the result

### Azure_ClientGenerator_Core_Lro_Metadata_analyzeJobWithFailure

- Endpoint: `post /azure/client-generator-core/lro/metadata/jobs/failure:analyze`

Declares a failed Language-shaped job using the same status-monitor model as `analyzeJob`.
The auxiliary `errors` array contains item-level diagnostics and remains available as metadata
even though the LRO fails. The separate structural `error` property is not selected as metadata.
Emitter-specific tests must verify access on the poller or operation after handling its failure.
Expected calls:

- POST `/jobs/failure:analyze` returns 202 with the initial status-monitor body and polling URI
- GET `/jobs/job-failure` returns Running with one succeeded document
- GET `/jobs/job-failure` returns Failed with updated statistics, timestamp, item-level `errors`,
  and the structural `error`, without a logical result

### Azure_ClientGenerator_Core_Lro_Metadata_analyzeWithUsage

- Endpoint: `post /azure/client-generator-core/lro/metadata/analyzers/{analyzerId}:analyze`

Declares a Content Understanding-shaped flow for emitter tests of property-level
`@lroStatusMetadata`.

The optional `usage` value is a typed nested model with optional numeric fields and a token
dictionary. The standard status-monitor `id` remains part of the response model and is not
selected as auxiliary status metadata. Emitter-specific client tests can assert the generated
public usage type and runtime value.

Expected calls:

- POST `/analyzers/analyzer-1:analyze` returns 202 with a status-monitor URI
- GET the status-monitor URI returns a running status with nested `usage`
- GET the status-monitor URI returns a succeeded status with nested `usage` and the result

### Azure_ClientGenerator_Core_Lro_OperationId_analyze

- Endpoint: `post /azure/client-generator-core/lro/operation-id/documentModels/{modelId}:analyze`

Declares a legacy Document Intelligence-shaped flow for emitter tests of
`@lroOperationId` on the status-monitor operation ID path parameter.

The status-monitor body does not model the server-issued result ID. The service returns the
complete opaque status-monitor URI, including its API-version query, and polling must continue
with that URI. Emitter-specific client tests can separately expose `analysis-123` as operation
identity by binding the decorated `resultId` parameter to the returned URI.

Expected calls:

- POST `/documentModels/document-1:analyze` returns 202 with
  `Operation-Location: {endpoint}/documentModels/document-1/analyzeResults/analysis-123?api-version=2022-12-01-preview`
- GET that exact status-monitor URI returns a running status
- GET that exact status-monitor URI returns a succeeded status with the analysis result

### Azure_ClientGenerator_Core_Lro_OperationId_startTranslation

- Endpoint: `post /azure/client-generator-core/lro/operation-id/translations:start`

Declares a status-body operation ID flow where the polling URI does not contain the identifier. After a poll response, emitters use the operation ID property's segments to read `id` from `TranslationStatus` and expose `translation-123` on the SDK operation or poller. Before that response the ID is unavailable. It is not a request parameter and must not be used to construct the polling URL; polling continues with the complete `Operation-Location` URI. The scenario supplies the HTTP flow; emitter tests must verify their public operation-ID accessor.

Expected calls:

- POST `/translations:start` returns 202 with
  `Operation-Location: {endpoint}/translations/status?api-version=2022-12-01-preview`
- GET that exact status-monitor URI returns a running status with `id: translation-123`
- GET that exact status-monitor URI returns a succeeded status with the same ID and result

### Azure_ClientGenerator_Core_Lro_OperationId_startTranslationWithPath

- Endpoint: `post /azure/client-generator-core/lro/operation-id/translations:start-with-path`

Declares a Translation-shaped fallback flow with operation identity in both the Operation-Location path and the status-monitor body. Emitters can expose `translation-456` from the polling URI before the first poll, then use the body's `id` once a status response is available. The ID is SDK operation or poller state, not a replacement for the complete polling URI.

Expected calls:

- POST `/translations:start-with-path` returns 202 with
  `Operation-Location: {endpoint}/translations/operations/translation-456?api-version=2022-12-01-preview`
- GET that exact status-monitor URI returns a running status with `id: translation-456`
- GET that exact status-monitor URI returns a succeeded status with the same ID and result

### Azure_ClientGenerator_Core_Lro_Result_analyzeWithMonitor

- Endpoint: `post /azure/client-generator-core/lro/result/analyses:with-monitor`

Select the entire status monitor as the client LRO result instead of extracting its result property.
POST /analyses:with-monitor with api-version=2022-12-01-preview.
Expect 202 with Operation-Location pointing to /analyses/monitor?api-version=2022-12-01-preview.
GET that URI until status is Succeeded. No separate final GET is required.
Expect the complete AnalysisStatus: {"status": "Succeeded", "result": {"value": "completed"}, "summary": "completed analysis"}.

### Azure_ClientGenerator_Core_Lro_Result_analyzeWithSummary

- Endpoint: `post /azure/client-generator-core/lro/result/analyses:with-summary`

Select a scalar status-monitor property as the client LRO result, independently of @lroResult.
POST /analyses:with-summary with api-version=2022-12-01-preview.
Expect 202 with Operation-Location pointing to /analyses/summary?api-version=2022-12-01-preview.
GET that URI until status is Succeeded. No separate final GET is required.
The terminal body is {"status": "Succeeded", "result": {"value": "completed"}, "summary": "completed analysis"}.
Expect the client result "completed analysis", not the result model or the enclosing AnalysisStatus.

### Azure_ClientGenerator_Core_Lro_Result_createDefault

- Endpoint: `get /azure/client-generator-core/lro/result/default`

Verifies that a resource create-or-replace LRO returns the complete resource even when its polling model defines an `@lroResult` property.
PUT /default/jobs/default with api-version=2022-12-01-preview and body {"status": "Running"}.
Expect 201 with an Operation-Location pointing to /default/jobs/default/status.
Poll until status is Succeeded, then GET /default/jobs/default with the same api-version.
Expect the complete Job: {"id": "default", "status": "Succeeded", "result": {"value": "completed"}}.

### Azure_ClientGenerator_Core_Lro_Result_createWithClientLroResult

- Endpoint: `get /azure/client-generator-core/lro/result/client-result`

Verifies that `@clientLroResult` can preserve an existing SDK contract that returns the established result property of a resource LRO.
PUT /client-result/jobs/client-result with api-version=2022-12-01-preview and body {"status": "Running"}.
Expect 201 with an Operation-Location pointing to /client-result/jobs/client-result/status.
Poll until status is Succeeded, then GET /client-result/jobs/client-result with the same api-version.
Expect the selected JobResult: {"value": "completed"}, not the enclosing Job.

### Azure_ClientGenerator_Core_NextLinkVerb_listItems

- Endpoint: `post /azure/client-generator-core/next-link-verb/items`

Test for @nextLinkVerb decorator with POST verb.
This operation should use POST for both the initial request and the next link request.

Expected initial request: POST /azure/client-generator-core/next-link-verb/items
Expected response body:

```json
{
  "items": [
    {
      "id": "test1"
    }
  ],
  "nextLink": "http://localhost:3000/azure/client-generator-core/next-link-verb/items/page/2"
}
```

Expected next link request: POST /azure/client-generator-core/next-link-verb/items/page/2
Expected response body:

```json
{
  "items": [
    {
      "id": "test2"
    }
  ]
}
```

### Azure_ClientGenerator_Core_Override_GroupParameters_group

- Endpoint: `get /azure/client-generator-core/override/group`

Verify that after `@override` the parameters are grouped correctly to `GroupParametersOptions` in the client method signature.

Expected query parameter:
param1: param1
param2: param2

Expected response: 204 No Content

### Azure_ClientGenerator_Core_Override_RemoveOptionalParameter_removeOptional

- Endpoint: `get /azure/client-generator-core/override/remove-optional/{param1}`

Verify that after `@override`, optional parameters can be removed from the client method signature.

Expected path parameter:
param1: param1

Expected query parameter:
param2: param2

Expected response: 204 No Content

### Azure_ClientGenerator_Core_Override_ReorderParameters_reorder

- Endpoint: `get /azure/client-generator-core/override/reorder/{param2}/{param1}`

Verify that after `@override` the parameters are reordered correctly in the client method signature.

Expected path parameter:
param1: param1
param2: param2

Expected response: 204 No Content

### Azure_ClientGenerator_Core_Override_RequireOptionalParameter_requireOptional

- Endpoint: `get /azure/client-generator-core/override/require-optional/{param1}/{param2}`

Verify that after `@override` an optional parameter can be made required in the client method signature.

Expected path parameter:
param1: param1
param2: param2

Expected response: 204 No Content

### Azure_ClientGenerator_Core_ResponseAsBool_HeadAsBoolean_exists

- Endpoint: `head /azure/client-generator-core/response-as-bool/exists`

Test that a HEAD operation decorated with @responseAsBool returns true for a successful (2xx) response.

Expected call:

- HEAD /azure/client-generator-core/response-as-bool/exists -> 204 (returns true)

### Azure_ClientGenerator_Core_ResponseAsBool_HeadAsBoolean_notExists

- Endpoint: `head /azure/client-generator-core/response-as-bool/exists/not-exists`

Test that a HEAD operation decorated with @responseAsBool returns false for a 404 response.

Expected call:

- HEAD /azure/client-generator-core/response-as-bool/exists/not-exists -> 404 (returns false)

### Azure_ClientGenerator_Core_ResponseReplacement_bytesResponse

- Endpoint: `get /azure/client-generator-core/response-replacement/bytes`

Verify that `replaceResponseWithBytes` exposes the raw response bytes from the generated method
while preserving the JSON service response on the wire.
Expected response:

- Status: 200
- Content-Type: application/json
- Body: {"name":"widget"}

### Azure_ClientGenerator_Core_ResponseReplacement_voidResponse

- Endpoint: `post /azure/client-generator-core/response-replacement/void`

Verify that `replaceResponseWithVoid` removes the generated method response while preserving the
service response on the wire.
Expected response:

- Status: 200
- Body: {"name":"widget"}

### Azure_ClientGenerator_Core_UnionConstraints_knownValues

- Endpoint: `post /azure/client-generator-core/union-constraints/known-values`

Send known values of scalar-constrained unions and receive unknown extensible values.
FixedNumbers remains a fixed int64 enum even though its literals fit in int32.
OpenNumbers is extensible and retains its int64 constraint despite its narrower int32 variant.
OpenFloats uses float32 even though its known literals are integers.
POST with {"fixed": 1, "open": 1, "floating": 1, "nullable": null}.
Expect 200 with {"fixed": 2, "open": 3, "floating": 1.5, "nullable": 3}.

### Azure_ClientGenerator_Core_UnionConstraints_unknownValues

- Endpoint: `post /azure/client-generator-core/union-constraints/unknown-values`

Send unknown extensible numeric values and a non-null nullable union value.
POST with {"fixed": 2, "open": 3, "floating": 1.5, "nullable": 3}.
Expect 200 with {"fixed": 1, "open": 1, "floating": 1, "nullable": null}.
Unknown values must survive serialization, while the nullable union accepts and returns null.

### Azure_ClientGenerator_Core_Usage_ModelInOperation

- Endpoints:
  - `post /azure/client-generator-core/usage/inputToInputOutput`
  - `post /azure/client-generator-core/usage/outputToInputOutput`
  - `post /azure/client-generator-core/usage/modelInReadOnlyProperty`
  - `post /azure/client-generator-core/usage/orphanModelSerializable`

This scenario contains 4 public operations. All should be generated and exported.
'OrphanModel' is not used but specified as 'public' and 'input', so it should be generated in SDK. The 'orphanModelSerializable' operation verifies that the model can be serialized to JSON.
The other models' usage is additive to roundtrip, so they should be generated and exported as well.

### Azure_ClientGenerator_Core_Usage_NamespaceUsage

- Endpoint: `put /azure/client-generator-core/usage/namespaceModelSerializable`

This scenario tests @usage applied to a namespace.
All models within the namespace (including nested sub-namespaces) inherit the usage.
'NamespaceModel' and 'NestedNamespaceModel' are orphan models that should be generated
because their parent namespace has @usage(Usage.input | Usage.json) applied.
The 'namespaceModelSerializable' operation verifies that models from the namespace can be serialized.

### Azure_Core_ApiVersionOverride_LegacyClient_get

- Endpoint: `get /azure/core/api-version-override/legacy`

Verifies that an API-version override on a child client replaces the default service API version.
The client call takes no API-version argument and must send the overridden query parameter
`api-version=2022-10-01` instead of the service version `2025-01-01`.

### Azure_Core_Authentication_Configurations_defaultConfiguration

- Endpoint: `get /azure/core/authentication/configurations/default`

Supply no configuration or endpoint override. The required public default is not the first declared configuration. Use a credential that exchanges the selected configuration's scopes at its tokenUrl. POST form-encoded grant_type=client_credentials, client_id=mock-client-id, client_secret=mock-client-secret, and scope=https://api.loganalytics.io/.default to /azure/core/authentication/configurations/oauth2/public/token. Use the returned access_token as a Bearer token for /public/azure/core/authentication/configurations/default and expect 204. Both the token exchange and the service request are required; do not use a fixed-token credential.

### Azure_Core_Authentication_Configurations_governmentConfiguration

- Endpoint: `get /azure/core/authentication/configurations/government`

Select government without overriding the endpoint. Use a credential that exchanges the selected configuration's scopes at its tokenUrl. POST form-encoded grant_type=client_credentials, client_id=mock-client-id, client_secret=mock-client-secret, and scope=https://api.loganalytics.us/.default to /azure/core/authentication/configurations/oauth2/government/token. Use the returned access_token as a Bearer token for /government/azure/core/authentication/configurations/government and expect 204. Both the token exchange and the service request are required; do not use a fixed-token credential.

### Azure_Core_Basic_createOrReplace

- Endpoint: `get /azure/core/basic`

Should only generate models named User and UserOrder.

Expected path parameter: id=1
Expected query parameter: api-version=2022-12-01-preview

Expected input body:

```json
{
  "name": "Madge"
}
```

Expected response body:

```json
{
  "id": 1,
  "name": "Madge",
  "etag": "11bdc430-65e8-45ad-81d9-8ffa60d55b59"
}
```

### Azure_Core_Basic_createOrUpdate

- Endpoint: `patch /azure/core/basic`

Should only generate models named User and UserOrder.

Expected path parameter: id=1
Expected query parameter: api-version=2022-12-01-preview

Expected input body:

```json
{
  "name": "Madge"
}
```

Expected response body:

```json
{
  "id": 1,
  "name": "Madge"
}
```

### Azure_Core_Basic_delete

- Endpoint: `get /azure/core/basic`

Expected path parameter: id=1

Expected query parameter: api-version=2022-12-01-preview

Expected response of status code 204 with empty body.

### Azure_Core_Basic_export

- Endpoint: `get /azure/core/basic`

Should only generate models named User and UserOrder.

Expected path parameter: id=1
Expected query parameter: format=json
Expected query parameter: api-version=2022-12-01-preview

Expected response body:

```json
{
  "id": 1,
  "name": "Madge",
  "etag": "11bdc430-65e8-45ad-81d9-8ffa60d55b59"
}
```

### Azure_Core_Basic_exportAllUsers

- Endpoint: `post /azure/core/basic`

Should generate a model named User.

Expected query parameter: format=json
Expected query parameter: api-version=2022-12-01-preview

Expected response body:

```json
{
  "users": [
    {
      "id": 1,
      "name": "Madge",
      "etag": "11bdc430-65e8-45ad-81d9-8ffa60d55b59"
    },
    {
      "id": 2,
      "name": "John",
      "etag": "22bdc430-65e8-45ad-81d9-8ffa60d55b59"
    }
  ]
}
```

### Azure_Core_Basic_get

- Endpoint: `get /azure/core/basic`

Should only generate models named User and UserOrder.

Expected path parameter: id=1
Expected query parameter: api-version=2022-12-01-preview

Expected response body:

```json
{
  "id": 1,
  "name": "Madge",
  "etag": "11bdc430-65e8-45ad-81d9-8ffa60d55b59"
}
```

### Azure_Core_Basic_list

- Endpoint: `get /azure/core/basic`

Should only generate models named User and UserOrder.

Should not generate visible model like CustomPage.

Expected query parameter: api-version=2022-12-01-preview&top=5&skip=10&orderby=id&filter=id%20lt%2010&select=id&select=orders&select=etag&expand=orders

Expected response body:

```json
{
  "value": [
    {
      "id": 1,
      "name": "Madge",
      "etag": "11bdc430-65e8-45ad-81d9-8ffa60d55b59",
      "orders": [{ "id": 1, "userId": 1, "detail": "a recorder" }]
    },
    {
      "id": 2,
      "name": "John",
      "etag": "11bdc430-65e8-45ad-81d9-8ffa60d55b5a",
      "orders": [{ "id": 2, "userId": 2, "detail": "a TV" }]
    }
  ]
}
```

### Azure_Core_Lro_Rpc_longRunningRpc

- Endpoint: `post /azure/core/lro/rpc/generations:submit`

Should generate model GenerationOptions and GenerationResult.
GenerationResponse could be generated, depending on implementation.

Expected verb: POST
Expected request body:

```json
{
  "prompt": "text"
}
```

Expected status code: 202
Expected response header: operation-location={endpoint}/generations/operations/operation1
Expected response body:

```json
{
  "id": "operation1",
  "status": "InProgress"
}
```

Expected verb: GET
Expected URL: {endpoint}/generations/operations/operation1

Expected status code: 200
Expected response body:

```json
{
  "id": "operation1",
  "status": "InProgress"
}
```

Expected verb: GET
Expected URL: {endpoint}/generations/operations/operation1

Expected status code: 200
Expected response body:

```json
{
  "id": "operation1",
  "status": "Succeeded",
  "result": {
    "data": "text data"
  }
}
```

### Azure_Core_Lro_Standard_createOrReplace

- Endpoint: `get /azure/core/lro/standard`

Should only generate one model named User.

Expected verb: PUT
Expected path parameter: name=madge

Expected request body:

```json
{
  "role": "contributor"
}
```

Expected status code: 201
Expected response header: operation-location={endpoint}/users/madge/operations/operation1
Expected response body:

```json
{
  "name": "madge",
  "role": "contributor"
}
```

Expected verb: GET
Expected URL: {endpoint}/users/madge/operations/operation1

Expected status code: 200
Expected response body:

```json
{
  "id": "operation1",
  "status": "InProgress"
}
```

Expected verb: GET
Expected URL: {endpoint}/users/madge/operations/operation1

Expected status code: 200
Expected response body:

```json
{
  "id": "operation1",
  "status": "Succeeded"
}
```

(The last GET call on resource URL is optional)
Expected verb: GET
Expected URL: {endpoint}/users/madge

Expected status code: 200
Expected response body:

```json
{
  "name": "madge",
  "role": "contributor"
}
```

### Azure_Core_Lro_Standard_delete

- Endpoint: `get /azure/core/lro/standard`

Expected verb: DELETE
Expected path parameter: name=madge

Expected status code: 202
Expected response header: operation-location={endpoint}/users/madge/operations/operation2
Expected response body:

```json
{
  "id": "operation2",
  "status": "InProgress"
}
```

Expected verb: GET
Expected URL: {endpoint}/users/madge/operations/operation2

Expected status code: 200
Expected response body:

```json
{
  "id": "operation2",
  "status": "InProgress"
}
```

Expected verb: GET
Expected URL: {endpoint}/users/madge/operations/operation2

Expected status code: 200
Expected response body:

```json
{
  "id": "operation2",
  "status": "Succeeded"
}
```

### Azure_Core_Lro_Standard_export

- Endpoint: `get /azure/core/lro/standard`

Should only generate one model named ExportedUser.

Expected verb: POST
Expected path parameter: name=madge
Expected query parameter: format=json

Expected status code: 202
Expected response header: operation-location={endpoint}/users/madge/operations/operation3
Expected response body:

```json
{
  "id": "operation3",
  "status": "InProgress"
}
```

Expected verb: GET
Expected URL: {endpoint}/users/madge/operations/operation3

Expected status code: 200
Expected response body:

```json
{
  "id": "operation3",
  "status": "InProgress"
}
```

Expected verb: GET
Expected URL: {endpoint}/users/madge/operations/operation3

Expected status code: 200
Expected response body:

```json
{
  "id": "operation3",
  "status": "Succeeded",
  "result": {
    "name": "madge",
    "resourceUri": "/users/madge"
  }
}
```

### Azure_Core_Model_AzureCoreEmbeddingVector_get

- Endpoint: `get /azure/core/model/embeddingVector`

Expect to handle an embedding vector. Mock api will return [0, 1, 2, 3, 4]

### Azure_Core_Model_AzureCoreEmbeddingVector_post

- Endpoint: `post /azure/core/model/embeddingVector`

Expect to send a model which has an embedding vector property.

Expected request body:

```json
{ "embedding": [0, 1, 2, 3, 4] }
```

Expected response body:

```json
{ "embedding": [5, 6, 7, 8, 9] }
```

### Azure_Core_Model_AzureCoreEmbeddingVector_put

- Endpoint: `put /azure/core/model/embeddingVector`

Expect to send an embedding vector. Mock api expect to receive [0, 1, 2, 3, 4]

### Azure_Core_Page_listWithCustomPageModel

- Endpoint: `get /azure/core/page/custom-page`

Should ideally only generate models named User and UserOrder. If your language has to, you can also generate CustomPageModel

Expected query parameter: api-version=2022-12-01-preview

Expected response body:

```json
{
  "items": [
    {
      "id": 1,
      "name": "Madge",
      "etag": "11bdc430-65e8-45ad-81d9-8ffa60d55b59"
    }
  ]
}
```

### Azure_Core_Page_listWithPage

- Endpoint: `get /azure/core/page/page`

Should only generate models named User and UserOrder.

Should not generate visible model like Page.

Expected query parameter: api-version=2022-12-01-preview

Expected response body:

```json
{
  "value": [
    {
      "id": 1,
      "name": "Madge",
      "etag": "11bdc430-65e8-45ad-81d9-8ffa60d55b59"
    }
  ]
}
```

### Azure_Core_Page_listWithParameters

- Endpoint: `post /azure/core/page/parameters`

Expected query parameter: api-version=2022-12-01-preview&another=Second

Expected body parameter: {"inputName": "Madge"}

Expected response body:

```json
{
  "value": [
    {
      "id": 1,
      "name": "Madge",
      "etag": "11bdc430-65e8-45ad-81d9-8ffa60d55b59"
    }
  ]
}
```

### Azure_Core_Page_TwoModelsAsPageItem

- Endpoints:
  - `get /azure/core/page/first-item`
  - `get /azure/core/page/second-item`

This scenario is to test two operations with two different page item types.

### Azure_Core_Page_withParameterizedNextLink

- Endpoint: `get /azure/core/page/with-parameterized-next-link`

  This scenario tests the Azure.Core.Legacy.parameterizedNextLink decorator which ensures original request
  parameters are maintained in next link URLs.

  Expected query parameters on initial request:
  - includePending=true
  - select=name

  Expected query parameters on next link request. Note: the SDK will need to re-inject this parameter:
  - includePending=true (note: the client will need to manually re-inject this parameter into the next link)
  - select=name (note: this is returned in the next link, the client does NOT need to manually re-inject this parameter)

  Expected concatenation of the paged items:

  ```json
  {
    "value": [
      {
        "id": 1,
        "name": "User1"
      },
      {
        "id": 2,
        "name": "User2"
      }
    ]
  }
  ```

  Note that the nextLink preserves the original filter and select parameters.

### Azure_Core_Page_withRelativeNextLink

- Endpoint: `get /azure/core/page/with-relative-next-link`

  This scenario tests pagination where the nextLink is a relative URL instead of an absolute URL.
  When a relative URL is used, the client must resolve it against the endpoint base URL for subsequent requests.

  Expected query parameter on initial request:
  - api-version=2022-12-01-preview

  Expected response body (first page):

  ```json
  {
    "value": [
      {
        "id": 1,
        "name": "User1",
        "etag": "11bdc430-65e8-45ad-81d9-8ffa60d55b59"
      }
    ],
    "nextLink": "/azure/core/page/with-relative-next-link/page/2"
  }
  ```

  Expected query parameter on next link request:
  - api-version=2022-12-01-preview

  Expected response body (second page):

  ```json
  {
    "value": [
      {
        "id": 2,
        "name": "User2",
        "etag": "11bdc430-65e8-45ad-81d9-8ffa60d55b59"
      }
    ]
  }
  ```

  Note: The nextLink is a relative URL, not an absolute URL. The client must resolve it against the service endpoint.

### Azure_Core_Scalar_AzureLocationScalar_get

- Endpoint: `get /azure/core/scalar/azureLocation`

Expect to handle a azureLocation value. Mock api will return 'eastus'

### Azure_Core_Scalar_AzureLocationScalar_header

- Endpoint: `post /azure/core/scalar/azureLocation/header`

Expect to send a azureLocation value as header.
Expected header parameter: `region="eastus"`

### Azure_Core_Scalar_AzureLocationScalar_post

- Endpoint: `post /azure/core/scalar/azureLocation`

Expect to send a model which has an azureLocation property.

Expected request body:

```json
{ "location": "eastus" }
```

Expected response body:

```json
{ "location": "eastus" }
```

### Azure_Core_Scalar_AzureLocationScalar_put

- Endpoint: `put /azure/core/scalar/azureLocation`

Expect to send a azureLocation value. Mock api expect to receive 'eastus'

### Azure_Core_Scalar_AzureLocationScalar_query

- Endpoint: `post /azure/core/scalar/azureLocation/query`

Expect to send a azureLocation value as query.
Expected query parameter: `region="eastus"`

### Azure_Core_Traits_repeatableAction

- Endpoint: `get /azure/core/traits`

Expected path parameter: id=1
Expected header parameters:

- repeatability-request-id=<any uuid>
- repeatability-first-sent=<any HTTP header date>
  Expected request body:

```json
{
  "userActionValue": "test"
}
```

Expected response header:

- repeatability-result=accepted
  Expected response body:

```json
{
  "userActionResult": "test"
}
```

### Azure_Core_Traits_smokeTest

- Endpoint: `get /azure/core/traits`

SDK should not genreate `clientRequestId` paramerter but use policy to auto-set the header.
Expected path parameter: id=1
Expected query parameter: api-version=2022-12-01-preview
Expected header parameters:

- foo=123
- if-match=valid
- if-none-match=invalid
- if-unmodified-since=Fri, 26 Aug 2022 14:38:00 GMT
- if-modified-since=Thu, 26 Aug 2021 14:38:00 GMT
- x-ms-client-request-id=<any uuid string>

Expected response header:

- bar="456"
- x-ms-client-request-id=<uuid string same with request header>
- etag="11bdc430-65e8-45ad-81d9-8ffa60d55b59"

Expected response body:

```json
{
  "id": 1,
  "name": "Madge"
}
```

### Azure_Encode_Duration_durationConstant

- Endpoint: `put /azure/encode/duration/duration-constant`

Test case for azure specific encoding. SDK should generate correct serialization format according to the set encoding.
Expected request body:

```json
{
  "input": "1.02:59:59.5000000"
}
```

### Azure_Example_Basic

- Endpoint: `post /azure/example/basic/basic`

Expected request and response is same as the JSON example at examples/2022-12-01-preview/basic.json

When generate the code, one need to set the "examples-dir" option.

Expected query parameter: query-param=query&api-version=2022-12-01-preview
Expected header parameter: header-param=header

Expected input body:

```json
{
  "stringProperty": "text",
  "modelProperty": {
    "int32Property": 1,
    "float32Property": 1.5,
    "enumProperty": "EnumValue1"
  },
  "arrayProperty": ["item"],
  "recordProperty": {
    "record": "value"
  }
}
```

Expected response body:

```json
{
  "stringProperty": "text"
}
```

### Azure_Payload_Pageable_list

- Endpoint: `get /azure/payload/pageable`

List users.

SDK may hide the "maxpagesize" from API signature. The functionality of "maxpagesize" could be in related language Page model.

Expected query parameter:
maxpagesize=3

Expected response body:

```json
{
  "value": [
    {
      "name": "user5"
    },
    {
      "name": "user6"
    },
    {
      "name": "user7"
    }
  ],
  "nextLink": "{endpoint}/azure/payload/pageable?skipToken=name-user7&maxpagesize=3"
}
```

Expected query parameter:
skipToken=name-user7
maxpagesize=3

```json
{
  "value": [
    {
      "name": "user8"
    }
  ]
}
```

### Azure_ResourceManager_CommonProperties_ArmResourceIdentifiers_createOrReplace

- Endpoint: `put https://management.azure.com`

Resource PUT operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.CommonProperties/armResourceIdentifierResources/armId
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "location": "eastus",
  "properties": {
    "simpleArmId": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Network/virtualNetworks/myVnet",
    "armIdWithType": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Network/virtualNetworks/myVnet",
    "armIdWithTypeAndScope": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Network/virtualNetworks/myVnet",
    "armIdWithAllScopes": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/virtualMachines/myVm",
    "armIdWithGroupScope": "/providers/Microsoft.Management/serviceGroups/test-sg/providers/Microsoft.Authorization/roleDefinitions/00000000-0000-0000-0000-000000000000"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.CommonProperties/armResourceIdentifierResources/armId",
  "location": "eastus",
  "name": "armId",
  "type": "Azure.ResourceManager.CommonProperties/armResourceIdentifierResources",
  "properties": {
    "provisioningState": "Succeeded",
    "simpleArmId": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Network/virtualNetworks/myVnet",
    "armIdWithType": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Network/virtualNetworks/myVnet",
    "armIdWithTypeAndScope": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Network/virtualNetworks/myVnet",
    "armIdWithAllScopes": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/virtualMachines/myVm",
    "armIdWithGroupScope": "/providers/Microsoft.Management/serviceGroups/test-sg/providers/Microsoft.Authorization/roleDefinitions/00000000-0000-0000-0000-000000000000"
  }
}
```

### Azure_ResourceManager_CommonProperties_ArmResourceIdentifiers_get

- Endpoint: `get https://management.azure.com`

Resource GET operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.CommonProperties/armResourceIdentifierResources/armId
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.CommonProperties/armResourceIdentifierResources/armId",
  "location": "eastus",
  "name": "armId",
  "type": "Azure.ResourceManager.CommonProperties/armResourceIdentifierResources",
  "properties": {
    "provisioningState": "Succeeded",
    "simpleArmId": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Network/virtualNetworks/myVnet",
    "armIdWithType": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Network/virtualNetworks/myVnet",
    "armIdWithTypeAndScope": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Network/virtualNetworks/myVnet",
    "armIdWithAllScopes": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/virtualMachines/myVm",
    "armIdWithGroupScope": "/providers/Microsoft.Management/serviceGroups/test-sg/providers/Microsoft.Authorization/roleDefinitions/00000000-0000-0000-0000-000000000000"
  }
}
```

### Azure_ResourceManager_CommonProperties_Error_createForUserDefinedError

- Endpoint: `put https://management.azure.com`

Resource PUT operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.CommonProperties/confidentialResources/confidential",
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "location": <any string>,
  "properties": {
    "username": "00"
  }
}
```

Expected response status code: 400
Expected response body:

```json
{
  "error": {
    "code": "BadRequest",
    "message": "Username should not contain only numbers.",
    "innererror": {
      "exceptiontype": "general"
    }
  }
}
```

### Azure_ResourceManager_CommonProperties_Error_getForPredefinedError

- Endpoint: `get https://management.azure.com`

Resource GET operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.CommonProperties/confidentialResources/confidential",
Expected query parameter: api-version=2023-12-01-preview

Expected response status code: 404
Expected response body:

```json
{
  "error": {
    "code": "ResourceNotFound",
    "message": "The Resource 'Azure.ResourceManager.CommonProperties/confidentialResources/confidential' under resource group 'test-rg' was not found."
  }
}
```

### Azure_ResourceManager_CommonProperties_ManagedIdentity_createWithSystemAssigned

- Endpoint: `put https://management.azure.com`

Resource PUT operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.CommonProperties/managedIdentityTrackedResources/identity",
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "location": "eastus",
  "tags": {
    "tagKey1": "tagValue1"
  },
  "properties": {},
  "identity": {
    "type": "SystemAssigned"
  }
}
```

Expected response body:

```json
{
  "id":"/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.CommonProperties/managedIdentityTrackedResources/identity",
  "location": "eastus",
  "tags": {
    "tagKey1": "tagValue1"
  },
  "identity": {
    "type": "SystemAssigned",
    "principalId": <any uuid string>,
    "tenantId": <any uuid string>
   },
  "properties": {
    "provisioningState": "Succeeded"
  }
}
```

### Azure_ResourceManager_CommonProperties_ManagedIdentity_get

- Endpoint: `get https://management.azure.com`

Resource GET operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.CommonProperties/managedIdentityTrackedResources/identity",
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id":"/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.CommonProperties/managedIdentityTrackedResources/identity",
  "location": "eastus",
  "tags": {
    "tagKey1": "tagValue1"
  },
  "identity": {
    "type": "SystemAssigned",
    "principalId": <any uuid string>
    "tenantId": <any uuid string>
   },
  "properties": {
    "provisioningState": "Succeeded"
  }
}
```

### Azure_ResourceManager_CommonProperties_ManagedIdentity_updateWithUserAssignedAndSystemAssigned

- Endpoint: `patch https://management.azure.com`

Resource PATCH operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.CommonProperties/managedIdentityTrackedResources/identity",
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "identity": {
    "type": "SystemAssigned,UserAssigned",
    "userAssignedIdentities": {
      "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.ManagedIdentity/userAssignedIdentities/id1": {}
    }
  }
}
```

Expected response body:

```json
{
  "id":"/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.CommonProperties/managedIdentityTrackedResources/identity",
  "location": "eastus",
  "tags": {
    "tagKey1": "tagValue1"
  },
  "identity": {
    "type": "SystemAssigned,UserAssigned",
    "userAssignedIdentities": {
      "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.ManagedIdentity/userAssignedIdentities/id1": {
        "principalId": <any uuid string>,
        "clientId": <any uuid string>
      },
    },
    "principalId": <any uuid string>,
    "tenantId": <any uuid string>
  },
  "properties": {
    "provisioningState": "Succeeded"
  }
}
```

### Azure_ResourceManager_Example

- Endpoint: `get https://management.azure.com`

Generate management-plane sample code using the unified YAML example at examples.yaml.
Do not set "examples-dir"; the scenario-local tspconfig.yaml enables discovery.
Expected sample provenance: examples.yaml#list.
List widgets in resource group test-rg, returning one widget named widget.

### Azure_ResourceManager_LargeHeader_LargeHeaders_two6k

- Endpoint: `post https://management.azure.com`

Resource POST operation with long LRO headers(> 6KB + 6KB = 12KB).
To pass the test, client should accept both:

1. Single header size that's more than 6KB. 7KB is sure to pass the test.
2. Total headers size that's more than 12KB. 13KB is sure to pass the test.

Service returns both Location and Azure-AsyncOperation header on initial request.
final-state-via: location

Expected verb: POST
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.LargeHeader/largeHeaders/header1/two6k
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 202
Expected response headers:

- Azure-AsyncOperation={endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.LargeHeader/locations/eastus/operations/post?userContext=<6KB-string>
- Location={endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.LargeHeader/operations/post?userContext=<6KB-string>
  Expected no response body

Whether you do polling through AAO, Location or combined, first one will respond with provisioning state "InProgress", second one with "Succeeded".

AAO first poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.LargeHeader/locations/eastus/operations/post_aao?userContext=<6KB-string>
Expected status code: 200
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.LargeHeader/locations/eastus/operations/post_aao?userContext=<6KB-string>",
  "name": "post_aao",
  "status": "InProgress",
  "startTime": "2024-11-08T01:41:53.5508583+00:00"
}
```

AAO second poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.LargeHeader/locations/eastus/operations/post_aao?userContext=<6KB-string>
Expected status code: 200
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.LargeHeader/locations/eastus/operations/post_aao?userContext=<6KB-string>",
  "name": "post_aao",
  "status": "Succeeded",
  "startTime": "2024-11-08T01:41:53.5508583+00:00",
  "endTime": "2024-11-08T01:42:41.5354192+00:00"
}
```

Location first poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.LargeHeader/locations/eastus/operations/post_location?userContext=<6KB-string>
Expected status code: 202
Expected no response body

Location second poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.LargeHeader/locations/eastus/operations/post_location?userContext=<6KB-string>
Expected status code: 200
Expected response body:

```json
{
  "succeeded": true
}
```

### Azure_ResourceManager_ManagementGroup_ManagementGroupChildResources_createOrUpdate

- Endpoint: `put https://management.azure.com`

Resource PUT operation at management group scope.
Expected path: /providers/Microsoft.Management/managementGroups/test-mg/providers/Microsoft.ManagementGroupChild/managementGroupChildResources/resource
Expected query parameter: api-version=2023-12-01-preview

Expected request body:

```json
{
  "properties": {
    "description": "valid"
  }
}
```

Expected response body:

```json
{
  "id": "/providers/Microsoft.Management/managementGroups/test-mg/providers/Microsoft.ManagementGroupChild/managementGroupChildResources/resource",
  "name": "resource",
  "type": "Microsoft.ManagementGroupChild/managementGroupChildResources",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_ManagementGroup_ManagementGroupChildResources_delete

- Endpoint: `delete https://management.azure.com`

Resource DELETE operation at management group scope.
Expected path: /providers/Microsoft.Management/managementGroups/test-mg/providers/Microsoft.ManagementGroupChild/managementGroupChildResources/resource
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 204

### Azure_ResourceManager_ManagementGroup_ManagementGroupChildResources_get

- Endpoint: `get https://management.azure.com`

Resource GET operation at management group scope.
Expected path: /providers/Microsoft.Management/managementGroups/test-mg/providers/Microsoft.ManagementGroupChild/managementGroupChildResources/resource
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id": "/providers/Microsoft.Management/managementGroups/test-mg/providers/Microsoft.ManagementGroupChild/managementGroupChildResources/resource",
  "name": "resource",
  "type": "Microsoft.ManagementGroupChild/managementGroupChildResources",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_ManagementGroup_ManagementGroupChildResources_listByManagementGroup

- Endpoint: `get https://management.azure.com`

Resource LIST operation at management group scope.
Expected path: /providers/Microsoft.Management/managementGroups/test-mg/providers/Microsoft.ManagementGroupChild/managementGroupChildResources
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "value": [{
    "id": "/providers/Microsoft.Management/managementGroups/test-mg/providers/Microsoft.ManagementGroupChild/managementGroupChildResources/resource",
    "name": "resource",
    "type": "Microsoft.ManagementGroupChild/managementGroupChildResources",
    "properties":{
      "description": "valid",
      "provisioningState": "Succeeded"
    },
    "systemData": {
      "createdBy": "AzureSDK",
      "createdByType": "User",
      "createdAt": <any date>,
      "lastModifiedBy": "AzureSDK",
      "lastModifiedAt": <any date>,
      "lastModifiedByType": "User"
    }
  }]
}
```

### Azure_ResourceManager_ManagementGroup_ManagementGroupChildResources_update

- Endpoint: `patch https://management.azure.com`

Resource PATCH operation at management group scope.
Expected path: /providers/Microsoft.Management/managementGroups/test-mg/providers/Microsoft.ManagementGroupChild/managementGroupChildResources/resource
Expected query parameter: api-version=2023-12-01-preview

Expected request body:

```json
{
  "properties": {
    "description": "valid2"
  }
}
```

Expected response body:

```json
{
  "id": "/providers/Microsoft.Management/managementGroups/test-mg/providers/Microsoft.ManagementGroupChild/managementGroupChildResources/resource",
  "name": "resource",
  "type": "Microsoft.ManagementGroupChild/managementGroupChildResources",
  "properties":{
    "description": "valid2",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_MethodSubscriptionId_MixedSubscriptionPlacement_ResourceGroupResourceOperations_delete

- Endpoint: `delete https://management.azure.com`

Resource DELETE operation for resource group-scoped resource with client-level subscriptionId in mixed scenario.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.MethodSubscriptionId/resourceGroupResources/rg-resource
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 204

### Azure_ResourceManager_MethodSubscriptionId_MixedSubscriptionPlacement_ResourceGroupResourceOperations_get

- Endpoint: `get https://management.azure.com`

Resource GET operation for resource group-scoped resource with client-level subscriptionId in mixed scenario.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.MethodSubscriptionId/resourceGroupResources/rg-resource
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.MethodSubscriptionId/resourceGroupResources/rg-resource",
  "name": "rg-resource",
  "type": "Azure.ResourceManager.MethodSubscriptionId/resourceGroupResources",
  "location": "eastus",
  "properties": {
    "resourceGroupSetting": "test-setting",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_MethodSubscriptionId_MixedSubscriptionPlacement_ResourceGroupResourceOperations_put

- Endpoint: `put https://management.azure.com`

Resource PUT operation for resource group-scoped resource with client-level subscriptionId in mixed scenario.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.MethodSubscriptionId/resourceGroupResources/rg-resource
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "location": "eastus",
  "properties": {
    "resourceGroupSetting": "test-setting"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.MethodSubscriptionId/resourceGroupResources/rg-resource",
  "name": "rg-resource",
  "type": "Azure.ResourceManager.MethodSubscriptionId/resourceGroupResources",
  "location": "eastus",
  "properties": {
    "resourceGroupSetting": "test-setting",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_MethodSubscriptionId_MixedSubscriptionPlacement_SubscriptionResourceOperations_delete

- Endpoint: `delete https://management.azure.com`

Resource DELETE operation for subscription-scoped resource with method-level subscriptionId in mixed scenario.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResources/sub-resource
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 204

### Azure_ResourceManager_MethodSubscriptionId_MixedSubscriptionPlacement_SubscriptionResourceOperations_get

- Endpoint: `get https://management.azure.com`

Resource GET operation for subscription-scoped resource with method-level subscriptionId in mixed scenario.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResources/sub-resource
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResources/sub-resource",
  "name": "sub-resource",
  "type": "Azure.ResourceManager.MethodSubscriptionId/subscriptionResources",
  "properties": {
    "subscriptionSetting": "test-sub-setting",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_MethodSubscriptionId_MixedSubscriptionPlacement_SubscriptionResourceOperations_put

- Endpoint: `put https://management.azure.com`

Resource PUT operation for subscription-scoped resource with method-level subscriptionId in mixed scenario.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResources/sub-resource
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "properties": {
    "subscriptionSetting": "test-sub-setting"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResources/sub-resource",
  "name": "sub-resource",
  "type": "Azure.ResourceManager.MethodSubscriptionId/subscriptionResources",
  "properties": {
    "subscriptionSetting": "test-sub-setting",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_MethodSubscriptionId_Operations

- Endpoint: `get https://management.azure.com`

Operations list GET operation for Azure.ResourceManager.MethodSubscriptionId.
Expected path: /providers/Azure.ResourceManager.MethodSubscriptionId/operations
Expected query parameter: api-version=2023-12-01-preview
Expected response body:

```json
{
  "value": [
    {
      "name": "Azure.ResourceManager.MethodSubscriptionId/services/read",
      "isDataAction": false,
      "display": {
        "provider": "Azure.ResourceManager.MethodSubscriptionId",
        "resource": "services",
        "operation": "Lists services",
        "description": "Lists registered services"
      }
    }
  ]
}
```

### Azure_ResourceManager_MethodSubscriptionId_TwoSubscriptionResourcesMethodLevel_SubscriptionResource1Operations_delete

- Endpoint: `delete https://management.azure.com`

Resource DELETE operation for SubscriptionResource1 with method-level subscriptionId.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResource1s/sub-resource-1
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 204

### Azure_ResourceManager_MethodSubscriptionId_TwoSubscriptionResourcesMethodLevel_SubscriptionResource1Operations_get

- Endpoint: `get https://management.azure.com`

Resource GET operation for SubscriptionResource1 with method-level subscriptionId.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResource1s/sub-resource-1
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResource1s/sub-resource-1",
  "name": "sub-resource-1",
  "type": "Azure.ResourceManager.MethodSubscriptionId/subscriptionResource1s",
  "properties": {
    "description": "Valid subscription resource 1",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_MethodSubscriptionId_TwoSubscriptionResourcesMethodLevel_SubscriptionResource1Operations_put

- Endpoint: `put https://management.azure.com`

Resource PUT operation for SubscriptionResource1 with method-level subscriptionId.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResource1s/sub-resource-1
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "properties": {
    "description": "Valid subscription resource 1"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResource1s/sub-resource-1",
  "name": "sub-resource-1",
  "type": "Azure.ResourceManager.MethodSubscriptionId/subscriptionResource1s",
  "properties": {
    "description": "Valid subscription resource 1",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_MethodSubscriptionId_TwoSubscriptionResourcesMethodLevel_SubscriptionResource2Operations_delete

- Endpoint: `delete https://management.azure.com`

Resource DELETE operation for SubscriptionResource2 with method-level subscriptionId.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResource2s/sub-resource-2
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 204

### Azure_ResourceManager_MethodSubscriptionId_TwoSubscriptionResourcesMethodLevel_SubscriptionResource2Operations_get

- Endpoint: `get https://management.azure.com`

Resource GET operation for SubscriptionResource2 with method-level subscriptionId.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResource2s/sub-resource-2
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResource2s/sub-resource-2",
  "name": "sub-resource-2",
  "type": "Azure.ResourceManager.MethodSubscriptionId/subscriptionResource2s",
  "properties": {
    "configValue": "test-config",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_MethodSubscriptionId_TwoSubscriptionResourcesMethodLevel_SubscriptionResource2Operations_put

- Endpoint: `put https://management.azure.com`

Resource PUT operation for SubscriptionResource2 with method-level subscriptionId.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResource2s/sub-resource-2
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "properties": {
    "configValue": "test-config"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.MethodSubscriptionId/subscriptionResource2s/sub-resource-2",
  "name": "sub-resource-2",
  "type": "Azure.ResourceManager.MethodSubscriptionId/subscriptionResource2s",
  "properties": {
    "configValue": "test-config",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": "2023-01-01T00:00:00.000Z",
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_MultiService_Compute_VirtualMachines_createOrUpdate

- Endpoint: `put https://management.azure.com`

Test that a client can expose operations from multiple services. This operaton should be called like this: `client.virtualMachines.createOrUpdate(...)`.

PUT (create or update) a Virtual Machine.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/virtualMachines/vm1
Expected query parameter: api-version=2025-04-01
Expected request body:

```json
{
  "location": "eastus",
  "properties": {}
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/virtualMachines/vm1",
  "name": "vm1",
  "type": "Microsoft.Compute/virtualMachines",
  "location": "eastus",
  "properties": {
    "provisioningState": "Succeeded"
  }
}
```

### Azure_ResourceManager_MultiService_Compute_VirtualMachines_get

- Endpoint: `get https://management.azure.com`

Test that a client can expose operations from multiple services. This operaton should be called like this: `client.virtualMachines.get(...)`.

GET a Virtual Machine.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/virtualMachines/vm1
Expected query parameter: api-version=2025-04-01

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/virtualMachines/vm1",
  "name": "vm1",
  "type": "Microsoft.Compute/virtualMachines",
  "location": "eastus",
  "properties": {
    "provisioningState": "Succeeded"
  }
}
```

### Azure_ResourceManager_MultiService_ComputeDisk_Disks_createOrUpdate

- Endpoint: `put https://management.azure.com`

Test that a client can expose operations from multiple services. This operaton should be called like this: `client.disks.createOrUpdate(...)`.

PUT (create or update) a Disk resource.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/disks/disk1
Expected query parameter: api-version=2025-01-02
Expected request body:

```json
{
  "location": "eastus",
  "properties": {}
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/disks/disk1",
  "name": "disk1",
  "type": "Microsoft.Compute/disks",
  "location": "eastus",
  "properties": {
    "provisioningState": "Succeeded"
  }
}
```

### Azure_ResourceManager_MultiService_ComputeDisk_Disks_get

- Endpoint: `get https://management.azure.com`

Test that a client can expose operations from multiple services. This operaton should be called like this: `client.disks.get(...)`.

GET a Disk resource.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/disks/disk1
Expected query parameter: api-version=2025-01-02

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/disks/disk1",
  "name": "disk1",
  "type": "Microsoft.Compute/disks",
  "location": "eastus",
  "properties": {
    "provisioningState": "Succeeded"
  }
}
```

### Azure_ResourceManager_MultiServiceSharedModels_Compute_VirtualMachines_createOrUpdate

- Endpoint: `put https://management.azure.com`

Test that a client can expose operations from multiple services with shared models. This operation should be called like this: `client.virtualMachines.createOrUpdate(...)`.

PUT (create or update) a Virtual Machine.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/virtualMachinesShared/vm-shared1
Expected query parameter: api-version=2025-05-01
Expected request body:

```json
{
  "location": "eastus",
  "properties": {
    "metadata": {
      "createdBy": "user@example.com",
      "tags": {
        "environment": "production"
      }
    }
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/virtualMachinesShared/vm-shared1",
  "name": "vm-shared1",
  "type": "Microsoft.Compute/virtualMachinesShared",
  "location": "eastus",
  "properties": {
    "provisioningState": "Succeeded",
    "metadata": {
      "createdAt": "2025-01-01T00:00:00Z",
      "createdBy": "user@example.com",
      "tags": {
        "environment": "production"
      }
    }
  }
}
```

### Azure_ResourceManager_MultiServiceSharedModels_Compute_VirtualMachines_get

- Endpoint: `get https://management.azure.com`

Test that a client can expose operations from multiple services with shared models. This operation should be called like this: `client.virtualMachines.get(...)`.

GET a Virtual Machine.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/virtualMachinesShared/vm-shared1
Expected query parameter: api-version=2025-05-01

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/virtualMachinesShared/vm-shared1",
  "name": "vm-shared1",
  "type": "Microsoft.Compute/virtualMachinesShared",
  "location": "eastus",
  "properties": {
    "provisioningState": "Succeeded",
    "metadata": {
      "createdAt": "2025-01-01T00:00:00Z",
      "createdBy": "user@example.com",
      "tags": {
        "environment": "production"
      }
    }
  }
}
```

### Azure_ResourceManager_MultiServiceSharedModels_Storage_StorageAccounts_createOrUpdate

- Endpoint: `put https://management.azure.com`

Test that a client can expose operations from multiple services with shared models. This operation should be called like this: `client.storageAccounts.createOrUpdate(...)`.

PUT (create or update) a Storage Account.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Storage/storageAccounts/account1
Expected query parameter: api-version=2025-02-01
Expected request body:

```json
{
  "location": "westus",
  "properties": {
    "metadata": {
      "createdBy": "admin@example.com",
      "tags": {
        "department": "engineering"
      }
    }
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Storage/storageAccounts/account1",
  "name": "account1",
  "type": "Microsoft.Storage/storageAccounts",
  "location": "westus",
  "properties": {
    "provisioningState": "Succeeded",
    "metadata": {
      "createdAt": "2025-01-02T00:00:00Z",
      "createdBy": "admin@example.com",
      "tags": {
        "department": "engineering"
      }
    }
  }
}
```

### Azure_ResourceManager_MultiServiceSharedModels_Storage_StorageAccounts_get

- Endpoint: `get https://management.azure.com`

Test that a client can expose operations from multiple services with shared models. This operation should be called like this: `client.storageAccounts.get(...)`.

GET a Storage Account.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Storage/storageAccounts/account1
Expected query parameter: api-version=2025-02-01

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Storage/storageAccounts/account1",
  "name": "account1",
  "type": "Microsoft.Storage/storageAccounts",
  "location": "westus",
  "properties": {
    "provisioningState": "Succeeded",
    "metadata": {
      "createdAt": "2025-01-02T00:00:00Z",
      "createdBy": "admin@example.com",
      "tags": {
        "department": "engineering"
      }
    }
  }
}
```

### Azure_ResourceManager_NonResource_NonResourceOperations_create

- Endpoint: `put https://management.azure.com/subscriptions/{subscriptionId}/providers/Microsoft.NonResource/locations/{location}/otherParameters/{parameter}`

It's non-resource put operation operating on non-resource model, though the model has `id`, `name`, `type` properties.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Microsoft.NonResource/locations/eastus/otherParameters/hello
Expected query parameter: api-version=2023-12-01-preview

Expected request body:

```json
{
  "id": "id",
  "name": "hello",
  "type": "nonResource"
}
```

Expected response body:

```json
{
  "id": "id",
  "name": "hello",
  "type": "nonResource"
}
```

### Azure_ResourceManager_NonResource_NonResourceOperations_get

- Endpoint: `get https://management.azure.com/subscriptions/{subscriptionId}/providers/Microsoft.NonResource/locations/{location}/otherParameters/{parameter}`

It's non-resource get operation operating on non-resource model, though the model has `id`, `name`, `type` properties.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Microsoft.NonResource/locations/eastus/otherParameters/hello
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id": "id",
  "name": "hello",
  "type": "nonResource"
}
```

### Azure_ResourceManager_OperationTemplates_CheckNameAvailability_checkGlobal

- Endpoint: `post https://management.azure.com`

  Resource POST operation.
  Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/checkNameAvailability
  Expected query parameter: api-version=2023-12-01-preview
  Expected request body:

  ```json
  {
    "name": "checkName",
    "type": "Microsoft.Web/site"
  }
  ```

  Expected response body:

  ```json
  {
    "nameAvailable": false,
    "reason": "AlreadyExists",
    "message": "Hostname 'checkName' already exists. Please select a different name."
  }
  ```

### Azure_ResourceManager_OperationTemplates_CheckNameAvailability_checkLocal

- Endpoint: `post https://management.azure.com`

  Resource POST operation.
  Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/westus/checkNameAvailability
  Expected query parameter: api-version=2023-12-01-preview
  Expected request body:

  ```json
  {
    "name": "checkName",
    "type": "Microsoft.Web/site"
  }
  ```

  Expected response body:

  ```json
  {
    "nameAvailable": false,
    "reason": "AlreadyExists",
    "message": "Hostname 'checkName' already exists. Please select a different name."
  }
  ```

### Azure_ResourceManager_OperationTemplates_Legacy_createOrReplaceOptionalBody

- Endpoint: `put https://management.azure.com`

PUT operation using Legacy.CreateOrReplaceSync with optional request body.
Tests the pattern where a resource can be created or replaced with an optional body,
as seen in marketplace Collections.

This tests two sub-scenarios:

1. With body: PUT with a resource body creates/updates the resource
2. Without body: PUT without a body creates the resource with defaults

Expected verb: PUT
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/configurations/default
Expected query parameter: api-version=2023-12-01-preview

Scenario 1 (with body) - Expected request body:

```json
{
  "location": "eastus",
  "properties": {
    "configValue": "custom-value"
  }
}
```

Expected response status code: 200
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/configurations/default",
  "name": "default",
  "type": "Azure.ResourceManager.OperationTemplates/configurations",
  "location": "eastus",
  "properties": {
    "configValue": "custom-value",
    "provisioningState": "Succeeded"
  }
}
```

Scenario 2 (without body) - Expected request body: None (empty)
Expected response status code: 200
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/configurations/default",
  "name": "default",
  "type": "Azure.ResourceManager.OperationTemplates/configurations",
  "location": "eastus",
  "properties": {
    "configValue": "default-value",
    "provisioningState": "Succeeded"
  }
}
```

### Azure_ResourceManager_OperationTemplates_Legacy_routedGet

- Endpoint: `get https://management.azure.com/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Azure.ResourceManager.OperationTemplates/configurations/{name}/diagnostics/{diagnosticName}`

GET operation using RoutedOperations with a custom route path override.
Tests the Legacy.RoutedOperations pattern where the resource path is overridden
using ResourceRoute, and additional path parameters are added via @route.

Expected verb: GET
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/configurations/default/diagnostics/memory
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 200
Expected response body:

```json
{
  "name": "memory",
  "status": "healthy"
}
```

### Azure_ResourceManager_OperationTemplates_ListAvailableOperations

- Endpoint: `get https://management.azure.com`

  Resource GET operation.
  Expected path: /providers/Azure.ResourceManager.OperationTemplates/operations
  Expected query parameter: api-version=2023-12-01-preview
  Expected response body:

  ```json
  {
    "value": [
      {
        "name": "Microsoft.Compute/virtualMachines/write",
        "isDataAction": false,
        "display": {
          "provider": "Microsoft Compute",
          "resource": "Virtual Machines",
          "operation": "Create or Update Virtual Machine.",
          "description": "Add or modify virtual machines."
        },
        "origin": "user,system",
        "actionType": "Internal"
      }
    ]
  }
  ```

### Azure_ResourceManager_OperationTemplates_Lro_createOrReplace

- Endpoint: `put https://management.azure.com`

Resource PUT operation.
Service returns "Azure-AsyncOperation" on initial request.
final-state-via: Azure-AsyncOperation

Expected verb: PUT
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/orders/order1
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "location": "eastus",
  "properties": {
    "productId": "product1",
    "amount": 1
  }
}
```

Expected status code: 201
Expected response header: Azure-AsyncOperation={endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_create_aao
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/orders/order1",
  "name": "order1",
  "type": "Azure.ResourceManager.Resources/orders",
  "location": "eastus",
  "properties": {
    "productId": "product1",
    "amount": 1,
    "provisioningState": "InProgress"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_create_aao

Expected status code: 200
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_create_aao",
  "name": "lro_create_aao",
  "startTime": "2024-11-08T01:41:53.5508583+00:00",
  "status": "InProgress"
}
```

Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_create_aao

Expected status code: 200
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_create_aao",
  "name": "lro_create_aao",
  "status": "Succeeded",
  "startTime": "2024-11-08T01:41:53.5508583+00:00",
  "endTime": "2024-11-08T01:42:41.5354192+00:00"
}
```

Last get call on resource URL
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/orders/order1

Expected status code: 200
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/orders/order1",
  "name": "order1",
  "type": "Azure.ResourceManager.Resources/orders",
  "location": "eastus",
  "properties": {
    "productId": "product1",
    "amount": 1,
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_OperationTemplates_Lro_delete

- Endpoint: `delete https://management.azure.com`

Resource DELETE operation.
Service returns both Location header on initial request.

Expected verb: DELETE
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/orders/order1
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 202
Expected response header: Location={endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operationResults/lro_delete_location
Expected no response body

Location first poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operationResults/lro_delete_location
Expected status code: 202
Expected no response body

Location second poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operationResults/lro_delete_location
Expected status code: 204
Expected no response body

### Azure_ResourceManager_OperationTemplates_Lro_export

- Endpoint: `post https://management.azure.com`

Resource POST operation.
Service returns both Location and Azure-AsyncOperation header on initial request.
final-state-via: location

Expected verb: POST
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/orders/order1/export
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "format": "csv"
}
```

Expected response status code: 202
Expected response headers:

- Azure-AsyncOperation={endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_post_aao
- Location={endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/operations/lro_post_location
  Expected no response body

Whether you do polling through AAO, Location or combined, first one will respond with provisioning state "InProgress", second one with "Succeeded".

AAO first poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_post_aao
Expected status code: 200
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_post_aao",
  "name": "lro_post_aao",
  "status": "InProgress",
  "startTime": "2024-11-08T01:41:53.5508583+00:00"
}
```

AAO second poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_post_aao
Expected status code: 200
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_post_aao",
  "name": "lro_post_aao",
  "status": "Succeeded",
  "startTime": "2024-11-08T01:41:53.5508583+00:00",
  "endTime": "2024-11-08T01:42:41.5354192+00:00"
}
```

Location first poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_post_location
Expected status code: 202
Expected no response body

Location second poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_post_location
Expected status code: 200
Expected response body:

```json
{
  "content": "order1,product1,1"
}
```

### Azure_ResourceManager_OperationTemplates_Lro_exportArray

- Endpoint: `post https://management.azure.com`

Subscription-scoped POST operation returning an array.
Service returns both Location and Azure-AsyncOperation header on initial request.
final-state-via: location

Expected verb: POST
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/exportArray
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "format": "csv"
}
```

Expected response status code: 202
Expected response headers:

- Azure-AsyncOperation={endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_exportarray_aao
- Location={endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_exportarray_location
  Expected no response body

Whether you do polling through AAO, Location or combined, first one will respond with provisioning state "InProgress", second one with "Succeeded".

AAO first poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_exportarray_aao
Expected status code: 200
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_exportarray_aao",
  "name": "lro_exportarray_aao",
  "status": "InProgress",
  "startTime": "2024-11-08T01:41:53.5508583+00:00"
}
```

AAO second poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_exportarray_aao
Expected status code: 200
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_exportarray_aao",
  "name": "lro_exportarray_aao",
  "status": "Succeeded",
  "startTime": "2024-11-08T01:41:53.5508583+00:00",
  "endTime": "2024-11-08T01:42:41.5354192+00:00"
}
```

Location first poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_exportarray_location
Expected status code: 202
Expected no response body

Location second poll.
Expected verb: GET
Expected URL: {endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_exportarray_location
Expected status code: 200
Expected response body:

```json
[{ "content": "order1,product1,1" }, { "content": "order2,product2,2" }]
```

### Azure_ResourceManager_OperationTemplates_Lro_getLro

- Endpoint: `get https://management.azure.com`

Resource GET operation that returns a long-running operation.
Uses Extension.Read with @markAsLro, which returns 200 or 202.
The Location header points back to the same resource URL (matches real service behavior).

Step 1: Initial GET Request (returns 202 Accepted)
Expected verb: GET
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/costReports/report1
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 202
Expected response header: Location={endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/costReports/report1

Step 2: Polling Request (returns 202 Accepted)
Expected verb: GET
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/costReports/report1
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 202
Expected response header: Location={endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/costReports/report1

Step 3: Final Polling Request (returns 200 OK with result)
Expected verb: GET
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/costReports/report1
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 200
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/costReports/report1",
  "name": "report1",
  "type": "Azure.ResourceManager.OperationTemplates/costReports",
  "properties": {
    "downloadUrl": "https://storage.blob.core.windows.net/reports/report1.csv",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_OperationTemplates_LroPaging_postPagingLro

- Endpoint: `post https://management.azure.com`

Resource POST operation that returns a LRO with paging.

Step 1: Initial Request
Expected verb: POST
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/products/default/postPagingLro
Expected query parameter: api-version=2023-12-01-preview
Expected response: 202 Accepted with Location and Retry-After headers.

Step 2: Polling Request
Expected verb: GET
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_paging_post_location
Expected query parameter: api-version=2023-12-01-preview
Expected response: 202 Accepted with Location and Retry-After headers.

Step 3: Final Result Request
Expected verb: GET
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_paging_post_location
Expected query parameter: api-version=2023-12-01-preview
Expected response: 200 OK with a paged result. The response body contains a "nextLink" field.
Expected response body:

```json
{
  "value": [
    {
      "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/products/product1",
      "name": "product1",
      "type": "Azure.ResourceManager.OperationTemplates/products",
      "location": "eastus",
      "properties": {
        "provisioningState": "Succeeded",
        "productId": "product1"
      }
    }
  ],
  "nextLink": "..."
}
```

Step 4: Next Page Request
Expected verb: GET
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_paging_post_location/nextPage
Expected query parameter: api-version=2023-12-01-preview
Expected response: 200 OK with the second page of results.
Expected response body:

```json
{
  "value": [
    {
      "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/products/product2",
      "name": "product2",
      "type": "Azure.ResourceManager.OperationTemplates/products",
      "location": "eastus",
      "properties": {
        "provisioningState": "Succeeded",
        "productId": "product2"
      }
    }
  ]
}
```

### Azure_ResourceManager_OperationTemplates_LroPaging_postPagingLroWithBody

- Endpoint: `post https://management.azure.com`

Resource POST operation that returns a LRO with paging, using ArmResourceActionAsyncBase
with a request body and a response that includes a body on both 200 and 202.
Unlike postPagingLro which uses the convenience ArmResourceActionAsync with no body,
this tests the lower-level ArmResourceActionAsyncBase pattern.

Step 1: Initial Request
Expected verb: POST
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/products/default/postPagingLroWithBody
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "vnetId": "vnet1"
}
```

Expected response: 202 Accepted with Location and Retry-After headers.
Expected response body:

```json
{
  "value": []
}
```

Step 2: Polling Request
Expected verb: GET
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_paging_post_body_location
Expected query parameter: api-version=2023-12-01-preview
Expected response: 202 Accepted with Location and Retry-After headers.

Step 3: Final Result Request
Expected verb: GET
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_paging_post_body_location
Expected query parameter: api-version=2023-12-01-preview
Expected response: 200 OK with a paged result. The response body contains a "nextLink" field.
Expected response body:

```json
{
  "value": [
    {
      "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/products/product1",
      "name": "product1",
      "type": "Azure.ResourceManager.OperationTemplates/products",
      "location": "eastus",
      "properties": {
        "provisioningState": "Succeeded",
        "productId": "product1"
      }
    }
  ],
  "nextLink": "..."
}
```

Step 4: Next Page Request
Expected verb: GET
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/locations/eastus/operations/lro_paging_post_body_location/nextPage
Expected query parameter: api-version=2023-12-01-preview
Expected response: 200 OK with the second page of results.
Expected response body:

```json
{
  "value": [
    {
      "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/products/product2",
      "name": "product2",
      "type": "Azure.ResourceManager.OperationTemplates/products",
      "location": "eastus",
      "properties": {
        "provisioningState": "Succeeded",
        "productId": "product2"
      }
    }
  ]
}
```

### Azure_ResourceManager_OperationTemplates_OptionalBody_get

- Endpoint: `get https://management.azure.com`

Resource GET operation to retrieve a widget.

Expected verb: GET
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/widgets/widget1
Expected query parameter: api-version=2023-12-01-preview
Expected status code: 200
Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/widgets/widget1",
  "name": "widget1",
  "type": "Azure.ResourceManager.OperationTemplates/widgets",
  "location": "eastus",
  "properties": {
    "name": "widget1",
    "description": "A test widget",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_OperationTemplates_OptionalBody_patch

- Endpoint: `patch https://management.azure.com`

Resource PATCH operation using Legacy.CustomPatchSync with optional request body.
This tests the optional body functionality in two scenarios:

1. Empty body scenario: Request body is not sent
2. With body scenario: Request body contains update data

Expected verb: PATCH  
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/widgets/widget1
Expected query parameter: api-version=2023-12-01-preview

Scenario 1 - Expected request body: None (empty body)
Scenario 2 - Expected request body: {"properties": {"name": "updated-widget", "description": "Updated description"}}

Expected status code: 200
Expected response body (empty body scenario):

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/widgets/widget1",
  "name": "widget1",
  "type": "Azure.ResourceManager.OperationTemplates/widgets",
  "location": "eastus",
  "properties": {
    "name": "widget1",
    "description": "A test widget",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User"
  }
}
```

Expected response body (with body scenario):

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/widgets/widget1",
  "name": "widget1",
  "type": "Azure.ResourceManager.OperationTemplates/widgets",
  "location": "eastus",
  "properties": {
    "name": "updated-widget",
    "description": "Updated description",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_OperationTemplates_OptionalBody_post

- Endpoint: `post https://management.azure.com`

Resource POST action operation using ArmResourceActionSync with optional request body.
This tests the optional body functionality in two scenarios:

1. Empty body scenario: Request body is not sent
2. With body scenario: Request body contains action data

Expected verb: POST
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/widgets/widget1/post
Expected query parameter: api-version=2023-12-01-preview

Scenario 1 - Expected request body: None (empty body)
Scenario 2 - Expected request body: {"actionType": "perform", "parameters": "test-parameters"}

Expected status code: 200
Expected response body (empty body scenario):

```json
{
  "result": "Action completed successfully"
}
```

Expected response body (with body scenario):

```json
{
  "result": "Action completed successfully with parameters"
}
```

### Azure_ResourceManager_OperationTemplates_OptionalBody_providerPost

- Endpoint: `post https://management.azure.com`

Provider POST action operation using ArmProviderActionSync with optional request body.
This tests the optional body functionality for subscription-scoped provider actions in two scenarios:

1. Empty body scenario: Request body is not sent (uses default allowance)
2. With body scenario: Request body contains allowance change data

Expected verb: POST
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.OperationTemplates/providerPost
Expected query parameter: api-version=2023-12-01-preview

Scenario 1 - Expected request body: None (empty body)
Scenario 2 - Expected request body: {"totalAllowed": 100, "reason": "Increased demand"}

Expected status code: 200
Expected response body (empty body scenario):

```json
{
  "totalAllowed": 50,
  "status": "Changed to default allowance"
}
```

Expected response body (with body scenario):

```json
{
  "totalAllowed": 100,
  "status": "Changed to requested allowance"
}
```

### Azure_ResourceManager_OperationTemplates_Paging_markAsPageable

- Endpoint: `get https://management.azure.com`

List operation using ArmListSinglePageByParent with @markAsPageable.
The response uses a custom list model (CollectionsList) wrapping
the resource array.

Expected verb: GET
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/monitors/monitor1/collections
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 200
Expected response body:

```json
{
  "value": [
    {
      "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/monitors/monitor1/collections/collection1",
      "name": "collection1",
      "type": "Azure.ResourceManager.OperationTemplates/monitors/collections",
      "properties": {
        "displayName": "Test Collection"
      }
    },
    {
      "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/monitors/monitor1/collections/collection2",
      "name": "collection2",
      "type": "Azure.ResourceManager.OperationTemplates/monitors/collections",
      "properties": {
        "displayName": "Another Collection"
      }
    }
  ]
}
```

### Azure_ResourceManager_OperationTemplates_Paging_postActionPaging

- Endpoint: `post https://management.azure.com`

Resource POST action returning pageable results.
This tests a POST action with @list that returns pageable results (not an LRO).

Step 1: Initial POST Request (returns first page)
Expected verb: POST
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/monitors/monitor1/postActionPaging
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "filter": "status eq 'active'"
}
```

Expected response status code: 200
Expected response body:

```json
{
  "value": [
    {
      "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/virtualMachines/vm1",
      "sendingMetrics": true
    }
  ],
  "nextLink": "{endpoint}/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/monitors/monitor1/postActionPaging/nextPage?api-version=2023-12-01-preview"
}
```

Step 2: Next Page Request
Expected verb: GET
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.OperationTemplates/monitors/monitor1/postActionPaging/nextPage
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 200
Expected response body:

```json
{
  "value": [
    {
      "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Microsoft.Compute/virtualMachines/vm2",
      "sendingMetrics": false
    }
  ]
}
```

### Azure_ResourceManager_Resources_ExtensionsResources_createOrUpdate

- Endpoint: `put https://management.azure.com`

This test is passed by calling the API 4 times, by providing different parameters.
Resource PUT extension resource by tenant.
Expected path: /providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview

Expected request body:

```json
{
  "properties": {
    "description": "valid"
  }
}
```

Expected response body:

```json
{
  "id": "/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
  "name": "extension",
  "type": "Azure.ResourceManager.Resources/extensionsResources",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

Resource PUT extension resource by subscription.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview

Expected request body:

```json
{
  "properties": {
    "description": "valid"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
  "name": "extension",
  "type": "Azure.ResourceManager.Resources/extensionsResources",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

Resource PUT extension resource by resource group.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview

Expected request body:

```json
{
  "properties": {
    "description": "valid"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
  "name": "extension",
  "type": "Azure.ResourceManager.Resources/extensionsResources",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

Resource PUT extension resource by resource.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview

Expected request body:

```json
{
  "properties": {
    "description": "valid"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
  "name": "extension",
  "type": "Azure.ResourceManager.Resources/extensionsResources",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_Resources_ExtensionsResources_delete

- Endpoint: `delete https://management.azure.com`

This test is passed by calling the API 4 times, by providing different parameters.
Resource DELETE extension resource by tenant.
Expected path: /providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 204

Resource DELETE extension resource by subscription.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 204

Resource DELETE extension resource by resource group.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 204

Resource DELETE extension resource by resource.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 204

### Azure_ResourceManager_Resources_ExtensionsResources_get

- Endpoint: `get https://management.azure.com`

This test is passed by calling the API 4 times, by providing different parameters.
Resource GET extension resource by tenant.
Expected path: /providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
"id": "/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
"name": "extension",
"type": "Azure.ResourceManager.Resources/extensionsResources",
"properties":{
  "description": "valid",
  "provisioningState": "Succeeded"
},
"systemData": {
  "createdBy": "AzureSDK",
  "createdByType": "User",
  "createdAt": <any date>,
  "lastModifiedBy": "AzureSDK",
  "lastModifiedAt": <any date>,
  "lastModifiedByType": "User",
}
}
```

Resource GET extension resource by subscription.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
  "name": "extension",
  "type": "Azure.ResourceManager.Resources/extensionsResources",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

Resource GET extension resource by resource group.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
  "name": "extension",
  "type": "Azure.ResourceManager.Resources/extensionsResources",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

Resource GET extension resource by resource.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
  "name": "extension",
  "type": "Azure.ResourceManager.Resources/extensionsResources",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_Resources_ExtensionsResources_listByScope

- Endpoint: `get https://management.azure.com`

This test is passed by calling the API 4 times, by providing different parameters.
Resource LIST extension resources by tenant.
Expected path: /providers/Azure.ResourceManager.Resources/extensionResources
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "value": [{
    "id": "/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
    "name": "extension",
    "type": "Azure.ResourceManager.Resources/extensionsResources",
    "properties":{
      "description": "valid",
      "provisioningState": "Succeeded"
    },
    "systemData": {
      "createdBy": "AzureSDK",
      "createdByType": "User",
      "createdAt": <any date>,
      "lastModifiedBy": "AzureSDK",
      "lastModifiedAt": <any date>,
      "lastModifiedByType": "User",
    }
  }]
}
```

Resource LIST extension resources by subscription.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/extensionResources
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "value": [{
    "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
    "name": "extension",
    "type": "Azure.ResourceManager.Resources/extensionsResources",
    "properties":{
      "description": "valid",
      "provisioningState": "Succeeded"
    },
    "systemData": {
      "createdBy": "AzureSDK",
      "createdByType": "User",
      "createdAt": <any date>,
      "lastModifiedBy": "AzureSDK",
      "lastModifiedAt": <any date>,
      "lastModifiedByType": "User",
    }
  }]
}
```

Resource LIST extension resources by resource group.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/extensionResources
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "value": [{
    "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
    "name": "extension",
    "type": "Azure.ResourceManager.Resources/extensionsResources",
    "properties":{
      "description": "valid",
      "provisioningState": "Succeeded"
    },
    "systemData": {
      "createdBy": "AzureSDK",
      "createdByType": "User",
      "createdAt": <any date>,
      "lastModifiedBy": "AzureSDK",
      "lastModifiedAt": <any date>,
      "lastModifiedByType": "User",
    }
  }]
}
```

Resource LIST extension resources by resource.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/providers/Azure.ResourceManager.Resources/extensionResources
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "value": [{
    "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
    "name": "extension",
    "type": "Azure.ResourceManager.Resources/extensionsResources",
    "properties":{
      "description": "valid",
      "provisioningState": "Succeeded"
    },
    "systemData": {
      "createdBy": "AzureSDK",
      "createdByType": "User",
      "createdAt": <any date>,
      "lastModifiedBy": "AzureSDK",
      "lastModifiedAt": <any date>,
      "lastModifiedByType": "User",
    }
  }]
}
```

### Azure_ResourceManager_Resources_ExtensionsResources_update

- Endpoint: `patch https://management.azure.com`

This test is passed by calling the API 4 times, by providing different parameters.
Resource Patch extension resource by tenant.
Expected path: /providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview

Expected request body:

```json
{
  "properties": {
    "description": "valid2"
  }
}
```

Expected response body:

```json
{
  "id": "/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
  "name": "extension",
  "type": "Azure.ResourceManager.Resources/extensionsResources",
  "properties":{
    "description": "valid2",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

Resource Patch extension resource by subscription.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview

Expected request body:

```json
{
  "properties": {
    "description": "valid2"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
  "name": "extension",
  "type": "Azure.ResourceManager.Resources/extensionsResources",
  "properties":{
    "description": "valid2",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

Resource Patch extension resource by resource group.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview

Expected request body:

```json
{
  "properties": {
    "description": "valid2"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
  "name": "extension",
  "type": "Azure.ResourceManager.Resources/extensionsResources",
  "properties":{
    "description": "valid2",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

Resource Patch extension resource by resource.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/providers/Azure.ResourceManager.Resources/extensionsResources/extension
Expected query parameter: api-version=2023-12-01-preview

Expected request body:

```json
{
  "properties": {
    "description": "valid2"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/providers/Azure.ResourceManager.Resources/extensionsResources/extension",
  "name": "extension",
  "type": "Azure.ResourceManager.Resources/extensionsResources",
  "properties":{
    "description": "valid2",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_Resources_LocationResources_createOrUpdate

- Endpoint: `put https://management.azure.com`

Resource PUT operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/locations/eastus/locationResources/resource
Expected query parameter: api-version=2022-12-01-preview
Expected request body:

```json
{
  "properties": {
    "description": "valid"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/locations/eastus/locationResources/resource",
  "name": "resource",
  "type": "Azure.ResourceManager.Resources/locationResources",
  "properties": {
    "description": "valid",
    "provisioningState": "Succeeded",
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_Resources_LocationResources_delete

- Endpoint: `delete https://management.azure.com`

Resource DELETE operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/locations/eastus/locationResources/resource
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 204

### Azure_ResourceManager_Resources_LocationResources_get

- Endpoint: `get https://management.azure.com`

Resource GET operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/locations/eastus/locationResources/resource
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/locations/eastus/locationResources/resource",
  "name": "resource",
  "type": "Azure.ResourceManager.Resources/locationResources",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_Resources_LocationResources_listByLocation

- Endpoint: `get https://management.azure.com`

Resource List operation by location.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/locations/eastus/locationResources
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "value": [{
    "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/locations/eastus/locationResources/resource",
    "name": "resource",
    "type": "Azure.ResourceManager.Resources/locationResources",
    "properties":{
      "description": "valid",
      "provisioningState": "Succeeded"
    },
    "systemData": {
      "createdBy": "AzureSDK",
      "createdByType": "User",
      "createdAt": <any date>,
      "lastModifiedBy": "AzureSDK",
      "lastModifiedAt": <any date>,
      "lastModifiedByType": "User",
    }
  }]
}
```

### Azure_ResourceManager_Resources_LocationResources_update

- Endpoint: `patch https://management.azure.com`

Resource PATCH operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/locations/eastus/locationResources/resource
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "properties": {
    "description": "valid2"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/providers/Azure.ResourceManager.Resources/locations/eastus/locationResources/resource",
  "name": "resource",
  "type": "Azure.ResourceManager.Resources/locationResources",
  "properties":{
    "description": "valid2",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_Resources_Nested_createOrReplace

- Endpoint: `put https://management.azure.com`

Resource PUT operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/nestedProxyResources/nested
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "properties": {
    "description": "valid"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/nestedProxyResources/nested",
  "name": "nested",
  "type": "nested",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_Resources_Nested_delete

- Endpoint: `delete https://management.azure.com`

Resource DELETE operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/nestedProxyResources/nested
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 204

### Azure_ResourceManager_Resources_Nested_get

- Endpoint: `get https://management.azure.com`

Resource GET operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/nestedProxyResources/nested
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/nestedProxyResources/nested",
  "name": "nested",
  "type": "nested",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_Resources_Nested_listByTopLevelTrackedResource

- Endpoint: `get https://management.azure.com`

Resource LIST by parent resource operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/nestedProxyResources/nested
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "value": [{
    "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/nestedProxyResources/nested",
    "name": "nested",
    "type": "nested",
    "properties":{
      "description": "valid",
      "provisioningState": "Succeeded"
    },
    "systemData": {
      "createdBy": "AzureSDK",
      "createdByType": "User",
      "createdAt": <any date>,
      "lastModifiedBy": "AzureSDK",
      "lastModifiedAt": <any date>,
      "lastModifiedByType": "User",
    }
  }]
}
```

### Azure_ResourceManager_Resources_Nested_update

- Endpoint: `patch https://management.azure.com`

Resource PATCH operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/nestedProxyResources/nested
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "properties": {
    "description": "valid2"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/nestedProxyResources/nested",
  "name": "nested",
  "type": "nested",
  "properties":{
    "description": "valid2",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_Resources_Singleton_createOrUpdate

- Endpoint: `put https://management.azure.com`

Resource PUT operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/singletonTrackedResources/default
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "location": "eastus",
  "properties": {
    "description": "valid"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/singletonTrackedResources/default",
  "name": "default",
  "type": "Azure.ResourceManager.Resources/singletonTrackedResources",
  "location": "eastus",
  "properties": {
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_Resources_Singleton_getByResourceGroup

- Endpoint: `get https://management.azure.com`

Resource GET operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/singletonTrackedResources/default
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/singletonTrackedResources/default",
  "name": "default",
  "type": "Azure.ResourceManager.Resources/singletonTrackedResources",
  "location": "eastus",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_Resources_Singleton_listByResourceGroup

- Endpoint: `get https://management.azure.com`

Resource LIST by resource group operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/singletonTrackedResources
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "value": [{
    "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/singletonTrackedResources/default",
    "name": "default",
    "type": "Azure.ResourceManager.Resources/singletonTrackedResources",
    "location": "eastus",
    "properties":{
      "description": "valid",
      "provisioningState": "Succeeded"
    },
    "systemData": {
      "createdBy": "AzureSDK",
      "createdByType": "User",
      "createdAt": <any date>,
      "lastModifiedBy": "AzureSDK",
      "lastModifiedAt": <any date>,
      "lastModifiedByType": "User",
    }
  }]
}
```

### Azure_ResourceManager_Resources_Singleton_update

- Endpoint: `patch https://management.azure.com`

Resource PATCH operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/singletonTrackedResources/default
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "properties": {
    "description": "valid2"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/singletonTrackedResources/default",
  "name": "default",
  "type": "Azure.ResourceManager.Resources/singletonTrackedResources",
  "location": "eastus",
  "properties":{
    "description": "valid2",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_Resources_TopLevel_actionSync

- Endpoint: `post https://management.azure.com`

  Resource sync action.
  Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top/actionSync
  Expected query parameter: api-version=2023-12-01-preview
  Expected request body:

  ```json
  {
    "message": "Resource action at top level.",
    "urgent": true
  }
  ```

### Azure_ResourceManager_Resources_TopLevel_createOrReplace

- Endpoint: `put https://management.azure.com`

Resource PUT operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "location": "eastus",
  "properties": {
    "description": "valid"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top",
  "name": "top",
  "type": "topLevel",
  "location": "eastus",
  "properties": {
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_Resources_TopLevel_delete

- Endpoint: `delete https://management.azure.com`

Resource DELETE operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top
Expected query parameter: api-version=2023-12-01-preview

````
Expected response status code: 204

### Azure_ResourceManager_Resources_TopLevel_get

- Endpoint: `get https://management.azure.com`

Resource GET operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top
Expected query parameter: api-version=2023-12-01-preview

Expected response body:
```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top",
  "name": "top",
  "type": "topLevel",
  "location": "eastus",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
````

### Azure_ResourceManager_Resources_TopLevel_listByResourceGroup

- Endpoint: `get https://management.azure.com`

Resource LIST by resource group operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "value": [{
    "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top",
    "name": "top",
    "type": "topLevel",
    "location": "eastus",
    "properties":{
      "description": "valid",
      "provisioningState": "Succeeded"
    },
    "systemData": {
      "createdBy": "AzureSDK",
      "createdByType": "User",
      "createdAt": <any date>,
      "lastModifiedBy": "AzureSDK",
      "lastModifiedAt": <any date>,
      "lastModifiedByType": "User",
    }
  }]
}
```

### Azure_ResourceManager_Resources_TopLevel_listBySubscription

- Endpoint: `get https://management.azure.com`

Resource LIST by subscription operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources
Expected query parameter: api-version=2023-12-01-preview

Expected response body:

```json
{
  "value": [{
    "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top",
    "name": "top",
    "type": "topLevel",
    "location": "eastus",
    "properties":{
      "description": "valid",
      "provisioningState": "Succeeded"
    },
    "systemData": {
      "createdBy": "AzureSDK",
      "createdByType": "User",
      "createdAt": <any date>,
      "lastModifiedBy": "AzureSDK",
      "lastModifiedAt": <any date>,
      "lastModifiedByType": "User",
    }
  }]
}
```

### Azure_ResourceManager_Resources_TopLevel_update

- Endpoint: `patch https://management.azure.com`

Resource PATCH operation.
Expected path: /subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "properties": {
    "description": "valid2"
  }
}
```

Expected response body:

```json
{
  "id": "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/test-rg/providers/Azure.ResourceManager.Resources/topLevelTrackedResources/top",
  "name": "top",
  "type": "topLevel",
  "location": "eastus",
  "properties":{
    "description": "valid2",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User",
  }
}
```

### Azure_ResourceManager_ServiceGroupExtension_ServiceGroupExtensionResources_createOrUpdate

- Endpoint: `put https://management.azure.com`

Resource PUT operation at service group scope.
Expected path: /providers/Microsoft.Management/serviceGroups/test-sg/providers/Microsoft.ServiceGroupExtension/serviceGroupExtensionResources/resource
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "properties": {
    "description": "valid"
  }
}
```

Expected response body:

```json
{
  "id": "/providers/Microsoft.Management/serviceGroups/test-sg/providers/Microsoft.ServiceGroupExtension/serviceGroupExtensionResources/resource",
  "name": "resource",
  "type": "Microsoft.ServiceGroupExtension/serviceGroupExtensionResources",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_ServiceGroupExtension_ServiceGroupExtensionResources_delete

- Endpoint: `delete https://management.azure.com`

Resource DELETE operation at service group scope.
Expected path: /providers/Microsoft.Management/serviceGroups/test-sg/providers/Microsoft.ServiceGroupExtension/serviceGroupExtensionResources/resource
Expected query parameter: api-version=2023-12-01-preview
Expected response status code: 204

### Azure_ResourceManager_ServiceGroupExtension_ServiceGroupExtensionResources_get

- Endpoint: `get https://management.azure.com`

Resource GET operation at service group scope.
Expected path: /providers/Microsoft.Management/serviceGroups/test-sg/providers/Microsoft.ServiceGroupExtension/serviceGroupExtensionResources/resource
Expected query parameter: api-version=2023-12-01-preview
Expected response body:

```json
{
  "id": "/providers/Microsoft.Management/serviceGroups/test-sg/providers/Microsoft.ServiceGroupExtension/serviceGroupExtensionResources/resource",
  "name": "resource",
  "type": "Microsoft.ServiceGroupExtension/serviceGroupExtensionResources",
  "properties":{
    "description": "valid",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User"
  }
}
```

### Azure_ResourceManager_ServiceGroupExtension_ServiceGroupExtensionResources_listByServiceGroup

- Endpoint: `get https://management.azure.com`

Resource LIST operation at service group scope.
Expected path: /providers/Microsoft.Management/serviceGroups/test-sg/providers/Microsoft.ServiceGroupExtension/serviceGroupExtensionResources
Expected query parameter: api-version=2023-12-01-preview
Expected response body:

```json
{
  "value": [{
    "id": "/providers/Microsoft.Management/serviceGroups/test-sg/providers/Microsoft.ServiceGroupExtension/serviceGroupExtensionResources/resource",
    "name": "resource",
    "type": "Microsoft.ServiceGroupExtension/serviceGroupExtensionResources",
    "properties":{
      "description": "valid",
      "provisioningState": "Succeeded"
    },
    "systemData": {
      "createdBy": "AzureSDK",
      "createdByType": "User",
      "createdAt": <any date>,
      "lastModifiedBy": "AzureSDK",
      "lastModifiedAt": <any date>,
      "lastModifiedByType": "User"
    }
  }]
}
```

### Azure_ResourceManager_ServiceGroupExtension_ServiceGroupExtensionResources_update

- Endpoint: `patch https://management.azure.com`

Resource PATCH operation at service group scope.
Expected path: /providers/Microsoft.Management/serviceGroups/test-sg/providers/Microsoft.ServiceGroupExtension/serviceGroupExtensionResources/resource
Expected query parameter: api-version=2023-12-01-preview
Expected request body:

```json
{
  "properties": {
    "description": "valid2"
  }
}
```

Expected response body:

```json
{
  "id": "/providers/Microsoft.Management/serviceGroups/test-sg/providers/Microsoft.ServiceGroupExtension/serviceGroupExtensionResources/resource",
  "name": "resource",
  "type": "Microsoft.ServiceGroupExtension/serviceGroupExtensionResources",
  "properties":{
    "description": "valid2",
    "provisioningState": "Succeeded"
  },
  "systemData": {
    "createdBy": "AzureSDK",
    "createdByType": "User",
    "createdAt": <any date>,
    "lastModifiedBy": "AzureSDK",
    "lastModifiedAt": <any date>,
    "lastModifiedByType": "User"
  }
}
```

### Azure_SpecialHeaders_ConditionalRequest_postCustomIfMatch

- Endpoint: `post /azure/special-headers/conditional-request/custom-if-match`

Check when custom If-Match header name is used with eTag type for conditional requests.
Expected header parameters:

- x-ms-blob-if-match="valid"

### Azure_SpecialHeaders_ConditionalRequest_postCustomIfNoneMatch

- Endpoint: `post /azure/special-headers/conditional-request/custom-if-none-match`

Check when custom If-None-Match header name is used with eTag type for conditional requests.
Expected header parameters:

- x-ms-blob-if-none-match="invalid"

### Azure_SpecialHeaders_ConditionalRequest_postIfMatch

- Endpoint: `post /azure/special-headers/conditional-request/if-match`

Check when only If-Match in header is defined with eTag type.
Expected header parameters:

- if-match="valid"

### Azure_SpecialHeaders_ConditionalRequest_postIfNoneMatch

- Endpoint: `post /azure/special-headers/conditional-request/if-none-match`

Check when only If-None-Match in header is defined with eTag type.
Expected header parameters:

- if-none-match="invalid"

### Azure_SpecialHeaders_XmsClientRequestId

- Endpoint: `get /azure/special-headers/x-ms-client-request-id/`

Test case for azure client request id header. SDK should not generate `clientRequestId` paramerter but use policy to auto-set the header.
Expected header parameters:

- x-ms-client-request-id=<any uuid string>
  Expected response header:
- x-ms-client-request-id=<uuid string same with request header>

### Azure_Versioning_PreviewVersion_getWidget

- Endpoint: `get /azure/versioning/previewVersion/widgets/{id}`

Test @previewVersion decorator with stable operations.
Should send a preview api-version and response should contain color field.

Expected path parameter: id=widget-123
Expected query parameter: api-version=2024-12-01-preview

Expected response body:

```json
{
  "id": "widget-123",
  "name": "Sample Widget",
  "color": "blue"
}
```

### Azure_Versioning_PreviewVersion_listWidgets

- Endpoint: `get /azure/versioning/previewVersion/widgets`

Test @previewVersion decorator with version-specific query parameters.
Request should send stable api-version and response should not contain color field.

Expected query parameter: api-version=2024-06-01
Expected query parameter: name=test (color not available in stable version)

Expected response body:

```json
{
  "widgets": [
    {
      "id": "widget-1",
      "name": "test"
    }
  ]
}
```

### Azure_Versioning_PreviewVersion_updateWidgetColor

- Endpoint: `patch /azure/versioning/previewVersion/widgets/{id}/color`

Test @previewVersion decorator with preview-only operations.
Only available in preview API versions.

Expected path parameter: id=widget-123
Expected query parameter: api-version=2024-12-01-preview

Expected input body:

```json
{
  "color": "red"
}
```

Expected response body:

```json
{
  "id": "widget-123",
  "name": "Sample Widget",
  "color": "red"
}
```

### Client_AlternateApiVersion_Service_Header_headerApiVersion

- Endpoint: `post /azure/client-generator-core/api-version/header`

Set a header as the service api version

### Client_AlternateApiVersion_Service_Path_pathApiVersion

- Endpoint: `post /azure/client-generator-core/api-version/path/{version}`

Set a path service api version

### Client_AlternateApiVersion_Service_Query_queryApiVersion

- Endpoint: `post /azure/client-generator-core/api-version/query`

Set a query parameter as the service api version

### Client_ClientNamespace

- Endpoints:
  - `get /client/client-namespace/second`
  - `get /client/client-namespace/first`

Expected client namespace for clients:

- ClientNamespaceFirstClient: Client.ClientNamespace
- ClientNamespaceSecondClient: Client.ClientNamespace.Second

Expected client namespace for models:

- FirstClientResult: Client.ClientNamespace.First
- SecondClientResult: Client.ClientNamespace.Second
- SecondClientEnumType: Client.ClientNamespace.Second.Sub

### Client_Naming_EnumConflict_FirstOperations_first

- Endpoint: `post /client/naming/enum-conflict/first`

Test enum with same name in different namespace - first namespace.
Expected request body:

```json
{ "status": "active", "name": "test" }
```

### Client_Naming_EnumConflict_SecondOperations_second

- Endpoint: `post /client/naming/enum-conflict/second`

Test enum with same name in different namespace - second namespace.
Expected request body:

```json
{ "status": "running", "description": "test description" }
```

### Client_Naming_Header_request

- Endpoint: `post /client/naming/header`

Testing that we can project a header name.
Your generated SDK should generate an operation header `parameter` with a single parameter called `clientName`.

Expected header parameter: `default-name="true"`

### Client_Naming_Header_response

- Endpoint: `get /client/naming/header`

Testing that we can project a header name.
Your generated SDK should generate an operation header `parameter` with a single parameter called `clientName`.

Expected response header: `default-name="true"`

### Client_Naming_Model_client

- Endpoint: `post /client/naming/model/client`

Testing that we can project the client name in our generated SDKs.
Your generated SDK should generate the model with name `ClientModel`.

Expected request body:

```json
{ "defaultName": true }
```

### Client_Naming_Model_language

- Endpoint: `post /client/naming/model/language`

Testing that we can project the language specific name in our generated SDKs.
Your generated SDK should generate the model with your language specific model name.

Expected request body:

```json
{ "defaultName": true }
```

### Client_Naming_operation

- Endpoint: `post /client/naming/operation`

Testing that we can project the operation name.
Your generated SDK should generate an operation called `clientName`.

Expected status code: 204

### Client_Naming_parameter

- Endpoint: `post /client/naming/parameter`

Testing that we can project a parameter name.
Your generated SDK should generate an operation `parameter` with a single parameter called `clientName`.

Expected query parameter: `defaultName="true"`

### Client_Naming_Property_client

- Endpoint: `post /client/naming/property/client`

Testing that we can project the client name in our generated SDKs.
Your generated SDK should generate ClientNameModel with one property `clientName` with wire name `defaultName`.

Expected request body:

```json
{ "defaultName": true }
```

### Client_Naming_Property_compatibleWithEncodedName

- Endpoint: `post /client/naming/property/compatible-with-encoded-name`

Testing that we can project the client name and the wire name.
Your generated SDK should generate ClientNameAndJsonEncodedNameModel with one property with client name `clientName` and wire name `wireName`.

Expected request body:

```json
{ "wireName": true }
```

### Client_Naming_Property_language

- Endpoint: `post /client/naming/property/language`

Testing that we can project the language specific name in our generated SDKs.
Your generated SDK should generate LanguageClientNameModel with one property with your language specific property name and wire name `defaultName`.

Expected request body:

```json
{ "defaultName": true }
```

### Client_Naming_UnionEnum_unionEnumMemberName

- Endpoint: `post /client/naming/union-enum/union-enum-member-name`

  Testing that we can project a enum name and enum value name.
  Your generated SDK should generate an Enum with members "ClientEnumValue1", "ClientEnumValue2".
  (The exact name may depend on language convention)

  Expected request body:

  ```json
  "value1"
  ```

### Client_Naming_UnionEnum_unionEnumName

- Endpoint: `post /client/naming/union-enum/union-enum-name`

  Testing that we can project a enum name and enum value name.
  Your generated SDK should generate an Enum "ClientExtensibleEnum".
  (The exact name may depend on language convention)

  Expected request body:

  ```json
  "value1"
  ```

### Client_Overload_list

- Endpoint: `get /client/overload/resources`

List all resources operation.

Expected request: GET /client/overload/resources
Expected response body:

```json
[
  { "id": "1", "name": "foo", "scope": "car" },
  { "id": "2", "name": "bar", "scope": "bike" }
]
```

### Client_Overload_listByScope

- Endpoint: `get /client/overload/resources/{scope}`

List resources by scope operation. This operation uses `@clientName("list", "csharp")` to generate it as an overload method named "list" in C# client code, demonstrating method overloading capabilities.

Expected request: GET /client/overload/resources/car
Expected response body:

```json
[{ "id": "1", "name": "foo", "scope": "car" }]
```

### Client_Structure_AnotherClientOperationGroup

- Endpoints:
  - `post /client/structure/{client}/six`
  - `post /client/structure/{client}/five`

This is to show we can have multiple clients, with multiple operation groups in each client.
The client and its operation groups can be moved to a sub namespace/package.

```ts
const client2 = new SubNamespace.SecondClient("client-operation-group");

client2.five();
client2.group5.six();
```

### Client_Structure_ClientOperationGroup

- Endpoints:
  - `post /client/structure/{client}/two`
  - `post /client/structure/{client}/three`
  - `post /client/structure/{client}/four`
  - `post /client/structure/{client}/one`

This is to show we can have multiple clients, with multiple operation groups in each client.

```ts
const client1 = new FirstClient("client-operation-group");

client1.one();

client1.group3.two();
client1.group3.three();

client1.group4.four();
```

### Client_Structure_MultiClient

- Endpoints:
  - `post /client/structure/{client}/one`
  - `post /client/structure/{client}/three`
  - `post /client/structure/{client}/five`
  - `post /client/structure/{client}/two`
  - `post /client/structure/{client}/four`
  - `post /client/structure/{client}/six`

Include multiple clients in the same spec.

```ts
const clientA = new ClientAClient("multi-client");
const clientB = new ClientBClient("multi-client");

clientA.renamedOne();
clientA.renamedThree();
clientA.renamedFive();

clientB.renamedTwo();
clientB.renamedFour();
clientB.renamedSix();
```

### Client_Structure_RenamedOperation

- Endpoints:
  - `post /client/structure/{client}/two`
  - `post /client/structure/{client}/four`
  - `post /client/structure/{client}/six`
  - `post /client/structure/{client}/one`
  - `post /client/structure/{client}/three`
  - `post /client/structure/{client}/five`

This is to show we can have more than one operation group in a client. The client side should be able to call the api like

```ts
const client = new RenamedOperationClient("renamed-operation");

client.renamedOne();
client.renamedThree();
client.renamedFive();

client.group.renamedTwo();
client.group.renamedFour();
client.group.renamedSix();
```

### Client_Structure_Service

- Endpoints:
  - `post /client/structure/{client}/seven`
  - `post /client/structure/{client}/nine`
  - `post /client/structure/{client}/eight`
  - `post /client/structure/{client}/three`
  - `post /client/structure/{client}/four`
  - `post /client/structure/{client}/five`
  - `post /client/structure/{client}/six`
  - `post /client/structure/{client}/one`
  - `post /client/structure/{client}/two`

This is to show that if we don't do any customization. The client side should be able to call the api like

```ts
const client = new ServiceClient("default");
client.one();
client.two();
client.foo.three();
client.foo.four();
client.bar.five();
client.bar.six();
client.baz.foo.seven();
client.qux.eight();
client.qux.bar.nine();
```

### Client_Structure_TwoOperationGroup

- Endpoints:
  - `post /client/structure/{client}/one`
  - `post /client/structure/{client}/three`
  - `post /client/structure/{client}/four`
  - `post /client/structure/{client}/two`
  - `post /client/structure/{client}/five`
  - `post /client/structure/{client}/six`

This is to show we can have more than one operation group in a client. The client side should be able to call the api like

```ts
const client = new TwoOperationGroupClient("two-operation-group");

client.group1.one();
client.group1.three();
client.group1.four();

client.group2.two();
client.group2.five();
client.group2.six();
```

### Resiliency_ServiceDriven_addOperation

- Endpoint: `delete /resiliency/service-driven/client:v2/service:{serviceDeploymentVersion}/api-version:{apiVersion}/add-operation`

Need the following two calls:

- Call with client spec version "v1" with `serviceDeploymentVersion="v2"` and `apiVersion="v2"`
- Call with client spec version "v2" with `serviceDeploymentVersion="v2"` and `apiVersion="v2"`

There are three concepts that should be clarified:

1. Client spec version: refers to the spec that the client is generated from. 'v1' is a client generated from old.tsp and 'v2' is a client generated from main.tsp.
2. Service deployment version: refers to a deployment version of the service. 'v1' represents the initial deployment of the service with a single api version. 'v2' represents the new deployment of a service with multiple api versions
3. Api version: The initial deployment of the service only supports api version 'v1'. The new deployment of the service supports api versions 'v1' and 'v2'.

With the above two calls, we test the following configurations from this service spec:

- A client generated from the first service spec can break the glass and call the second deployment of a service with api version v2
- A client generated from the second service spec can call the second deployment of a service with api version v2 with the updated changes

Tests that we can grow up by adding an operation.

### Resiliency_ServiceDriven_AddOptionalParam_fromNone

- Endpoint: `head /resiliency/service-driven/client:v2/service:{serviceDeploymentVersion}/api-version:{apiVersion}/add-optional-param/from-none`

Need the following two calls:

- Pass in `serviceDeploymentVersion="v2"` and `apiVersion="v1"` with no parameters.
- Pass in `serviceDeploymentVersion="v2"` and `apiVersion="v2"` with query parameter `new-parameter="new"`.

There are three concepts that should be clarified:

1. Client spec version: refers to the spec that the client is generated from. 'v1' is a client generated from old.tsp and 'v2' is a client generated from main.tsp.
2. Service deployment version: refers to a deployment version of the service. 'v1' represents the initial deployment of the service with a single api version. 'v2' represents the new deployment of a service with multiple api versions
3. Api version: The initial deployment of the service only supports api version 'v1'. The new deployment of the service supports api versions 'v1' and 'v2'.

With the above two calls, we test the following configurations from this service spec:

- A client generated from the second service spec can call the second deployment of a service with api version v1
- A client generated from the second service spec can call the second deployment of a service with api version v2 with the updated changes

Tests that we can grow up an operation from accepting no parameters to accepting an optional input parameter.

### Resiliency_ServiceDriven_AddOptionalParam_fromOneOptional

- Endpoint: `get /resiliency/service-driven/client:v2/service:{serviceDeploymentVersion}/api-version:{apiVersion}/add-optional-param/from-one-optional`

Need the following two calls:

- Pass in `serviceDeploymentVersion="v2"` and `apiVersion="v1"` with query parameter `parameter="optional"`.
- Pass in `serviceDeploymentVersion="v2"` and `apiVersion="v2"` with query parameter `parameter="optional"` and query parameter `new-parameter="new"`.

There are three concepts that should be clarified:

1. Client spec version: refers to the spec that the client is generated from. 'v1' is a client generated from old.tsp and 'v2' is a client generated from main.tsp.
2. Service deployment version: refers to a deployment version of the service. 'v1' represents the initial deployment of the service with a single api version. 'v2' represents the new deployment of a service with multiple api versions
3. Api version: The initial deployment of the service only supports api version 'v1'. The new deployment of the service supports api versions 'v1' and 'v2'.

With the above two calls, we test the following configurations from this service spec:

- A client generated from the second service spec can call the second deployment of a service with api version v1
- A client generated from the second service spec can call the second deployment of a service with api version v2 with the updated changes

Tests that we can grow up an operation from accepting one optional parameter to accepting two optional parameters.

### Resiliency_ServiceDriven_AddOptionalParam_fromOneRequired

- Endpoint: `get /resiliency/service-driven/client:v2/service:{serviceDeploymentVersion}/api-version:{apiVersion}/add-optional-param/from-one-required`

Need the following two calls:

- Pass in `serviceDeploymentVersion="v2"` and `apiVersion="v1"` with query parameter `parameter="required"`.
- Pass in `serviceDeploymentVersion="v2"` and `apiVersion="v2"` with query parameter `parameter="required"` and query parameter `new-parameter="new"`.

There are three concepts that should be clarified:

1. Client spec version: refers to the spec that the client is generated from. 'v1' is a client generated from old.tsp and 'v2' is a client generated from main.tsp.
2. Service deployment version: refers to a deployment version of the service. 'v1' represents the initial deployment of the service with a single api version. 'v2' represents the new deployment of a service with multiple api versions
3. Api version: The initial deployment of the service only supports api version 'v1'. The new deployment of the service supports api versions 'v1' and 'v2'.

With the above two calls, we test the following configurations from this service spec:

- A client generated from the second service spec can call the second deployment of a service with api version v1
- A client generated from the second service spec can call the second deployment of a service with api version v2 with the updated changes

Tests that we can grow up an operation from accepting one required parameter to accepting a required parameter and an optional parameter.

### Service_MultipleServices_ServiceA_Operations_opA

- Endpoint: `get /service/multiple-services/service-a/a-test`

  Test that multiple services without explicit `@client` create separate root clients.
  This operation should be accessible under `ServiceAClient` > `Operations`.

  Expected path: /service/multiple-services/service-a/a-test
  Expected query parameter: api-version=av2
  Expected 204 response.

### Service_MultipleServices_ServiceA_SubNamespace_subOpA

- Endpoint: `get /service/multiple-services/service-a/a-sub-test`

  Test that sub-namespaces are preserved per service when using multiple services.
  This operation should be accessible under `ServiceAClient` > `SubNamespace`.

  Expected path: /service/multiple-services/service-a/a-sub-test
  Expected query parameter: api-version=av2
  Expected 204 response.

### Service_MultipleServices_ServiceB_Operations_opB

- Endpoint: `get /service/multiple-services/service-b/b-test`

  Test that multiple services without explicit `@client` create separate root clients.
  This operation should be accessible under `ServiceBClient` > `Operations`.

  Expected path: /service/multiple-services/service-b/b-test
  Expected query parameter: api-version=bv2
  Expected 204 response.

### Service_MultipleServices_ServiceB_SubNamespace_subOpB

- Endpoint: `get /service/multiple-services/service-b/b-sub-test`

  Test that sub-namespaces are preserved per service when using multiple services.
  This operation should be accessible under `ServiceBClient` > `SubNamespace`.

  Expected path: /service/multiple-services/service-b/b-sub-test
  Expected query parameter: api-version=bv2
  Expected 204 response.

### Service_MultiService_ServiceA_Foo_test

- Endpoint: `get /service/multi-service/service-a/foo/test`

  Test that a client can expose operations from multiple services. This operaton should be called like this: `client.foo.test(...)`.

  Expected path: /service/multi-service/service-a/foo/test
  Expected query parameter: api-version=av2
  Expected 204 response.

### Service_MultiService_ServiceB_Bar_test

- Endpoint: `get /service/multi-service/service-b/bar/test`

  Test that a client can expose operations from multiple services. This operaton should be called like this: `client.bar.test(...)`.

  Expected path: /service/multi-service/service-b/bar/test
  Expected query parameter: api-version=bv2
  Expected 204 response.
