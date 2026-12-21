import { passOnSuccess, type ScenarioMockApi } from "@typespec/spec-api";

export const Scenarios: Record<string, ScenarioMockApi> = {};

Scenarios.Client_Naming_Server_renamedEndpoint = passOnSuccess({
  uri: "/client/naming/server",
  method: "get",
  request: {},
  response: { status: 204 },
  kind: "MockApiDefinition",
});
