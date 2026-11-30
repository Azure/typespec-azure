# Migration report: `resource-required-operations`

## Status

Full-scope execution is complete, but reconciliation is not complete. The candidate has suspected false positives and remains a draft; these results do not establish readiness for enablement.

## Scope

- Swagger rules: `TrackedResourcesMustHavePut`, `TrackedResourcePatchOperation`
- TypeSpec rule: `resource-required-operations`
- Activation: opt-in in the central `resource-manager` ruleset
- Implementation: [PR #6188](https://github.com/Azure/typespec-azure/pull/6188)

## Coverage

All 56 approved suitable-service projects were assessed, with no compiler errors or ambient diagnostics. All 57 selected Swagger documents have completed historical validator runs whose recorded input hashes match the current specs checkout. No selected project or document is unassessed.

| Evidence | PUT diagnostics | PATCH diagnostics | Total |
| -------- | --------------: | ----------------: | ----: |
| Swagger  |               7 |                27 |    34 |
| TypeSpec |               2 |                 8 |    10 |

Candidate: [`3eddfb9`](https://github.com/Azure/typespec-azure/commit/3eddfb9a38ee36374d1327abd4272664d0da8038). Specs: [`1f7b3bc`](https://github.com/Azure/azure-rest-api-specs/commit/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea). [Pinned suitable-services population](https://github.com/markcowl/azure-rest-api-specs/blob/30a602e9e17f834fb9de6c3f500dbc1a5f2447cb/documentation/typespec-arm-resource-data/Report_20261106/provisioning-validation-services.md#services-suitable-for-validation).

## Final gap analysis

The 34 Swagger and 10 TypeSpec diagnostics remain under investigation. Thirty-two Swagger diagnostics concern counterparts declared as proxy resources; two concern tracked models with matching operations declared in TypeSpec. Six TypeSpec warnings target models declared as proxy resources, and four report missing operations that are declared in source. Root causes and exact version-specific outcomes are not yet established. No population-wide parity or confirmed missing-operation claim is made.

## Why diagnostic counts differ

The categories below count raw diagnostics, not distinct defects. Counts in opposite directions are retained even where the same model appears in both.

| Category                                                                                 | Swagger | TypeSpec | Evidence                                                            |
| ---------------------------------------------------------------------------------------- | ------: | -------: | ------------------------------------------------------------------- |
| Swagger findings with proxy-declared counterparts; scope mapping under investigation     |      32 |        0 | [Cases](cases.md#swagger-findings-with-proxy-declared-counterparts) |
| Swagger findings with tracked counterparts and operations declared in source; unresolved |       2 |        0 | [Cases](cases.md#tracked-resource-swagger-divergences)              |
| TypeSpec warnings on proxy-declared models; suspected classification false positives     |       0 |        6 | [Cases](cases.md#proxy-model-typespec-warnings)                     |
| TypeSpec warnings despite operation declarations; suspected resolution false positives   |       0 |        4 | [Cases](cases.md#operation-resolution-typespec-warnings)            |

Signed reconciliation, Swagger minus TypeSpec: `32 + 2 - 6 - 4 = 24`, matching `34 - 10`. Every diagnostic is included; causal reconciliation remains unresolved.

## Function-level coverage

| Swagger behavior                                          | TypeSpec outcome and limit                                                                                                                                  |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Require PUT for tracked resources                         | Implemented using resolved ARM resources; full-scope warnings expose unresolved operation-association behavior.                                             |
| Require PATCH for tracked resources                       | Implemented per resolved instance path and API version; proxy classification and custom/legacy PATCH resolution need investigation.                         |
| Exempt private endpoint connection proxy paths from PATCH | Implemented and covered by the focused rule test; this population run does not independently prove the exception.                                           |
| PATCH body/tags validation                                | Not added here; existing `arm-resource-patch` owns body checks. The two Swagger divergences require investigation rather than assuming equivalent behavior. |

## Run settings and evidence

- TypeSpec: Node `v26.5.0`, target-only no-emit compilation, candidate packages mapped without editing the shared specs checkout, rule explicitly enabled, source suppressions retained.
- Swagger: AutoRest `3.8.0`, validator `2.2.4`, rulesets `2.2.6`, validator core `1.0.7`; README suppressions not applied.
- Swagger output is reused from specs [`1775cd6`](https://github.com/Azure/azure-rest-api-specs/commit/1775cd6359369f2e5092d08ada94b4b4c1b8acba), not a new execution. Both target-rule activation markers and completion were checked, and every recorded input hash matched.
- Selection: latest stable Swagger version per listed service, or latest preview if no stable exists; all root documents in that version folder. Service Fabric contributes two documents.
- TypeSpec checks include service versions, while selected Swagger documents cover one version per service. Some documents are not marked TypeSpec-generated. Version-matched and suppression-inclusive parity are not claimed.
- [Published run evidence](validation.json) contains the selected projects, receipt/log hashes, diagnostics, and run metadata without machine-local paths. [Case evidence](cases.md) links pinned public source declarations.

The candidate must be corrected and the affected evidence refreshed before concluding migration readiness.
