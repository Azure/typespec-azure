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

When proving response reachability, follow the actual retained discriminator and
supported subtype relationships. A response referencing a discriminated base can
contain properties declared only on an advertised subtype. Do not classify those
properties as input-only merely because a forward `$ref` walk reaches the base.
Conversely, this does not authorize expanding every derived model from an external
common-type base without a discriminator or another evidenced payload relation.

An expected common-types result is not automatically a pointer-identity check.
At [the pinned operations-response source](https://github.com/Azure/typespec-azure/blob/d38fce3a4eba573615eaa2e78bb739c588a8f1f7/packages/typespec-azure-resource-manager/src/rules/use-standard-operations-response.ts),
the predicate checks model kind, name and full namespace. Keep that actual predicate
separate from analysis-only canonical-object identity, structural Swagger checks
and literal `$ref` requirements. Verify aliases, copies and same-named models
against the source instead of attributing a stronger identity test to it.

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

## One Swagger rule, several TypeSpec owners

The [pinned `PostResponseCodes` assessment](https://github.com/msyyc/typespec-azure/blob/c944ef8997e5aa302516b9457fd11f02ca62d44e/migration-evidence/tasks/no-empty-post-response/migration.md)
measured a selected synchronous-body slice, not the whole TypeSpec collection.
Use it to distinguish that narrower result from a proposed combined assessment.
The [executed three-rule field test](https://github.com/msyyc/typespec-azure/blob/321c9e0ccf3e1895140edd3729db73caf416070f/migration-evidence/tasks/no-empty-post-response/combined-assessment/README.md)
and [captured code-backed cases](https://github.com/msyyc/typespec-azure/blob/321c9e0ccf3e1895140edd3729db73caf416070f/migration-evidence/tasks/no-empty-post-response/combined-assessment/cases.md)
retain actual callback/retention, final-result, policy, scope and public-replay
evidence. Reuse the method and controls, not its counts or adjudications.
The [original Swagger function](https://github.com/Azure/azure-openapi-validator/blob/6243cb01c16c7535cd3b8df6f45fbeb3c095ed7f/packages/rulesets/src/spectral/functions/post-response-codes.ts)
has several checks. Candidate responsibilities at assessed source
`55820832e75f11c63c12a12469c6d4a15b561b47` are:

- [`no-empty-post-response`](https://github.com/Azure/typespec-azure/blob/55820832e75f11c63c12a12469c6d4a15b561b47/packages/typespec-azure-resource-manager/src/rules/no-empty-post-response.ts):
  synchronous ARM POST 200 bodies, excluding recognized source LROs.
- [`arm-post-operation-response-codes`](https://github.com/Azure/typespec-azure/blob/55820832e75f11c63c12a12469c6d4a15b561b47/packages/typespec-azure-resource-manager/src/rules/arm-post-response-codes.ts):
  registered-resource POST status sets and LRO 200/202 body checks.
- [`no-response-body`](https://github.com/Azure/typespec-azure/blob/55820832e75f11c63c12a12469c6d4a15b561b47/packages/typespec-azure-resource-manager/src/rules/no-response-body.ts):
  forbidden 202/204 bodies, plus unrelated checks that must not inflate POST coverage.

This is a candidate one-to-many mapping, not a full-coverage declaration. In the
supported analyzer, the selector fragment is:

```text
--validator-rule PostResponseCodes
--tsp-rule @azure-tools/typespec-azure-resource-manager/no-empty-post-response
--tsp-rule @azure-tools/typespec-azure-resource-manager/arm-post-operation-response-codes
--tsp-rule @azure-tools/typespec-azure-resource-manager/no-response-body
--capture-suppressed true
```

This is not a complete command; retain the
[candidate/baseline/options and control gates](../../analyze-native-lint-coverage/SKILL.md).
The queue's task-file schema still has singular `nativeRule` for implementation
ownership, not a new `nativeRules` array. Use the
[one-to-many comparison profile](../../do-linter-development-task-one-by-one/native-first.md#one-to-many-gap-assessments).

| Distinguishing case                                                      | Evidence and next check                                                                                                                                                                                                                                                                                                                                                                                                                              | Conclusion that must not be assumed                                                                                                                                                                |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A custom ARM POST has a valid 200 body but no default response           | [ApplicationInsights `APIKeysOperationGroup.create`](https://github.com/Azure/azure-rest-api-specs/blob/6eeeaa99a3a7dea8eef4592a6a238fe2c6c129cc/specification/applicationinsights/resource-manager/Microsoft.Insights/ApplicationInsights/ComponentAPIs/routes.tsp) uses `ArmResponse<ApplicationInsightsComponentAPIKey> \| never`. Check the status rule's actual `getArmResources` operation list, source-LRO status and exact retained warning. | A missing default is not an empty-body-rule defect; related status logic need not visit a custom operation.                                                                                        |
| A POST 202 body is explicitly suppressed                                 | [RoleManagementAlerts `Alerts.refresh`](https://github.com/Azure/azure-rest-api-specs/blob/6eeeaa99a3a7dea8eef4592a6a238fe2c6c129cc/specification/authorization/resource-manager/Microsoft.Authorization/Authorization/RoleManagementAlerts/Alert.tsp) supplies a body-bearing accepted response and a `no-response-body` suppression. Compare configured and captured pre-suppression diagnostics at that operation.                                | Zero configured findings do not establish a missing check; a directive alone does not establish a hidden finding either.                                                                           |
| A POST 204 body emits an empty schema object                             | [SecurityInsights `Incidents.runPlaybook`](https://github.com/Azure/azure-rest-api-specs/blob/6eeeaa99a3a7dea8eef4592a6a238fe2c6c129cc/specification/securityinsights/resource-manager/Microsoft.SecurityInsights/SecurityInsights/Incident.tsp) combines `NoContentResponse` with `@body body: unknown`; inspect its selected response and suppression.                                                                                             | `"schema": {}` is not an absent body. A working suppressed warning points to modeling/suppression, not automatically a linter bug.                                                                 |
| The native status code accepts `202 + default`                           | Inspect `validateAsyncPost`: its two-code expected set is `202, *`; separately read the original requirement and intended final-result schema.                                                                                                                                                                                                                                                                                                       | Explicit implementation behavior is not proof of approved policy intent or correctness, nor a same-check match for an opposing Swagger status warning.                                             |
| Several findings point to one POST                                       | Keep status-set, missing-body, forbidden-body and literal-marker predicates separate. The two native body owners can overlap on one check. Inspect source LRO metadata separately from the legacy wire selector.                                                                                                                                                                                                                                     | One warning is not evidence for every check at that operation; none of these three rules directly checks the literal async marker. Metadata/emitter coverage needs separate proof.                 |
| An owning predicate calls `reportDiagnostic`, but no warning is retained | Inspect the actual target and the [pinned compiler linter's project-location filter](https://github.com/microsoft/typespec/blob/b2a2faf41ffed43c2cb790c14691709c2b090c2a/packages/compiler/src/core/linter.ts#L566-L574). A response rule can target `operation.returnType`, which may belong to a library.                                                                                                                                          | A pre-filter callback is not captured coverage or a source suppression. Retain it as causal evidence and reconcile actual project-owned events to configured plus captured suppressed diagnostics. |

These are pinned source witnesses and distinguishing controls, not a fresh
whole-corpus run or reusable totals. If a target warning is still unexplained,
use a named, budgeted no-emission probe. Preserve source coordinates and HTTP
metadata when clearing only target suppressions in memory; keep unrelated
project warnings out of the target result. Repeated compilation cannot approve
a different contract. Do not add all one-sided keys to Functional issues or
credit unexecuted siblings merely to eliminate pending rows.
For full-population metadata, use the
[prepared-runtime backend's provenance gates](../../analyze-native-lint-coverage/SKILL.md#prepared-runtime-full-population-capture):
do not discard the compiled program and automatically launch a second corpus
pass merely to recover source/check relationships.

Check allowed-status differences in both directions. The pinned Swagger function
allows `202 + 204 + default`, while the TypeSpec root implementation rejects that
set and accepts `202 + default`, which the Swagger function rejects. Capture
actual source LRO/final-result metadata and the warning for the exact check.
Do not declare additional status warnings valid, false positive or improved
coverage merely because the implementation's branch fired. If the required
contract is unresolved, keep that validity decision pending separately from
the known execution and pairing results; explicit code is not policy approval.

Read applicable documentation and prior decisions before leaving a policy
question open. The
[void-LRO maintainer guidance](https://github.com/Azure/typespec-azure/issues/857#issuecomment-2138277638)
supports `202 + default`, with no additional success code, for an action with no final body.
It does not settle every later Swagger contract or approve omitting `200` when
the actual source LRO has a final payload. The
[assessed native documentation](https://github.com/Azure/typespec-azure/blob/71355a5d465defdb0685720b26e732f427cf20f4/packages/typespec-azure-resource-manager/src/rules/arm-post-operation-response-codes.md)
requires `200` when the final response has a schema and forbids other codes.
Capture `LroMetadata.finalResult`: initial `202` responses alone cannot
distinguish a void final result from a payload result. A set chosen solely by
response-count can miss that conditional requirement. Keep documented
source-policy validity separate from approval to retire a frozen Swagger check.
When the native requirement and its source witness establish validity, retain
that independent result even if the common comparison contract still needs a
decision. Unresolved policy alignment does not make every native count unknown.
If the documents themselves conflict and their authority is unresolved, do not
promote source-code compliance into confirmed validity. Keep the known
confirmed/pending groups visible, independently of complete execution and
pairing evidence. Preserve immutable captured data, but version the reviewed
adjudication and its expected replay metrics separately from a bundled draft.

Also distinguish selected HTTP metadata from actual emitted inventory.
[DeploymentStacks' C#-scoped operation](https://github.com/Azure/azure-rest-api-specs/blob/6eeeaa99a3a7dea8eef4592a6a238fe2c6c129cc/specification/resources/resource-manager/Microsoft.Resources/deploymentStacks/client.tsp#L20-L55)
creates `DeploymentStacksAtScope.validateStack` from the common generic
operations and applies `@@scope(..., "csharp")`. Its diagnostic can point to
the shared `routes.tsp` statement, and it can appear in the HTTP snapshot,
without an operation in any retained Swagger document. Verify the concrete
semantic owner, SDK-only declaration and complete emitted inventory before
classifying that source occurrence outside comparison scope. Do not exclude
all inherited operations, copied locations or `client.tsp` declarations.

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

## Issue follow-ups from report cases

When issue creation or editing is authorized, keep the issue focused on the
problem, cause, expected behavior and acceptance criteria. If the migration
report already contains the verified example, link directly to that exact
public case/anchor and guide the reader there for source, Swagger and diagnostic
details. Do not copy the example's project, route, source excerpt or diagnostic
list into another "Verified example" section. Retain necessary affected-count
and assessed-revision limits without turning the issue into a second report.
Prefer a pinned evidence link; a generic report homepage is not a case link.
Do not change the evidence, issue assignment or native hierarchy merely to
shorten the body. This guidance does not authorize creating issues by itself.

## Feed the lesson back into the skill

On every feedback item, check this catalog, the owning skill, authoring guide,
template, validator and regressions. Add a general decision rule and a pinned
distinguishing case when the lesson is reusable. Update coupled resources
together; a note that the agent never reads does not fix a workflow gap.
Keep local execution receipts and task-specific quantities in evidence, not
generic thresholds. State which skill assets changed, or why no update was needed.
