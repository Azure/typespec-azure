# Azure Resource Manager Documentation Knowledge Base

## Envelope Property Names

The current (non-deprecated) envelope property spread models are:

- `...ResourceSkuProperty` (not `ResourceSku`)
- `...EntityTagProperty` (not `EntityTag`)
- `...ResourcePlanProperty` (not `ResourcePlan`)
- `...ResourceKindProperty` (not `ResourceKind`)
- `...ManagedByProperty` (not `ManagedBy`)
- `...ManagedServiceIdentityProperty` (not `ManagedServiceIdentity`)
- `...ManagedSystemAssignedIdentityProperty` (not `ManagedSystemAssignedIdentity`)
- `...ExtendedLocationProperty`

The deprecated aliases are defined in `lib/models.tsp` with `#deprecated` markers.

## Resource Name Pattern

Always use `...ResourceNameParameter<ModelName>` in resource model definitions instead of manual `@key/@segment/@visibility/@path name` patterns. The template auto-generates camelCased key names and pluralized segment names from the model name. Custom key/segment names can be overridden via `KeyName` and `SegmentName` template parameters.

## Resource Model Naming

Do **not** add a `Resource` suffix to user-defined ARM resource models when using one of the resource templates (`TrackedResource<>`, `ProxyResource<>`, `ExtensionResource<>`). Name the model after the entity itself (e.g., `Employee`, `Job`, `EmployeeAgreement`) — not `EmployeeResource`, `JobResource`, etc. This is an anti-pattern because:

- It makes the auto-derived key and segment names (from `ResourceNameParameter<Model>`) easy to derive correctly (e.g., `Employee` → `employeeName`/`employees`). With a `Resource` suffix, the defaults become `employeeResourceName`/`employeeResources`, which forces every example to override `KeyName`/`SegmentName` unnecessarily.
- It follows the standard naming pattern used across Azure resource provider specs.

Examples and docs should consistently use the unsuffixed form:

```typespec
model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}
```

## Rule Documentation Files

Rule documentation is authored beside each rule in `packages/typespec-azure-resource-manager/src/rules/*.md` and associated with the rule through its `docs` field. `pnpm regen-docs` passes `--rules-dir ../rules` and generates the website rule pages under `website/src/content/docs/docs/libraries/azure-resource-manager/rules/`. That website directory is ignored by Git and must not be edited manually.

The generator loads rule prose only through the rule definition's `docs` field; adjacent Markdown alone does not attach it. The `use-relationship-required-properties`, `lro-response-mismatch`, `use-api-version`, `use-operation-decorator`, and `use-interface` rules currently generate description-only pages despite having adjacent prose. Keep those generated pages accurate and sparse; substantive rule guidance can also live in the authored ARM rule-evaluation guide. Generated rule frontmatter comes from the registered rule name, not the adjacent Markdown filename or title.

## Reference Documentation Generation

- `pnpm --filter @azure-tools/typespec-azure-resource-manager run regen-docs` generates `reference/data-types.md`, `reference/decorators.md`, `reference/interfaces.md`, `reference/index.mdx`, and `reference/linter.md` under the ARM library website directory. `--rules-dir ../rules` places ignored rule pages beside `reference/`, under `rules/`.
- Rule content changes must be made in `packages/typespec-azure-resource-manager/src/rules/*.md`, not in the generated website pages.
- The package must be built before regeneration. The generator also rewrites the package README; when that path is outside the authorized scope, preserve its starting contents and restore only the regeneration output there.
- Some generated generic interface signatures retain template-local placeholders such as `ArmResponse<ResponseBody>`. Source declarations are authoritative. Clarify default response bodies in source prose rather than editing generated signatures or changing correct declarations.
- Diagnostic reference pages are emitted only for diagnostic definitions with linked documentation. Regeneration can report existing missing-rule and missing-diagnostic documentation warnings while successfully producing the declaration and rule reference pages; these warnings do not justify unrelated runtime or generator edits.

## Sample Paths

Canonical ARM samples are under `packages/samples/specs/resource-manager/`:

