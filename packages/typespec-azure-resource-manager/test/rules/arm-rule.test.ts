import { Tester } from "#test/tester.js";
import { paramMessage, type Model } from "@typespec/compiler";
import { createLinterRuleTester } from "@typespec/compiler/testing";
import { describe, expect, it } from "vitest";
import { createArmRule } from "../../src/rules/arm-rule.js";

describe("createArmRule", () => {
  it("dispatches resolved resource, resource operation, and provider hooks", async () => {
    const events: string[] = [];
    const visitedOperations: string[] = [];

    const rule = createArmRule({
      name: "test-arm-hooks",
      severity: "warning",
      description: "Test ARM hooks",
      messages: {
        default: paramMessage`${"summary"}`,
      },
      create(context) {
        let targetModel: Model | undefined;
        return {
          armProvider(provider) {
            events.push(`armProvider:${provider.resources?.length ?? 0}`);
          },
          armResource(resource, provider) {
            targetModel = resource.type;
            expect(provider.resources).toContain(resource);
            events.push(`armResource:${resource.resourceName}`);
          },
          armResourceOperation(operation, resource) {
            expect(resource.type).toBe(targetModel);
            visitedOperations.push(`${resource.resourceName}:${operation.kind}:${operation.name}`);
          },
          armProviderOperation(operation) {
            events.push(`armProviderOperation:${operation.name}`);
          },
          exit() {
            if (targetModel) {
              context.reportDiagnostic({
                target: targetModel,
                format: { summary: events.join(",") },
              });
            }
          },
        };
      },
    });

    const runner = await Tester.createInstance();
    const tester = createLinterRuleTester(runner, rule, "test-lib");
    await tester
      .expect(
        `
        @armProviderNamespace
        @service
        namespace Microsoft.Contoso;

        model Widget is TrackedResource<WidgetProperties> {
          ...ResourceNameParameter<Widget>;
        }
        model WidgetProperties {
          state?: string;
        }
        model Unused is TrackedResource<{}> {
          ...ResourceNameParameter<Unused>;
        }

        @armResourceOperations
        interface Widgets {
          get is ArmResourceRead<Widget>;
          createOrUpdate is ArmResourceCreateOrReplaceSync<Widget>;
          update is ArmCustomPatchSync<
            Widget,
            Azure.ResourceManager.Foundations.ResourceUpdateModel<Widget, WidgetProperties>
          >;
          delete is ArmResourceDeleteSync<Widget>;
          checkExistence is ArmResourceCheckExistence<Widget>;
          list is ArmResourceListByParent<Widget>;
          move is ArmResourceActionSync<Widget, void, void>;
        }

        @armResourceOperations
        interface ProviderOperations {
          checkName is ArmProviderActionSync<Request = void, Response = void>;
        }
      `,
      )
      .toEmitDiagnostics({
        code: "test-lib/test-arm-hooks",
        message: "armProvider:1,armResource:Widget,armProviderOperation:checkName",
      });

    expect(visitedOperations).toEqual([
      "Widget:read:get",
      "Widget:createOrUpdate:createOrUpdate",
      "Widget:update:update",
      "Widget:delete:delete",
      "Widget:checkExistence:checkExistence",
      "Widget:list:list",
      "Widget:action:move",
    ]);
  });

  it("visits operations for each resolved resource occurrence with only armResourceOperation subscribed", async () => {
    const visited: string[] = [];
    const rule = createArmRule({
      name: "test-arm-resource-operations",
      severity: "warning",
      description: "Test resource operation ownership",
      messages: { default: "unused" },
      create() {
        return {
          armResourceOperation(operation, resource) {
            visited.push(`${resource.resourceInstancePath}:${operation.name}`);
          },
        };
      },
    });

    const runner = await Tester.createInstance();
    const tester = createLinterRuleTester(runner, rule, "test-lib");
    await tester
      .expect(
        `
        @armProviderNamespace
        @service
        namespace Microsoft.Contoso;

        model Widget is ProxyResource<{}> {
          ...ResourceNameParameter<Widget>;
        }

        interface Widgets {
          @route("/subscriptions/{subscriptionId}/providers/Microsoft.Contoso/widgets/{widgetName}")
          @get @armResourceRead(Widget)
          subscription(@path subscriptionId: string, @path widgetName: string): Widget;

          @route("/providers/Microsoft.Contoso/widgets/{widgetName}")
          @get @armResourceRead(Widget)
          tenant(@path widgetName: string): Widget;

          @route("/providers/Microsoft.Contoso/widgets")
          @get @armResourceList(Widget, "Widget")
          list(): Widget[];
        }
      `,
      )
      .toBeValid();

    expect(visited.sort()).toEqual(
      [
        "/subscriptions/{subscriptionId}/providers/Microsoft.Contoso/widgets/{widgetName}:subscription",
        "/subscriptions/{subscriptionId}/providers/Microsoft.Contoso/widgets/{widgetName}:list",
        "/providers/Microsoft.Contoso/widgets/{widgetName}:tenant",
        "/providers/Microsoft.Contoso/widgets/{widgetName}:list",
      ].sort(),
    );
  });

  it("composes root, standard semantic listeners, async exit, and rule options", async () => {
    const events: string[] = [];

    const rule = createArmRule({
      name: "test-arm-compose",
      severity: "warning",
      description: "Test ARM rule composition",
      async: true,
      defaultOptions: { tag: "ok" },
      messages: {
        default: paramMessage`${"summary"}`,
      },
      create(context) {
        let targetModel: Model | undefined;
        return {
          root() {
            events.push("root");
          },
          armResource(resource) {
            events.push(`armResource:${resource.resourceName}`);
          },
          model(model) {
            if (model.name === "WidgetProperties") {
              targetModel = model;
              events.push(`model:${model.name}`);
            }
          },
          async exit() {
            await Promise.resolve();
            events.push("exit");
            if (targetModel) {
              context.reportDiagnostic({
                target: targetModel,
                format: { summary: `${context.options.tag}:${events.join(",")}` },
              });
            }
          },
        };
      },
    });

    const runner = await Tester.createInstance();
    const tester = createLinterRuleTester(runner, rule, "test-lib");
    await tester
      .expect(
        `
        @armProviderNamespace
        @service
        namespace Microsoft.Contoso;

        model Widget is TrackedResource<WidgetProperties> {
          ...ResourceNameParameter<Widget>;
        }
        model WidgetProperties {
          state?: string;
        }

        @armResourceOperations
        interface Widgets {
          get is ArmResourceRead<Widget>;
        }
      `,
      )
      .toEmitDiagnostics({
        code: "test-lib/test-arm-compose",
        message: "ok:root,armResource:Widget,model:WidgetProperties,exit",
      });
    expect(events).toEqual(["root", "armResource:Widget", "model:WidgetProperties", "exit"]);
  });
});
