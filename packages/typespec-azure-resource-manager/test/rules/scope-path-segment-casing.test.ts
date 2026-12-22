import { Tester } from "#test/tester.js";
import { getSourceLocation } from "@typespec/compiler";
import {
  createLinterRuleTester,
  type LinterRuleTester,
  type TesterInstance,
} from "@typespec/compiler/testing";

import { beforeEach, it } from "vitest";
import { scopePathSegmentCasingRule } from "../../src/rules/scope-path-segment-casing.js";

let runner: TesterInstance;
let tester: LinterRuleTester;

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    scopePathSegmentCasingRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

async function checkPath(path: string, mismatches: [string, string][]) {
  await tester
    .expect(
      `
      @service namespace Microsoft.Contoso;
      @get @route("${path}")
      op /*target*/read(): void;
      `,
    )
    .toEmitDiagnostics(({ target }) =>
      mismatches.map(([actual, expected]) => ({
        code: "@azure-tools/typespec-azure-resource-manager/scope-path-segment-casing",
        severity: "warning",
        message: `The path segment ${actual} should be ${expected}.`,
        pos: getSourceLocation(target).pos,
        end: getSourceLocation(target).end,
      })),
    );
}

function readTemplateFixture(index: 0 | 1) {
  const examples = [
    `model CustomBase {
  ...CommonTypes.ApiVersionParameter;
  ...CommonTypes.SubscriptionIdParameter;
  @path @segment("resourcegroups") resourceGroupName: string;
}

@armResourceOperations
interface Widgets {
  read is ArmResourceRead<Widget, BaseParameters = CustomBase>;
}
`,
    `model CustomBase {
  ...CommonTypes.ApiVersionParameter;
  ...CommonTypes.SubscriptionIdParameter;
  @path @segment("resourceGroups") resourceGroupName: string;
}

@armResourceOperations
interface Widgets {
  read is ArmResourceRead<Widget, BaseParameters = CustomBase>;
}
`,
  ];
  return `
          @service @armProviderNamespace namespace Microsoft.Contoso;
          model WidgetProperties {}
          model Widget is ProxyResource<WidgetProperties> {
            ...ResourceNameParameter<Resource = Widget, KeyName = "widgetName", SegmentName = "widgets">;
          }
          interface Operations extends Azure.ResourceManager.Operations {}
          ${examples[index].replace("read is", "/*target*/read is")}
        `;
}

it("reports noncanonical subscriptions without provider metadata when enabled", async () => {
  await checkPath("/Subscriptions", [["Subscriptions", "subscriptions"]]);
});

it("reports noncanonical resourceGroups", async () => {
  await checkPath("/subscriptions/resourcegroups", [["resourcegroups", "resourceGroups"]]);
});

it("reports both noncanonical scope segments at the operation", async () => {
  await checkPath("/SUBSCRIPTIONS/RESOURCEGROUPS", [
    ["SUBSCRIPTIONS", "subscriptions"],
    ["RESOURCEGROUPS", "resourceGroups"],
  ]);
});

it("checks a later noncanonical occurrence after a canonical occurrence", async () => {
  await checkPath("/subscriptions/Subscriptions", [["Subscriptions", "subscriptions"]]);
});

it("reports each repeated noncanonical occurrence", async () => {
  await checkPath("/Subscriptions/Subscriptions", [
    ["Subscriptions", "subscriptions"],
    ["Subscriptions", "subscriptions"],
  ]);
});

it("accepts canonical scope segments", async () => {
  await tester
    .expect(
      `
      @service namespace Microsoft.Contoso;
      @get @route("/subscriptions/resourceGroups")
      op read(): void;
    `,
    )
    .toBeValid();
});

it("accepts a concrete alias that corrects the template source route", async () => {
  await tester
    .expect(
      `
      @service namespace Microsoft.Contoso;
      @get @route("/Subscriptions/{id}")
      op Read<T>(@path id: T): void;

      @route("/subscriptions/{id}")
      op read is Read<string>;
    `,
    )
    .toBeValid();
});

it("reports an uncorrected concrete alias only once at the alias", async () => {
  await tester
    .expect(
      `
      @service namespace Microsoft.Contoso;
      @get @route("/Subscriptions/{id}")
      op Read<T>(@path id: T): void;

      op /*target*/read is Read<string>;
    `,
    )
    .toEmitDiagnostics(({ target }) => ({
      code: "@azure-tools/typespec-azure-resource-manager/scope-path-segment-casing",
      severity: "warning",
      message: "The path segment Subscriptions should be subscriptions.",
      pos: getSourceLocation(target).pos,
      end: getSourceLocation(target).end,
    }));
});

it("reports an endpoint inherited from a generic interface", async () => {
  await tester
    .expect(
      `
      @service namespace Microsoft.Contoso;
      interface Reads<T> {
        @get /*target*/read(@path id: string): T;
      }

      @route("/Subscriptions/{id}")
      interface Widgets extends Reads<string> {}
    `,
    )
    .toEmitDiagnostics(({ target }) => ({
      code: "@azure-tools/typespec-azure-resource-manager/scope-path-segment-casing",
      severity: "warning",
      message: "The path segment Subscriptions should be subscriptions.",
      pos: getSourceLocation(target).pos,
      end: getSourceLocation(target).end,
    }));
});

it("preserves each incorrect occurrence on independent inherited endpoints", async () => {
  await tester
    .expect(
      `
      @service namespace Microsoft.Contoso;
      interface Reads<T> {
        @get /*target*/read(@path id: string): T;
      }

      @route("/Subscriptions/{id}/RESOURCEGROUPS")
      interface Widgets extends Reads<string> {}

      @route("/Subscriptions/{id}/gadgets")
      interface Gadgets extends Reads<string> {}
    `,
    )
    .toEmitDiagnostics(({ target }) =>
      [
        ["Subscriptions", "subscriptions"],
        ["RESOURCEGROUPS", "resourceGroups"],
        ["Subscriptions", "subscriptions"],
      ].map(([actual, expected]) => ({
        code: "@azure-tools/typespec-azure-resource-manager/scope-path-segment-casing",
        severity: "warning",
        message: `The path segment ${actual} should be ${expected}.`,
        pos: getSourceLocation(target).pos,
        end: getSourceLocation(target).end,
      })),
    );
});

it("accepts collection names that only share a reserved prefix", async () => {
  await tester
    .expect(
      `
      @service namespace Microsoft.Contoso;
      @get @route("/SubscriptionsHistory/resourceGroups")
      op read(): void;
    `,
    )
    .toBeValid();
});

it("does not check path parameter identifiers", async () => {
  await tester
    .expect(
      `
      @service namespace Microsoft.Contoso;
      @get @route("/{Subscriptions}/{RESOURCEGROUPS}")
      op read(@path Subscriptions: string, @path RESOURCEGROUPS: string): void;
    `,
    )
    .toBeValid();
});

it("validates the standard incorrect standard ARM template example", async () => {
  await tester.expect(await readTemplateFixture(0)).toEmitDiagnostics(({ target }) => ({
    code: "@azure-tools/typespec-azure-resource-manager/scope-path-segment-casing",
    severity: "warning",
    message: "The path segment resourcegroups should be resourceGroups.",
    pos: getSourceLocation(target).pos,
    end: getSourceLocation(target).end,
  }));
});

it("validates the standard correct standard ARM template example", async () => {
  await tester.expect(await readTemplateFixture(1)).toBeValid();
});