- `resource-types/tracked/` — TrackedResource
- `resource-types/proxy/` — ProxyResource child
- `resource-types/tenant/` — @tenantResource
- `resource-types/extension/` — ExtensionResource multi-scope
- `resource-types/specific-extension/` — ExternalResource targets
- `resource-types/singleton/` — @singleton
- `resource-types/virtual-resource/` — @armVirtualResource
- `resource-types/location/` — ArmLocationResource parent
- `resource-types/private-endpoints/` — PrivateEndpointConnection
- `resource-types/private-links/` — PrivateLink
- `resource-types/nsp/` — Network Security Perimeter

Old paths like `dynatrace/`, `tenantResource/`, `arm-scenarios/singleton/`, `operationsTest/` no longer exist.

## TSP Doc Comment Patterns

- TypeSpec aliases use `alias Name = Template<...>`, not `alias Name is ...`. Mark TypeSpec fences as `typespec`.
- Resource examples need their `ResourceNameParameter` spread, including polymorphic base resource declarations. NSP examples should use the root `Azure.ResourceManager.NspConfiguration` wrapper in a properly versioned provider namespace; the underlying CommonTypes template requires an explicit key name.

- `@dev` comments are intentional and must never be removed or converted to regular doc comments.
- The `@defaultResourceKeySegmentName` decorator on `ResourceNameParameter` auto-generates key and segment names.
- Ghost `@template` or `@param` tags in doc comments (referencing non-existent parameters) should be removed.
- The `nsp-operations.tsp` file has Action/ActionAsync templates that are POST operations, not GET — doc comments must reflect this.
- List operations (`ArmListBySubscription`, `ArmResourceListByParent`, `ArmResourceListAtScope`) must say "the resource being listed" — NOT "being patched" (copy-paste error from patch templates).
- `CreateOrReplace*` operations should say "createOrReplace" in their @template Response description. The deprecated `CreateOrUpdate*` ops say "createOrUpdate" (correct for them). In `legacy-types/`, operations named `CreateOrReplace*` still use "createOrUpdate" because the `@armResourceCreateOrUpdate` decorator confirms the ARM-level semantics.
- In `lib/extension/operations.tsp`, template doc comments use `Extension.Subscription`, `Extension.ManagementGroup`, `Extension.ResourceGroup` (dot-separated, not `>`).

## Build Requirements

- Node.js >= 22 is required for `pnpm install` and `pnpm build`.
- Build the ARM package with: `pnpm -r --filter "@azure-tools/typespec-azure-resource-manager..." build`
- Format with: `pnpm format`
- If the default Node.js is too old, download Node 22 manually and prepend to PATH.

## Operation Templates (Not Deprecated)

`ArmResourcePatchAsync` and `ArmResourcePatchSync` exist and are not deprecated, though they are noted as "not recommended" in resource-operations.md. `ArmCustomPatchSync` and `ArmCustomPatchAsync` are the preferred alternatives.

`TrackedResourceOperations` interface is current. `ResourceOperations` is deprecated (use `TrackedResourceOperations` instead). `ProxyResourceOperations` supplies read, create, delete, and list operations, not PATCH.

Compatibility parameters such as `ResourceInstanceOperations.PatchModel`, `ArmResourcePatchSync/Async.Properties`, and discriminated-resource `Description` parameters are currently unused. `ResourceOperationOptions.resourceType` is also unused. Document their actual effect without changing declaration signatures or forwarding options as part of documentation maintenance.

## ArmTagsPatch Suppress Requirement

`ArmTagsPatchSync`, `ArmTagsPatchAsync`, `ArmResourcePatchSync`, and `ArmResourcePatchAsync` use `@patch(#{ implicitOptionality: true })` which triggers a deprecation warning. Users must add `#suppress "@typespec/http/deprecated-implicit-optionality" "Legacy"` at the usage site. This is documented in `resource-operations.md`.

## Getting-Started Guide Style

