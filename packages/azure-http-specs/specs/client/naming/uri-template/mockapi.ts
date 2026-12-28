import { passOnSuccess, type ScenarioMockApi } from "@typespec/spec-api";

export const Scenarios: Record<string, ScenarioMockApi> = {};

Scenarios.Client_Naming_UriTemplate_getItem = passOnSuccess({
  uri: "/client/naming/uri-template/items/:item_id",
  method: "get",
  request: {
    pathParams: { item_id: "item-1" },
    query: { filter_by: "active" },
  },
  response: {
    status: 204,
  },
  kind: "MockApiDefinition",
});
