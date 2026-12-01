import { json, passOnSuccess, type MockBody, type ScenarioMockApi } from "@typespec/spec-api";

export const Scenarios: Record<string, ScenarioMockApi> = {};

Scenarios.Azure_ClientGenerator_Core_EnumSerialization_discriminatedJsonRoundTrip = passOnSuccess({
  uri: "/azure/client-generator-core/enum-serialization/discriminator/json",
  method: "post",
  request: { body: json({ kind: "feline", name: "Whiskers", meows: true }) },
  response: { status: 200, body: json({ kind: "canine", name: "Rex", barks: false }) },
  kind: "MockApiDefinition",
});

function createScenario(route: string, body: MockBody): ScenarioMockApi {
  return passOnSuccess({
    uri: `/azure/client-generator-core/enum-serialization/${route}`,
    method: "post",
    request: { headers: { "content-type": body.contentType }, body },
    response: { status: 200, body },
    kind: "MockApiDefinition",
  });
}

Scenarios.Azure_ClientGenerator_Core_EnumSerialization_jsonRoundTrip = createScenario(
  "json",
  json({ status: "active", initial: "unknown", fallback: 2 }),
);

Scenarios.Azure_ClientGenerator_Core_EnumSerialization_xmlRoundTrip = createScenario("xml", {
  contentType: "application/xml",
  rawContent:
    "<StatusPayload><status>Active</status><initial>Unknown</initial><fallback>2</fallback></StatusPayload>",
});

Scenarios.Azure_ClientGenerator_Core_EnumSerialization_extensibleJsonRoundTrip = createScenario(
  "extensible/json",
  json({ known: "wire-ready", empty: "", unknown: "custom" }),
);

Scenarios.Azure_ClientGenerator_Core_EnumSerialization_extensibleXmlRoundTrip = createScenario(
  "extensible/xml",
  {
    contentType: "application/xml",
    rawContent:
      "<ExtendedStatusPayload><known>Ready</known><empty>Empty</empty><unknown>custom</unknown></ExtendedStatusPayload>",
  },
);
