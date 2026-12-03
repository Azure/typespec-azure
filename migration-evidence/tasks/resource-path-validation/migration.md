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

## 3. Gap classification

Each of the 188 current one-sided route/rule pairs is counted once. The validator that reported a finding is not necessarily the source of the issue.

| Classification | Current pairs | Evidence |
| --- | ---: | --- |
| Swagger false positives | 99 | The Recovery Services [named singleton](current-gap-evidence.md#swagger-only-nested-resource-path) plus 98 provider-casing findings on Azure's canonical `Microsoft.DBforMySQL` and `Microsoft.DBforPostgreSQL` namespaces. |
| Known issues | 19 | [API-version mismatches](current-gap-evidence.md#known-api-version-mismatches): LoadTesting (1), Container Registry (4), Machine Learning (10), Maps (2), and Service Fabric (2). |
| TypeSpec issues | 5 | Three [tracked-resource scope gaps](current-gap-evidence.md#typespec-issue-tracked-resource-scope) are confirmed by the decision in [#6134](https://github.com/Azure/typespec-azure/issues/6134#issuecomment-7181436486); two Machine Learning Feature paths have an incorrect declared parent hierarchy. |
| Unknown / needs further investigation | 65 | Remaining TypeSpec-only nested-resource pairs: 64 exact routes and one route shape with a different placeholder name occur in selected Swagger, but Swagger does not report the nested-path rule. Investigated clusters include 20 Machine Learning dual-parent model paths, six Service Bus and four Event Hubs authorization-rule paths reusing models across parents, four Desktop Virtualization and four Healthcare APIs private-endpoint/private-link paths reusing models across parents, four Durable Task private-endpoint/private-link helper paths, four Kubernetes Configuration location-extension paths, two Container Registry common private-link paths, and six SignalR/Web PubSub shared-private-link paths reusing models across parent operation groups. |

The parent-traversal fix resolved **13** TypeSpec nested-path findings: six ContainerService routes, two LoadTesting quota routes, two MySQL capability routes, two Recovery Services deleted-vault routes, and one Storage deleted-account route. Each is parented to a provider-less `ArmLocationResource<"Subscription">` marked `@armVirtualResource`; the old traversal treated the missing provider namespace as a boundary. The [case ledger](current-gap-evidence.md#resolved-virtual-location-parent-findings) lists the routes.

Four route strings occur on both sides under different rules (MySQL and PostgreSQL private-endpoint connections: Swagger provider-name casing versus TypeSpec nested-resource); they are not exact route/rule matches. The four Redis routes have no nested finding on either side. The two Machine Learning Feature paths are classified as TypeSpec issues because the model declares `Workspace` as parent despite the route and intermediate resource models establishing `FeaturesetVersion` as the immediate parent. Twenty other Machine Learning pairs remain unknown because the same five asset models are used by both Registry and Workspace operation groups. Service Bus and Event Hubs reuse authorization-rule models across parents; Desktop Virtualization and Healthcare APIs reuse private-endpoint/private-link models across parents; Durable Task uses common private-endpoint and private-link helpers; Kubernetes Configuration uses location-scoped extension operations; Container Registry uses a common private-link helper; and SignalR/Web PubSub reuse shared-private-link models across parent operation groups. These patterns remain under investigation.

Reconciliation by pair is `102 - 86 = 102 Swagger-only - 86 TypeSpec-only = 16`. The TypeSpec side has 65 more diagnostic instances than distinct pairs, so the instance difference is `102 - 151 = 16 - 65 = -49`. This is a count reconciliation, not a resolution of the remaining unmatched cases.

## 4. Function-level coverage

| Swagger rule | Swagger-only pairs | TypeSpec-only pairs |
| --- | ---: | ---: |
| PathContainsResourceType | 0 | 0 |
| PathForNestedResource | 1 | 86 |
| PathForTrackedResourceTypes | 3 | 0 |
| PathResourceProviderNamePascalCase | 98 | 0 |
| PathResourceProviderMatchNamespace | 0 | 0 |

All five rule categories had zero exact matches. No observed findings in a category do not prove parity. Three focused tests for resolver gaps remain temporarily skipped ([#6219](https://github.com/Azure/typespec-azure/issues/6219)); those gaps are not attributed to any observed pair in this comparison.

## 5. Method and limitations

- The native rule was explicitly enabled on unprojected TypeSpec source with authored suppressions retained. Swagger README suppressions were not applied.
- For each project, Swagger used all root documents in the latest stable API version, or the latest preview if no stable version existed. Versions and suppression policies differ between the two inputs.
- Swagger used OpenAPI validator 2.2.4, rulesets 2.2.6, validator core 1.0.7, and AutoRest launcher 3.8.0. The exact AutoRest core selected at runtime was not independently recorded.
- The 57 previous Swagger results were reused after their document and local-reference input hashes were verified against the current specs checkout. The added BotService document was run separately with zero findings.
- The [current case ledger](current-gap-evidence.md) lists the unmatched route/rule pairs. The older [gap analysis](gap-evidence.md) and [validation receipts](validation-receipts.json) describe a historical candidate and must not be interpreted as the current rerun.
