# Resource path validation migration

## 1. Scope

The opt-in TypeSpec rule `@azure-tools/typespec-azure-resource-manager/use-standard-resource-path` in [PR #6163](https://github.com/Azure/typespec-azure/pull/6163) covers five Swagger rules: `PathContainsResourceType`, `PathForNestedResource`, `PathForTrackedResourceTypes`, `PathResourceProviderNamePascalCase`, and `PathResourceProviderMatchNamespace`.

The latest full rerun uses TypeSpec Azure candidate [`95a6f1ab`](https://github.com/Azure/typespec-azure/tree/95a6f1ab55a7ff43411e229a055631651e614b17), TypeSpec core [`123e99795`](https://github.com/microsoft/typespec/tree/123e997958ced3b632caa0a4486e306d1487ca82), and [azure-rest-api-specs `5b9885a46`](https://github.com/Azure/azure-rest-api-specs/tree/5b9885a4607421359d9ee65968e7f632f8b7cb3d).

## 2. Coverage

All **56 projects** on the [pinned suitable-service list](https://github.com/markcowl/azure-rest-api-specs/blob/30a602e9e17f834fb9de6c3f500dbc1a5f2447cb/documentation/typespec-arm-resource-data/Report_20261106/provisioning-validation-services.md#services-suitable-for-validation) were assessed without compile errors against **58 Swagger documents**. No projects were omitted.

| Metric | Count |
| --- | ---: |
| Swagger diagnostic instances | 102 |
| TypeSpec diagnostic instances | 0 |
| Distinct Swagger route/rule pairs | 102 |
| Distinct TypeSpec route/rule pairs | 0 |
| Matched route/rule pairs | 0 |
| TypeSpec-only route/rule pairs | **0** |
| Swagger-only route/rule pairs | **102** |

Matches use the exact route and mapped rule category within a project, not operation or API-version identity. Multiple TypeSpec operations may contribute diagnostics to the same route/rule pair. Zero exact matches does not establish that all findings are different underlying defects.

## 3. Gap classification

Each of the 102 current one-sided route/rule pairs is counted once. This shape-based candidate reported no TypeSpec-only pairs.

| Classification | Current pairs | Evidence |
| --- | ---: | --- |
| Swagger false positives | 99 | 98 [`PathResourceProviderNamePascalCase` findings](current-gap-evidence.md#swagger-only-provider-name-casing) and one [`PathForNestedResource` named singleton](current-gap-evidence.md#swagger-only-nested-resource-path). |
| Known issues | 0 | No current pairs. The 19 [API-version mismatches](current-gap-evidence.md#historical-api-version-mismatches-previous-candidate) are historical findings from the previous candidate. |
| TypeSpec issues | 2 | Two [Resource Health `PathForTrackedResourceTypes` findings](current-gap-evidence.md#typespec-issue-tracked-resource-scope), pending case-by-case review. |
| Unknown / needs further investigation | 1 | [Attestation default provider `PathForTrackedResourceTypes` finding](current-gap-evidence.md#unknown-attestation-default-provider), pending investigation. |

The rule now validates bound resource operations even when the resolver cannot map their paths to resource instances. After the final provider namespace, lifecycle and PATCH paths must have an even number of segments with literal type positions; lists must have an odd number and end in a literal collection type. It deliberately avoids requiring the full model-parent hierarchy where the operation binding cannot establish which route layer is the resource. REST `@action` operations are excluded from resource-shape checks.

This change removed the 86 TypeSpec-only pairs from the previous hierarchy-based candidate, including the 14 built-in-helper cases and the previously unknown shared-parent/custom-operation routes. This is a rule-scope change, not a change to the API specs. Thirteen provider-less virtual-parent findings were also fixed earlier by preserving `@armVirtualResource` parents.

Reconciliation by pair is `102 - 0 = 102 Swagger-only - 0 TypeSpec-only = 102`. The 102 Swagger-only pairs comprise 98 provider-name casing cases, three tracked-resource checks, and one named singleton.

## 4. Function-level coverage

| Swagger rule | Swagger-only pairs | TypeSpec-only pairs |
| --- | ---: | ---: |
| PathContainsResourceType | 0 | 0 |
| PathForNestedResource | 1 | 0 |
| PathForTrackedResourceTypes | 3 | 0 |
| PathResourceProviderNamePascalCase | 98 | 0 |
| PathResourceProviderMatchNamespace | 0 | 0 |

All five rule categories had zero exact matches. No TypeSpec-only path findings remain in this run. The previously skipped resolver-gap tests are now enabled and pass against the bound-operation data exposed by `resolveArmResources`.

## 5. Method and limitations

- The native rule was explicitly enabled on unprojected TypeSpec source with authored suppressions retained. Swagger README suppressions were not applied.
- All 56 TypeSpec projects compiled without errors; 58 Swagger documents were assessed (57 reused after hash verification and one fresh BotService document).
- For each project, Swagger used all root documents in the latest stable API version, or the latest preview if no stable version existed. Versions and suppression policies differ between the two inputs.
- Swagger used OpenAPI validator 2.2.4, rulesets 2.2.6, validator core 1.0.7, and AutoRest launcher 3.8.0. The exact AutoRest core selected at runtime was not independently recorded.
- The 57 previous Swagger results were reused after their document and local-reference input hashes were verified against the current specs checkout. The added BotService document was run separately with zero findings.
- The [current case ledger](current-gap-evidence.md) lists current unmatched route/rule pairs and preserves prior hierarchy-based findings under clearly marked historical sections. The older [gap analysis](gap-evidence.md) and [validation receipts](validation-receipts.json) describe earlier candidates and must not be interpreted as the current rerun.
