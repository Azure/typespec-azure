# TCGC Documentation Knowledge Base

## Environment Notes

- The repository requires Node.js >=22.0.0 for builds. The `.npmrc` has `engine-strict=true`.
- The `tspd` tool for regenerating reference docs requires the core submodule to be built first (`git submodule update --init && cd core && pnpm install && pnpm build`).
- To regenerate reference docs: `cd packages/typespec-client-generator-core && pnpm regen-docs`.
- To build azure-http-specs: `cd packages/azure-http-specs && pnpm build && pnpm validate-mock-apis`.
- Prefer the repository's mise-managed tools. If mise is unavailable and `pnpm` is not on `PATH`, invoke the pinned package-manager version with Corepack.

## Decorator Catalog

### Core Decorators (lib/decorators.tsp) — 21 decorators

1. `@clientName(rename, scope?)` — rename any type/operation
2. `@convenientAPI(target, flag?, scope?)` — control convenience method generation; scope must include Java and/or C#
3. `@protocolAPI(target, flag?, scope?)` — control protocol method generation; scope must include Java and/or C#
4. `@client(target, options?, scope?)` — define explicit client; ClientOptions has service, name, autoMergeService
5. `@operationGroup(target, scope?)` — DEPRECATED, use @client
6. `@usage(target, value, scope?)` — mark model/enum/union/namespace usage (input/output/json/xml); on namespace, propagates recursively to all contained types
7. `@access(target, value, scope?)` — public/internal visibility
8. `@override(target, override, scope?)` — customize method parameters; a plain override's declared return type is ignored, while response replacement requires `replaceResponseWithVoid` or `replaceResponseWithBytes`
9. `@useSystemTextJsonConverter(target, scope?)` — C# backward compat only
10. `@clientInitialization(target, options, scope?)` — customize client init; options has parameters model and initializedBy flags
11. `@paramAlias(target, alias, scope?)` — alias client init parameter names
12. `@clientNamespace(target, rename, scope?)` — customize namespace
13. `@alternateType(target, alternate, scope?)` — replace types; alternate can be ExternalType with identity/package/minVersion
14. `@scope(target, scope?)` — language-specific scoping for operations/properties
15. `@apiVersion(target, value?, scope?)` — mark/unmark parameter as API version
16. `@clientApiVersions(target, value, scope?)` — extend client API version enum
17. `@deserializeEmptyStringAsNull(target, scope?)` — null deserialization for empty strings
18. `@responseAsBool(target, scope?)` — HEAD operations return boolean (2xx=true, 404=false)
19. `@clientLocation(source, target, scope?)` — move operations/params between clients
20. `@clientDoc(target, documentation, mode, scope?)` — override docs with append/replace mode
21. `@clientOption(target, name, value, scope?)` — pass experimental flags to emitters; an explicit language scope is required

### Legacy Decorators (lib/legacy.tsp) — 7 decorators

22. `@hierarchyBuilding(target, value, scope?)` — change base type of a model in SDK; lifts properties from removed intermediates, reconciles duplicates with new base chain
23. `@flattenProperty(target, scope?)` — flatten model properties
24. `@markAsLro(target, scope?)` — force operation as LRO
25. `@markAsPageable(target, scope?)` — force operation as pageable
26. `@disablePageable(target, scope?)` — disable auto-detected pagination
27. `@nextLinkVerb(target, verb, scope?)` — set HTTP verb for next link (GET or POST)
28. `@clientDefaultValue(target, value, scope?)` — set client-level defaults

### Functions (lib/functions.tsp) — 7 functions

29. `replaceParameter(operation, selector, replacement)` — replace operation parameter
30. `removeParameter(operation, selector)` — remove optional parameter
31. `addParameter(operation, parameter)` — add new parameter
32. `reorderParameters(operation, order)` — reorder parameters by name list
33. `replaceResponseWithVoid(operation)` — replace only the client method response with `void`
34. `replaceResponseWithBytes(operation)` — replace only the client method response with raw bytes
35. `exact(name)` — mark a client name as exact, preventing casing transformations; used with @clientName; sets `isExactName: true` on the type graph

## TSP Doc Comment Issues Found

- `@clientApiVersions` had incorrect @param description for `value` (was copy-pasted from @apiVersion). Fixed.
- `@paramAlias` example comment was confusing about what gets elevated. Fixed.

## Documentation File Map

| File                        | Topics                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 00howtogen.mdx              | Overview, language emitter setup                                                                                                                                          |
| 01setup.mdx                 | TCGC customization setup                                                                                                                                                  |
| 02package.mdx               | @service, @clientNamespace, license                                                                                                                                       |
| 03client.mdx                | @client, @clientLocation, @clientInitialization, @clientName, @clientNamespace, InitializedBy                                                                             |
| 04method.mdx                | @convenientAPI, @protocolAPI, @override, @access, @usage, functions, @responseAsBool                                                                                      |
| 05pagingOperations.mdx      | @list, @pageItems, @nextLink, @continuationToken, @markAsPageable, @disablePageable, @nextLinkVerb                                                                        |
| 06longRunningOperations.mdx | LRO patterns, @pollingOperation, @markAsLro                                                                                                                               |
| 07multipart.mdx             | @multipartBody, HttpPart, file upload                                                                                                                                     |
| 08types.mdx                 | @clientNamespace, @clientDefaultValue, @clientName, @discriminator, @alternateType, @clientDoc, @flattenProperty, @deserializeEmptyStringAsNull, union hierarchy guidance |
| 09renaming.mdx              | @clientName, @encodedName, exact()                                                                                                                                        |
| 10versioning.mdx            | @versioned, @added, @removed, @apiVersion, @clientApiVersions                                                                                                             |
| 11hierarchyBuilding.mdx     | @hierarchyBuilding (Legacy)                                                                                                                                               |
| 12clientOptions.mdx         | @clientOption                                                                                                                                                             |

## Documentation Patterns

