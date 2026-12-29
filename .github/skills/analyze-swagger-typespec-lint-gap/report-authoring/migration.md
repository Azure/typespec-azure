# Migration report: `{{ASSESSMENT_NAME}}`

## Scope

_If any terminology in this report is unfamiliar, refer to the [shared glossary]({{PUBLISHED_GUIDANCE_URL}}#terminology) for definitions._

- **Swagger rules:** {{LINK_EVERY_ORIGINAL_RULE_NAME_AND_CODE_TO_PINNED_SOURCE}}.
- **TypeSpec rules:** {{LINK_EVERY_ASSESSED_TYPESPEC_RULE_TO_PINNED_SOURCE}}.
- **Implementation PR:** {{VERIFIED_IMPLEMENTATION_PR_LINK_OR_EMPTY}}
  {{OPTIONAL_VERIFIED_ENABLEMENT_PR_BULLET_OR_OMIT}}

## Coverage

|               Swagger valid grouped findings |               TypeSpec valid grouped findings |                         Percentage |               TypeSpec impacted projects |               TypeSpec impacted spec files |
| -------------------------------------------: | --------------------------------------------: | ---------------------------------: | ---------------------------------------: | -----------------------------------------: |
| {{SWAGGER_VALID_TOTAL_OR_PARTIAL_OR_STATUS}} | {{TYPESPEC_VALID_TOTAL_OR_PARTIAL_OR_STATUS}} | {{PERCENTAGE_OR_BOUNDS_OR_STATUS}} | {{IMPACTED_TYPESPEC_PROJECTS_OR_STATUS}} | {{IMPACTED_TYPESPEC_SPEC_FILES_OR_STATUS}} |

## Why diagnostic counts differ

Supporting observations use {{GROUPING_KEY}}, before validity filtering; they are
not the valid Coverage totals. Equivalent cases use {{SHARED_OVERLAP_GROUPING_UNIT}},
counted once in each column. Partial subtotals and functional cause categories
can overlap; do not sum the first five rows. Use plain numbers in count cells;
put units, partial/pending qualifications and policy limits in Explanation.
Wholly unknown measurements need an explicit status, not a fabricated zero.

| Comparison                       |                                     Swagger |                                    TypeSpec | Explanation                                                                                                                   |
| -------------------------------- | ------------------------------------------: | ------------------------------------------: | ----------------------------------------------------------------------------------------------------------------------------- |
| Equivalent cases                 | {{SHARED_EQUIVALENT_GROUP_COUNT_OR_STATUS}} | {{SHARED_EQUIVALENT_GROUP_COUNT_OR_STATUS}} | {{SHARED_UNIT_VALID_MATCHING_BASIS_ENGINE_MULTIPLICITY_OR_PRECISE_MISSING_EVIDENCE}}.                                         |
| Swagger False positives          |              {{SWAGGER_FP_COUNT_OR_STATUS}} |                                           - | {{LINKED_FALSE_POSITIVES_PARTIAL_SUBTOTAL_IF_NEEDED_AND_UNADJUDICATED_SCOPE}}.                                                |
| TypeSpec False Positives         |                                           - |             {{TYPESPEC_FP_COUNT_OR_STATUS}} | {{LINKED_FALSE_POSITIVES_PARTIAL_SUBTOTAL_IF_NEEDED_AND_UNADJUDICATED_SCOPE}}.                                                |
| Functional issues                |     {{SWAGGER_FUNCTIONAL_GROUPS_OR_STATUS}} |    {{TYPESPEC_FUNCTIONAL_GROUPS_OR_STATUS}} | {{CONFIRMED_REQUIRED_BEHAVIOR_GAPS_AFFECTED_CASES_NOT_BUG_TOTALS_OWNER_DIRECTION_AND_LINKED_CAUSES_PENDING_POLICY_SEPARATE}}. |
| TypeSpec Improvements            |                                           - |    {{TYPESPEC_IMPROVEMENT_COUNT_OR_STATUS}} | {{LINKED_ADDITIONAL_VALID_COVERAGE_PARTIAL_SUBTOTAL_IF_NEEDED_SCOPE_AND_LIMITS}}.                                             |
| Grouped cases (all observations) |            {{ALL_SWAGGER_GROUPS_OR_STATUS}} |           {{ALL_TYPESPEC_GROUPS_OR_STATUS}} | {{GROUPING_EXPLANATION_AND_SHARED_PLUS_ONE_SIDED_RECONCILIATION_FOR_EACH_LINTER}}.                                            |
| Raw diagnostics                  |       {{RAW_SWAGGER_DIAGNOSTICS_OR_STATUS}} |      {{RAW_TYPESPEC_DIAGNOSTICS_OR_STATUS}} | {{PER_LINTER_MULTIPLICITY_SUPPRESSION_ATTRIBUTION_AND_DEDUPLICATION_POLICY}}.                                                 |

Matching grouped totals do not imply individual diagnostics pair, and shared keys
do not establish operation-level, path-level, or API-version-level parity.

## One-sided cases

Grouping by {{GROUPING_KEY}} produces **{{SWAGGER_ONLY_GROUPS_OR_STATUS}} Swagger-only**
and **{{TYPESPEC_ONLY_GROUPS_OR_STATUS}} TypeSpec-only** observed cases alongside
**{{SHARED_KEYS_OR_STATUS}}** shared keys. These dispositions are not validity totals.
Bold parent rows are category totals; indented rows explain those totals and
must not be added again. The linter columns identify where findings were observed,
while the category identifies the responsible engine or unresolved decision.

| Disposition                                                                    |                                             Swagger-only |                                             TypeSpec-only |
| ------------------------------------------------------------------------------ | -------------------------------------------------------: | --------------------------------------------------------: |
| **Swagger False positives**                                                    |     {{SWAGGER_FP_COUNT_AND_CASE_LINK_OR_ZERO_OR_STATUS}} |                 {{TYPESPEC_SIDE_COUNT_OR_ZERO_OR_STATUS}} |
| &nbsp;&nbsp;{{PLAIN_ENGLISH_MECHANISM_REPEAT_FOR_NONZERO_SUBCATEGORIES}}       |     {{SWAGGER_SUBTOTAL_AND_CASE_LINK_OR_ZERO_OR_STATUS}} |     {{TYPESPEC_SUBTOTAL_AND_CASE_LINK_OR_ZERO_OR_STATUS}} |
| **TypeSpec False Positives**                                                   |                 {{SWAGGER_SIDE_COUNT_OR_ZERO_OR_STATUS}} |                   {{TYPESPEC_FP_COUNT_OR_ZERO_OR_STATUS}} |
| **Functional issues - Swagger**                                                |           {{SWAGGER_FUNCTIONAL_CASES_OR_ZERO_OR_STATUS}} |               {{TYPESPEC_COUNTERPARTS_OR_ZERO_OR_STATUS}} |
| **Functional issues - TypeSpec**                                               |               {{SWAGGER_COUNTERPARTS_OR_ZERO_OR_STATUS}} |           {{TYPESPEC_FUNCTIONAL_CASES_OR_ZERO_OR_STATUS}} |
| &nbsp;&nbsp;{{MECHANISM_EXAMPLES_AND_NEXT_ACTION_WITH_VERIFIED_TRACKING_LINK}} |     {{SWAGGER_SUBTOTAL_AND_CASE_LINK_OR_ZERO_OR_STATUS}} |     {{TYPESPEC_SUBTOTAL_AND_CASE_LINK_OR_ZERO_OR_STATUS}} |
| **TypeSpec Improvements**                                                      |                 {{SWAGGER_SIDE_COUNT_OR_ZERO_OR_STATUS}} |          {{TYPESPEC_IMPROVEMENT_CASES_OR_ZERO_OR_STATUS}} |
| **Needs investigation**                                                        | {{SWAGGER_UNCLASSIFIED_AND_CASE_LINK_OR_ZERO_OR_STATUS}} | {{TYPESPEC_UNCLASSIFIED_AND_CASE_LINK_OR_ZERO_OR_STATUS}} |
| **Outside comparison scope**                                                   |        {{SWAGGER_OUTSIDE_SCOPE_CASES_OR_ZERO_OR_STATUS}} |        {{TYPESPEC_OUTSIDE_SCOPE_CASES_OR_ZERO_OR_STATUS}} |
| **Total (unique observed cases)**                                              |                    **{{SWAGGER_ONLY_GROUPS_OR_STATUS}}** |                    **{{TYPESPEC_ONLY_GROUPS_OR_STATUS}}** |

_Comparison limit (overlapping, not additional cases):_
{{VERSION_SCOPE_LIMIT_COUNTS_OVERLAPS_TRACKING_AND_SUPPORTED_QUALIFICATION}}.

## Function-level coverage

| Swagger behavior                                               | TypeSpec outcome and limit                                                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| {{ORIGINAL_RULE_LINK_AND_BEHAVIOR_REPEAT_PER_MEMBER_OR_CHECK}} | **{{EVIDENCED_COVERAGE_STATUS}}** - {{SOURCE_TEST_CASE_LINKS_CONTROLS_REMAINING_LIMIT_AND_PROPOSED_ACTION}}. |

## Notes

- **Count basis:** {{GROUP_KEY_REQUIREMENT_SCOPE_INDEPENDENT_VALIDITY_CONFIRMED_PENDING_GROUPS_BOUNDS_AND_PRECISE_REMAINING_EVIDENCE_OR_DECISION}}.
- **TypeSpec impact and files:** {{IMPACTED_PROJECT_COUNT_MAPPING_AND_ASSESSED_DENOMINATOR}}; {{UNIQUE_CANONICAL_DIAGNOSTIC_BEARING_SPEC_FILES_SAME_OBSERVED_SCOPE_SHARED_IMPORT_DEDUP_AND_LINKED_EVIDENCE}}.
- **Percentage:** {{NAMED_METRIC_FRACTION_OR_JUSTIFIED_BOUNDS_SCOPE_VALIDITY_MATCHING_PROVENANCE_OR_EXPLICIT_STATUS_AND_REASON}}.
- **Difference:** Swagger minus TypeSpec, using Coverage's same valid grouped population; {{SIGNED_EQUATION_OR_INTERVAL_WITH_COMPLETE_AND_PARTIAL_POPULATIONS_KEPT_DISTINCT}}.
- **Raw difference:** {{RAW_SWAGGER_MINUS_RAW_TYPESPEC_EQUATION_AND_LINKED_COMPLETE_RECONCILIATION_OR_PRECISE_REASON_NA}}; not a valid-grouped difference.
- **Population scope:** {{PINNED_INVENTORY_SELECTION_FAILED_PROJECTS_AND_UNASSESSED_BOUNDARIES}}.
- **Revisions and run policy:** {{CANDIDATE_SPECS_CLOSURE_LINKS_VERSION_SUPPRESSION_AND_RELEASE_ENABLEMENT_LIMITS_AND_REPORT_ONLY_REUSE_IF_APPLICABLE}}.
- **Validation:** {{ASSESSED_REQUIRED_CHECK_STATUS_FAILED_OR_UNRUN_GATES_AND_LINKED_RECEIPTS_OR_MISSING_EVIDENCE}}.
- **Evidence:** {{DETAILED_CASES_OR_EVIDENCE_DETAILS_LINK_PINNED_SOURCE_REPORT_MEMBER_MATRIX_CONTROLS_AND_RECORDED_EVIDENCE_LIMITS}}.
