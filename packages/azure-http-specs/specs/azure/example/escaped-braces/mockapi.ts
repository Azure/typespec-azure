import { json, passOnSuccess, type ScenarioMockApi } from "@typespec/spec-api";

export const Scenarios: Record<string, ScenarioMockApi> = {};

Scenarios.Azure_Example_EscapedBraces_echo = passOnSuccess({
  uri: "/azure/example/escaped-braces",
  method: "post",
  request: { body: json({ template: "{api-version}/{widget}" }) },
  response: {
    status: 200,
    body: json({ template: "{api-version}/{widget}" }),
  },
  kind: "MockApiDefinition",
});
