import { Tester } from "#test/tester.js";
import { paramMessage, type Model } from "@typespec/compiler";
import { createLinterRuleTester } from "@typespec/compiler/testing";
import { describe, expect, it } from "vitest";
import { createArmRule } from "../../src/rules/arm-rule.js";

describe("createArmRule", () => {
  it("dispatches armResource, armProvider, resolvedArmResource, and armProviderOperation hooks", async () => {
    const events: string[] = [];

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
          armResource(resource, allResources) {
            targetModel = resource.typespecType;
            events.push(`armResource:${resource.name}(${allResources.length})`);
          },
          armProvider(provider) {
            events.push(`armProvider:${provider.resources?.length ?? 0}`);
          },
          resolvedArmResource(resource) {
            events.push(`resolvedArmResource:${resource.resourceName}`);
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

        @armResourceOperations
        interface Widgets {
          get is ArmResourceRead<Widget>;
          createOrUpdate is ArmResourceCreateOrReplaceAsync<Widget>;
        }

        @armResourceOperations
        interface ProviderOperations {
          checkName is ArmProviderActionSync<Request = void, Response = void>;
        }
      `,
      )
      .toEmitDiagnostics({
        code: "test-lib/test-arm-hooks",
        message:
          "armResource:Widget(1),armProvider:1,resolvedArmResource:Widget,armProviderOperation:checkName",
      });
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
            events.push(`armResource:${resource.name}`);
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
      `,
      )
      .toEmitDiagnostics({
        code: "test-lib/test-arm-compose",
        message: "ok:root,armResource:Widget,model:WidgetProperties,exit",
      });
    expect(events).toEqual(["root", "armResource:Widget", "model:WidgetProperties", "exit"]);
  });
});