The `@service` decorator should NOT include a `version` parameter (version comes from `@versioned` when used). The guide uses `ArmCustomPatchSync` (not ArmTagsPatch) because that is the recommendation, based on the requirements of the ARM RPC (Resource Provider Contract).

## Envelope Properties Placement

All standard envelope properties (`EntityTagProperty`, `ExtendedLocationProperty`, `ManagedByProperty`, `ManagedServiceIdentityProperty`, `ResourceKindProperty`, `ResourcePlanProperty`, `ResourceSkuProperty`) must be spread on the **resource model** itself — NOT inside the properties bag model. The canonical sample `resource-common-properties/common-properties/main.tsp` demonstrates this pattern with all seven properties on the resource model.

`AvailabilityZonesProperty` is also spread on the resource model and adds the optional `zones` envelope property. `EncryptionProperty` and `BillingDataProperty` are spread into the resource **properties bag**, as shown by the `resource-common-properties/encryption/main.tsp` and `resource-common-properties/billing-data/main.tsp` samples. Use `EncryptionProperty`, not the compatibility alias `Encryption`.

The current `no-reserved-resource-property` rule warns on bag-level `billingData`, without exempting `BillingDataProperty`. Both ARM `all` and the central resource-manager preset enable that rule. Document the supported library/sample pattern and this expected warning; do not claim it is lint-clean or relocate billing data to the resource envelope.

## ResourceNameParameter NamePattern

`ResourceNameParameter` has a `NamePattern` template parameter with default value `"^[a-zA-Z0-9-]{3,24}$"`. In documentation examples, omit `NamePattern` when the value equals the default. Only show it when demonstrating a custom pattern.

## Feedback Corrections Applied

- `step03.md`: Use `...ResourceNameParameter<AddressResource, KeyName = "addressName", SegmentName = "addresses">` instead of manual `@key/@segment name` fields for child resources.
- `step04.md`: Use individual operation declarations (not `TrackedResourceOperations<User, UserProperties>`) in the interface example, with `ArmCustomPatchSync` for the update operation.
- `step05.md`: Remove `version` from `@service` decorator; use `...ResourceNameParameter<User>` instead of manual key/segment/path.
- `deprecation.tsp`: The ExtensionResourceBase deprecation message must say "Foundations.ExtensionResource" (not "ProxyResource").
- `arm-legacy-operations-discourage` rule was removed from linter registration; its rule doc file and linter.md entry should not exist.
- Knowledge base: The reason for using `ArmCustomPatchSync` in docs is "because that is the recommendation, based on the requirements of the ARM RPC" — NOT "to avoid the suppress complexity".

## Agent Base Type (Experimental)

The library provides an experimental **Agent** base type in `lib/base-types/agent.tsp` (namespaces `Azure.ResourceManager.BaseTypes` and `Azure.ResourceManager.BaseTypes.Agents`). Key facts:

