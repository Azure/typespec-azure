# Resource path validation migration

**Revalidation in progress:** The comparison below predates the removal of the extra resolver bindings and must not be treated as results for the current PR head.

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

| Classification | Current pairs | Swagger violation rule | Detailed cases |
| --- | ---: | --- | --- |
| Swagger false positives | 101 | `PathResourceProviderNamePascalCase` (98), `PathForNestedResource` (1), `PathForTrackedResourceTypes` (2) | [Provider casing](current-gap-evidence.md#swagger-only-provider-name-casing), [Recovery Services named singleton](current-gap-evidence.md#swagger-only-nested-resource-path), and [Resource Health status GETs](current-gap-evidence.md#swagger-false-positives-resource-health-tracked-resource-scope). |
| Known issues | 0 | None | No current pairs. |
| TypeSpec issues | 0 | None | No current pairs. |
| Unknown / needs further investigation | 1 | `PathForTrackedResourceTypes` | [Attestation default provider](current-gap-evidence.md#unknown-attestation-default-provider), pending investigation. |

The current rule validates lifecycle and list operations associated with resolved ARM resources; paths the resolver cannot associate with a resource instance are not checked. After the final provider namespace, lifecycle and PATCH paths must have an even number of segments with literal resource-type positions; lists must have an odd number and end in a literal collection type. It does not require the full model-parent hierarchy, and REST `@action` operations are excluded from resource-shape checks.

Reconciliation by pair is `102 - 0 = 102 Swagger-only - 0 TypeSpec-only = 102`. The 102 Swagger-only pairs comprise 98 provider-name casing cases, three tracked-resource checks, and one named singleton.

## 4. Function-level coverage

| Swagger rule | Swagger-only pairs | TypeSpec-only pairs |
| --- | ---: | ---: |
| PathContainsResourceType | 0 | 0 |
| PathForNestedResource | 1 | 0 |
| PathForTrackedResourceTypes | 3 | 0 |
| PathResourceProviderNamePascalCase | 98 | 0 |
| PathResourceProviderMatchNamespace | 0 | 0 |

All five rule categories had zero exact matches. No TypeSpec-only path findings remain in this run.

## 5. Method and limitations

- The native rule was explicitly enabled on unprojected TypeSpec source with authored suppressions retained. Swagger README suppressions were not applied.
- All 56 TypeSpec projects compiled without errors; 58 Swagger documents were assessed (57 reused after hash verification and one fresh BotService document).
- For each project, Swagger used all root documents in the latest stable API version, or the latest preview if no stable version existed. Versions and suppression policies differ between the two inputs.
- Swagger used OpenAPI validator 2.2.4, rulesets 2.2.6, validator core 1.0.7, and AutoRest launcher 3.8.0. The exact AutoRest core selected at runtime was not independently recorded.
- The 57 cached Swagger results were reused after their document and local-reference input hashes were verified against the current specs checkout. The added BotService document was run separately with zero findings.
- The [current case ledger](current-gap-evidence.md) lists the current unmatched route/rule pairs and links to the detailed case evidence.
