# @azure-tools/azure-http-specs

## 0.1.0-alpha.48

### Features

- [#6213](https://github.com/Azure/typespec-azure/pull/6213) Add a Go-scoped `@@alternateType` for `Feature` in the `azure/client-generator-core/alternate-type` spec.
- [#5837](https://github.com/Azure/typespec-azure/pull/5837) Add resource PUT Spector scenarios for the default LRO result and a result selected with `@clientLroResult`.


## 0.1.0-alpha.47

### Features

- [#5677](https://github.com/Azure/typespec-azure/pull/5677) Add Content Understanding and Language-shaped HTTP scenarios for typed LRO status metadata, including initial values, changing progress metadata, and auxiliary errors on failure.
- [#5710](https://github.com/Azure/typespec-azure/pull/5710) Add Public and Government authentication configuration scenarios that require a local OAuth client-credentials exchange followed by a request to the paired service endpoint. Validate `grant_type`, `client_id`, `client_secret`, and cloud-specific `scope` values, and require the returned bearer token for the selected configuration.
- [#5782](https://github.com/Azure/typespec-azure/pull/5782) Add `@lroOperationId` and `SdkLroServiceMetadata.operationId` for legacy services that expose server-issued operation identity through a linked status-monitor URI, its response body, or both. The ordered `SdkLroOperationIdMetadata` entries preserve the selected SDK parameter or effective response property, with `propertySegments` identifying the body access path, including inherited properties and `@hierarchyBuilding` replacements. Active selections are validated during LRO processing; unused or out-of-scope annotations have no effect. Includes emitter scopes and representative Spector scenarios.

### Bug Fixes

- [#5656](https://github.com/Azure/typespec-azure/pull/5656) Select ARM common types v5 for the common-properties Spector scenarios so inherited resource IDs use `armResourceIdentifier`.


## 0.1.0-alpha.46

### Features

- [#5513](https://github.com/Azure/typespec-azure/pull/5513) Customize the existing alternate-type scenarios for C# by mapping `Geometry` to `Azure.Core.GeoJson.GeoPoint` from `Azure.Core` 1.61.0 or later instead of the invalid Feature mapping. Preserve all existing scenarios and payloads.
- [#5176](https://github.com/Azure/typespec-azure/pull/5176) Add an Azure HTTP scenario verifying that @Azure.Core.Legacy.overrideApiVersion supplies the default API-version query value for a child client.

### Bug Fixes

- [#5517](https://github.com/Azure/typespec-azure/pull/5517) Update the ARM multi-service and multi-service shared-model scenarios to use modern ARM common types so resource IDs project as `armResourceIdentifier`.
- [#5471](https://github.com/Azure/typespec-azure/pull/5471) Add Spector coverage for client response replacement.


## 0.1.0-alpha.45

### Bug Fixes

- [#5214](https://github.com/Azure/typespec-azure/pull/5214) Add the missing nextLink decorator to the ARM operation template paging scenario.


## 0.1.0-alpha.44

### Features

- [#4959](https://github.com/Azure/typespec-azure/pull/4959) Add e2e scenario for `@clientApiVersions` decorator to verify clients can send api-version from an extended client enum.
- [#4891](https://github.com/Azure/typespec-azure/pull/4891) Add built-in support for Azure service groups as extension resource targets and ARM resource identifier scopes.
- [#4632](https://github.com/Azure/typespec-azure/pull/4632) Add tests for ARM `getLro`, `postActionPaging`, `markAsPageable`, `postPagingLroWithBody`, `routedGet`, and `createOrReplaceOptionalBody`

### Bug Fixes

- [#4981](https://github.com/Azure/typespec-azure/pull/4981) Fix `ResponseAsBool_HeadAsBoolean` scenario coverage always failing. Split it into two scenarios (`exists` and `notExists`) so the intentional `404` response of `notExists` is validated with `passOnCode(404)` instead of `passOnSuccess` (which requires all endpoints to return 2xx). Endpoint paths are unchanged.
- [#4991](https://github.com/Azure/typespec-azure/pull/4991) Fix the `postPagingLroWithBody` ARM scenario to declare the LRO final result (`ArmLroLocationHeader<FinalResult = ProductListResult>`) so the accepted response's `location` header points at the paged result type.


## 0.1.0-alpha.43

### Bump dependencies

- Republish aligned with the TypeSpec `1.14.0` / TypeSpec Azure `0.70.0` release. Peer dependencies now resolve to `@azure-tools/typespec-azure-core@^0.70.0`, `@typespec/compiler@^1.14.0`, `@typespec/http@^1.14.0`, `@typespec/rest@^0.84.0`, `@typespec/versioning@^0.84.0`, and `@typespec/xml@^0.84.0`, so downstream emitters (e.g. `@typespec/http-client-python`) can install against the `0.70.0` line.

## 0.1.0-alpha.42

### Features

- [#4535](https://github.com/Azure/typespec-azure/pull/4535) Add ARM spector test scenario for ArmResourceDeploymentScope (armResourceIdentifier with scopes)
- [#4543](https://github.com/Azure/typespec-azure/pull/4543) Add ARM spector test scenario for management group scoped resources


## 0.1.0-alpha.41

### Features

- [#4493](https://github.com/Azure/typespec-azure/pull/4493) Add Spector scenario for `@usage` applied to a namespace, demonstrating recursive propagation to nested models.
- [#4577](https://github.com/Azure/typespec-azure/pull/4577) add test for `exact` enum member names
- [#4430](https://github.com/Azure/typespec-azure/pull/4430) Add Spector spec for the `exact()` function used with `@clientName` to preserve exact naming without casing transformations.


## 0.1.0-alpha.40

### Features

- [#4323](https://github.com/Azure/typespec-azure/pull/4323) Add `@clientName` csharp-scoped renames for the nested sub-clients of `IndividuallyParentClient` in the `client-initialization/individually-parent` spec. The original names (e.g. `IndividuallyParentNestedWithParamAliasClient`) combined with the deeply-nested test project path produced generated file paths exceeding the 260-character Windows path limit in downstream csharp emitters.
- [#4298](https://github.com/Azure/typespec-azure/pull/4298) Add `@clientName` C#-scoped renames for `Operations` and `SubNamespace` in the multiple-services spec to avoid name collisions in C# codegen.
- [#4221](https://github.com/Azure/typespec-azure/pull/4221) Add `@clientName` Java-scoped renames for `Operations` and `SubNamespace` in the multiple-services spec to avoid name collisions in Java codegen.
- [#4328](https://github.com/Azure/typespec-azure/pull/4328) Add Python client namespace to response-as-bool spec
- [#4336](https://github.com/Azure/typespec-azure/pull/4336) Add test for etags with `Azure.Core.eTag` definition and non-standard wire names
- [#4268](https://github.com/Azure/typespec-azure/pull/4268) Add Spector specs for @responseAsBool and @clientDoc decorators

### Bug Fixes

- [#4339](https://github.com/Azure/typespec-azure/pull/4339) Fix client customization warning.
- [#4220](https://github.com/Azure/typespec-azure/pull/4220) Remove "!javascript" scope from @@override for GroupParameters.group
- [#4300](https://github.com/Azure/typespec-azure/pull/4300) Fix client-default-value mock to always include client defaults in putModelProperty request body


## 0.1.0-alpha.39

### Breaking Changes

- [#3997](https://github.com/Azure/typespec-azure/pull/3997) For multiple service case, remove the use of `@useDependency` to decare each service's API version, but use the latest version instead. Remove related tests.

### Features

- [#4158](https://github.com/Azure/typespec-azure/pull/4158) Add test for multiple services without explicit `@client` creating separate root clients.

### Bug Fixes

- [#3950](https://github.com/Azure/typespec-azure/pull/3950) Update the `azure/client-generator-core/alternate-type` spec for Rust.
- [#4058](https://github.com/Azure/typespec-azure/pull/4058) Add `@clientLocation` on operations in interface `AddOptionalParam` in resiliency srv-driven specs. To keep the client hierarchy unchanged after TCGC update.
- [#3997](https://github.com/Azure/typespec-azure/pull/3997) Migrate `@operationGroup` to `@client`
- [#4054](https://github.com/Azure/typespec-azure/pull/4054) Add required `service:` parameter to `@client` decorators in client-initialization spec files.


## 0.1.0-alpha.38

### Features

- [#3729](https://github.com/Azure/typespec-azure/pull/3729) Add test cases for flatten property with unknown type and read-only properties.
- [#3922](https://github.com/Azure/typespec-azure/pull/3922) Add test scenario for relative nextLink URLs in pagination. Some Azure services use relative URLs instead of absolute URLs for pagination nextLink, requiring clients to resolve them against the service endpoint.

### Bump dependencies

- [#3986](https://github.com/Azure/typespec-azure/pull/3986) Upgrade dependencies

### Bug Fixes

- [#3923](https://github.com/Azure/typespec-azure/pull/3923) Fix wrong location of clientNamespace
- [#4006](https://github.com/Azure/typespec-azure/pull/4006) Fix test cases for flatten property with read-only properties.


## 0.1.0-alpha.37

### Features

- [#3791](https://github.com/Azure/typespec-azure/pull/3791) Add exportArray LRO operation test with array response using ArmProviderActionAsync

### Bug Fixes

- [#3697](https://github.com/Azure/typespec-azure/pull/3697) add nested test cases for client-initialization


## 0.1.0-alpha.36

### Bug Fixes

- [#3770](https://github.com/Azure/typespec-azure/pull/3770) Fix missing api-version in nextLink of lropaging test scenario.


## 0.1.0-alpha.35

### Features

- [#3635](https://github.com/Azure/typespec-azure/pull/3635) Add test cases for `@clientDefaultValue` decorator.
- [#3713](https://github.com/Azure/typespec-azure/pull/3713) Add multi-service test scenarios for older API versions and shared models.
- [#3695](https://github.com/Azure/typespec-azure/pull/3695) Add Spector tests for pageable long-running operations (LROs)
- [#3663](https://github.com/Azure/typespec-azure/pull/3663) Add test case for @clientDefaultValue on header parameters

### Bump dependencies

- [#3677](https://github.com/Azure/typespec-azure/pull/3677) Upgrade dependencies

### Bug Fixes

- [#3642](https://github.com/Azure/typespec-azure/pull/3642) update client generator namespace for python
- [#3582](https://github.com/Azure/typespec-azure/pull/3582) update tests for client-location


## 0.1.0-alpha.34

### Features

- [#3609](https://github.com/Azure/typespec-azure/pull/3609) Add data plane test for combined multi service.
- [#3618](https://github.com/Azure/typespec-azure/pull/3618) Add ARM multiple services test case.


## 0.1.0-alpha.33

### Bump dependencies

- [#3546](https://github.com/Azure/typespec-azure/pull/3546) Upgrade dependencies

### Bug Fixes

- [#3517](https://github.com/Azure/typespec-azure/pull/3517) Fix /azure/resource-manager/operation-templates createOrReplace LRO to return the final result as per spec (changed to spread instead of enveloped, HTTP 201 for the first response and 200 for subsequent).
- [#3598](https://github.com/Azure/typespec-azure/pull/3598) Fix client-initialization scenario namespace from `ClientGeneratorCore` to `ClientGenerator.Core` to align with dashboard hierarchy.


## 0.1.0-alpha.32

### Features

- [#3458](https://github.com/Azure/typespec-azure/pull/3458) Add spector test for `@nextLinkVerb` decorator

### Bump dependencies

- [#3447](https://github.com/Azure/typespec-azure/pull/3447) Upgrade dependencies october 2025

### Bug Fixes

- [#3428](https://github.com/Azure/typespec-azure/pull/3428) Fix URI inconsistency in alternate-type mockapi.ts to match main.tsp definition
- [#3424](https://github.com/Azure/typespec-azure/pull/3424) Bug fix for Arm ExtensionResource test case
- [#3350](https://github.com/Azure/typespec-azure/pull/3350) Remove unused openapi using


## 0.1.0-alpha.31

### Bug Fixes

- [#3380](https://github.com/Azure/typespec-azure/pull/3380) Fix missing ApiVersionParameter in PreviewVersion test.


## 0.1.0-alpha.30

### Features

- [#3255](https://github.com/Azure/typespec-azure/pull/3255) Add spector test cases for @previewVersion decorator
- [#3273](https://github.com/Azure/typespec-azure/pull/3273) Add "optional parameter be required in client" and "optional parameter not included in client" test case for `@override` decorator
- [#3306](https://github.com/Azure/typespec-azure/pull/3306) Add test for external types used in `@alternateType`

### Bug Fixes

- [#3345](https://github.com/Azure/typespec-azure/pull/3345) Fix client.tsp of client-operation-group for python
- [#3301](https://github.com/Azure/typespec-azure/pull/3301) Consistency for java namespace
- [#3258](https://github.com/Azure/typespec-azure/pull/3258) Fix missing decorator for the test case of moving method parameter to client.


## 0.1.0-alpha.29

### Features

- [#3291](https://github.com/Azure/typespec-azure/pull/3291) Add spector test cases for @previewVersion decorator

### Bug Fixes

- [#3291](https://github.com/Azure/typespec-azure/pull/3291) Fix missing decorator for the test case of moving method parameter to client.


## 0.1.0-alpha.28

### Features

- [#3187](https://github.com/Azure/typespec-azure/pull/3187) Add tests for `@clientLocation`'s new usage to move parameter location.

### Bump dependencies

- [#3207](https://github.com/Azure/typespec-azure/pull/3207) Upgrade dependencies

### Bug Fixes

- [#3202](https://github.com/Azure/typespec-azure/pull/3202) Switch to the `@flattenProperty` decorator from the `Azure.ClientGenerator.Core.Legacy` namespace


## 0.1.0-alpha.27

### Bug Fixes

- [#3163](https://github.com/Azure/typespec-azure/pull/3163) Avoid conflict in namespace/model names


## 0.1.0-alpha.26

### Bug Fixes

- [#3131](https://github.com/Azure/typespec-azure/pull/3131) Update test case for multi layter discriminator


## 0.1.0-alpha.25

### Deprecations

- [#2974](https://github.com/Azure/typespec-azure/pull/2974) Deprecate pageable decorators `@Azure.Core.items` and `@Azure.Core.pagedResult`. Use `@TypeSpec.pageItems` and `@TypeSpec.list` instead.

### Bump dependencies

- [#3029](https://github.com/Azure/typespec-azure/pull/3029) Upgrade dependencies


## 0.1.0-alpha.24

### Deprecations

- [#2974](https://github.com/Azure/typespec-azure/pull/2974) Deprecate pageable decorators `@Azure.Core.items` and `@Azure.Core.pagedResult`. Use `@TypeSpec.pageItems` and `@TypeSpec.list` instead.

### Features

- [#3083](https://github.com/Azure/typespec-azure/pull/3083) add spector test cases for `@legacy.hierarchyBuilding`
- [#3090](https://github.com/Azure/typespec-azure/pull/3090) Add test for enum with same name in different namespace.
- [#3094](https://github.com/Azure/typespec-azure/pull/3094) Add test for overload method in C# client code.

### Bug Fixes

- [#3086](https://github.com/Azure/typespec-azure/pull/3086) Fix missing list decorator


## 0.1.0-alpha.23

### Features

- [#2952](https://github.com/Azure/typespec-azure/pull/2952) Add test case for TCGC override

### Bump dependencies

- [#2867](https://github.com/Azure/typespec-azure/pull/2867) Upgrade dependencies


## 0.1.0-alpha.22

### Bump dependencies

- [#2867](https://github.com/Azure/typespec-azure/pull/2867) Upgrade dependencies

### Bug Fixes

- [#2901](https://github.com/Azure/typespec-azure/pull/2901) - Fixed ARM test template for large headers.
  - Fixed ARM mockapi for user-defined error case.


## 0.1.0-alpha.21

### Features

- [#2840](https://github.com/Azure/typespec-azure/pull/2840) feat: Add comprehensive ARM optional body template test cases
  
  Add test scenarios for Azure Resource Manager optional body templates including:
  - GET operation using Azure.ResourceManager.ArmResourceRead for resource retrieval
  - PATCH operation using Azure.ResourceManager.Legacy.CustomPatchSync with OptionalRequestBody = true
  - POST action operation using Azure.ResourceManager.ArmResourceActionSync with OptionalRequestBody = true  
  - POST provider action operation using Azure.ResourceManager.ArmProviderActionSync with OptionalRequestBody = true
  
  Each PATCH and POST operation tests both empty body and with-body scenarios using withServiceKeys to validate the optional request body functionality where operations can be called with or without sending a request body.

### Bump dependencies

- [#2867](https://github.com/Azure/typespec-azure/pull/2867) Upgrade dependencies


## 0.1.0-alpha.20

### Features

- [#2852](https://github.com/Azure/typespec-azure/pull/2852) Update `@usage` decorator tests to adopt new additive logic and add JSON serialization support
- [#2854](https://github.com/Azure/typespec-azure/pull/2854) Add comprehensive test scenarios for `@clientLocation` decorator

### Bump dependencies

- [#2867](https://github.com/Azure/typespec-azure/pull/2867) Upgrade dependencies


## 0.1.0-alpha.19

### Features

- [#2773](https://github.com/Azure/typespec-azure/pull/2773) [azure-http-specs] unscope paging with re-injection parameters test for go


## 0.1.0-alpha.18

### Features

- [#2677](https://github.com/Azure/typespec-azure/pull/2677) [azure-http-specs] add test for mgmt-plane large LRO header

### Bug Fixes

- [#2203](https://github.com/Azure/typespec-azure/pull/2203) Fix URL for ExtensionsResources in mockapi.


## 0.1.0-alpha.17

No changes, version bump only.

## 0.1.0-alpha.16

### Features

- [#2577](https://github.com/Azure/typespec-azure/pull/2577) Make use of new `dyn` values in definitions

### Bug Fixes

- [#2609](https://github.com/Azure/typespec-azure/pull/2609) Fix handler
- [#2571](https://github.com/Azure/typespec-azure/pull/2571) Add Java SDK namespace for _Specs_.Azure.ClientGenerator.Core.DeserializeEmptyStringAsNull
- [#2598](https://github.com/Azure/typespec-azure/pull/2598) Fix `.values` return value from parameterized next links


## 0.1.0-alpha.15

### Features

- [#2542](https://github.com/Azure/typespec-azure/pull/2542) Add test case of client initialization and child client
- [#2535](https://github.com/Azure/typespec-azure/pull/2535) add test for `Azure.ClientGenerator.Core.DeserializeEmptyStringAsNull`

### Bug Fixes

- [#2522](https://github.com/Azure/typespec-azure/pull/2522) Update to express v5
- [#2555](https://github.com/Azure/typespec-azure/pull/2555) Update next link to be fully qualified


## 0.1.0-alpha.14

### Features

- [#2496](https://github.com/Azure/typespec-azure/pull/2496) add tests for `@clientInitialization` moving from method to client
- [#2497](https://github.com/Azure/typespec-azure/pull/2497) add test for `Azure.Core.Legacy.parameterizedNextLink`

### Bug Fixes

- [#2527](https://github.com/Azure/typespec-azure/pull/2527) Fix FinalResult for POST LRO ArmCombinedLroHeaders.
- [#2522](https://github.com/Azure/typespec-azure/pull/2522) Update to express v5
- [#2530](https://github.com/Azure/typespec-azure/pull/2530) Fix client initialization spec issue.


## 0.1.0-alpha.13

### Bug Fixes

- [#2485](https://github.com/Azure/typespec-azure/pull/2485) Escape scenario as this is now keyword


## 0.1.0-alpha.12

### Bug Fixes

- [#2440](https://github.com/Azure/typespec-azure/pull/2440) Fix mockapi for flattenProperties and ARM


## 0.1.0-alpha.11

### Features

- [#2403](https://github.com/Azure/typespec-azure/pull/2403) Add test for non resource operations

### Bump dependencies

- [#2433](https://github.com/Azure/typespec-azure/pull/2433) Upgrade dependencies

### Bug Fixes

- [#2431](https://github.com/Azure/typespec-azure/pull/2431) Fix specs to handle body correctly with new spector change


## 0.1.0-alpha.10

### Bug Fixes

- [#2408](https://github.com/Azure/typespec-azure/pull/2408) Fix behavior change of contentType of string/bytes


## 0.1.0-alpha.9

### Features

- [#2379](https://github.com/Azure/typespec-azure/pull/2379) Add test for duration-constant format

### Bug Fixes

- [#2384](https://github.com/Azure/typespec-azure/pull/2384) Uptake changes to new reserved keywords


## 0.1.0-alpha.8

### Breaking Changes

- [#2309](https://github.com/Azure/typespec-azure/pull/2309) Minimum node version is now 20

### Features

- [#2318](https://github.com/Azure/typespec-azure/pull/2318) Add orphanModelSerializable operation to verify the JSON serialization of an orphan model
- [#2300](https://github.com/Azure/typespec-azure/pull/2300) azure-http-specs, add ARM Exception test case

### Bump dependencies

- [#2308](https://github.com/Azure/typespec-azure/pull/2308) Update dependencies


## 0.1.0-alpha.7

### Features

- [#2263](https://github.com/Azure/typespec-azure/pull/2263) Update azure core libraries to use Enum-based visibility modifiers instead of strings.

### Bug Fixes

- [#2224](https://github.com/Azure/typespec-azure/pull/2224) Add javascript change for clientNamespace cases


## 0.1.0-alpha.6

### Bug Fixes

- [#2087](https://github.com/Azure/typespec-azure/pull/2087) Add @apiVersion scenarios and mock apis

### Bump dependencies

- [#2109](https://github.com/Azure/typespec-azure/pull/2109) Upgrade dependencies


## 0.1.0-alpha.5

### Bug Fixes

- [#2039](https://github.com/Azure/typespec-azure/pull/2039) Add Rust to client naming scenarios

### Features

- [#1929](https://github.com/Azure/typespec-azure/pull/1929) Add test scenario for clientNamespace
- [#1934](https://github.com/Azure/typespec-azure/pull/1934) Added CheckNameAvailability operations case for ARM tests.
- [#1924](https://github.com/Azure/typespec-azure/pull/1924) Added ExtensionResource case for ARM tests.
- [#1933](https://github.com/Azure/typespec-azure/pull/1933) Added listing available operations case for ARM tests.
- [#1932](https://github.com/Azure/typespec-azure/pull/1932) Added Location-based Resource case for ARM tests.


## 0.1.0-alpha.4

### Bug Fixes

- [#1908](https://github.com/Azure/typespec-azure/pull/1908) Fix test scenario for singleton patch
- [#1910](https://github.com/Azure/typespec-azure/pull/1910) Fix a typo in access test scenario doc
- [#1886](https://github.com/Azure/typespec-azure/pull/1886) Replace usage of  `Azure.Core.nextLink`  to `TypeSpec.nextLink`.
- [#1950](https://github.com/Azure/typespec-azure/pull/1950) Update lockfile for core changes

### Features

- [#1925](https://github.com/Azure/typespec-azure/pull/1925) Move payload/pageable test scenario to azure folder
- [#1821](https://github.com/Azure/typespec-azure/pull/1821) Added LRO case for ARM tests.


## 0.1.0-alpha.3

Added scripts to package.json.

## 0.1.0-alpha.2

Backport changes from `cadl-ranch`.

## 0.1.0-alpha.1

No changes, version bump only.
