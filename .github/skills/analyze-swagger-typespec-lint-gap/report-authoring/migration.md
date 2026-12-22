# Migration report: `{{TYPESPEC_RULE}}`

## Scope

_If any terminology in this report is unfamiliar, refer to the [shared glossary]({{PUBLISHED_GUIDANCE_URL}}#terminology) for definitions._

- **Swagger rules:** {{LINK_EVERY_ORIGINAL_RULE_NAME_AND_CODE_TO_PINNED_SOURCE}}.
- **TypeSpec rule:** [{{TYPESPEC_RULE}}]({{PINNED_TYPESPEC_SOURCE_URL}}).
- **Implementation PR:** {{VERIFIED_IMPLEMENTATION_PR_LINK_OR_EMPTY}}
- **Enablement PR:** {{VERIFIED_SPECS_ENABLEMENT_PR_LINK_OR_EMPTY}}

## Coverage

| Swagger valid grouped findings | TypeSpec valid grouped findings |           Percentage |           TypeSpec impacted projects |                     TypeSpec spec files |
| -----------------------------: | ------------------------------: | -------------------: | -----------------------------------: | --------------------------------------: |
|  {{SWAGGER_VALID_TOTAL_OR_NA}} |  {{TYPESPEC_VALID_TOTAL_OR_NA}} | {{PERCENTAGE_OR_NA}} | {{IMPACTED_TYPESPEC_PROJECTS_OR_NA}} | {{ASSESSED_TYPESPEC_INPUT_FILES_OR_NA}} |

## Why diagnostic counts differ

Supporting observations use {{GROUPING_KEY}}, before validity filtering; they are
not the valid Coverage totals. Partial subtotals and functional cause categories
can overlap; do not sum the first five rows.

| Comparison                       |                                        Swagger |                                                 TypeSpec | Explanation                                                                                      |
| -------------------------------- | ---------------------------------------------: | -------------------------------------------------------: | ------------------------------------------------------------------------------------------------ |
| Equivalent cases                 |      {{SWAGGER_EQUIVALENT_VALID_GROUPS_OR_NA}} |               {{TYPESPEC_EQUIVALENT_VALID_GROUPS_OR_NA}} | {{VERIFIED_VALID_MATCHING_BASIS_OR_PRECISE_MISSING_EVIDENCE_AND_SHARED_KEY_LIMIT}}.              |
| Swagger False positives          | {{SWAGGER_FP_TOTAL_OR_LABELED_SUBTOTAL_OR_NA}} |                                                        - | {{LINKED_FALSE_POSITIVES_AND_UNADJUDICATED_SCOPE}}.                                              |
| TypeSpec False Positives         |                                              - |          {{TYPESPEC_FP_TOTAL_OR_LABELED_SUBTOTAL_OR_NA}} | {{LINKED_FALSE_POSITIVES_AND_UNADJUDICATED_SCOPE}}.                                              |
| Functional issues                |            {{SWAGGER_FUNCTIONAL_GROUPS_OR_NA}} |                     {{TYPESPEC_FUNCTIONAL_GROUPS_OR_NA}} | {{LINKED_RULE_PLATFORM_AUTHORING_CAUSES_TRACKING_AND_NONADDITIVE_OVERLAPS_NOT_VALIDITY_TOTALS}}. |
| TypeSpec Improvements            |                                              - | {{TYPESPEC_IMPROVEMENT_TOTAL_OR_LABELED_SUBTOTAL_OR_NA}} | {{LINKED_ADDITIONAL_VALID_COVERAGE_SCOPE_AND_LIMITS}}.                                           |
| Grouped cases (all observations) |                   {{ALL_SWAGGER_GROUPS_OR_NA}} |                            {{ALL_TYPESPEC_GROUPS_OR_NA}} | {{GROUPING_EXPLANATION_AND_SHARED_PLUS_ONE_SIDED_RECONCILIATION_FOR_EACH_LINTER}}.               |
| Raw diagnostics                  |              {{RAW_SWAGGER_DIAGNOSTICS_OR_NA}} |                       {{RAW_TYPESPEC_DIAGNOSTICS_OR_NA}} | {{PER_LINTER_MULTIPLICITY_SUPPRESSION_ATTRIBUTION_AND_DEDUPLICATION_POLICY}}.                    |

Matching grouped totals do not imply individual diagnostics pair, and shared keys
do not establish operation-level, path-level, or API-version-level parity.

## One-sided cases

Grouping by {{GROUPING_KEY}} produces **{{SWAGGER_ONLY_GROUPS_OR_NA}} Swagger-only**
and **{{TYPESPEC_ONLY_GROUPS_OR_NA}} TypeSpec-only** observed cases alongside
**{{SHARED_KEYS_OR_NA}}** shared keys. These dispositions are not validity totals.

| Disposition                                                                    |                                                 Swagger-only |                                                 TypeSpec-only |
| ------------------------------------------------------------------------------ | -----------------------------------------------------------: | ------------------------------------------------------------: |
| **Swagger false positive**                                                     |             {{SWAGGER_FP_COUNT_AND_CASE_LINK_OR_ZERO_OR_NA}} |                         {{TYPESPEC_SIDE_COUNT_OR_ZERO_OR_NA}} |
| &nbsp;&nbsp;{{PLAIN_ENGLISH_MECHANISM_REPEAT_FOR_NONZERO_SUBCATEGORIES}}       |             {{SWAGGER_SUBTOTAL_AND_CASE_LINK_OR_ZERO_OR_NA}} |             {{TYPESPEC_SUBTOTAL_AND_CASE_LINK_OR_ZERO_OR_NA}} |
| **TypeSpec rule / resolver issue**                                             |          {{SWAGGER_RULE_ISSUES_AND_CASE_LINK_OR_ZERO_OR_NA}} |          {{TYPESPEC_RULE_ISSUES_AND_CASE_LINK_OR_ZERO_OR_NA}} |
| **TypeSpec platform / policy gap**                                             |             {{SWAGGER_PLATFORM_AND_CASE_LINK_OR_ZERO_OR_NA}} |             {{TYPESPEC_PLATFORM_AND_CASE_LINK_OR_ZERO_OR_NA}} |
| **TypeSpec spec authoring**                                                    |            {{SWAGGER_AUTHORING_AND_CASE_LINK_OR_ZERO_OR_NA}} |            {{TYPESPEC_AUTHORING_AND_CASE_LINK_OR_ZERO_OR_NA}} |
| &nbsp;&nbsp;{{MECHANISM_EXAMPLES_AND_NEXT_ACTION_WITH_VERIFIED_TRACKING_LINK}} |             {{SWAGGER_SUBTOTAL_AND_CASE_LINK_OR_ZERO_OR_NA}} |             {{TYPESPEC_SUBTOTAL_AND_CASE_LINK_OR_ZERO_OR_NA}} |
| **Valid finding or intentional difference**                                    | {{SWAGGER_VALID_OR_INTENTIONAL_AND_CASE_LINK_OR_ZERO_OR_NA}} | {{TYPESPEC_VALID_OR_INTENTIONAL_AND_CASE_LINK_OR_ZERO_OR_NA}} |
| **Needs investigation**                                                        |         {{SWAGGER_UNCLASSIFIED_AND_CASE_LINK_OR_ZERO_OR_NA}} |         {{TYPESPEC_UNCLASSIFIED_AND_CASE_LINK_OR_ZERO_OR_NA}} |
| **Total (unique observed cases)**                                              |                            **{{SWAGGER_ONLY_GROUPS_OR_NA}}** |                            **{{TYPESPEC_ONLY_GROUPS_OR_NA}}** |

_Comparison limit (overlapping, not additional cases):_
{{VERSION_SCOPE_LIMIT_COUNTS_OVERLAPS_TRACKING_AND_SUPPORTED_QUALIFICATION}}.

## Function-level coverage

| Swagger behavior                                               | TypeSpec outcome and limit                                                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| {{ORIGINAL_RULE_LINK_AND_BEHAVIOR_REPEAT_PER_MEMBER_OR_CHECK}} | **{{EVIDENCED_COVERAGE_STATUS}}** - {{SOURCE_TEST_CASE_LINKS_CONTROLS_REMAINING_LIMIT_AND_PROPOSED_ACTION}}. |

## Notes

- **Count basis:** {{GROUP_KEY_REQUIREMENT_SCOPE_VALIDITY_EXCLUSIONS_KNOWN_VALID_SUBTOTALS_AND_REASON_ANY_TOTAL_IS_NA}}.
- **TypeSpec impact and files:** {{IMPACTED_PROJECT_COUNT_MAPPING_AND_ASSESSED_DENOMINATOR}}; {{UNIQUE_ASSESSED_INPUT_FILE_COUNT_BASIS_AND_OPTIONAL_DISTINCT_DIAGNOSTIC_SOURCE_FILE_SUBSET_WITH_EVIDENCE}}.
- **Percentage:** {{NAMED_APPROVED_OR_PROPOSED_METRIC_FRACTION_SCOPE_VALIDITY_MATCHING_PROVENANCE_OR_PRECISE_REASON_NA}}.
- **Difference:** Swagger minus TypeSpec, using Coverage's same complete valid grouped totals; {{SIGNED_EQUATION_OR_REASON_NA_NOT_A_DIFFERENCE_OF_PARTIAL_SUBTOTALS}}.
- **Raw difference:** {{RAW_SWAGGER_MINUS_RAW_TYPESPEC_EQUATION_AND_LINKED_COMPLETE_RECONCILIATION_OR_PRECISE_REASON_NA}}; not a valid-grouped difference.
- **Population scope:** {{PINNED_INVENTORY_SELECTION_FAILED_PROJECTS_AND_UNASSESSED_BOUNDARIES}}.
- **Revisions and run policy:** {{CANDIDATE_SPECS_CLOSURE_LINKS_VERSION_SUPPRESSION_AND_RELEASE_ENABLEMENT_LIMITS_AND_REPORT_ONLY_REUSE_IF_APPLICABLE}}.
- **Validation:** {{ASSESSED_REQUIRED_CHECK_STATUS_FAILED_OR_UNRUN_GATES_AND_LINKED_RECEIPTS_OR_MISSING_EVIDENCE}}.
- **Evidence:** {{DETAILED_CASES_OR_EVIDENCE_DETAILS_LINK_PINNED_SOURCE_REPORT_MEMBER_MATRIX_CONTROLS_AND_RECORDED_EVIDENCE_LIMITS}}.
