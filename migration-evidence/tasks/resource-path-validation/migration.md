# Resource path validation migration

## 1. Scope

The opt-in TypeSpec rule `@azure-tools/typespec-azure-resource-manager/use-standard-resource-path` in [PR #6163](https://github.com/Azure/typespec-azure/pull/6163) covers five Swagger rules: `PathContainsResourceType`, `PathForNestedResource`, `PathForTrackedResourceTypes`, `PathResourceProviderNamePascalCase`, and `PathResourceProviderMatchNamespace`.

The latest rerun uses TypeSpec Azure candidate [`748907756`](https://github.com/Azure/typespec-azure/tree/74890775686994604a19fe988a8b6e8597d1299d), TypeSpec core [`123e99795`](https://github.com/microsoft/typespec/tree/123e997958ced3b632caa0a4486e306d1487ca82), and [azure-rest-api-specs `5b9885a46`](https://github.com/Azure/azure-rest-api-specs/tree/5b9885a4607421359d9ee65968e7f632f8b7cb3d).

## 2. Coverage

All **56 projects** on the [pinned suitable-service list](https://github.com/markcowl/azure-rest-api-specs/blob/30a602e9e17f834fb9de6c3f500dbc1a5f2447cb/documentation/typespec-arm-resource-data/Report_20261106/provisioning-validation-services.md#services-suitable-for-validation) were assessed without compile errors against **58 Swagger documents**. No projects were omitted.

| Metric | Count |
| --- | ---: |
| Swagger diagnostic instances | 102 |
| TypeSpec diagnostic instances | 151 |
| Distinct Swagger route/rule pairs | 102 |
| Distinct TypeSpec route/rule pairs | 86 |
| Matched route/rule pairs | 0 |
| TypeSpec-only route/rule pairs | **86** |
| Swagger-only route/rule pairs | **102** |

Matches use the exact route and mapped rule category within a project, not operation or API-version identity. Multiple TypeSpec operations may contribute diagnostics to the same route/rule pair. Zero exact matches does not establish that all findings are different underlying defects.

## 3. Findings and resolution

| Gap category | Route/rule pairs | Analysis |
| --- | ---: | --- |
| [Provider-name casing](current-gap-evidence.md#swagger-only-provider-name-casing) | 98 Swagger-only | The TypeSpec check permits uppercase letters after a namespace component's first character. The individual cases have not all been classified. |
| [Tracked-resource paths](current-gap-evidence.md#swagger-only-tracked-resource-paths) | 3 Swagger-only | The validators use different criteria for tracked-resource paths; individual classifications remain provisional. |
| [Named singleton](current-gap-evidence.md#swagger-only-nested-resource-path) | 1 Swagger-only | Previously investigated as a Swagger false positive for a required fixed singleton name. |
| [Nested-resource paths](current-gap-evidence.md#typespec-only-nested-resource-paths) | 86 TypeSpec-only | These findings require case-by-case investigation; they are not all established rule defects. |

The parent-traversal fix resolved **13** TypeSpec nested-path findings: six ContainerService routes, two LoadTesting quota routes, two MySQL capability routes, two Recovery Services deleted-vault routes, and one Storage deleted-account route. Each is parented to a provider-less `ArmLocationResource<"Subscription">` marked `@armVirtualResource`; the old traversal treated the missing provider namespace as a boundary. The [case ledger](current-gap-evidence.md#resolved-virtual-location-parent-findings) lists the routes.

One Swagger-only singleton is previously classified; **187 of the 188 current one-sided route/rule pairs remain to be individually classified**. Four route strings occur on both sides under different categories (MySQL and PostgreSQL private-endpoint connections: Swagger provider-name casing versus TypeSpec nested-resource); they are not exact route/rule matches. The four Redis routes have no nested finding on either side. The Machine Learning feature route remains TypeSpec-only: its declared parent is `Workspace`, while its path also includes feature-set and version levels.

Reconciliation by pair is `102 - 86 = 102 Swagger-only - 86 TypeSpec-only = 16`. The TypeSpec side has 65 more diagnostic instances than distinct pairs, so the instance difference is `102 - 151 = 16 - 65 = -49`. This is a count reconciliation, not a resolution of the remaining unmatched cases.

## 4. Function-level coverage

| Swagger rule | Swagger-only pairs | TypeSpec-only pairs |
| --- | ---: | ---: |
| PathContainsResourceType | 0 | 0 |
| PathForNestedResource | 1 | 86 |
| PathForTrackedResourceTypes | 3 | 0 |
| PathResourceProviderNamePascalCase | 98 | 0 |
| PathResourceProviderMatchNamespace | 0 | 0 |

All five categories had zero exact matches. No observed findings in a category do not prove parity. Three focused tests for resolver gaps remain temporarily skipped; see [#6219](https://github.com/Azure/typespec-azure/issues/6219).

## 5. Method and limitations

- The native rule was explicitly enabled on unprojected TypeSpec source with authored suppressions retained. Swagger README suppressions were not applied.
- For each project, Swagger used all root documents in the latest stable API version, or the latest preview if no stable version existed. Versions and suppression policies differ between the two inputs.
- Swagger used OpenAPI validator 2.2.4, rulesets 2.2.6, validator core 1.0.7, and AutoRest launcher 3.8.0. The exact AutoRest core selected at runtime was not independently recorded.
- The 57 previous Swagger results were reused after their document and local-reference input hashes were verified against the current specs checkout. The added BotService document was run separately with zero findings.
- The [current case ledger](current-gap-evidence.md) lists the unmatched route/rule pairs. The older [gap analysis](gap-evidence.md) and [validation receipts](validation-receipts.json) describe a historical candidate and must not be interpreted as the current rerun.
