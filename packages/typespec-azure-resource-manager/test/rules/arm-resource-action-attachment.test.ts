import { LinterRuleTester, createLinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";

import { Tester } from "#test/tester.js";

import { armResourceActionAttachmentRule } from "../../src/rules/arm-resource-action-attachment.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    armResourceActionAttachmentRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

const code = "@azure-tools/typespec-azure-resource-manager/arm-resource-action-attachment";
const widgetPath =
  "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Foo/widgets/{widgetName}";

function spec(operations: string, routedOperations: string = "") {
  return `
    @armProviderNamespace @service namespace Microsoft.Foo {
      model Widget is TrackedResource<{}> {
        ...ResourceNameParameter<Widget>;
      }

      @parentResource(Widget)
      model Gadget is ProxyResource<{}> {
        ...ResourceNameParameter<Gadget>;
      }

      model PathParams {
        @path subscriptionId: string;
        @path resourceGroupName: string;
        @path widgetName: string;
      }

      @armResourceOperations
      interface Widgets {
        get is ArmResourceRead<Widget>;
        ${operations}
      }

      interface WidgetRoutedOperations {
        ${routedOperations}
      }

      @armResourceOperations
      interface Gadgets {
        get is ArmResourceRead<Gadget>;
      }
    }
  `;
}

function routedAction(route: string, verb: string = "post", params: string = "") {
  return spec(
    "",
    `
    @armResourceAction(Widget)
    @${verb}
    @route("${route}")
    doIt(...ApiVersionParameter, ...PathParams, ${params}): ArmResponse<void> | ErrorResponse;
  `,
  );
}

describe("arm-resource-action-attachment", () => {
  it("emits when an action route has a type/{name} pair beyond the resource instance path", async () => {
    await tester
      .expect(
        routedAction(
          `${widgetPath}/gadgets/{gadgetName}/restart`,
          "post",
          "@path gadgetName: string",
        ),
      )
      .toEmitDiagnostics({
        code,
        message:
          "The action should be attached to the appropriate resource. The operation path contains the resource segment 'gadgets/{gadgetName}' beyond the instance path of resource 'Widget'. Correct the path, or attach the action operation to the appropriate resource, creating intermediate resources if necessary.",
      });
  });

  it("emits for extra resource segments added through action template parameters", async () => {
    await tester
      .expect(
        spec(
          `restart is ArmResourceActionSync<Widget, void, OkResponse, Parameters = {
            @path @segment("gadgets") gadgetName: string;
          }>;`,
        ),
      )
      .toEmitDiagnostics({
        code,
        message: /resource segment 'gadgets\/\{gadgetName\}'/,
      });
  });

  it("reports the last type/{name} pair when there are several", async () => {
    await tester
      .expect(
        routedAction(
          `${widgetPath}/gadgets/{gadgetName}/parts/{partName}/restart`,
          "post",
          "@path gadgetName: string, @path partName: string",
        ),
      )
      .toEmitDiagnostics({
        code,
        message: /resource segment 'parts\/\{partName\}'/,
      });
  });

  it("is valid for actions attached to the correct resource", async () => {
    await tester
      .expect(
        spec(`restart is ArmResourceActionSync<Widget, void, OkResponse>;`) +
          `
          namespace Microsoft.Foo {
            @armResourceOperations
            interface GadgetActions {
              restart is ArmResourceActionSync<Gadget, void, OkResponse>;
            }
          }
          `,
      )
      .toBeValid();
  });

  it("is valid for routed actions with no extra resource segments", async () => {
    await tester.expect(routedAction(`${widgetPath}/restart`)).toBeValid();
  });

  it("is valid for non-POST actions with extra resource segments", async () => {
    await tester
      .expect(
        routedAction(
          `${widgetPath}/gadgets/{gadgetName}/restart`,
          "get",
          "@path gadgetName: string",
        ),
      )
      .toBeValid();
  });

  it("is valid for fixed singleton and literal-only suffixes", async () => {
    await tester.expect(routedAction(`${widgetPath}/confirmations/password/restart`)).toBeValid();
  });

  it("is valid when a parameter follows the action segment", async () => {
    await tester
      .expect(routedAction(`${widgetPath}/restart/{mode}`, "post", "@path mode: string"))
      .toBeValid();
  });

  it("is valid for provider and collection actions", async () => {
    await tester
      .expect(
        spec(
          `checkName is ArmProviderActionSync<{}, {}, SubscriptionActionScope>;`,
          `
          @armResourceCollectionAction
          @post
          @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Foo/widgets/validate")
          validate(...ApiVersionParameter, @path subscriptionId: string, @path resourceGroupName: string): ArmResponse<void> | ErrorResponse;
          `,
        ),
      )
      .toBeValid();
  });

  it("is valid for actions on routes unrelated to the resource", async () => {
    await tester
      .expect(
        routedAction(
          "/subscriptions/{subscriptionId}/providers/Microsoft.Foo/locations/{location}/things/{thingName}/restart",
          "post",
          "@path location: string, @path thingName: string",
        ).replace("...PathParams,", "@path subscriptionId: string,"),
      )
      .toBeValid();
  });
});
