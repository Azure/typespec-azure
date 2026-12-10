# @azure-tools/typespec-metadata

## 0.4.3

No changes, version bump only.

## 0.4.2

No changes, version bump only.

## 0.4.1

### Bug Fixes

- [#5781](https://github.com/Azure/typespec-azure/pull/5781) Classify services using ARM provider metadata instead of ARM library imports so data-plane services that use ARM common types remain data-plane. Derive Python package names from the public namespace prefix, excluding underscore-prefixed private segments and their descendants.


## 0.3.0

### Features

- [#5065](https://github.com/Azure/typespec-azure/pull/5065) Add `apiVersion` field to `LanguagePackageMetadata` resolved via TCGC's `createSdkContext`. Values: `"all"` when configured for all versions, `"multiple-versions"` for multi-service configs, the actual resolved version string, or `undefined` when unavailable. Also adds `api-version` as a passthrough emitter option.


## 0.2.1

### Bug Fixes

- [#4616](https://github.com/Azure/typespec-azure/pull/4616) Fix incorrect Go package name parsing in `tspconfig.yaml`. The Go package name is now derived from the emitter output directory instead of the module path, which correctly excludes version suffixes (e.g., `/v4`) and uses the language-specific `service-dir` for accurate path resolution.


## 0.2.0
- Group emitters by normalized language key in the `languages` output. Each language key now maps to an array of emitter configs instead of a single config, allowing multiple emitters per language (e.g. two C# emitters). Unrecognized emitters are grouped under `"unknown"`. Language is inferred by heuristic when the emitter is not in the built-in registry.


## 0.1.3
- Fixes issue with azurev2 flavored package names.

## 0.1.2

Java package name now includes the Maven groupId prefix based on flavor and management/data plane.
The format is `{groupId}:{artifactId}` where groupId is:
- `com.azure` for data-plane libraries (default)
- `com.azure.resourcemanager` for management-plane (ARM) libraries
- `com.azure.v2` for data-plane libraries with `flavor: azurev2`
- `com.azure.resourcemanager.v2` for management-plane libraries with `flavor: azurev2`

## 0.1.1

### Bump dependencies

- [#3986](https://github.com/Azure/typespec-azure/pull/3986) Upgrade dependencies

### Bug Fixes

- [#3992](https://github.com/Azure/typespec-azure/pull/3992) Ensure unrecognized emitter names use the full emitter name as the language key. Adds support for C# HTTP client emitters.


## 0.1.0 (TBD)

Initial release

- Initial implementation of TypeSpec metadata emitter
- Support for YAML and JSON output formats
- Generates structured metadata for APIView and other tooling
