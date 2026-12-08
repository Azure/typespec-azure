import { Tester } from "#test/tester.js";
import { getSourceLocation } from "@typespec/compiler";
import { createLinterRuleTester, t, type LinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";
import { armResourceOperationsRule } from "../../src/rules/arm-resource-operation-response.js";

let tester: LinterRuleTester;
const code = "@azure-tools/typespec-azure-resource-manager/arm-resource-operation-response";
const models = `
  @armProviderNamespace namespace Microsoft.Test;
  model Widget is TrackedResource<{
    common?: string;
    @visibility(Lifecycle.Update) updateOnly?: string;
  }> { ...ResourceNameParameter<Widget>; }
  model Other is ProxyResource<{}> { ...ResourceNameParameter<Other>; }
`;

beforeEach(async () => {
  tester = createLinterRuleTester(
    await Tester.createInstance(),
    armResourceOperationsRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

describe("native PUT response resources", () => {
  const service = `${models}
    model Unmarked { value?: string; }
    model Lookalike { ...Widget; }
    @armVirtualResource("Microsoft.External")
    model External {
      @path @key("externalName") @segment("externals")
      name: string;
    }
  `;
  const nonResourceDiagnostic = {
    code,
    severity: "warning" as const,
    message: "ARM PUT success responses must return a resource model.",
  };
  const widgetPut = (response: string) => `
    @armResourceOperations interface Widgets {
      @put @armResourceCreateOrUpdate(Widget)
      create(...ResourceInstanceParameters<Widget>, @bodyRoot body: Widget): ${response};
    }
  `;
  const providerPut = (response: string) => `
    interface ProviderOps {
      @put @route("/providers/Microsoft.Test/custom/{customName}")
      replace(@path customName: string, @body body: Unmarked): ${response};
    }
  `;

  it.each(["Unmarked", "Unmarked[]", "string", "unknown", "Lookalike"])(
    "rejects a non-resource body on a provider PUT: %s",
    async (body) => {
      await tester
        .expect(`${service} ${providerPut(`ArmResponse<${body}>`)}`)
        .toEmitDiagnostics([nonResourceDiagnostic]);
    },
  );

  it.each([
    "ArmResponse<Widget>",
    "ArmCreatedResponse<Widget>",
    "ArmResponse<Widget> | ArmCreatedResponse<Widget>",
  ])("accepts standard resource responses on a decorated PUT: %s", async (response) => {
    await tester.expect(`${service} ${widgetPut(response)}`).toBeValid();
  });

  it("accepts common-types resource ancestry on a provider PUT", async () => {
    await tester.expect(`${service} ${providerPut("CommonTypes.ProxyResource")}`).toBeValid();
  });

  it.each(["true", "false"])(
    "requires the custom resource marker option to be true: %s",
    async (option) => {
      const result = tester.expect(
        `${service}
          model CustomResource is Azure.ResourceManager.Legacy.CustomAzureResource<${option}> {
            value?: string;
          }
          ${providerPut("ArmResponse<CustomResource>")}
        `,
      );
      if (option === "true") {
        await result.toBeValid();
      } else {
        await result.toEmitDiagnostics([nonResourceDiagnostic]);
      }
    },
  );

  it("accepts a true custom marker inherited through a marker-disabled child", async () => {
    await tester
      .expect(
        `${service}
        model Base is Azure.ResourceManager.Legacy.CustomAzureResource<true> {
          value?: string;
        }
        model Intermediate extends Base { middle?: string; }
        @Azure.ResourceManager.Legacy.customAzureResource(#{ isAzureResource: false })
        model Child extends Intermediate { extra?: string; }
        ${providerPut("ArmResponse<Child>")}
      `,
      )
      .toBeValid();
  });

  it("rejects default-disabled custom ancestry on a legacy firewall replacement PUT", async () => {
    await tester
      .expect(
        t.code`${service}
        @Azure.ResourceManager.Legacy.customAzureResource
        model ResourceWithWritableName { name?: string; }
        @Azure.ResourceManager.Legacy.customAzureResource
        model ProxyResourceWithWritableName extends ResourceWithWritableName {}
        model FirewallRule extends ProxyResourceWithWritableName {
          properties?: { startIpAddress?: string; };
        }
        @armResourceOperations interface Widgets {
          read is ArmResourceRead<Widget>;
          @put @action("firewallRules")
          ${t.op("replace")} is ArmResourceActionSync<
            Widget,
            { value?: FirewallRule[]; },
            ArmResponse<FirewallRule>
          >;
        }
      `,
      )
      .toEmitDiagnostics(({ replace }) => [
        {
          ...nonResourceDiagnostic,
          pos: getSourceLocation(replace).pos,
          end: getSourceLocation(replace).end,
        },
      ]);
  });

  it("does not treat a virtual resource declaration as a resource marker", async () => {
    await tester
      .expect(`${service} ${providerPut("ArmResponse<External>")}`)
      .toEmitDiagnostics([nonResourceDiagnostic]);
  });

  it("checks marker eligibility even when the response matches its resolved resource", async () => {
    await tester
      .expect(
        t.code`${service}
        @armResourceOperations interface Resources {
          ${t.op("create")} is ArmResourceCreateOrReplaceSync<External>;
        }
      `,
      )
      .toEmitDiagnostics(({ create }) => [
        {
          ...nonResourceDiagnostic,
          pos: getSourceLocation(create).pos,
          end: getSourceLocation(create).end,
        },
      ]);
  });

  it.each([
    "ArmCreatedResponse<Unmarked>",
    "{ @statusCode status: 200; } | ArmCreatedResponse<Unmarked>",
    "{ @statusCode status: 200; @bodyRoot body: void; } | ArmCreatedResponse<Unmarked>",
  ])("checks 201 when 200 has no response body: %s", async (response) => {
    await tester
      .expect(`${service} ${providerPut(response)}`)
      .toEmitDiagnostics([nonResourceDiagnostic]);
  });

  it.each([
    "ArmResponse<Widget> | ArmCreatedResponse<Unmarked>",
    "ArmResponse<Unmarked> | ArmCreatedResponse<Widget>",
    "ArmResponse<Unmarked> | ArmCreatedResponse<Unmarked>",
  ])("requires resource bodies for both 200 and 201, reporting once: %s", async (response) => {
    await tester
      .expect(
        t.code`${service}
        interface ProviderOps {
          @put @route("/providers/Microsoft.Test/custom/{customName}")
          ${t.op("replace")}(@path customName: string, @body body: Unmarked): ${response};
        }
      `,
      )
      .toEmitDiagnostics(({ replace }) => [
        {
          ...nonResourceDiagnostic,
          pos: getSourceLocation(replace).pos,
          end: getSourceLocation(replace).end,
        },
      ]);
  });

  it("reports all failing content variants as one response-contract violation", async () => {
    await tester
      .expect(
        `${service}
        model OtherPayload { other?: string; }
        ${providerPut("ArmResponse<Unmarked> | ArmResponse<OtherPayload>")}
      `,
      )
      .toEmitDiagnostics([nonResourceDiagnostic]);
  });

  it.each(["AcceptedResponse", "NoContentResponse", "void"])(
    "leaves bodyless/status requirements to their existing owners: %s",
    async (response) => {
      await tester.expect(`${service} ${widgetPut(response)}`).toBeValid();
    },
  );
});

const responseDiagnostic = {
  code,
  severity: "warning" as const,
  message: "[RPC 008]: PUT, GET, PATCH & LIST must return the same resource schema.",
};
const requestDiagnostic = (request: string) => ({
  code,
  severity: "warning" as const,
  message: `PUT request body must use resource model Microsoft.Test.Widget. Found ${request}.`,
});

describe("resource models used at multiple scopes", () => {
  const scopedModels = `
    @armProviderNamespace namespace Microsoft.Test;
    @subscriptionResource
    model Widget is ProxyResource<{}> { ...ResourceNameParameter<Widget>; }
    model Other is ProxyResource<{}> { ...ResourceNameParameter<Other>; }
    alias SubscriptionOps = Azure.ResourceManager.Legacy.LegacyOperations<
      {...ApiVersionParameter, ...SubscriptionIdParameter, ...Azure.ResourceManager.Legacy.Provider},
      {@path @key @segment("widgets") widgetName: string;},
      ResourceName = "Widgets"
    >;
    alias TenantOps = Azure.ResourceManager.Legacy.LegacyOperations<
      {...ApiVersionParameter, ...Azure.ResourceManager.Legacy.Provider},
      {@path @key @segment("widgets") widgetName: string;},
      ResourceName = "Widgets"
    >;
  `;

  it("accepts the same resource at subscription and tenant scopes", async () => {
    await tester
      .expect(
        `${scopedModels}
        @armResourceOperations interface Subscriptions {
          read is SubscriptionOps.Read<Widget>;
          create is SubscriptionOps.CreateOrUpdateSync<Widget>;
          list is SubscriptionOps.List<Widget>;
        }
        @armResourceOperations interface Tenants {
          read is TenantOps.Read<Widget>;
          create is TenantOps.CreateOrUpdateSync<Widget>;
          list is TenantOps.List<Widget>;
        }
      `,
      )
      .toBeValid();
  });

  it("does not hide an offending scope behind a compliant occurrence of the same model", async () => {
    await tester
      .expect(
        t.code`${scopedModels}
        model Input { value?: string; }
        @armResourceOperations interface Subscriptions {
          create is SubscriptionOps.CreateOrUpdateSync<Widget>;
        }
        @armResourceOperations interface Tenants {
          ${t.op("create")} is TenantOps.CreateOrUpdateSync<Widget, Request = Input>;
          ${t.op("read")} is TenantOps.Read<Widget, Response = ArmResponse<Other>>;
        }
      `,
      )
      .toEmitDiagnostics(({ create, read }) => [
        {
          ...responseDiagnostic,
          pos: getSourceLocation(read).pos,
          end: getSourceLocation(read).end,
        },
        {
          ...requestDiagnostic("Microsoft.Test.Input"),
          pos: getSourceLocation(create).pos,
          end: getSourceLocation(create).end,
        },
      ]);
  });

  it("reports separate offending operations at both scopes", async () => {
    await tester
      .expect(
        t.code`${scopedModels}
        @armResourceOperations interface Subscriptions {
          ${t.op("subscriptionRead")} is SubscriptionOps.Read<Widget, Response = ArmResponse<Other>>;
        }
        @armResourceOperations interface Tenants {
          ${t.op("tenantRead")} is TenantOps.Read<Widget, Response = ArmResponse<Other>>;
        }
      `,
      )
      .toEmitDiagnostics(({ subscriptionRead, tenantRead }) =>
        [tenantRead, subscriptionRead].map((operation) => ({
          ...responseDiagnostic,
          pos: getSourceLocation(operation).pos,
          end: getSourceLocation(operation).end,
        })),
      );
  });

  it("reports shared list associations once per offending operation", async () => {
    await tester
      .expect(
        t.code`${scopedModels}
        @armResourceOperations interface Subscriptions {
          read is SubscriptionOps.Read<Widget>;
          ${t.op("subscriptionList")} is SubscriptionOps.List<Widget, Response = ArmResponse<ResourceListResult<Other>>>;
        }
        @armResourceOperations interface Tenants {
          read is TenantOps.Read<Widget>;
          ${t.op("tenantList")} is TenantOps.List<Widget, Response = ArmResponse<ResourceListResult<Other>>>;
        }
      `,
      )
      .toEmitDiagnostics(({ subscriptionList, tenantList }) =>
        [subscriptionList, tenantList].map((operation) => ({
          ...responseDiagnostic,
          pos: getSourceLocation(operation).pos,
          end: getSourceLocation(operation).end,
        })),
      );
  });
});

describe("unassociated resource lists", () => {
  const declarations = `
    @armProviderNamespace namespace Microsoft.Test;
    model Widget is ProxyResource<{}> { ...ResourceNameParameter<Widget>; }
    model Other is ProxyResource<{}> { ...ResourceNameParameter<Other>; }
    interface Widgets {
      @get @armResourceRead(Widget)
      @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/widgets/{widgetName}")
      op read(@path subscriptionId: string, @path resourceGroupName: string, @path widgetName: string): Widget;
    }
  `;
  const listRoute = `
    @get @armResourceList(Widget)
    @route("/subscriptions/{subscriptionId}/providers/Microsoft.Test/widgets")
  `;

  it("reports a mismatched subscription list for a resource-group proxy resource", async () => {
    await tester
      .expect(
        t.code`${declarations}
        interface SubscriptionWidgets {
          ${listRoute}
          ${t.op("list")}(@path subscriptionId: string): ResourceListResult<Other>;
        }
      `,
      )
      .toEmitDiagnostics(({ list }) => [
        {
          ...responseDiagnostic,
          pos: getSourceLocation(list).pos,
          end: getSourceLocation(list).end,
        },
      ]);
  });

  it("accepts a matching list without associating it with a different resource", async () => {
    await tester
      .expect(
        `${declarations}
        interface OtherResources {
          @get @armResourceRead(Other)
          @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/others/{otherName}")
          op readOther(@path subscriptionId: string, @path resourceGroupName: string, @path otherName: string): Other;
        }
        interface SubscriptionWidgets {
          ${listRoute}
          op list(@path subscriptionId: string): ResourceListResult<Widget>;
        }
      `,
      )
      .toBeValid();
  });

  it("reports a shared unassociated list only once for multiple resource scopes", async () => {
    await tester
      .expect(
        `${declarations}
        interface TenantWidgets {
          @get @armResourceRead(Widget)
          @route("/providers/Microsoft.Test/widgets/{widgetName}")
          op readTenant(@path widgetName: string): Widget;
        }
        interface SubscriptionWidgets {
          ${listRoute}
          op list(@path subscriptionId: string): ResourceListResult<Other>;
        }
      `,
      )
      .toEmitDiagnostics([responseDiagnostic]);
  });

  it("does not infer resource lists from actions", async () => {
    await tester
      .expect(
        `${declarations}
        @armResourceOperations interface WidgetActions {
          @get @action("items")
          listItems is ArmResourceActionSync<Widget, void, ArmResponse<ResourceListResult<Other>>>;
        }
      `,
      )
      .toBeValid();
  });

  it("does not treat POST operations or explicit actions as unassociated resource lists", async () => {
    await tester
      .expect(
        `${declarations}
        interface WidgetOperations {
          @post @armResourceList(Widget)
          @route("/subscriptions/{subscriptionId}/providers/Microsoft.Test/widgets/schema")
          op schema(@path subscriptionId: string): ResourceListResult<Other>;

          @get @action("status") @armResourceList(Widget)
          @route("/subscriptions/{subscriptionId}/providers/Microsoft.Test/widgets/status")
          op status(@path subscriptionId: string): ResourceListResult<Other>;

          @get @armResourceList(Widget) @armResourceAction(Widget)
          @route("/subscriptions/{subscriptionId}/providers/Microsoft.Test/widgets/endpoints")
          op endpoints(@path subscriptionId: string): ResourceListResult<Other>;
        }
      `,
      )
      .toBeValid();
  });
});

it("preserves resolved lifecycle and list response validation", async () => {
  await tester
    .expect(
      t.code`${models}
      @armResourceOperations interface Widgets {
        @get @armResourceRead(Widget)
        ${t.op("read")}(...ResourceInstanceParameters<Widget>): ArmResponse<Other> | ErrorResponse;
        @put @armResourceCreateOrUpdate(Widget)
        ${t.op("create")}(...ResourceInstanceParameters<Widget>, @bodyRoot body: Widget): ArmResponse<Widget> | ArmCreatedResponse<Other> | ErrorResponse;
        ${t.op("list")} is ArmListBySubscription<Widget, Response = ArmResponse<ResourceListResult<Other>>>;
        @patch @armResourceUpdate(Widget)
        ${t.op("update")}(...ResourceInstanceParameters<Widget>, @bodyRoot body: Widget): ArmResponse<Other> | ErrorResponse;
      }
    `,
    )
    .toEmitDiagnostics(({ read, create, update, list }) =>
      [read, create, update, list].map((operation) => ({
        ...responseDiagnostic,
        pos: getSourceLocation(operation).pos,
        end: getSourceLocation(operation).end,
      })),
    );
});

it("rejects unrelated unregistered success bodies", async () => {
  await tester
    .expect(
      t.code`${models}
      model Unregistered { properties?: { state?: string; }; }
      @armResourceOperations interface Widgets {
        @get @armResourceRead(Widget)
        ${t.op("read")}(...ResourceInstanceParameters<Widget>): ArmResponse<Unregistered>;
        @put @armResourceCreateOrUpdate(Widget)
        ${t.op("create")}(...ResourceInstanceParameters<Widget>, @bodyRoot body: Widget): ArmResponse<Unregistered>;
        ${t.op("list")} is ArmListBySubscription<Widget, Response = ArmResponse<ResourceListResult<Unregistered>>>;
      }
    `,
    )
    .toEmitDiagnostics(({ read, create, list }) =>
      [read, create, list].map((operation) => ({
        ...responseDiagnostic,
        pos: getSourceLocation(operation).pos,
        end: getSourceLocation(operation).end,
      })),
    );
});

it.each([
  "list is ArmListBySubscription<Widget, Response = ArmResponse<ResourceListResult<Other>>>;",
  "@patch @armResourceUpdate(Widget) update(...ResourceInstanceParameters<Widget>, @bodyRoot body: Widget): ArmResponse<Other>;",
])("does not infer a resource occurrence from LIST/PATCH alone: %s", async (operation) => {
  await tester
    .expect(`${models} @armResourceOperations interface Widgets { ${operation} }`)
    .toBeValid();
});

it.each([true, false])(
  "accepts resource subtypes only with discriminated ancestry: %s",
  async (discriminated) => {
    const result = tester.expect(`
      @armProviderNamespace namespace Microsoft.Test;
      ${discriminated ? '@discriminator("kind")' : ""}
      model Widget is ProxyResource<{}> {
        ...ResourceNameParameter<Widget>;
        kind: string;
      }
      model Variant extends Widget { kind: "variant"; }
      @armResourceOperations interface Widgets {
        @get @armResourceRead(Widget)
        read(...ResourceInstanceParameters<Widget>): ArmResponse<Variant>;
      }
    `);
    if (discriminated) {
      await result.toBeValid();
    } else {
      await result.toEmitDiagnostics([responseDiagnostic]);
    }
  },
);

it("ignores non-success response bodies", async () => {
  await tester
    .expect(
      `${models}
      model Failure { @statusCode status: 409; @bodyRoot body: { message: string; }; }
      @armResourceOperations interface Widgets {
        @get @armResourceRead(Widget)
        read(...ResourceInstanceParameters<Widget>): ArmResponse<Widget> | Failure;
      }
    `,
    )
    .toBeValid();
});

it("checks responses of every registered lifecycle operation", async () => {
  await tester
    .expect(
      `${models}
      model Result { value?: string; }
      @route("/first") @armResourceOperations interface First {
        @put @armResourceCreateOrUpdate(Widget)
        create(...ResourceInstanceParameters<Widget>, @bodyRoot body: Widget): ArmResponse<Result>;
      }
      @route("/second") @armResourceOperations interface Second {
        create is ArmResourceCreateOrReplaceSync<Widget>;
      }
    `,
    )
    .toEmitDiagnostics([responseDiagnostic]);
});

it.each(["ArmResponse<Widget[]>", "ArmResponse<{ value: Widget[]; nextLink?: string; }>"])(
  "compares collection item types without requiring paging annotations: %s",
  async (response) => {
    await tester
      .expect(
        `${models}
      @armResourceOperations interface Widgets {
          read is ArmResourceRead<Widget>;
          @get @autoRoute @segmentOf(Widget) @armResourceList(Widget)
          list(...Foundations.SubscriptionScope<Widget>): ${response};
      }
    `,
      )
      .toBeValid();
  },
);

describe("registered resource PUT requests", () => {
  const legacyOperations = `
    @armResourceOperations interface LegacyOps extends Azure.ResourceManager.Legacy.LegacyOperations<
      {...ApiVersionParameter, ...SubscriptionIdParameter, ...ResourceGroupParameter, ...Azure.ResourceManager.Legacy.Provider},
      {@path @segment("widgets") @key widgetName: string;}
    > {}
  `;

  it("checks legacy PUT aliases even when their list-map names collide", async () => {
    await tester
      .expect(
        `${models}
        ${legacyOperations}
        model Input { value?: string; }
        @route("/first") @armResourceOperations interface First {
          create is LegacyOps.CreateOrUpdateAsync<Widget, Request = Input>;
        }
        @route("/second") @armResourceOperations interface Second {
          create is LegacyOps.CreateOrUpdateSync<Widget, Request = Input>;
        }
      `,
      )
      .toEmitDiagnostics([
        requestDiagnostic("Microsoft.Test.Input"),
        requestDiagnostic("Microsoft.Test.Input"),
      ]);
  });

  it("checks the request of every registered PUT", async () => {
    await tester
      .expect(
        t.code`${models}
        model Input { value?: string; }
        @route("/first") @armResourceOperations interface First {
          @put @armResourceCreateOrUpdate(Widget)
          ${t.op("create")}(...ResourceInstanceParameters<Widget>, @bodyRoot body: Input): ArmResponse<Widget>;
        }
        @route("/second") @armResourceOperations interface Second {
          create is ArmResourceCreateOrReplaceSync<Widget>;
        }
      `,
      )
      .toEmitDiagnostics(({ create }) => [
        {
          ...requestDiagnostic("Microsoft.Test.Input"),
          pos: getSourceLocation(create).pos,
          end: getSourceLocation(create).end,
        },
      ]);
  });

  it("reports once for duplicate registrations of the same resource operation", async () => {
    await tester
      .expect(
        `${models}
        model Input { value?: string; }
        @armResourceOperations interface Widgets {
          @put @armResourceCreateOrUpdate(Widget) @armResourceCreateOrUpdate(Widget)
          create(...ResourceInstanceParameters<Widget>, @bodyRoot body: Input): ArmResponse<Widget>;
        }
      `,
      )
      .toEmitDiagnostics([requestDiagnostic("Microsoft.Test.Input")]);
  });

  it("accepts a legacy PUT using its canonical resource", async () => {
    await tester
      .expect(
        `${models}
        ${legacyOperations}
        @armResourceOperations interface Widgets {
          create is LegacyOps.CreateOrUpdateAsync<Widget>;
        }
      `,
      )
      .toBeValid();
  });

  it("ignores non-PUT createOrUpdate operations for PUT request checks", async () => {
    await tester
      .expect(
        `${models}
        @armResourceOperations interface Widgets {
          @post @armResourceCreateOrUpdate(Widget)
          create(...ResourceInstanceParameters<Widget>, @bodyRoot body: Other): ArmResponse<Widget>;
        }
      `,
      )
      .toBeValid();
  });

  it.each([
    ["@multipartBody body: { part: HttpPart<Other> }", "multipart body"],
    ["@body body: File", "TypeSpec.Http.File<string, bytes>"],
  ])("rejects non-single PUT request bodies: %s", async (parameter, expectedRequest) => {
    await tester
      .expect(
        t.code`${models}
          @armResourceOperations interface Widgets {
            @put @armResourceCreateOrUpdate(Widget)
            ${t.op("create")}(...ResourceInstanceParameters<Widget>, ${parameter}): ArmResponse<Widget>;
          }
        `,
      )
      .toEmitDiagnostics(({ create }) => [
        {
          ...requestDiagnostic(expectedRequest),
          pos: getSourceLocation(create).pos,
          end: getSourceLocation(create).end,
        },
      ]);
  });

  it("accepts the standard synchronous PUT template", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace namespace Microsoft.Test;
        model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface Widgets {
          create is ArmResourceCreateOrReplaceSync<Widget>;
        }
      `,
      )
      .toBeValid();
  });

  it.each(["@body", "@bodyRoot"])(
    "compares a %s request with the canonical resource",
    async (body) => {
      await tester
        .expect(
          t.code`${models}
        model Input { value?: string; }
        @armResourceOperations interface Widgets {
          @put @armResourceCreateOrUpdate(Widget)
          ${t.op("create")}(...ResourceInstanceParameters<Widget>, ${body} body: Input):
            ArmResponse<Widget> | ArmCreatedResponse<Widget> | ErrorResponse;
        }
      `,
        )
        .toEmitDiagnostics(({ create }) => [
          {
            ...requestDiagnostic("Microsoft.Test.Input"),
            pos: getSourceLocation(create).pos,
            end: getSourceLocation(create).end,
          },
        ]);
    },
  );

  it.each(["", ", @body body: void", ", @header token: string, @query filter?: string"])(
    "requires a PUT request independently of response bodies: %s",
    async (parameters) => {
      await tester
        .expect(
          `${models}
        @armResourceOperations interface Widgets {
          @put @armResourceCreateOrUpdate(Widget)
          create(...ResourceInstanceParameters<Widget>${parameters}): void;
        }
      `,
        )
        .toEmitDiagnostics([
          {
            code,
            severity: "warning",
            message: "ARM PUT operations must have a request body.",
          },
        ]);
    },
  );

  it.each([
    "model Input { common?: string; }",
    "model Input is Widget;",
    "model Input extends Widget {}",
    "model Input { ...Widget; }",
  ])("rejects a distinct request declaration: %s", async (declaration) => {
    await tester
      .expect(
        `${models}
        ${declaration}
        @armResourceOperations interface Widgets {
          @put @armResourceCreateOrUpdate(Widget)
          create(...ResourceInstanceParameters<Widget>, @bodyRoot body: Input): ArmResponse<Widget>;
        }
      `,
      )
      .toEmitDiagnostics([requestDiagnostic("Microsoft.Test.Input")]);
  });

  it("recovers the resource from an implicit request body", async () => {
    await tester
      .expect(
        `${models}
        alias Input = Widget;
        @armResourceOperations interface Widgets {
          @put @armResourceCreateOrUpdate(Widget)
          create(...ResourceInstanceParameters<Widget>, ...Input): ArmResponse<Widget>;
        }
      `,
      )
      .toBeValid();
  });

  it("accepts the asynchronous standard template", async () => {
    await tester
      .expect(
        `${models}
        @armResourceOperations interface Widgets {
          create is ArmResourceCreateOrReplaceAsync<Widget>;
        }
      `,
      )
      .toBeValid();
  });

  it("rejects a scalar request instead of mistaking it for an absent body", async () => {
    await tester
      .expect(
        `${models}
        @armResourceOperations interface Widgets {
          @put @armResourceCreateOrUpdate(Widget)
          create(...ResourceInstanceParameters<Widget>, @body body: string): ArmResponse<Widget>;
        }
      `,
      )
      .toEmitDiagnostics([requestDiagnostic("string")]);
  });

  it("honors Create visibility without confusing PATCH input with the resource", async () => {
    await tester
      .expect(
        `${models}
        model WidgetPatch { tags?: Record<string>; properties?: { updateOnly?: string; }; }
        @armResourceOperations interface Widgets {
          @parameterVisibility(Lifecycle.Create)
          create is ArmResourceCreateOrReplaceSync<Widget>;
          update is ArmCustomPatchSync<Widget, PatchModel = WidgetPatch>;
        }
      `,
      )
      .toBeValid();
  });

  it("compares the request even without a response body", async () => {
    await tester
      .expect(
        `${models}
          @armResourceOperations interface Widgets {
            @put @armResourceCreateOrUpdate(Widget)
            create(...ResourceInstanceParameters<Widget>, @bodyRoot body: Other): void;
          }
        `,
      )
      .toEmitDiagnostics([requestDiagnostic("Microsoft.Test.Other")]);
  });

  it("reports independent request and response violations against the same resource", async () => {
    await tester
      .expect(
        `${models}
        @armResourceOperations interface Widgets {
          @put @armResourceCreateOrUpdate(Widget)
          create(...ResourceInstanceParameters<Widget>, @bodyRoot body: Other):
            ArmResponse<Other> | ErrorResponse;
        }
      `,
      )
      .toEmitDiagnostics([requestDiagnostic("Microsoft.Test.Other"), responseDiagnostic]);
  });
});
