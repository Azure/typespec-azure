import { json, passOnSuccess, type ScenarioMockApi } from "@typespec/spec-api";

export const Scenarios: Record<string, ScenarioMockApi> = {};

const known = { fixed: 1, open: 1, floating: 1, nullable: null };
const unknown = { fixed: 2, open: 3, floating: 1.5, nullable: 3 };

Scenarios.Azure_ClientGenerator_Core_UnionConstraints_knownValues = passOnSuccess({
  uri: "/azure/client-generator-core/union-constraints/known-values",
  method: "post",
  request: { body: json(known) },
  response: { status: 200, body: json(unknown) },
  kind: "MockApiDefinition",
});

Scenarios.Azure_ClientGenerator_Core_UnionConstraints_unknownValues = passOnSuccess({
  uri: "/azure/client-generator-core/union-constraints/unknown-values",
  method: "post",
  request: { body: json(unknown) },
  response: { status: 200, body: json(known) },
  kind: "MockApiDefinition",
});
