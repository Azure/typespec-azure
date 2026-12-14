import { Tester } from "#test/tester.js";
import { createLinterRuleTester, type LinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";
import { modelAsResourceRule } from "../../src/rules/model-as-resource.js";

const collection =
  "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/widgets";
const instance = `${collection}/{widgetName}`;
const setup = `
  @armProviderNamespace @service namespace Microsoft.Test;
  model Widget is ProxyResource<{}> { ...ResourceNameParameter<Widget>; }
  model Resource { id?: string; name?: string; type?: string; }
  model Page { value: Resource[]; nextLink?: string; }
`;
const kinds = [
  ["get", "read", "armResourceRead"],
  ["put", "createOrUpdate", "armResourceCreateOrUpdate"],
  ["patch", "update", "armResourceUpdate"],
  ["delete", "delete", "armResourceDelete"],
] as const;
let tester: LinterRuleTester;

beforeEach(async () => {
  tester = createLinterRuleTester(
    await Tester.createInstance(),
    modelAsResourceRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
}, 30_000);

function operation(
  verb: string,
  path = instance,
  response = "Resource",
  decorator = "@armResourceAction(Widget)",
  name = "test",
): string {
  const parameters = [...path.matchAll(/\{([^}]+)\}/g)]
    .map((match) => `@path ${match[1]}: string`)
    .join(", ");
  return `@${verb} @route("${path}") ${decorator} ${name}(${parameters}): ${response};`;
}

function spec(operations: string, models = ""): string {
  return `${setup} ${models} interface Widgets { ${operations} }`;
}

function diagnostic(verb: string, decorator: string) {
  return {
    code: "@azure-tools/typespec-azure-resource-manager/model-as-resource",
    severity: "warning" as const,
    message: `This ${verb.toUpperCase()} operation looks like a resource operation. Use @${decorator} or the corresponding standard ARM resource operation template instead of an action or unregistered operation.`,
  };
}

describe("model-as-resource", () => {
  it.each(kinds)("reports a resource action overridden with %s", async (verb, _kind, decorator) => {
    await tester.expect(spec(operation(verb))).toEmitDiagnostics(diagnostic(verb, decorator));
  });

  it.each(kinds)("accepts a registered %s operation", async (verb, _kind, decorator) => {
    await tester
      .expect(spec(operation(verb, instance, "Resource", `@${decorator}(Widget)`)))
      .toBeValid();
  });

  it("leaves registered lifecycle verb disagreements to the verb rule", async () => {
    await tester
      .expect(spec(operation("patch", instance, "Resource", "@armResourceRead(Widget)")))
      .toBeValid();
  });

  it("does not report spec-local template instances of registered operations", async () => {
    await tester
      .expect(
        `${setup}
        op MyListBySub<R extends Azure.ResourceManager.Foundations.SimpleResource, N extends valueof string, E extends {} = ErrorResponse> is ArmListBySubscription<R, {}, ArmResponse<ResourceListResult<R>>, E>;
        @armResourceOperations interface Widgets {
          get is ArmResourceRead<Widget>;
          listAll is MyListBySub<Widget, "Widget">;
        }`,
      )
      .toBeValid();
  });

  it("reports a concrete operation using a spec-local template without a resource decorator", async () => {
    await tester
      .expect(
        `${setup}
        @get @route("${instance}")
        op MyRead<R extends {}>(@path subscriptionId: string, @path resourceGroupName: string, @path widgetName: string): R;
        interface Widgets { /*target*/inspect is MyRead<Resource>; }`,
      )
      .toEmitDiagnostics((x) => ({
        ...diagnostic("get", "armResourceRead"),
        pos: x.pos.target.pos,
      }));
  });

  it("reports an action read returning an ARM resource with a path name parameter", async () => {
    await tester
      .expect(
        `${setup} @armResourceOperations interface Widgets { read is ArmResourceRead<Widget>; }
        interface Actions { ${operation("get", `${instance}/parts/{partName}`, "Widget", "@armResourceAction(Widget)", "inspect")} }`,
      )
      .toEmitDiagnostics(diagnostic("get", "armResourceRead"));
  });

  it("does not treat a path name excluded from the payload without a serialized base as a resource name", async () => {
    await tester
      .expect(
        spec(
          operation("get", `${instance}/parts/{partName}`, "PathOnly"),
          `@TypeSpec.Http.Private.includeInapplicableMetadataInPayload(false)
           model PathOnly { id?: string; type?: string; @visibility(Lifecycle.Read) @path name: string; }`,
        ),
      )
      .toBeValid();
  });

  it("does not use an inherited name hidden by a non-read override", async () => {
    await tester
      .expect(
        spec(
          operation("get", instance, "Hidden"),
          "model Hidden extends Resource { @visibility(Lifecycle.Create) name?: string; }",
        ),
      )
      .toBeValid();
  });

  it("does not treat an auto-routed action segment as a resource instance", async () => {
    await tester
      .expect(
        `${setup} @armResourceOperations interface Actions { ${operation("get", instance, "Widget", "@armResourceAction(Widget)", "inspect")} }`,
      )
      .toBeValid();
  });

  it("reports provider actions without a registered resource", async () => {
    await tester
      .expect(spec(operation("get", instance, "Resource", "@action")))
      .toEmitDiagnostics(diagnostic("get", "armResourceRead"));
  });

  it("reports unregistered provider operations", async () => {
    await tester
      .expect(spec(operation("put", instance, "Resource", "")))
      .toEmitDiagnostics(diagnostic("put", "armResourceCreateOrUpdate"));
  });

  it("reports standalone provider operations omitted from the resource graph", async () => {
    await tester
      .expect(`${setup} ${operation("get", instance, "Resource", "op")}`)
      .toEmitDiagnostics(diagnostic("get", "armResourceRead"));
  });

  it("uses the overridden HTTP verb of a standard resource action template", async () => {
    await tester
      .expect(
        spec(`
          @get @action("parts")
          listParts is ArmResourceActionSync<Widget, void, Page>;
        `),
      )
      .toEmitDiagnostics(diagnostic("get", "armResourceList"));
  });

  it("uses the overridden HTTP verb of a standard provider action template", async () => {
    await tester
      .expect(
        spec(`
          @autoRoute @get @action("widgets")
          list is ArmProviderActionSync<Response = Page, Scope = SubscriptionActionScope>;
        `),
      )
      .toEmitDiagnostics(diagnostic("get", "armResourceList"));
  });

  it("does not mistake action ownership on an ancestor for resource registration", async () => {
    await tester
      .expect(
        spec(`
          @armResourceRead(Widget) read is ArmResourceRead<Widget>;
          ${operation("get", `${instance}/parts/{partName}`)}
        `),
      )
      .toEmitDiagnostics(diagnostic("get", "armResourceRead"));
  });

  it.each([
    "/providers/Microsoft.Test/widgets/{widgetName}",
    `${instance}/parts/{partName}`,
    `${instance}/providers/Microsoft.Extension/settings/{settingName}`,
    "/{scope}/providers/Microsoft.Extension/settings/{settingName}",
    "/providers/Microsoft.Management/managementGroups/{group}/providers/Microsoft.Test/widgets/{widgetName}",
  ])("recognizes resource instance path %s", async (path) => {
    await tester
      .expect(spec(operation("delete", path)))
      .toEmitDiagnostics(diagnostic("delete", "armResourceDelete"));
  });

  it.each([
    collection,
    `${instance}/restart`,
    `${instance}/restart/{jobName}/result`,
    `${collection}/default`,
    `${collection}/default/parts/{partName}`,
    "/providers/{provider}/widgets/{widgetName}",
    "/providers/Microsoft.Test/{resourceType}/{resourceName}",
    "/providers/Microsoft.Test",
    "/subscriptions/{subscriptionId}",
  ])("does not treat non-instance path %s as a lifecycle operation", async (path) => {
    await tester.expect(spec(operation("put", path))).toBeValid();
  });

  it.each(["post", "head"])("ignores %s even with a resource response", async (verb) => {
    await tester.expect(spec(operation(verb))).toBeValid();
  });

  it.each([
    "{}",
    "string",
    "Resource[]",
    "Page",
    "{ id: string; name: string; }",
    "{ properties: Resource; }",
  ])("ignores non-resource GET payload %s", async (response) => {
    await tester.expect(spec(operation("get", instance, response))).toBeValid();
  });

  it("recognizes inherited and spread resource properties", async () => {
    await tester
      .expect(
        spec(
          operation("get", instance, "Inherited"),
          "model Base { id?: string; name?: string; } model Inherited extends Base { type?: string; }",
        ),
      )
      .toEmitDiagnostics(diagnostic("get", "armResourceRead"));
    await tester
      .expect(spec(operation("get", instance, "Spread"), "model Spread { ...Resource; }"))
      .toEmitDiagnostics(diagnostic("get", "armResourceRead"));
  });

  it("inspects the resolved body rather than response wrapper properties", async () => {
    await tester
      .expect(
        spec(
          operation("get", instance, "Response"),
          "model Response { @statusCode status: 200; @body body: Resource; @header etag: string; }",
        ),
      )
      .toEmitDiagnostics(diagnostic("get", "armResourceRead"));
    await tester
      .expect(
        spec(
          operation("get", instance, "Response"),
          "model Response { @statusCode status: 200; @body body: {}; @header id: string; @header name: string; @header type: string; }",
        ),
      )
      .toBeValid();
  });

  it("uses JSON names and read visibility for resource detection", async () => {
    await tester
      .expect(
        spec(
          operation("get", instance, "Renamed"),
          `model Renamed { @encodedName("application/json", "id") identifier?: string; name?: string; type?: string; }`,
        ),
      )
      .toEmitDiagnostics(diagnostic("get", "armResourceRead"));
    await tester
      .expect(
        spec(
          operation("get", instance, "WriteOnly"),
          "model WriteOnly { id?: string; name?: string; @visibility(Lifecycle.Create) type?: string; }",
        ),
      )
      .toBeValid();
  });

  it.each([201, 202, 204, 404])("requires a 200 GET response, not %s", async (status) => {
    await tester
      .expect(
        spec(
          operation("get", instance, "Response"),
          `model Response { @statusCode status: ${status}; @body body: Resource; }`,
        ),
      )
      .toBeValid();
  });

  it("does not use a resource body from a non-200 response", async () => {
    await tester
      .expect(
        spec(
          operation("get", instance, "Response | ResourceResponse"),
          `model Response { @statusCode status: 200; @body body: {}; }
           model ResourceResponse { @statusCode status: 201; @body body: Resource; }`,
        ),
      )
      .toBeValid();
  });

  it("uses a same-path PUT to identify a GET with a non-resource 200 body", async () => {
    await tester
      .expect(
        spec(`
          ${operation("get", instance, "{}", "@action")}
          ${operation("put", instance.replace("{widgetName}", "{name}"), "Resource", "@armResourceCreateOrUpdate(Widget)", "put")}
        `),
      )
      .toEmitDiagnostics(diagnostic("get", "armResourceRead"));
  });

  it("finds same-path PUTs among provider operations with normalized casing", async () => {
    await tester
      .expect(
        spec(`
          ${operation("get", instance, "{}", "@action")}
          ${operation("put", instance.replace("widgets", "Widgets"), "Resource", "", "put")}
        `),
      )
      .toEmitDiagnostics([
        diagnostic("get", "armResourceRead"),
        diagnostic("put", "armResourceCreateOrUpdate"),
      ]);
  });

  it("still requires GET 200 when a same-path PUT exists", async () => {
    await tester
      .expect(
        spec(`
          ${operation("get", instance, "AcceptedResponse", "@action")}
          ${operation("put", instance, "Resource", "@armResourceCreateOrUpdate(Widget)", "put")}
        `),
      )
      .toBeValid();
  });

  it("does not use a PUT at a different path", async () => {
    await tester
      .expect(
        spec(`
          ${operation("get", instance, "{}", "@action")}
          ${operation("put", `${instance}/parts/{partName}`, "Resource", "@armResourceCreateOrUpdate(Widget)", "put")}
        `),
      )
      .toBeValid();
  });

  it.each([
    collection,
    `${instance}/parts`,
    `${instance}/providers/Microsoft.Extension/settings`,
    "/{scope}/providers/Microsoft.Extension/settings",
  ])("reports a resource page GET at collection %s", async (path) => {
    await tester
      .expect(spec(operation("get", path, "Page")))
      .toEmitDiagnostics(diagnostic("get", "armResourceList"));
  });

  it("accepts a registered collection list even without an identity operation", async () => {
    await tester
      .expect(spec(operation("get", collection, "Page", "@armResourceList(Widget)")))
      .toBeValid();
  });

  it("recognizes inherited value arrays and resource items through a response wrapper", async () => {
    await tester
      .expect(
        spec(
          operation("get", collection, "Response"),
          `model Item extends Resource {}
           model BasePage { value: Item[]; }
           model InheritedPage extends BasePage {}
           model Response { @statusCode status: 200; @body body: InheritedPage; }`,
        ),
      )
      .toEmitDiagnostics(diagnostic("get", "armResourceList"));
  });

  it.each([
    "Resource",
    "Resource[]",
    "{ value: Resource; }",
    "{ value: string[]; }",
    "{ value: { name: string; type: string; }[]; }",
  ])("does not treat non-resource-page %s as a list", async (response) => {
    await tester.expect(spec(operation("get", collection, response))).toBeValid();
  });

  describe("collection items without a type property", () => {
    const models = `
      model SubResource { id?: string; }
      model Inherited extends SubResource { name?: string; etag?: string; }
      model InheritedPage { value: Inherited[]; nextLink?: string; }
      model StandalonePage { value: { id?: string; name?: string; etag?: string; properties?: {}; }[]; }
    `;
    function untypedSpec(registered: string, page: string) {
      return `${setup} ${models}
        @armResourceOperations interface Widgets { ${registered} }
        interface Lists { ${operation("get", collection, page, "@armResourceAction(Widget)", "listItems")} }`;
    }

    it.each([
      ["GET", "read is ArmResourceRead<Widget>;", "InheritedPage"],
      ["PUT", "create is ArmResourceCreateOrReplaceSync<Widget>;", "StandalonePage"],
    ])("reports a list when a sibling instance %s exists", async (_verb, registered, page) => {
      await tester
        .expect(untypedSpec(registered, page))
        .toEmitDiagnostics(diagnostic("get", "armResourceList"));
    });

    it.each(["", "remove is ArmResourceDeleteSync<Widget>;"])(
      "does not report a list without a sibling instance GET or PUT (%s)",
      async (registered) => {
        await tester.expect(untypedSpec(registered, "InheritedPage")).toBeValid();
      },
    );

    it("does not apply the fallback to instance GETs", async () => {
      await tester
        .expect(
          `${setup} ${models}
          @armResourceOperations interface Widgets { read is ArmResourceRead<Widget>; }
          interface Actions { ${operation("get", `${instance}/parts/{partName}`, "Inherited", "@armResourceAction(Widget)", "inspect")} }`,
        )
        .toBeValid();
    });
  });

  it("does not treat an action suffix with a page response as a collection", async () => {
    await tester.expect(spec(operation("get", `${instance}/restart/jobs`, "Page"))).toBeValid();
  });

  it("does not diagnose library namespaces or non-ARM services", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @service namespace Microsoft.Test {}
        namespace Azure.Core { interface Internal { ${operation("put", instance, "{}", "")} } }
        namespace Azure.ResourceManager { interface Internal { ${operation("get", instance, "{id: string; name: string; type: string;}", "")} } }
      `,
      )
      .toBeValid();
    await tester
      .expect(
        `
        @service namespace Contoso;
        model Resource { id: string; name: string; type: string; }
        interface Widgets { ${operation("get", instance, "Resource", "")} }
      `,
      )
      .toBeValid();
  });
});