- `@azureBaseType(#{ baseType, version })` (from `base-types.tsp`, `Azure.ResourceManager.BaseTypes`) marks a resource model as conforming to a base type. `BaseTypeInfo` has `baseType` and `version` fields. Applying it in a non-`Azure.ResourceManager` namespace emits the `basetypes-experimental` warning, so user specs must `#suppress "@azure-tools/typespec-azure-resource-manager/basetypes-experimental" "..."`.
- `Agent<Properties>` is a `TrackedResource` template that applies `@azureBaseType` automatically. Child templates: `AgentConversation<Properties, AgentResource>` and `AgentResponse<Properties, AgentResource>` (both `ProxyResource`, `@parentResource(AgentResource)`).
- Two deployment variants have different ownership and property visibility: **Appliance** (service-owned, read-only) and **Platform** (client-owned, writable; `baseTypes` always read-only). Models: `AgentDefinitionAppliance<HasInstructions>`/`AgentDefinitionPlatform<HasModelDeploymentRef, HasInstructions>` (boolean value params gate conditional property presence and visibility), `AgentPropertiesAppliance<AgentDefinitionType>`/`AgentPropertiesPlatform<AgentDefinitionType>`, `AgentToolTypeAppliance`/`AgentToolTypePlatform`. `modelDeploymentRef` exists only in the Platform variant; the Appliance variant has no such property and `AgentPropertiesAppliance.definition` is `@visibility(Lifecycle.Read)`.
- Child property bases: `ConversationProperties`, `ResponseProperties`; both require `input: InputItem` on create. `InputItem` replaced the former `ConversationItem` name, and its `id`, `role`, and `status` properties are read-only. Mix-ins include `PreviousResponseProperty`, `ResponseOutputProperty`, and `ResponseInstructionsProperty`. Do not infer additional mix-ins from historical names; verify declarations before documenting them.
- `@baseTypeOptional(isPresent, isAppliance)` (private decorator) controls base-type property visibility (invisible when not present; read-only when appliance). `AgentDefinitionPlatform.modelDeploymentRef` passes `isAppliance: false` so it stays writable for the client.
- The Agent base type contract version is `2026-04-01`.
- New linting rules (registered in `src/linter.ts`, docs already exist under `rules/`): `arm-agent-base-type-child-resources` (Agent must have both a Conversation and a Response child), `arm-agent-base-type-lifecycle-operations` (those children need full CRUD), `no-reserved-resource-property`, `arm-custom-resource-usage-discourage`, `arm-feature-file-usage-discourage`.
- Canonical sample: `packages/samples/specs/resource-manager/resource-types/agent/main.tsp`.
- How-to guide: `website/src/content/docs/docs/howtos/ARM/agent-base-type.mdx`.
- The ARM howtos sidebar is auto-generated from the directory (`current-sidebar.ts` → `autogenerate` on `howtos`), so new how-to files need no manual sidebar registration.

## Relationship Base Type (Experimental)

- `Azure.ResourceManager.BaseTypes.Relationships.Relationship<Properties>` defines an extension resource and automatically applies `@azureBaseType` for the Relationship contract version `2026-04-01`.
- Relationship property bags extend `RelationshipProperties<ProvisioningState>`, which supplies the required `baseTypes`, `sourceId`, `sourceTenant`, `targetId`, `targetTenant`, and optional read-only `provisioningState` properties.
- The canonical sample is `packages/samples/specs/resource-manager/resource-types/relationship/main.tsp`. It uses `Extension.Read`, `Extension.CreateOrReplaceAsync`, `Extension.CustomPatchAsync`, `Extension.DeleteWithoutOkAsync`, and `Extension.ListByTarget`.
- Applying the base type in a provider namespace requires suppressing the experimental base-types warning.
- The `use-relationship-required-properties` rule validates that direct Relationship base-type declarations use an extension resource with the required schema.

## Billing Data and Availability Zones

- `BillingDataProperty` adds required `billingData: CommonTypes.BillingData` to a resource properties bag. It is available with ARM common types v6.
- `BillingData` represents product, quantity, billing state, term dates, tokens, renewal, and scheduled billing changes for prepaid resources.
- `AvailabilityZonesProperty` adds optional `zones: string[]` to the resource envelope.

## Resource Operation Rules

The ARM library `@azure-tools/typespec-azure-resource-manager/all` preset contains 69 registered rules and enables all except `use-scope-for-extension-routing`. The recommended `@azure-tools/typespec-azure-rulesets/resource-manager` preset is distinct and intentionally disables some ARM rules. In particular, `private-endpoint-apis-missing` and `private-link-resource-schema` are enabled in ARM `all` but opt-in in the central preset; `use-scope-for-extension-routing` is opt-in in both. Always qualify “disabled by default” with the preset name and verify both registrations.

The former multi-purpose `arm-resource-operation` checks are represented by three focused rules:

- `use-interface` requires ARM resource operations to be declared in an interface.
- `use-operation-decorator` requires the ARM decorator matching the HTTP verb.
- `use-api-version` requires `Azure.ResourceManager.CommonTypes.ApiVersionParameter`.

## Resource Identity Resolution

