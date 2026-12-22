import { $linter } from "@azure-tools/typespec-azure-core";
import { createLinterRuleTester } from "@typespec/compiler/testing";
import { it } from "vitest";

import { Tester } from "../tester.js";

it("accepts a named generic response declared by Azure Resource Manager", async () => {
  const runner = await Tester.createInstance();
  const tester = createLinterRuleTester(
    runner,
    $linter.rules!.find((rule) => rule.name === "no-unnamed-types")!,
    "@azure-tools/typespec-azure-core",
  );
  await tester
    .expect(
      `
      @service @armProviderNamespace("Microsoft.Contoso") namespace Microsoft.Contoso;
      @get op read(): ArmOperationStatus;
    `,
    )
    .toBeValid();
});

it.each(["ArmResourceRead", "ArmListBySubscription"])(
  "accepts standard %s payload names without naming the HTTP envelope",
  async (operation) => {
    const runner = await Tester.createInstance();
    const tester = createLinterRuleTester(
      runner,
      $linter.rules!.find((rule) => rule.name === "no-unnamed-types")!,
      "@azure-tools/typespec-azure-core",
    );
    await tester
      .expect(
        `
      @service @armProviderNamespace("Microsoft.Contoso") namespace Microsoft.Contoso;
      model WidgetProperties { name: string; }
      model Widget is TrackedResource<WidgetProperties> {
        ...ResourceNameParameter<Widget>;
      }
      @armResourceOperations interface Widgets {
        read is ${operation}<Widget>;
      }
    `,
      )
      .toBeValid();
  },
);

it.each([false, true])("checks customized ARM read responses; named payload: %s", async (named) => {
  const runner = await Tester.createInstance();
  const tester = createLinterRuleTester(
    runner,
    $linter.rules!.find((rule) => rule.name === "no-unnamed-types")!,
    "@azure-tools/typespec-azure-core",
  );
  const expectation = tester.expect(`
    @service
    @armProviderNamespace("Microsoft.Contoso")
    namespace Microsoft.Contoso;

    model WidgetProperties { value: string; }
    model Widget is TrackedResource<WidgetProperties> {
      ...ResourceNameParameter<Widget>;
    }
    model WidgetResponse extends Widget { etag: string; }

    @armResourceOperations
    interface Widgets {
      get is ArmResourceRead<
        Widget,
        Response = /*target*/{
          @statusCode status: 200;
          ...${named ? "WidgetResponse" : "Widget"};
          ${named ? "" : "etag: string;"}
        }
      >;
    }
  `);
  if (named) {
    await expectation.toBeValid();
  } else {
    await expectation.toEmitDiagnostics((x) => ({
      code: "@azure-tools/typespec-azure-core/no-unnamed-types",
      message: "Anonymous model should be defined as a named model declaration.",
      pos: x.pos.target.pos,
    }));
  }
});

it.each(["ArmResourceActionSync", "ArmResourceActionAsync"])(
  "requires named request bodies in %s",
  async (action) => {
    const runner = await Tester.createInstance();
    const tester = createLinterRuleTester(
      runner,
      $linter.rules!.find((rule) => rule.name === "no-unnamed-types")!,
      "@azure-tools/typespec-azure-core",
    );
    const fixture = (body: string) => `
      using Azure.Core;
      @armProviderNamespace namespace Microsoft.Contoso;
      model Widget is TrackedResource<WidgetProperties> {
        ...ResourceNameParameter<Widget>;
      }
      model WidgetProperties {
        @visibility(Lifecycle.Read) provisioningState?: ProvisioningState;
      }
      @lroStatus union ProvisioningState { string, ResourceProvisioningState }
      model Request { name: string; }
      model Result { result: string; }
      @armResourceOperations interface Widgets {
        action is ${action}<Widget, ${body}, Result>;
      }
    `;

    await tester.expect(fixture("{ name: string; }")).toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-core/no-unnamed-types",
      message: "Anonymous model should be defined as a named model declaration.",
    });
    await tester.expect(fixture("Request")).toBeValid();
  },
);
