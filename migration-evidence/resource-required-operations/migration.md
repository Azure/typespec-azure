# Migration report: `resource-required-operations`

## Status

The approved full-scope validation is complete on the revised candidate. The rule uses the same `location`-property selection as Swagger. The PR remains a draft: 11 TypeSpec-only and 8 Swagger-only service/model/verb combinations remain for investigation, so this report does not claim parity or enablement readiness.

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
| TypeSpec |               5 |                32 |    37 |

Candidate: [`be1f156`](https://github.com/Azure/typespec-azure/commit/be1f156b22993585a20e5dfd53a0c2648246a19c). Specs: [`1f7b3bc`](https://github.com/Azure/azure-rest-api-specs/commit/1f7b3bc4a5cf19f3752ed70796b1d5d2f334bdea). [Pinned suitable-services population](https://github.com/markcowl/azure-rest-api-specs/blob/30a602e9e17f834fb9de6c3f500dbc1a5f2447cb/documentation/typespec-arm-resource-data/Report_20261106/provisioning-validation-services.md#services-suitable-for-validation).

## Final gap analysis

Matching by service, model, and verb yields 26 combinations reported by both linters, 11 TypeSpec-only combinations, and 8 Swagger-only combinations. Of the 26 shared combinations, 23 include the selected Swagger version in the TypeSpec warning; the other three are TypeSpec findings for different API versions. Five TypeSpec-only combinations include the selected Swagger version, while six occur only in nonselected TypeSpec versions. Case details and unresolved differences are in [cases.md](cases.md).

## Why diagnostic counts differ

These are raw diagnostics, not distinct defects. Swagger emits per-document findings; TypeSpec aggregates missing operations across API versions into one diagnostic. The identity comparison is therefore reported separately from the raw totals. Shared and unmatched cases are listed in [cases.md](cases.md); underlying differences are not treated as confirmed spec violations until their operation paths and semantics are verified.

## Function-level coverage

| Swagger behavior                                          | TypeSpec outcome and limit                                                                                                                                   |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Select tracked-resource schemas                           | Uses presence of a `location` property, including inherited properties, matching Swagger's selection predicate.                                              |
| Require PUT and PATCH                                     | Checks resolved ARM lifecycle operations per API version and resource path. Remaining operation/path differences are documented in the case report.          |
| Exempt private endpoint connection proxy paths from PATCH | Preserved and covered by a focused test.                                                                                                                     |
| Require tags to be updatable by PATCH                     | Not implemented by this rule; existing `arm-resource-patch` owns PATCH body validation. Swagger findings for existing PATCH operations need separate review. |

## Run settings and evidence

- TypeSpec: Node `v24.20.0`, target-only no-emit compilation, candidate packages mapped without editing the shared specs checkout, rule explicitly enabled, source suppressions retained; 56/56 projects assessed with no compiler errors.
- Swagger: AutoRest `3.8.0`, validator `2.2.4`, rulesets `2.2.6`, validator core `1.0.7`; README suppressions not applied.
- Swagger output is reused from specs [`1775cd6`](https://github.com/Azure/azure-rest-api-specs/commit/1775cd6359369f2e5092d08ada94b4b4c1b8acba), not a new execution. Both target-rule activation markers and completion were checked, and every recorded input hash matched.
- Selection: latest stable Swagger version per listed service, or latest preview if no stable exists; all root documents in that version folder. Service Fabric contributes two documents.
- TypeSpec checks include service versions, while selected Swagger documents cover one version per service. Some documents are not marked TypeSpec-generated. Version-matched and suppression-inclusive parity are not claimed.
- Per-project receipts and detailed run metadata are retained in the local validation workspace, not committed to the PR. [Case evidence](cases.md) links pinned public source declarations.

The PR remains draft while the unmatched cases are reviewed.