- All howto .mdx files use frontmatter with `title:` and `llmstxt: true`
- All import `{ ClientTabs, ClientTabItem } from "@components/client-tabs"`
- Code examples use `<ClientTabs>` with 6 language blocks: typespec, python, csharp, typescript, java, go
- **Every `<ClientTabs>` block must be generated by the @doc-example-generator skill** — never hand-write
- Legacy decorator sections use `:::caution` alert blocks
- Heading hierarchy: H2 for main sections, H3/H4 for subsections

## Spector Spec Coverage

### Covered in azure/client-generator-core/

access, alternate-type, api-version, client-default-value, client-doc, client-initialization, client-location, deserialize-empty-string-as-null, exact-name, flatten-property, hierarchy-building, next-link-verb, override, response-as-bool, response-replacement, usage

### Covered in client/

namespace (@clientNamespace), naming (@clientName), overload, structure (@client)

### Coverage Boundaries for Client-Generation Controls

- Do not add `client-control`-style carrier scenarios that only expose emitter metadata without distinct shared wire behavior. Human review removed those scenarios.
- `override` exercises `replaceParameter`, `removeParameter`, and `reorderParameters`. `response-replacement` exercises the wire-preserving `replaceResponseWithVoid` and `replaceResponseWithBytes` transformations but is disabled in all language emitter suites for now. Do not add `addParameter` unless the added parameter has a valid, meaningful wire representation.
- `@convenientAPI` has carrier coverage in `azure/core/basic`; `@markAsLro` and `@markAsPageable` are exercised by resource-manager operation-template scenarios.
- Unit tests remain responsible for detailed language-specific type-graph assertions when a decorator has no distinct wire behavior.

## Guideline.md (Emitter Developer Docs) Notes

- UsageFlags reference table was missing — added with all 13 flag values and descriptions.
- InitializedByFlags documentation was incomplete — added Individually, Parent, CustomizeCode descriptions.
- The `CustomizeCode` (4) flag means initialization is omitted from generated code and handled manually.
- `serializationOptions` on SdkModelType properties was already documented. Now also documented on `SdkBodyParameter` and `SdkHttpResponseBase` in the HTTP Operation Parameters and Response sections.
- `baseModel` property on SdkModelType is not documented in guideline.md but exists in interfaces.ts.

## Union Constraints

- `SdkUnionType.baseType` preserves only an explicit TypeSpec union `extends` constraint; TCGC does not infer it from a common model ancestor.
- Usage, access, and serialization information propagate through an explicit union base, including nullable and union constraint chains. Propagation intentionally excludes unrelated discriminated subtypes.
- A union's model constraint does not create inheritance. Each model variant must explicitly inherit from the constrained model.
- For unions converted to enums, an explicit scalar constraint determines `SdkEnumType.valueType` and the known values' types. It takes precedence over literal inference and narrower scalar variants.
- Fixed versus extensible remains variant-driven: a scalar constraint alone stays fixed; including an open scalar variant makes the enum extensible.

## LRO Protocol and Client Results

- Azure.Core `getLroProtocolMetadata` owns protocol discovery: initial response facts, polling links and bindings, terminal states, final-state-via, and required final requests.
- TCGC selects the native LRO client result, envelope, and extraction path from those protocol facts. `lroMetadata.finalResponse.resultSegments` is independent of paging result segments for combined LRO+paging methods.
- `lroMetadata.__raw`, `__raw_lro_metadata`, and Core's combined `getLroMetadata` remain compatibility projections; emitter code should consume the SDK metadata.
- Legacy `@markAsLro` is a TCGC-only synthetic fallback. It does not create native Core protocol metadata or native LRO usage flags, and applying it to an already-native LRO reports the `mark-as-lro-ineffective` error.

## Diagnostics

- `operation-not-in-client`: REMOVED in May 2026. This diagnostic no longer exists.
- `inconsistent-multiple-service-dependency` (warning): Emitted when services merged into the same client depend on different versions of a shared library dependency. Documented in 03client.mdx under the "One Client from Multiple Services" section and in guideline.md under "Client Detection".
- `duplicate-client-name-warning` (warning): C# operation-name collisions are warnings because distinct signatures may be valid overloads, including when operations from multiple services are combined into one client. Other language scopes continue to report `duplicate-client-name` errors. Suppress only after confirming the generated C# signatures form valid overloads.
- `legacy-hierarchy-building-conflict` (warning): Now only has `property-type-mismatch` message ID (the old `property-missing` and `type-mismatch` message IDs were removed). Emitted during property reconciliation when a dropped property's type is incompatible with the same-named property on the new base chain.
- `override-parameters-mismatch` (error): In addition to the general "different parameters definition" case, `@override` now reports this when the override operation drops a parameter that is realized as a `@path` parameter in the original operation's HTTP route, or redeclares it without `@path` (the underlying route still needs it). The check is skipped when any override parameter carries `@clientLocation` (intentional relocation). Matching between original/override parameters is by **name**, not position (so overrides may add/remove/regroup parameters). "Realized path parameter" is resolved from `getHttpOperation(...).parameters` (route ground truth), not from the `@path` decorator alone, because templated params (e.g. ARM scope models) can carry `@path` without appearing in the route. Documented in 04method.mdx `@override` section as a `:::caution`.
- `override-response-replacement` (warning): Emitted only when `@override` receives an operation produced by `replaceResponseWithVoid` or `replaceResponseWithBytes`, identified by the internal `responseOverrideKey` marker. A plain override operation's declared return type is historically ignored, even when it is `void` or incompatible with the original return type; it neither changes the generated response nor emits a response diagnostic. The former `override-response-mismatch` error was removed in September 2026 because it broke parameter-only overrides.
- `client-location-conflict` / `parameterTypeConflict` (warning): `@clientLocation` cannot move multiple parameters that share a name but have different types to the same client. Common when `@clientLocation` is on a templated parameter instantiated with different types across operations; the client parameter collapses to a single (last) type, breaking the SDK. Fix: move the parameter on each operation instead. Validated in `src/validations/types.ts` (`validateClientLocationParameterTypes`). Documented in 04method.mdx `@clientLocation` section as a `:::caution`.