Concrete ARM resource identities are seeded only by registered read or createOrUpdate operations with valid ARM resource instance paths. List, action, update, delete, and check-existence operations can attach to an existing resolved resource but do not create resource identities by themselves.

Identity paths are matched case-insensitively for literal segments and by position for variable segments. A createOrUpdate operation can establish a resource without a read operation; list-only and action-only operation sets cannot.

## ARM Request and Response Rules

- `no-query-in-collection` allows only `api-version` and case-sensitive `$filter` on collection GET operations.
- `no-query-in-point-op` allows only `api-version` (case-insensitively) on GET, PUT, PATCH, and DELETE resource-instance paths.
- `no-query-in-post` allows only `api-version` on POST operations; other inputs belong in the request body.
- `list-response-envelope` requires collection GET operations to use `@list` and checks paging metadata and the standard `value` array and `nextLink` response envelope. Standard ARM list templates supply these. The former `list-operation-missing-pageable` rule ID is retired; migrate configurations and suppressions to `list-response-envelope`.
- `resource-missing-read` requires a resource with a registered createOrUpdate or update operation to also have a registered read operation.
- `scope-path-segment-casing` checks every complete path segment case-insensitively and requires exact `subscriptions` and `resourceGroups` casing.
- `use-application-json-content-type` requires `application/json` request and response bodies in ARM provider namespaces.
- `use-model-request-body` requires non-multipart request bodies to use plain models without indexers.
- `no-tenant-level-apis` reports ARM PUT routes beginning with `/providers`, except the `/operations` endpoint.
- `lro-response-mismatch` validates that PUT and PATCH final results match the resource type, DELETE final results are `void`, and POST final results match successful response bodies.

Do not recommend `ArmTopParameter`, `ArmSkipParameter`, `order-by`, continuation tokens, or other custom query parameters for collection GET examples. Standard ARM list templates supply the required paging metadata; custom list operations need `@list`, `@pageItems`, `@nextLink`, and an envelope containing only `value` and `nextLink`.

Primitive, union, array, and record request bodies are rejected; bodyless and multipart operations are allowed. `ArmResponse<string>` resolves to a non-JSON scalar response; wrap scalar values in a response model.

When these rules are added or promoted, update both the generated linter reference and the manually maintained rule evaluation and RPC coverage guides.

## Long-Running Operation Results

LRO final-result metadata must match operation semantics: PUT and PATCH return the resource, DELETE returns `void`, and POST actions use their response type (or `void` for no-content actions). Standard async templates configure these defaults. When overriding `LroHeaders`, preserve the matching `FinalResult`.

## Feature Files

`ArmFeatureFileOptions.version` optionally selects the API version used for clients generated from that feature file. Empty or whitespace-only values are invalid. This property exists only on the current `Azure.ResourceManager.featureFileOptions`; do not document it on deprecated `Legacy.featureOptions`. Feature files remain restricted to approved brownfield migrations.

The internal `getFeatureFileSet` accessor returns the enum configured by `@featureFiles`, or `undefined` when the decorator is absent. The `arm-feature-file-usage-discourage` rule tests for `undefined`; an empty or otherwise falsey-looking enum state still represents configured feature files.

## Documentation Feedback

Keep rule summaries concise: describe list response structure and metadata, the read requirement for create/update resources, and canonical complete scope-segment casing. Avoid expanding summaries into implementation-specific edge-case inventories. Preserve this style while updating retired rule IDs and checking current source behavior.

Use rendered documentation URLs for canonical sample links and link to canonical samples through the published samples site (`https://azure.github.io/typespec-azure/docs/samples/...`) rather than the repository source tree. In examples, omit every template argument that is equal to its declared default, including inferred `ResourceNameParameter` key, segment, and name-pattern values.

## Documentation Change Descriptions

Chronus can skip uncommitted documentation-only updates even when TypeSpec comment files change. When the workflow requires a change description, create an entry under `.chronus/changes/` matching the existing schema (`changeKind: fix` and a `packages` list). Do not change package/runtime code or make a premature commit just to trigger change detection.
