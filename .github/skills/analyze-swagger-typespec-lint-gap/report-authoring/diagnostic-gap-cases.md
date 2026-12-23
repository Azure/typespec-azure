# Reusable diagnostic-gap investigations

Use these cases to choose the next evidence check, not to copy a classification.
The [pinned worked investigation](https://github.com/msyyc/typespec-azure/blob/2c59838e25376879be2e00ee77199947ce657556/migration-evidence/tasks/avoid-additional-properties/report-authoring/relationships-20261222/README.md)
contains exact source/schema excerpts, selected versions, source hashes and
capture/replay helpers. Its numbers, package versions and policy decisions are
case-specific. Read the actual rule contract and exceptions before applying a
pattern to another rule.

## Fast investigation order

1. Reuse the frozen diagnostic, source, Swagger and input-file ledgers. Separate
   raw occurrences, semantic owners, comparison scope, validity and matching.
   Do not read large catalogs or regenerate unchanged evidence repeatedly.
2. Read the original requirement together with the selector, predicate and
   exceptions. A literal-name check and a value-type check can be different
   requirements even when they report the same source field.
3. Identify the exact missing relationship. Check selected version, actual
   operation exposure, source ancestry, encoded/client names, concrete generic
   arguments, visibility and external references before declaring a rule gap.
4. If metadata is needed, pin the original producer separately from the linter
   candidate. Reuse a verified isolated runtime; an installed directory or the
   same specs commit does not prove compiler/emitter versions. The worked case's
   installed compiler was a different patch than its sealed producer.
5. Follow the producer's actual projected-service path. In the pinned AutoRest
   version, `getAllServicesAtAllVersions` supplies its context and a wrapped
   document proxy exposes actual processed types/visibility through
   `writeDefinition`. Data-only emission APIs can trace ownership without
   calling the filesystem emission entrypoint. Verify the APIs at the actual
   version; do not assume these signatures are permanent.
6. Require the selected document to match retained Swagger byte for byte before
   using a reconstructed producer's relationships. Preserve original
   diagnostics and baseline bodies. If it differs, investigate the closure or
   options; do not quietly substitute newly generated Swagger.
7. Batch only named unresolved projects under an explicit question/cost/budget.
   Cache hash-verified inputs and compiled metadata where safe. Repeated
   compilation cannot decide guideline approval or retire a policy.

## Patterns and distinguishing checks

| Symptom                                                    | Evidence to inspect                                                                               | Reusable conclusion and limit                                                                                                                                                                                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A resource's dictionary warning has no project-owned field | Actual resource model, inherited `properties` type and library/project location contexts          | Chaos authors `Target is ProxyResource<Record<unknown>, false>`, which emits `Target.properties.properties`. Attribute the resource-body fallback to the authored model; do not invent a project field location or another warning.                                  |
| The computed schema name is absent or has different case   | Actual emitter processed type and explicit client/encoded-name metadata                           | ResourceConnector explicitly overrides `ApplianceListKeysResults` to `applianceListKeysResults`. Follow that decorator and its source property; never match names case-insensitively.                                                                                |
| Normal/Update definitions multiply Swagger findings        | Concrete processed type, visibility and original sourceProperty ancestry                          | HCP and DeviceRegistry emit several views of the same dictionaries. Preserve emitted keys and distinct captured warnings; a shared authored site does not justify deleting raw occurrences.                                                                          |
| A named generic owner has no standalone definition         | Concrete template arguments, inline parent path and sourceProperty chain                          | DeploymentStacks' Record-valued `before`/`after` fields serialize under `resourceConfigurationChanges`. Keep `Record<unknown>` arguments; unrelated non-Record instantiations at the same declaration are not equivalent violations.                                 |
| The source has a Record branch but Swagger is untyped      | Actual selected union instantiation and producer union-lowering branch                            | Edge scalar/Record unions and DataFactory `Dfe<Record<string>>` lose their typed dictionary branch in unsupported-union emission. A source warning can be valid without any Swagger dictionary counterpart. Do not count every generic instantiation as a violation. |
| Several semantic owners share a diagnostic position        | Each captured owner, sourceProperty ancestry and SDK alternate-type decorators                    | AKS/Discovery SDK-only alternates do not replace OpenAPI payload owners. A group can have an ordinary valid API witness while an additional SDK-only occurrence is outside comparison scope. Matching a location is not a raw-owner bijection.                       |
| An all-version graph says an absent body is reachable      | Actual projected HTTP roots and the emitter's external-reference/derived-model boundary           | Expanding every derived ARM resource through an external common-type base falsely introduces unrelated bodies. Do not follow historical/source-model graphs as current payload edges. Parent-resource routing metadata is not the parent's body.                     |
| A diagnostic points into a shared dependency               | Resolve actual `$ref` fragments recursively; retain roots, hashes and unresolved-reference counts | Compute references shared `CloudError`, not every definition in that file. Unreferenced `UserAssignedIdentities` matches need no invented TypeSpec counterpart. Dependency-file presence alone proves neither reachability nor applicability.                        |
| An empty TypeSpec stub fronts a Swagger dictionary         | Read the literal `@useRef` argument, referenced node and owning policy                            | BatchPricings' model body is empty but its reference is nonempty. The external dictionary is reachable; whether its sibling-contract exception is approved is an ARM/API-owner decision. Do not confuse an empty model with an empty reference string.               |
| A containing `properties` map is reported                  | Original documentation and the selector's literal-name branch, not only schema-node shape         | The original rule forbids a literal field named `additionalProperties`; a value-type-only rule need not cover that predicate. Do not automatically call parent-map hits false positives or credit a different dictionary warning as the same check.                  |

These are observed semantic/emission patterns. Retained controls and direct
source/schema witnesses remain necessary for any equivalence or exclusion claim.
Do not treat an omitted model name, a suppression, an external filename, or a
similar property name as sufficient evidence by itself.

## One common overlap count

The report's **Equivalent cases** row measures the shared portion, not the
separate sizes of the engines' endpoint sets. Both count cells must use the
same proven grouping unit and therefore the same number.

For a verified same-check source-to-wire graph, a reviewed connected relation
group can be the display unit. Keep project/predicate boundaries, exact member
IDs and all actual edges. Count each group once on each side. Independently
replay its partition and preserve the original endpoint and raw totals.
Do not merely set one column equal to the other, choose their minimum, or infer
all cross-pairs inside a connected component.

Two operations can reach one generated schema; one declaration can have several
wire views. A display group does not collapse those distinct diagnostics or
prove that every member is one actionable defect. In particular, general
many-to-many semantic equivalence remains deferred without its required evidence.
If the grouping itself is unsupported, leave the shared overlap unassessed on
both sides instead of manufacturing symmetry.

Count-cell labels such as `paired keys`, `dependency-only`, `confirmed` or
`pending` belong in **Explanation**. Plain numeric subtotals are allowed only
with their incompleteness stated there. Do not turn unavailable evidence into
zero, and do not replace Coverage's independent valid totals with overlap groups.

## Make categories traceable

The Functional issues row counts grouped findings affected by a confirmed
required-behavior mismatch, not the number of bugs in the engine named above
the column. In the worked case, nine literal-name checks expose one predicate
that TypeSpec does not independently enforce. A zero counterpart count does
not mean that TypeSpec has no coverage gap, and a value-type warning on the
same field is not an independent literal-name check.

The three unreferenced Compute dependency keys belong to Swagger False
positives, not Functional issues. The reachable external pricing case remains
an exception-policy decision and must not inflate confirmed functional cases.
Use exact matching cause names/subtotals between the difference table and
One-sided cases. Keep an unresolved decision distinct from a missing check.
Nest each mechanism under an aligned category parent. The unreferenced Compute
mechanism belongs under Swagger False positives; the missing literal-name
predicate belongs under Functional issues - TypeSpec, even though its observed
unmatched findings are Swagger-only. A true Swagger functional defect belongs
under Functional issues - Swagger. External-reference approval remains under
Needs investigation, without inventing an engine owner. Parent totals and child
breakdowns are not additive.

## Feed the lesson back into the skill

On every feedback item, check this catalog, the owning skill, authoring guide,
template, validator and regressions. Add a general decision rule and a pinned
distinguishing case when the lesson is reusable. Update coupled resources
together; a note that the agent never reads does not fix a workflow gap.
Keep local execution receipts and task-specific quantities in evidence, not
generic thresholds. State which skill assets changed, or why no update was needed.