## External Type Usage Propagation

- Types marked as external (via `@alternateType` with `ExternalTypeInfo`) only receive the `External` usage flag. TCGC blocks propagation of non-`External` usage flags (`Input`, `Output`, `Json`, etc.) through external types. This was a bug fix — previously, types reachable through external types could incorrectly get `Input`/`Output` flags.
- The `External` usage flag description in guideline.md was expanded to explain the propagation blocking behavior.
- The `@alternateType` external types Notes section in 08types.mdx was updated to explain that types only reachable through external types won't get `Input`/`Output` flags.

## Encoding Context Awareness

- The `encode` property on `SdkBuiltInType` is not only set by the `@encode` decorator. TCGC also sets it contextually — for example, `bytes` in a `multipart/form-data` part get `encode: "bytes"` (raw binary) instead of the default `"base64"`. This is handled in `addMultipartPropertiesToModelType` in `src/types.ts`, which calls `addEncodeInfo` with the part's default content type.
- The guideline.md description of `SdkBuiltInType.encode` was updated to reflect this contextual encoding behavior.

## Common Mistakes to Avoid

- Don't copy @param descriptions between decorators — @clientApiVersions had @apiVersion's description.
- Model-reference arguments are converted to SDK types only for `@clientOption`. For other decorators captured through `additionalDecorators`, TCGC reports `unsupported-generic-decorator-arg-type` and records the argument as `undefined`.
- The 03client.mdx file had a typo "@clientLocaton" (missing 'i') — fixed to "@clientLocation".
- In mockapi.ts files, query parameters use `query:` not `params:` in the request object.
- The guideline.md previously said `encode` is set only when `@encode` exists — this was inaccurate since encode can also be set contextually (e.g., multipart).
- Use `// NOT_SUPPORTED` for language examples where an emitter doesn't support a feature. Do NOT use `// TODO: fill in X example manually`.
- Documentation-only updates do not need changesets. When a task explicitly requires a patch bump for Spector additions, use the repository's `fix` change kind (`versionType: patch`) for `@azure-tools/azure-http-specs`.
- Add Spector scenarios only when they exercise meaningful shared wire behavior. Do not create carrier operations solely to expose language-specific emitter metadata.
- `@convenientAPI` and `@protocolAPI` only apply to Java and C#; an omitted scope or a scope that leaves neither supported language enabled warns. Negated scopes are valid when Java or C# remains enabled (for example, excluding only Python). Likewise, their global emitter options warn when explicitly set for another language.
- `@clientOption` requires an explicit language scope and accepts arbitrary values, including arrays, objects, and nested combinations. `getClientOptions(type, key)` returns one value as `unknown`.
- The `@deserializeEmptyStringAsNull` section was removed from 08types.mdx in feedback PR #4268. Don't re-add it unless specifically requested.
- Spector response-as-bool spec needs BOTH a success (200) case AND a 404 case to be complete.
- TypeSpec examples in docs with operations MUST include `@route` decorators to be valid TypeSpec (feedback PR #4398).
- In @hierarchyBuilding language examples: each language handles inheritance differently. Python doesn't use real hierarchy (copies all props to each class). Go uses flat structs. C# and TypeScript use real inheritance. Java uses class inheritance.
- C# property names that conflict with their enclosing class name should use a suffix (e.g., `CProperty` not `C` for a property in class `C`).
- The "Body Model Properties Named apiVersion" section was removed from 10versioning.mdx during review (PR #4398) — don't re-add as a separate section. The behavior is covered implicitly by the main description.

## @responseAsBool Internal Design

- HTTP response objects have `type: undefined` when @responseAsBool is applied. The boolean is computed at the method response level only.
- The method response `optional` is never set for @responseAsBool operations (boolean is always true or false, never optional).
- The 404 response is promoted from exception to valid response with status code 404.

## @hierarchyBuilding Reconciliation (May 2026 Overhaul)

- No validation at decoration time. Property reconciliation happens during SDK type graph building.
- Properties from removed intermediate ancestors are "lifted" onto the rebased model.
- Properties whose names are supplied by the new base chain are dropped (inherited instead).
- Discriminator properties are never dropped, even if new base has same-named property.
- Type compatibility uses TypeSpec's `isAssignableTo` in both directions — literal/sub-scalar types assignable to a wider base type are silently dropped.
- The diagnostic message ID changed from "property-missing"/"type-mismatch" to just "property-type-mismatch".

## Content-Type/Accept Header Design (May 2026)

- Single content type: constant value.
- Multiple request content types: enum with one value per content type.
- Multiple response content types: single constant with comma-joined string (structured types first).
- Constants and enums get proper generated names via the naming context path (e.g., `DownloadFileMultipleContentTypesAccept`).
- For file bodies with multiple content types, TCGC reuses the File model's `contentType` property's union type so that the synthesized `contentType` header parameter and the File model's property reference the same `SdkEnumType` instance.

## Example Matching (June 2026)

- Example file operation IDs are resolved under the `autorest` scope (not the per-language scope) to avoid per-language `@clientLocation`/`@clientName` overrides breaking example linkage. This ensures the same example file matches regardless of which language emitter is consuming TCGC.

## BinarySerializationOptions (June 2026)

- The `filename` property on `BinarySerializationOptions` is of type `SdkModelPropertyType` (not the raw TypeSpec `ModelProperty`). This was corrected from the original implementation to use TCGC's own type system consistently.

## Usage Flag Propagation

- Readonly properties have Input flag stripped but other flags (Output, Json, Xml) still propagate through.
- External types (via @alternateType with ExternalTypeInfo) block propagation of all non-External flags.
- `@apiVersion(false)` prevents a parameter from matching to a client API version parameter, keeping it on the method.
- Body model properties named "apiVersion" are NOT treated as API version params — only HTTP metadata params (header/query/path/cookie) and server URL template parameters (from `@server`) are matched by name.
- Server URL template parameters (declared in `@server` decorator's parameter model) named `apiVersion`/`api-version` are recognized as API version params, even with plain `string` type in versioned services.

## Legacy API-Version Overrides

- `@Azure.Core.Legacy.overrideApiVersion` changes an operation API-version parameter's `clientDefaultValue` without changing client `apiVersions` metadata.
- Override lookup follows the operation's declaration scope and source-operation chain. Moving an operation with `@clientLocation` does not make it inherit the destination client's override.
- The Spector scenario under `azure/core/api-version-override` verifies the overridden wire query value. Detailed inheritance and metadata behavior remain unit-test concerns.

## Human Feedback Lessons (September 2026)

- A plain `@override` operation controls the generated method parameters, but its declared return type is ignored. Response replacement must use `replaceResponseWithVoid` or `replaceResponseWithBytes`, which preserve the original HTTP response metadata. Keep this distinction explicit in generated decorator documentation.
- For `@Azure.Core.Legacy.overrideApiVersion`, use Spector only for the observable overridden query value. Keep declaration-scope inheritance, source-operation traversal, and unchanged client version metadata in unit tests.

## SDK Method Naming Rules

- `get-operation-name` checks the common TCGC SDK name of concrete GET operations and requires a `get` or `list` prefix. It honors unscoped `@clientName`, ignores emitter-scoped overrides and OpenAPI operation IDs, and skips template declarations/artifacts and non-GET operations.
- `use-correct-verb` checks concrete PUT, PATCH, and DELETE endpoints and requires the common TCGC SDK name to start with `create`, `update`, and `delete`, respectively, case-insensitively. It replaces `use-create-for-put`, uses the same common-name resolution, applies without requiring ARM provider metadata, and is disabled by default in the `client-sdk` ruleset.
- Linter-only naming rules do not alter the generated client graph or wire behavior, so their unit tests and generated rule reference pages are the appropriate coverage; do not add Spector carrier scenarios for them.

## isExactName Property (May 2026)

- The `isExactName: boolean` property was added to many SDK type interfaces: SdkModelType, SdkEnumType, SdkUnionType, SdkConstantType, SdkNullableType, SdkClientInitializationType, SdkModelPropertyTypeBase (base for all property types), SdkClientType, SdkEnumValueType, and SdkServiceMethodBase.
- Set to `true` when a name is wrapped with the `exact()` function in `@clientName`.
- The `exact()` function internally prepends `_exact_:` prefix which is stripped by `normalizeExactName()` before the name reaches the type graph.
- Exported helpers: `hasExactNameMarker()`, `normalizeExactName()` from the TCGC package index. `EXACT_NAME_PREFIX` is internal (defined in `internal-utils.ts`).
- Public utility: `isExactClientName(context, type)` checks whether a type has exact name override.
- Documented in guideline.md under Common Properties and in 09renaming.mdx under "Preserving exact casing".

## Feedback Lessons (PR #4416)

- In TypeScript code examples, keep method signatures on a single line when they fit within ~120 characters. Don't use multi-line formatting for short method signatures.

## Feedback Lessons (PR #4481)

- For exact-name Spector specs: use per-language underscore-prefixed names (e.g., `_my_name`, `_myName`, `_MyName`) to truly verify that language naming logic does not strip or recase the name. Simple camelCase/snake_case names don't prove exactness because they'd survive normal casing rules.
- `@clientName` description in docs: say it "allows emitters to apply language-specific casing transformations to the provided name." The `exact()` function "prevents this and preserves the name exactly as specified."
- guideline.md formatting: do NOT add extra blank lines between numbered list items and their sub-items (keep `  -` sub-items immediately after the numbered item).
- Keep exact() doc examples simple: prefer showing only scoped renames (per-language). Don't combine global rename + scoped rename in the same example.
- Language tabs for exact() should show `# not supported` / `// not supported` since no emitter supports `isExactName` yet.

## Orphan Type Detection (May 2026 Refactoring)

- `listOrphanTypes` no longer iterates only user-defined namespaces. It now uses `listScopedDecoratorData` to find all types and namespaces with an explicit `@usage` decorator, including types in imported libraries (e.g., `@@usage(Azure.Core.Foundations.Error, Usage.input)`).
- When `@usage` is applied to a namespace, the function recursively descends into sub-namespaces to collect all models, enums, and unions.
- Types with `@hierarchyBuilding` are also collected separately (only when legacy hierarchy building is enabled).
- **Ordering**: `listOrphanTypes` returns types in a stable order: models first, then enums, then unions. This ensures anonymous types (e.g., anonymous model variants inside unions) get their generated name from the model property context rather than the union context, producing stable names like `OuterWithNullableValue` instead of `RecursiveNullableType1`.

## Feedback Lessons (PR #4430)

- Only ONE `#suppress "experimental-feature" "exact"` directive is needed per property — it covers all subsequent `@clientName(exact(...))` decorators on that property.
- When creating exact-name Spector specs, the namespace needs `@clientNamespace` for BOTH Java (`"azure.clientgenerator.core.exactname"`) AND Python (`"specs.azure.clientgenerator.core.exactname"`) so tests pass in both language emitter test suites.
- The @clientNamespace for python should be formatted multi-line if it exceeds a reasonable line length.

## Per-Service API Version

- The `api-version` emitter option accepts `ApiVersionConfig`, either a string or a recursive `ApiVersionServiceMap`. A map can use a full service namespace as one key or nested objects for each dot-separated namespace segment. The nested form is required for natural YAML such as `Microsoft: { Network: "2024-01-01" }`.
- `resolveApiVersionForService` in `src/internal-utils.ts` is the central resolution function (internal, not exported). It checks an exact full-namespace key first, then traverses nested namespace segments.
- For multi-service packages, `"all"` is NOT supported — it falls back to `undefined` (latest version). This applies in both the string and Record forms.
- `"latest"` is a global keyword that applies regardless of single/multi-service.
- In the Record form, services not listed in the map return `undefined` (latest version).
- `SdkPackage.metadata.apiVersions` (Map) stores the resolved version per service. `metadata.apiVersion` (string, deprecated) is `undefined` for multi-service.
- The resolved version is also used when loading versioned example files, so each service gets examples from its configured version rather than always from latest.
- No Spector spec is needed for this feature: nested emitter configuration and example loading are compile-time behaviors covered by `test/package/api-versions-metadata.test.ts` and `test/examples/load.test.ts`.
- The guideline.md was updated to document `SdkPackage.metadata` (both `apiVersion` and `apiVersions`).
- The 10versioning.mdx documents nested namespace maps in "Per-service versioning (multi-service packages)."

## Alternate-Type Cross-Language Identity

- `getCrossLanguageDefinitionId` recursively follows `@alternateType` for unions, models, enums, scalars, and model properties. The original and replacement types therefore use the replacement type's `crossLanguageDefinitionId`.
- Chained replacements converge on the final replacement's ID. This keeps cross-emitter mappings aligned with the type that an emitter actually consumes.
- This is emitter-consumed type-graph metadata with unit coverage in `test/public-utils.test.ts`; it does not create a distinct Spector wire scenario.

## Model References in @clientOption

- `@clientOption` accepts model references in addition to value literals. TCGC converts the reference with `getClientTypeWithDiagnostics`, so `getClientOptions` returns an SDK type rather than a raw TypeSpec model.
- Scoped transformations on the referenced model, including `@alternateType`, are applied for the consuming emitter.
- The decorator requires an explicit language scope even though the TypeSpec signature keeps `scope` optional to produce the targeted `decorator-requires-scope` diagnostic.
- This behavior is emitter-defined metadata, so unit tests in `test/decorators/client-option.test.ts` cover model conversion and alternate-type preservation. Do not add a `client-control` carrier spec; human review removed metadata-only carrier scenarios.

## Linter Rules Documentation

- Linter rules live in `packages/typespec-client-generator-core/src/rules/` and are registered in `src/linter.ts` (both the general `rules` array and the `csharpRules` array for C#-specific rules).
- Each rule has a user-facing doc page under `website/src/content/docs/docs/libraries/typespec-client-generator-core/rules/<rule-name>.md` and a row in the auto-listed `reference/linter.md` table. These are typically added by the rule's own source PR — verify they exist before adding.
- Rule doc page format: frontmatter `title:`, a `Full name` code block with the fully-qualified rule id, a one-line description, then `#### ❌ Incorrect` and `#### ✅ Correct` `tsp` examples (no `<ClientTabs>` needed — rule docs use plain `tsp` blocks).

### use-union-hierarchy

- The rule is part of the general TCGC rule list and therefore the `all` ruleset; it is not part of `best-practices:csharp`.
- Every named union that is not wholly assignable to `string` needs an `extends` constraint. This includes numeric, boolean, model, nullable, mixed, and empty unions. Named string unions and anonymous union expressions are exempt.
- When the constraint is a model, each model variant must be that exact model or have it in its `baseModel` chain. Structural compatibility, model spread, and `model is` do not establish the required nominal hierarchy.
- A model variant can belong to only one union with a model constraint. Unions with non-model constraints do not participate in this ownership check.
- This is diagnostic-only behavior: document it as a caution in the howto union section and rely on unit tests for invalid cases. Do not add a Spector scenario, because a valid carrier would exercise pre-existing emitter behavior rather than the linter diagnostic.

### csharp-no-url-suffix (PR #4541)

- Warning rule: flags model properties whose **C#-resolved** name ends with `Url`, suggesting `Uri` instead (.NET convention). Uses `getLibraryName(tcgcContext, property, "csharp")`, so it respects `@clientName` overrides (both directions — it can also fire when `@clientName` introduces a `Url` suffix for C#). Case-sensitive (`imageurl` is not flagged); `Urls` plural is not flagged.
- Provides a codefix that writes `@@clientName(Model.prop, "<name>Uri", "csharp")` into `client.tsp`.
- Codefix helpers added in `src/rules/codefix-helpers.ts` are reusable by other rules:
  - `createAugmentDecoratorCodeFix(target, decoratorName, args?)` — appends an `@@`-augment decorator at the end of the SAME file as the target.
  - `createClientTspAugmentDecoratorCodeFix(target, decoratorName, program, args?)` — writes the augment decorator to `client.tsp` (creates imports/usings as needed, uses short refs when the namespace `using` is in scope, else FQN). Assumes `client.tsp` is imported via tspconfig.

## doc-updater Mechanics

- The incremental `changes.commits[].diff` contains source-path diffs, including implementation, declarations, and tests, but not the website docs those same changes may have updated. A source change that adds a linter rule, reference table row, or howto section may already have its docs in the checkout. Always check the current doc state before adding; only cross-cutting howto notes may be missing.
- Validation/diagnostic-only changes (new warnings/errors) and linter rules do not need Spector coverage — Spector demonstrates positive wire-level client generation, not error conditions. Document them as `:::caution`/`:::note` admonitions in the relevant howto section instead of new `<ClientTabs>` blocks.

## Feedback Lessons (PR #4683)

- In versioning (and any API-version) examples, use realistic **date-based** api-version identifiers (e.g. `2024-01-01`, enum members like `v2024_01_01: "2024-01-01"`) — NOT placeholder names like `av1`/`bv1`. Human reviewers rewrote placeholder versions to date-based ones. Keep the enum member name and its string value consistent (e.g. `v2024_05_01: "2024-05-01"`).

## Collection Type Serialization Options (July 2026)

- `SdkArrayType` and `SdkDictionaryType` gained an optional `serializationOptions?: SerializationOptions` property (`src/interfaces.ts`).
- It is populated ONLY when the collection is a _named_ model carrying explicit serialization decorators, e.g. `@Xml.name("Foo") model Foo is Bar[];` or `@encodedName("application/xml", ...) model Foo is Bar[];`. Anonymous/inline arrays and records leave it `undefined`.
- Rationale (`updateSerializationOptions`/`setSerializationOptions` in `src/types.ts`): for un-decorated collections the wrapping element name comes from the referencing property/model, so emitting a name on the collection itself would be spurious. `setSerializationOptions(context, type, [])` is called with an empty content-type list so only explicitly-defined info is captured.
- Documented in guideline.md "Collection Types" bullet. No Spector spec needed — this is emitter-consumed type-graph metadata, covered by unit tests in `test/types/serialization-options.test.ts` (array model with `@Xml.name`, with `@encodedName`, and without decorators).

## @clientLocation + scoped @client validation (July 2026)

- Bug fix in `src/validations/types.ts`: `@clientLocation` name-collision validation now skips operations that belong to an explicit `@client` scoped to a _different_ language than the scope being validated (`isClientForOtherScopeOnly`). Prevents false-positive collisions for `is`-derived operations inside a `@client(..., "java")` interface. Internal validation only — no user-facing doc change.

## SdkClientType.versionsEnum (July 2026)

- `SdkClientType` gained `versionsEnum?: SdkEnumType` (`src/interfaces.ts`, populated by `getVersionsEnum` in `src/clients.ts`). It is the API-versions enum for the client's service, `usage` includes `UsageFlags.ApiVersionEnum` (8), and it is the SAME object instance that appears in `SdkPackage.enums`.
- `undefined` for unversioned services and for multi-service root clients (spanning >1 service). Sub-clients that map to a single service still get their own service's enum. Verified by `test/package/versioning.test.ts` ("client has versionsEnum reference", "multi-service client has no versionsEnum").
- Context caches these per-service via `__serviceToVersionsSdkEnum` and exposes `getPackageVersionSdkEnum(): Map<Namespace, SdkEnumType>` (emitter helper on `TCGCContext`/`SdkContext`).
- Documented in guideline.md "Client" section. Emitter-consumed type-graph metadata — no Spector spec needed.

## SSE Metadata (July 2026)

- `SdkBodyParameter` and `SdkMethodResponse` gained `sseMetadata?: SdkSseMetadata`, set ALONGSIDE `streamMetadata` when the body/response is a server-sent event stream (`text/event-stream`, `SSEStream`). `undefined` for non-event streams like JSONL. Built by `buildSdkSseMetadata` in `src/http.ts`.
- `SdkSseMetadata.events` is `SdkSseEventMetadata[]`, one entry per variant of the streamed `@events` union. Derived from `@typespec/events` event definitions plus the `@typespec/sse` `@terminalEvent` marker. Fields: `eventType?` (SSE `event:` name from named variant; undefined→`message` event), `isTerminalEvent`, `isEventEnvelope`, `type`/`contentType`, `payloadType`/`payloadContentType`. When `isEventEnvelope` is false, `type`==`payloadType` and content types match.
- Kept separate from `SdkStreamMetadata` because SSE, streaming, and events are modeled by three distinct TypeSpec libraries (`@typespec/sse`, `@typespec/http`, `@typespec/events`).
- Documented in guideline.md "Operation" section under a new "Streaming and Server-Sent Events" subsection (also introduced `streamMetadata` documentation there, which was previously undocumented). Tests: `test/methods/sse.test.ts`, `test/methods/streams.test.ts`. Emitter type-graph metadata — no Spector spec needed.

## no-unnamed-types Linter Rule REMOVED (July 2026)

- The `no-unnamed-types` rule was removed from `src/linter.ts` (both the rules array and `no-unnamed-types.rule.ts` / `.md` deleted). `reference/linter.md` no longer lists it — already consistent. Do NOT re-add it.
- Rule source files were renamed to the `<name>.rule.ts` convention (e.g. `property-name-conflict.ts` → `property-name-conflict.rule.ts`); `csharp-no-url-suffix` still uses `.ts`.

## Diagnostic Messages Externalized (July 2026)

- Diagnostic message definitions were moved out of `src/lib.ts` into individual `src/diagnostics/<name>.md` files (loaded at build). Purely an authoring refactor; reference docs regenerate the same content. No user-facing doc action.

## Streaming howto — emitters output "unsupported" (Feedback PR #5072)

- A `13streaming.mdx` howto was added covering `JsonlStream<T>`, `SSEStream<TEvents>`, `HttpStream`, terminal events, event envelopes, unnamed (message) events, SSE request bodies, and custom `@streamOf` bodies. Also linked from `04method.mdx` ("Streaming Operations").
- **Do NOT hand-write language tabs for streaming.** Human reviewers replaced every hand-written Python/C#/TypeScript/Java/Go signature in the streaming `<ClientTabs>` blocks with `# unsupported` / `// unsupported`. As of this writing NO language emitter generates real streaming client surface — the @doc-example-generator skill emits `unsupported` for all six languages. Always run the skill; never invent hopeful signatures.
- **Every code example needs a full `<ClientTabs>` wrapper.** Reviewers wrapped bare single-`typespec` examples (terminal events, event envelopes, unnamed events, SSE request, custom body) in `<ClientTabs>` with all six languages (typespec + five `unsupported` blocks). A lone ```typespec block is not acceptable in howto docs.
- **TypeSpec inside examples must be `pnpm format`-clean.** Reviewers expanded inline object literals to multiline, e.g. `op f(@body request: { prompt: string }): X;` became a multiline `@body request: {\n  prompt: string;\n}` form, and `model AudioChunk { id: string; }` became multiline. Always run `pnpm format` on `.mdx` before finishing.

## New wireType property on SdkBuiltInType (Aug 2026)

- `SdkBuiltInType` gained `wireType?: SdkBuiltInType` (`src/interfaces.ts`). Set when `@encode` specifies an `encodedAs` target type — e.g. `@encode(string) prop: int64` gives `wireType.kind === "string"`, and `@encode("abc", int32) value: string` gives `encode === "abc"`, `wireType.kind === "int32"`.
- `addEncodeInfo` in `src/types.ts` now allows `string` and `url` kinds (previously only int kinds + boolean) to be encoded as another type. When an explicit encoding name is given (e.g. `"abc"`) it stays in `encode`; otherwise `encode` is set to the wire type's kind. `wireType` always carries the target built-in type. Array element types keep `encode: undefined` (array-level encode like `commaDelimited` lives on the property).
- Documented in guideline.md "Built-in Types" bullet. Emitter-consumed type-graph metadata — no Spector spec needed.

## client-default-value-type-mismatch diagnostic (Aug 2026)

- New `warning` diagnostic emitted by `@clientDefaultValue` when the value type does not match the target property/parameter type. Respects `@alternateType` (validates against the alternate). Definition in `src/lib.ts` + `src/diagnostics/client-default-value-type-mismatch.md`.
- Documented as a `:::note` admonition in the `@clientDefaultValue` section of `08types.mdx` (matches the "validations/diagnostics get admonitions, not ClientTabs" rule). No Spector spec — error condition.

## C# SDK naming diagnostics

- The current suffix rule is `csharp-no-banned-suffix`, replacing the former `csharp-model-suffix` identifier. It retains `Options` to `Config`, `Request` to `Content`, and `Response` to `Result` checks and fixes. Newer `Operation` and ARM-only `Data` checks inspect public project declarations, including unused models, while excluding templates, imported/internal declarations, and C# alternate-mapped models. The older suffix checks retain their broader applicability, including internal and alternate-mapped declarations.
- `Data` exemptions use registered ARM resource roles and their derived types, custom resources, or virtual-resource hierarchies, never resource-shaped fields or a base merely named `Resource`. The nearest service determines whether a model belongs to the management plane. `Operation` and `Data` offer manual naming guidance, not automatic renames or inheritance changes.
- `csharp-name-availability` checks generic names on generated service operations and public project models, enums, and enum-like unions, including unused type declarations. It respects C# names, scopes, access, and alternate types without inferring the business noun or offering a semantic rename.
- `csharp-use-bool-prefix` accepts auxiliaries and maintained base/third-person verb forms followed by another word. It checks boolean literals, derived scalars, and nullable/all-boolean unions. Leading `not`, `no`, or `never`, including immediately after an auxiliary, warns; qualifier/object negation does not. A naming override does not invert values, so negative predicates have no prefix rename fixes.
- `csharp-timestamp-suffix` checks effective public C# timestamp properties, initialization parameters, and method parameters, including derived/nullable types and C# alternate types. Protocol-only methods retain checks on typed non-body HTTP parameters, not binary-content body members. C# normalization turns names such as `createdAt` and `creationTime` into `CreatedOn` on properties. The `suffix` option defaults to `On`; AI libraries configure `At` explicitly and use exact names to avoid normalization back to `On`. Access, visibility, scopes, and shared-source deduplication apply; no automatic rename is offered.
- All four rules are warnings enabled in `best-practices:csharp` and disabled by default in the general Azure `client-sdk` preset. The unified suffix rule is not enabled by `data-plane` or `resource-manager`. Enabling a linter does not change generated SDK names or wire behavior.
- The tracked `reference/linter.md` index already contains the current rules. Individual `rules/<name>.md` pages are git-ignored and generated by `tspd`; do not hand-edit them. User-facing naming and rollout details belong in `09renaming.mdx`.

## @operationGroup doc comment (Aug 2026)

- The `@deprecated` JSDoc tag on `@operationGroup` in `lib/decorators.tsp` was changed to plain prose ("Deprecated: use `@client` instead.") because the leading `@deprecated` tag was breaking the generated reference doc layout. Reference docs regenerate to the same info; no manual reference edit.

## SdkClientType.authentication (September 2026)

- `SdkClientType.authentication?: Authentication` exposes the HTTP authentication requirements declared on the client's service. `authentication.options` preserves OR alternatives, and `option.schemes` preserves schemes that must be used together (AND).
- `NoAuth` remains an explicit scheme both as an alternative and when used alone. This does not make the projected `SdkCredentialParameter` optional; the credential parameter remains required and carries the `noAuth` credential variant.
- The value is `undefined` when there is no associated service or no service authentication. Multi-service clients use the first service, matching existing endpoint and credential metadata behavior.
- `tcgc-output.yaml` preserves authentication option/scheme grouping but strips each `HttpAuth.model` compiler reference. An operation-level `@useAuth` does not replace the client-level service authentication metadata.
- This is emitter-consumed type-graph metadata with no new generated SDK or wire behavior. Document it in `guideline.md`; do not add a Spector carrier scenario.

## Native LRO Customization and Feedback

- `mark-as-lro-ineffective` is an error, not a warning. Human correction established this distinction; `no-get-lro` is a separate suppressible linter warning for accepted legacy GET markers, and does not change SDK LRO generation or reject native-only GET LROs.
- `@clientLroResult` selects a native LRO envelope model or a direct/inherited status-monitor property with model, scalar, or `unknown` type. It does not create an LRO, change protocol discovery, or remove required final requests. `use-valid-client-lro-result` warns about incompatible resource-result contracts.
- `@lroStatusMetadata` selects auxiliary status-monitor properties, not structural status/error/result/location properties. `statusMetadata[].propertySegments` currently contains the exact effective property once, including for inherited or hierarchy-rebased properties. Emitters own latest-response accessors, failure/cancellation retention, and rehydration behavior; metadata is not serialized into continuation tokens.
- `@lroOperationId` selects at most one linked-monitor path parameter and one string-like direct/inherited response property per scope. The path source precedes the property source. A modeled polling link is required for path selection; property segments are rooted at the polling response, not the final result.
- Existing Spector scenarios for these features live under `azure/client-generator-core/lro/{metadata,operation-id,result}`. Inspect their request/response behavior before adding another scenario; type-graph-only and diagnostic variations remain unit-test concerns.
- `SdkOperationLink` is discriminated by `location`: `ResponseHeader.property` is an `SdkServiceResponseHeader` with a wire `serializedName`; `ResponseBody` and `Self` retain `SdkModelPropertyType`. Body-link and selected operation-ID JSON names are populated even when convenience methods are disabled and polling models are not emitted. Header metadata stays local to the owning operation, including final-location headers declared on polling responses.

## Unified Examples and Parameter Serialization

- Unified examples are discovered from `examples.yaml` and immediate YAML files under `examples/`; multi-service packages use service simple-name directories. Explicit `examples-dir` disables discovery, and fallback to JSON is per service, not per operation.
- `SdkHttpOperationExample.filePath` is project-root-relative and includes `#id` for explicitly identified YAML examples. `rawExample` is materialized in legacy HTTP shape; there is no separate SDK `id` field. The operation's API-version wire parameter name is preserved.
- Doubled braces in string values materialize as literal braces. Escaped `{{api-version}}` is valid for unversioned services, while an unescaped `{api-version}` requires versioning. Legacy migration escapes braces before inserting real version placeholders and preserves example names/filenames through the required `title` or `id`; a single example is not grounds to discard those fields.
- HTTP parameter `name` is SDK-facing; `serializedName` preserves the explicit decorator name, resolved HTTP name, or original TypeSpec name, never a client rename fallback. This includes server placeholders and implicit URI-template parameters. Renaming does not change optionality; constructor defaults and HTTP requiredness remain separate.
- Query/path/header/cookie parameter types retain explicit serialization metadata without acquiring default JSON/XML names or body usage flags. Example property lookup falls back from the JSON name to the original TypeSpec name, then the SDK name.
- `replaceResponseWithBytes` produces a method response with `encode: "bytes"` without mutating HTTP response encoding, including JSON's base64 bytes representation.

## Union Identity and Naming

- `SdkUnionType.variants` preserves string and symbol keys, order, and distinct alternatives that share a payload type. `variantTypes` has the same ordered values; explicit null is represented by a nullable wrapper. Synthesized alternatives have unique symbol keys.
- An exact-named nullable union marks its named wrapper as exact. An anonymous nullable wrapper introduced by `@alternateType` is generated and not exact-named, while its inner exact-named union retains its flag.
- String `@clientLocation(exact(...))` targets preserve virtual-client names and can reuse an existing group by normalized name. The raw client's optional `isExactName` propagates to `SdkClientType`.
- `@friendlyName` templates using `{name}` honor the source's scoped `@clientName` by default without mutating compiler names. `use-client-name-for-friendly-name-source: false` preserves original-source naming. Plain `@clientName` does not disable emitter casing; only `exact()` requests that.
- Array union constraints use compiler element assignability and are exempt from nominal model inheritance and single-union ownership checks. Dictionary and hybrid indexed-model constraints still use model hierarchy checks.

## Scoped Metadata and Service Configurations

- `unsupported-scope` recognizes `csharp`, `java`, `python`, `javascript`, `go`, `rust`, `cpp`, and `autorest`. It checks positive/negative names and options bags, including uninstantiated templates. Custom emitters can disable this linter without changing scope resolution. `client` is not an all-client scope.
- Shared `@dynamicModel` targets models/namespaces and requires a positive `csharp` scope. Emitters opt in with `additionalDecorators`; namespace metadata is not copied to contained models. It is separate from the legacy C# decorator.
- `SdkClientInitializationType.serviceConfigurations` contains paired endpoint/authentication/credential entries and `defaultConfiguration`, separately from unchanged HTTP-derived constructor parameters. It uses each client's first service only and does not fall back to later services. Authentication grouping and scopes remain local to each entry; serialized compiler model references are removed.
- Eligible catalogs expose a public, extensible, string-valued input audience enum shared across a service's clients and sub-clients, but absent from `SdkPackage.enums`. Each configuration must have one distinct OAuth2 scope ending in `/.default`; repeated scopes across flows and API-key alternatives are supported. Values strip only that suffix. Canonical cloud keys have standard member names; custom keys retain their names.
- `@clientServiceAudience` resolves type-name and member-map overrides independently with standard scopes, supports `exact()`, and preserves service/configuration-key-based cross-language identities. Overrides do not create an audience enum for ineligible scopes. This is emitter metadata, not an automatic native constructor or audience API.

## ARM resource provider package metadata

- `SdkPackage.metadata.resourceProviders` is omitted for non-ARM packages. Entries use actual provider namespaces, optional resolved API versions, and sorted/deduplicated provider-relative resource types. Selected versions honor additions/removals; `all` includes declaration-wide resource types. Unversioned entries omit `apiVersion`; provider-only services use an empty `resourceTypes` array.
- Entries merge by provider namespace and API version. Resource types include child and singleton resources, excluding operations/actions and external extension-resource parents. Resolution uses original service namespaces so ARM snapshots and TCGC mutation realms remain isolated. These are emitter-consumed metadata guarantees, not additional HTTP runtime behavior.

## Spector fixtures and validation

- Under `packages/azure-http-specs/specs/`, renamed implicit URI-template parameters are covered in `client/naming`, and renamed server template parameters in `client/naming/server`. The encoded JSON-body polling URL and operation-ID flow is in `azure/client-generator-core/lro/operation-id`, alongside the existing header-linked flows.
- Audience naming customizations use `azure/core/authentication/configurations/client.tsp` with the existing HTTP configurations. Validate audience names, exact-name flags, and unchanged endpoint URLs through TCGC in four emitter scopes; HTTP success alone does not establish naming metadata correctness.
- The unversioned unified YAML carrier is `azure/example/escaped-braces`. Validate it through the real TCGC example loader, asserting the literal `{api-version}/{widget}` in both request and response values with no diagnostics, rather than only checking YAML syntax or mock responses.
- Root `.prettierignore` entry `core/` can also ignore nested `azure/core` fixtures. Explicitly format and check new fixtures using the package ignore path instead of changing the global ignore. Combine scoped metadata assertions with package build/mock validation and repository spelling, formatting, and lint checks.
