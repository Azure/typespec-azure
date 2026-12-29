# Author evidence-backed migration reports

Read this guide, the [report template](migration.md), and the pinned
[`resource-missing-list` example](https://github.com/msyyc/lint-migration-skills/blob/78469e90caf617a1684db981fa762f9c589cb758/migration-evidence/tasks/resource-missing-list-6356/migration.md)
before writing or refreshing a report. These resources adapt the template and
guidance reviewed in
[msyyc/lint-migration-skills#1](https://github.com/msyyc/lint-migration-skills/pull/1).
The local template is the presentation contract; the example shows the expected
depth of analysis, not reusable counts, classifications, grouping keys or approval.
The example's percentage method remains a proposal, not a universal formula.

Use the [shared assessment and publication gate](../SKILL.md#assessment-and-publication-gate).
For diagnostic-count or ownership questions, also read the
[reusable gap cases](diagnostic-gap-cases.md) before requesting new execution.
This guide changes presentation, not investigation, validation, acceptance,
replay, publication ownership or confidentiality requirements. An editorial
request does not authorize corpus runs, implementation changes, issue creation
or enablement. A report-only refresh does include bounded semantic analysis,
inventory recovery and deterministic recounting of saved evidence; it is not
formatting-only unless the user explicitly limits it to formatting.

## Authoring sequence

Before authoring, check the latest report and all member notes against this
contract and their declared evidence scope. Leave an already compliant report
unchanged when no requested source, evidence or analytical change is needed.
Record its pinned revision, checks and skip reason in the task ledger. Six
headings alone do not establish compliance or current-source validity.
For a collection refresh, put this check-and-skip gate in the plan and follow
[bulk report refresh](../bulk-refresh.md) before requesting new corpus work.
The whole-report rewrite requirements below apply to reports that need changes,
not to verified unchanged entries.

1. Pin the source report and its detailed evidence before a refresh. Establish
   the applicable requirement, all Swagger members, every assessed TypeSpec rule, selection
   and version policy, suppression capture, assessed revisions and grouping key.
2. Audit validity independently for each linter and captured occurrence:
   **valid**, **false positive** or **unresolved**, with comparison scope recorded
   separately. A shared key, cause category, authoring issue, platform limit or
   intentional difference is not a validity decision. Scope inclusion alone is
   not proof of validity, but an actual semantic dictionary/predicate witness can
   establish validity without first matching every finding from the other linter.
3. Count distinct valid groups. A key counts once if at least one actual
   violation is confirmed. A group with a confirmed valid finding stays confirmed
   when another occurrence at that key is unresolved. Count pending-only groups
   separately; do not add them twice or merge different semantic owners' raw
   occurrences. Exclude keys supported only by false positives from valid totals.
   Do not call grouped keys individual defects.
4. Establish correspondence separately, using both source witnesses and the
   actual operation, path/target and version. Shared model keys can hide different
   violations; different model keys can identify the same violation. Missing
   cross-linter matching limits equivalent-case and recall claims, not independently
   established per-linter valid totals.
5. Reconcile grouped validity before calculating complete totals, differences
   or percentages. Audit raw multiplicities separately; never subtract raw
   false-positive occurrences from grouped totals.
6. Fill Coverage last. Investigate recoverable saved inputs before declaring a
   number unknown: inspect retained manifests, archived diagnostics, source/schema
   witnesses and inventories. Show complete counts, confirmed/pending counts or
   justified bounds directly in the table. Use **Not assessed**, **Unavailable**
   or **Not applicable** only for the precise remaining measurement, with its
   reason and next required evidence in Notes. Never hide a known subtotal because
   the complete total or cross-linter matching is unfinished.

For each remaining unknown, record the question, saved evidence checked, observed
result and exact missing artifact or policy decision. If fresh execution is
needed, name the smallest question-driven capture and its cost before seeking
the required authorization. Do not silently run a new corpus or change the
candidate merely to fill a cell.

Retain substantive explanations, source examples, primary causes and
subcategories, tracking links and overlapping comparison/version limits from
the pinned source report. A whole-report refresh replaces stale conclusions
and duplication; it does not erase useful analysis. `evidence-details.md` or
`cases.md` supports the report, not a reason to make every explanation a link.

## One-to-many assessment scope

When one Swagger rule's checks are split across several TypeSpec rules, use the
[one-to-many procedure](../../do-linter-development-task-one-by-one/native-first.md#one-to-many-gap-assessments).
Keep one original-rule assessment, not separate singleton totals added together.
Name every assessed TypeSpec rule in Scope and link the supporting check-to-owner
matrix with each rule's actual predicates, traversal, controls and observed
configured/suppressed contribution. A smaller selected-rule slice remains
separately labeled; expanding the mapping does not relabel old counts.

The combined count basis must preserve actual diagnostics and per-rule groups,
exclude only unrelated checks, and justify any overlap normalization. Two
TypeSpec warnings can correspond to one original check: count the proven shared
overlap once in each Equivalent cases column without deleting either raw warning.
Impacted projects and spec-file inventories use their declared union, not the
sum of overlapping per-rule counts. Unowned branches, skipped custom routes,
authored suppressions and unresolved contract differences remain distinct.
The presence of plausible owners is not evidence that the whole rule is covered.
Do not treat explicit allowed sets as approved replacement requirements.

## Required presentation

Use these six unnumbered H2 headings, in order: **Scope**, **Coverage**,
**Why diagnostic counts differ**, **One-sided cases**, **Function-level coverage**,
**Notes**. Start from the local template. Replace every template token, adjust
relative links and fragments, and use the same structure for member reports.
Do not restore the retired four-numbered-section/raw-diagnostic scorecard.

### Scope

Start with the template's italic glossary sentence and link to
[Terminology](#terminology). Use an accessible pinned public URL if this guide
is not published beside the evidence; do not link to an author's local checkout.

Name and hyperlink every original Swagger rule/code and every assessed TypeSpec
rule. Use a TypeSpec rules list for a one-to-many assessment, not only the rule
changed by its implementation PR. Keep the responsibility/control matrix in
linked supporting evidence; do not add report sections or Coverage rows.
Do not add a separate `original requirement` link in Scope; retain
requirement citations where the behavior is analyzed.
**Implementation PR** contains only an actual implementation PR link or stays
empty when none is verified. Include the entire **Enablement PR** bullet only
when a specs enablement PR is verified; otherwise omit it, rather than leaving
an empty field. A tracking issue is not an implementation PR.
Material release, availability, merge or enablement qualifications go in Notes.

### Coverage

Use exactly one five-column table and one data row:

|      Swagger valid grouped findings |     TypeSpec valid grouped findings |                      Percentage |        TypeSpec impacted projects |      TypeSpec impacted spec files |
| ----------------------------------: | ----------------------------------: | ------------------------------: | --------------------------------: | --------------------------------: |
| Complete count or confirmed/pending | Complete count or confirmed/pending | Named value or justified bounds | Measured count or explicit status | Measured count or explicit status |

Use complete evidence-backed valid grouped totals where established. Otherwise
label the partial measurement, for example `1,000 confirmed; 12 pending`, or
give an evidence-backed ordered range such as `1,000-1,012`. These are examples
of notation, not reusable counts. Do not substitute raw diagnostics, all
observed keys or project overlap. A partly assessed population does not yield
a complete total by subtracting only known false positives.

The supported metric forms are an exact count, `X confirmed; Y pending`, an
ordered `L-U` range, or an explicit status. Percentage cells also accept a named
metric such as `80%-90% (valid-key coverage)` when both bounds are justified.
Keep remaining counts and limitations visible without declaring the partial
measurement complete. Legacy `N/A` remains readable but is not the default for
new or refreshed reports.

Count impacted TypeSpec projects with observed diagnostics, including false
positives, not all assessed projects or services. Explain the project/entrypoint
mapping, assessed denominator, and whether this counts source-owning projects
or all compiling projects that emit diagnostics through imports.

Count distinct canonical authored spec-file paths bearing the same scoped
observed diagnostics used for impacted projects. Include configured and captured
suppressed findings, false positives, and pending validity where the project
impact measurement includes them. Do not count all source snapshots/compiler
inputs, or silently restrict files to valid or matched groups.

Resolve project-relative locations against the actual project root and normalize
`..` before deduplication. A shared physical import counts once even when several
compiling projects report it. Preserve those projects separately; project/file
pairs are not unique physical files. State library/generated-file exclusions and
retain per-file diagnostic witnesses and source hashes where available. Recover
missing source locations from saved diagnostics/metadata before declaring a
count unavailable; missing locations are not zero.

Use the exact member/check/message scope for member reports and a deduplicated
union for groups. Keep total assessed input counts only in provenance. Changing
this metric does not require a new compilation or Swagger generation when the
selected saved observations already supply its source identities.

### Why diagnostic counts differ

Use the template's four columns and exactly these seven rows, in this order:

1. Equivalent cases.
2. Swagger False positives.
3. TypeSpec False Positives.
4. Functional issues.
5. TypeSpec Improvements.
6. Grouped cases (all observations).
7. Raw diagnostics.

The first six rows use declared grouped-case units; only the last uses emitted
occurrences. **Equivalent cases is one common overlap count, repeated in both
linter columns.** Define and prove the shared grouping unit before counting.
Do not put the two engines' different endpoint-key totals in that row. Explain
their source/emission multiplicity separately and preserve both endpoint sets
and raw occurrences in supporting evidence. Never copy a number, choose the
minimum or collapse distinct checks merely to make the row symmetric.

Equivalent cases require equivalent **valid** checks, not just shared names.
For an already proven correspondence graph, a reviewed same-check relation
group can be the shared unit. Preserve its exact members and existing edges;
grouping does not create missing cross-pairs or prove all members are one
actionable defect. An unresolved many-to-many relation remains unresolved.
If no common unit is supported, show the same explicit status on both sides
and retain independently established per-engine valid totals in Coverage.

Put **plain numbers only** in measured count cells: `3`, not
`3 dependency-only keys`; `0`, not `0 confirmed; 4 pending`.
Put all units, known-subtotal qualifications, pending counts and policy
decisions in **Explanation**. A partial numeric subtotal must be identified
there; a bare `0` must not hide an unknown total. For a wholly unknown
measurement use an explicit status, never an invented zero. Coverage's
separate confirmed/pending and range formats remain supported.
**Functional issues** means confirmed mismatches in required lint behavior after
scope, version and exceptions are aligned, such as a missing predicate or wrong
traversal. Its columns count **affected grouped findings observed by each
linter**, not code bugs attributed to that linter. State the gap's owner/direction
and distinguish the number of affected cases from the number of underlying
predicate defects in Explanation. A `9 / 0` missing-check row can mean nine
Swagger cases expose one missing TypeSpec predicate; it does not mean nine
Swagger bugs and no TypeSpec defect.
Do not count pending exception/ownership decisions as confirmed functional
issues. Keep them in One-sided cases/Notes with their precise decision owner.
False positives and additional source enforcement have their own rows; do not
put every unmatched finding into Functional issues.
The first five rows can overlap and are not an additive partition.

Use `-` in the other linter's cell for linter-specific rows. Use `0` only for
measured applicable zeroes. Keep substantive explanations and exact evidence
links in the table. Reconcile shared plus one-sided observed keys for each
linter. Explain raw multiplicity, attribution and deduplication separately.
Retain the template's matching caveat below the table.

Keep complete or explicitly partial valid totals, the signed grouped difference, raw difference and
validity/matching qualifications in Notes. Link the complete signed raw-count
reconciliation, including opposing project differences, overlapping owning
diagnostics and any unresolved residual. Equal totals do not prove parity.

### One-sided cases

Retain a detailed disposition table with primary causes, indented plain-English
mechanisms/subcategories, case counts linked to exact evidence sections and
tracking links beside the mechanisms. Adapt causes to the actual rule, not the
example's resource-specific classifications. Preserve useful primary categories
with plain `0`; remove zero-only mechanism rows.

Use the template's aligned bold parent categories, in order:
**Swagger False positives**, **TypeSpec False Positives**,
**Functional issues - Swagger**, **Functional issues - TypeSpec**,
**TypeSpec Improvements**, **Needs investigation**, and **Outside comparison scope**.
Place specific mechanisms as `&nbsp;&nbsp;` child rows under their parent,
not as unrelated top-level categories. Sum parent totals only; child rows are
breakdowns, not additional cases. Keep measured zero parent categories visible.

The columns identify which linter emitted a finding; the category identifies
the cause/responsibility. A Swagger-only finding is not automatically a Swagger
bug: a missing TypeSpec predicate belongs under Functional issues - TypeSpec.
A Swagger false positive belongs under Swagger False positives. A confirmed
Swagger functional defect, when present, belongs under Functional issues - Swagger.
Do not silently assign unknown exception/ownership decisions to either engine;
keep them under Needs investigation until resolved. Scope exclusions are not
automatically false positives.

Use one primary cause per observed key so the one-sided totals reconcile.
Map each primary cause explicitly to its Why diagnostic counts differ row,
using the same cause name and a direct link or exact subtotal. If a cause is
pending or excluded rather than a confirmed comparison category, say so instead
of hiding it in a confirmed subtotal. A reader must be able to locate each
one-sided count without reverse-engineering a mixed aggregate.
Keep overlapping version/scope tags separate and non-additive. Historical
disposition counts remain observed keys, not confirmed valid totals. Explain
validity independently, including false positives from either linter and
legitimate added coverage. Preserve material examples and comparison caveats
in this section, not just in the appendix. A measured empty one-sided set is
`0`; missing case evidence needs an explicit status and the known subtotal,
not zero. Distinguish cases not yet paired from proven one-sided findings.

### Function-level coverage

Use **Swagger behavior** and **TypeSpec outcome and limit**. Cover every original
member's material predicates, branches, exceptions and delegated checks, with
source/test/case links and violating/compliant controls in supporting evidence.
State covered, partial, different, missing, compiler-prevented, approved
retirement or unassessed outcomes with their exact limits. Do not sum overlapping
members or use test-case percentages as production recall. Keep core gaps,
pending approval and the evidence-backed proposed action visible here or in the
relevant difference entry; no standalone actions/examples section is needed.

### Notes

Use compact labeled bullets for the template's count bases, known subtotals,
pending counts and bounds, project/file mappings, percentage provenance, grouped and raw
differences, population boundaries, assessed revisions/closure, version and
suppression limits, validation and evidence links. Include the quantified
assessed-coverage conclusion and remaining semantic limits across Coverage,
Function-level coverage and these notes; a raw-only scorecard is not assessment.

Preserve the original configured raw totals, captured suppressions (including
responsible owning checks), inclusion/exclusion ledger and mixed-rule/member
attribution in linked evidence. Do not omit an in-scope TypeSpec-only finding.
Never count code inspection or predicted findings as observed diagnostics.
Count each distinct captured diagnostic once across members; do not merge
different diagnostics merely because locations match. If suppression capture
covers only an inspected subset, label that subset; do not claim an exhaustive
suppression-inclusive corpus total.
Keep production and `stagingOnly` evidence scopes separate; do not sum
overlapping baselines/supplements. Unknown attribution remains unassessed.
If a mixed group's latest production baseline lacks a staging supplement, keep
the group counts production-scoped and explain the separate immutable supplement
in the staging member report. Do not silently combine different snapshots.

State failed/unrun required gates and missing receipts plainly; moving them to
supporting evidence does not waive them. Label historical CI by the assessed
revision. Report-only edits reuse frozen observations, not a relabeled current
head run. Keep package availability, enablement and approval separate from
development evidence. Link inventory/receipts instead of rebuilding a long
execution-completeness paragraph, repair chronology or repeated provenance.

## Percentage and difference

Use an approved collection policy if one exists. Otherwise, a **proposed Swagger
baseline recall** is `M / (M + S) x 100`: `M` is valid baseline violations
equivalently detected by TypeSpec; `S` is valid unmatched baseline violations
in the same comparable assessed scope. State the metric name, fraction, scope,
validity and matching evidence in Notes. Additional TypeSpec findings do not
inflate recall. A zero denominator is **Not applicable**, not `100%`.

A separately named valid-key overlap metric requires fully adjudicated keys;
it is not operation/path/version-level recall. Neither a diagnostic-total ratio
nor a coarse shared-key intersection establishes recall. Withhold an unsupported
percentage; retain known valid subtotals and the precise missing evidence.
When the denominator is established but some matching is pending, a conservative
coverage interval is allowed only with separately justified minimum and maximum
matches. Name it accurately: valid-key coverage is not operation-level recall.

An unfinished matching ledger is not proof that a numerical assessment is
impossible. Complete the bounded case investigation before retaining an unknown
percentage. When `N` valid original groups and `U` confirmed uncovered groups use
the same scope, `(N - U) / N` supplies an upper bound, not an exact result.
Known gaps remain in the denominator; fixing them is not a prerequisite to
measuring current coverage.

For a proposed same-check match, inspect the actual source semantic target,
selected operation or payload relationship, API version, original predicate and
retained Swagger node. Exact target recovery is supporting evidence, not the
validity decision itself. A complete global source/emitter bijection is not
required when the claimed individual violation has a demonstrated unambiguous
relationship. Preserve unrelated findings and raw multiplicity. See the
[numeric-coverage recovery cases](numeric-coverage-cases.md).

**Grouped difference** is valid Swagger groups minus valid
TypeSpec groups, using Coverage's same populations. For supported intervals
`Smin..Smax` and `Tmin..Tmax`, the count-difference interval is
`Smin - Tmax .. Smax - Tmin`; do not present a subtraction of lower bounds as an
exact complete-population difference. State when the engines' group keys differ:
their bookkeeping difference is not an independent-defect gap. **Raw difference**
is Swagger occurrences minus
TypeSpec occurrences under the declared inclusion/suppression policy. Label it
separately and do not confuse it with valid grouped findings.

## Review and publication

- Read the whole report, member reports and linked conclusions against the pinned
  source. Preserve analysis, examples, cause mechanisms, issues and overlapping
  limits, not merely headings. Replace stale conclusions throughout.
  Check `evidence-details.md`, case notes and their backlinks after rewriting the
  main report: old totals and opposite scope classifications must be corrected
  or explicitly marked superseded. Main/member presentation validation alone is
  not a recursive consistency check of those supporting conclusions.
- Check the five Coverage metrics and project/file bases, exact seven-row order,
  symmetric common overlap, plain comparison count cells, glossary sentence,
  link-only present PR fields, omission of empty Enablement PR, Notes placement, independent validity,
  partial subtotals and bounds, one-sided totals, many-to-one deduplication, percentage basis
  and both signed differences. Review meaning as well as schema.
  Trace every one-sided primary cause to a comparison row or explicit pending/
  excluded disposition; do not combine confirmed gaps with policy decisions.
- On every user feedback item, inspect the owning skill and its coupled guide,
  template, validator, tests and case references. Fix reusable guidance gaps with
  the report instead of saving the lesson only in session notes. Do not copy
  task-specific counts or approvals into general rules. State what changed, or
  why the existing skill already covers the feedback.
- Run the shared report validator on filled reports, including members and
  committed relative links. It checks structure, count-cell syntax, shared-overlap
  symmetry, tokens and links, not validity, semantic correspondence, full accounting
  or acceptance. A passing schema cannot
  establish recall. Validate Markdown and `git diff --check` as required.
- Use pinned public source links and clickable rule codes. Write external issues
  and PRs as `owner/repo#number`, using non-closing wording. Keep private evidence
  and identities inside their authorized disclosure boundary.

## Terminology

Define the actual unit and population in Notes. These definitions do not
retrospectively adjudicate evidence or approve a universal formula.

| Term                              | Meaning                                                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Population                        | Inputs under a pinned selection/version policy, with exclusions and unassessed boundaries.                                                              |
| TypeSpec impacted projects        | Distinct projects with observed diagnostics, including false positives, under a stated entrypoint/source-owner mapping; not all assessed projects.      |
| TypeSpec impacted spec files      | Distinct canonical authored spec files bearing the same scoped observed diagnostics used for impacted projects; shared physical imports count once.     |
| Raw diagnostic                    | One emitted occurrence before declared normalization; preserve suppression and secondary-root attribution policy.                                       |
| Group / case key                  | A declared grouping unit, such as service/model; one key can contain several diagnostics or violations.                                                 |
| Observed grouped cases            | Distinct emitted keys before validity filtering; not confirmed valid totals or a recall denominator.                                                    |
| Valid grouped finding             | A key with at least one evidence-backed violation of the applicable requirement; exclude keys supported only by false positives or unresolved validity. |
| Known valid subtotal              | Confirmed valid groups within incomplete assessment; a lower bound, not a complete total.                                                               |
| Shared group                      | Observed on both sides under a declared common unit; observation alone does not establish validity or equivalent checks.                                |
| Equivalent overlap group          | A proven same-check correspondence group counted once in each linter column; preserve different engine endpoint counts and raw occurrences separately.  |
| Equivalent valid finding          | Source witnesses prove the same valid violation under comparable behavior, path/target, scope and version; different model keys can still match.        |
| One-sided finding                 | Observed on one side under the grouping key; observation does not determine correctness or cause.                                                       |
| False positive                    | Does not represent the applicable violation; retain evidence but exclude it from valid totals, differences and percentages.                             |
| Additional valid TypeSpec finding | A confirmed extra violation, potentially at an intentionally stronger scope/path; does not automatically prove a Swagger defect.                        |
| Intentional difference            | Deliberate divergence; it counts as valid only when the violation is established under the declared requirement.                                        |
| Grouped difference                | Valid Swagger groups minus valid TypeSpec groups under stated key domains/populations; use justified intervals for partial totals, not false exactness. |
| Percentage                        | A named metric with a documented fraction, scope, validity and matching basis; not the ratio of linter totals.                                          |
| Swagger baseline recall           | Fraction of valid baseline violations equivalently detected in comparable scope; `M / (M + S) x 100` is proposed, not universal.                        |
| Valid-key overlap                 | A key-level measure requiring adjudicated validity; not operation/path/version-level recall.                                                            |
| Behavior coverage                 | Evidence for source-rule predicates, branches, exceptions and delegated checks, including controls.                                                     |
| Many-to-one migration             | Several Swagger rules map to one TypeSpec rule; retain member evidence and deduplicate overlaps before unique totals.                                   |
| `-`                               | This comparison cell does not apply to that linter; not a measured zero.                                                                                |
| `0`                               | A measured zero for an applicable count.                                                                                                                |
| Not assessed                      | The measurement still needs analysis; retain known counts and identify the remaining question.                                                          |
| Unavailable                       | The required evidence could not be recovered; list the checked inputs and exact missing artifact.                                                       |
| Not applicable                    | The measurement has no meaningful value in this scope, for example recall with no valid baseline violations.                                            |
| `N/A`                             | Legacy ambiguous status; refresh to a precise status or supported complete/partial count instead of hiding known evidence.                              |

Validity is separate from cause. For example, an existing HTTP collection GET
can invalidate a missing-GET finding despite an authoring/registration issue;
a diagnostic on the wrong model can still identify a real child path missing
LIST. Inspect the actual requirement and path. Do not promote historical cause
categories, shared keys or absence from selected Swagger into validity decisions.
