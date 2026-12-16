import { getSourceLocation } from "@typespec/compiler";
import { createLinterRuleTester, t, type LinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, expect, it } from "vitest";
import { csharpModelSuffixRule } from "../../src/rules/csharp-model-suffix.js";
import { ArmTesterWithService, SimpleTesterWithService } from "../tester.js";

const libraryName = "@azure-tools/typespec-client-generator-core";
const code = `${libraryName}/csharp-model-suffix`;
let tester: LinterRuleTester;

beforeEach(async () => {
  tester = createLinterRuleTester(
    await ArmTesterWithService.createInstance(),
    csharpModelSuffixRule,
    libraryName,
  );
});

it("reports a nested configuration model on the management surface", async () => {
  await tester
    .expect(
      t.code`
      model ${t.model("WidgetSettingsData")} { size: int32; }
      model Result { settings: WidgetSettingsData; }
      @get @route("/settings") op read(): Result;
    `,
    )
    .toEmitDiagnostics(({ WidgetSettingsData }) => ({
      code,
      severity: "warning",
      file: /main\.tsp$/,
      pos: getSourceLocation(WidgetSettingsData).pos,
      end: getSourceLocation(WidgetSettingsData).end,
      message:
        "Management-plane model 'WidgetSettingsData' ends with 'Data' but has no established ARM resource-data role. Choose a descriptive name appropriate to its contract, check for C# naming collisions, and use a C#-scoped @clientName override. Do not change inheritance or the wire contract to satisfy this rule.",
    }));
});

it.each([
  ['@clientName("WidgetSettingsData", "csharp") model Settings { size: int32; }', "Settings"],
  ['@clientName("WidgetSettingsData") model Settings { size: int32; }', "Settings"],
  [
    '@clientName("WidgetSettings", "java") model WidgetSettingsData { size: int32; }',
    "WidgetSettingsData",
  ],
])("checks the effective C# name: %s", async (declaration, name) => {
  await tester
    .expect(`${declaration} @get @route("/settings") op read(): ${name};`)
    .toEmitDiagnostics({ code, message: /model 'WidgetSettingsData'/ });
});

it("accepts a C#-only override removing the suffix", async () => {
  await tester
    .expect(
      `
    @clientName("WidgetSettings", "csharp") model WidgetSettingsData { size: int32; }
    @get @route("/settings") op read(): WidgetSettingsData;
  `,
    )
    .toBeValid();
});

it("accepts Metadata rather than treating it as a separate Data word", async () => {
  await tester
    .expect(
      `
    model ResourceMetadata { value: string; }
    model Settings { metadata: ResourceMetadata; }
    @get @route("/settings") op read(): Settings;
  `,
    )
    .toBeValid();
});

it.each(["TrackedResource", "ProxyResource", "ExtensionResource"])(
  "accepts registered %s resource data and transitive subtypes, including request bodies",
  async (base) => {
    await tester
      .expect(
        `
      model WidgetProperties { size?: int32; }
      model WidgetData is ${base}<WidgetProperties> {
        ...ResourceNameParameter<WidgetData>;
      }
      model SpecialWidgetData extends WidgetData {}
      model MoreSpecialWidgetData extends SpecialWidgetData {}
      @armResourceOperations interface Widgets { get is ArmResourceRead<WidgetData>; }
      @post @route("/inspect")
      op inspect(@bodyRoot body: MoreSpecialWidgetData): WidgetData;
    `,
      )
      .toBeValid();
  },
);

it("does not infer resource data from a base name or resource-shaped properties", async () => {
  await tester
    .expect(
      `
    model Resource { id: string; name: string; type: string; }
    model WidgetData extends Resource { location: string; tags: Record<string>; }
    @get @route("/settings") op read(): WidgetData;
  `,
    )
    .toEmitDiagnostics({ code, message: /model 'WidgetData'/ });
});

it("accepts custom registered ARM resources without assuming their CLR base", async () => {
  await tester
    .expect(
      `
    @Azure.ResourceManager.Legacy.customAzureResource
    model CustomData {
      @key("customName") @segment("customs") name: string;
      @visibility(Lifecycle.Read) id: string;
    }
    @armResourceOperations interface Customs { get is ArmResourceRead<CustomData>; }
  `,
    )
    .toBeValid();
});

it("excludes virtual ARM resources and their transitive subtypes", async () => {
  await tester
    .expect(
      `
    @armVirtualResource("Microsoft.External")
    model VirtualData { @path @key("virtualName") @segment("resources") name: string; }
    model DerivedData extends VirtualData {}
    @get @route("/resources") op read(): DerivedData;
  `,
    )
    .toBeValid();
});

it("keeps resource exemptions specific to Data, not Operation", async () => {
  await tester
    .expect(
      `
    model WidgetOperation is TrackedResource<{}> {
      ...ResourceNameParameter<WidgetOperation>;
    }
    @armResourceOperations interface Widgets { get is ArmResourceRead<WidgetOperation>; }
  `,
    )
    .toEmitDiagnostics({ code, message: /C# model name 'WidgetOperation'/ });
});

it("does not require a Data suffix on registered resources", async () => {
  await tester
    .expect(
      `
    model Widget is ProxyResource<{}> { ...ResourceNameParameter<Widget>; }
    @armResourceOperations interface Widgets { get is ArmResourceRead<Widget>; }
  `,
    )
    .toBeValid();
});

it("checks both suffixes with their different reachability on one ARM service", async () => {
  await tester
    .expect(
      `
    model UnusedOperation { value: string; }
    model UnusedData { value: string; }
    model SettingsData { value: string; }
    @get @route("/settings") op read(): SettingsData;
  `,
    )
    .toEmitDiagnostics([
      { code, message: /C# model name 'UnusedOperation'/ },
      { code, message: /Management-plane model 'SettingsData'/ },
    ]);
});

it("excludes unused models and C# internal models and operations", async () => {
  await tester
    .expect(
      `
    model UnusedData { value: string; }
    @access(Access.internal, "csharp") model InternalData { value: string; }
    model PrivateOperationData { value: string; }
    @get @route("/internal") op read(): InternalData;
    @access(Access.internal, "csharp")
    @get @route("/private") op privateRead(): PrivateOperationData;
  `,
    )
    .toBeValid();
});

it.each([
  '@get @route("/settings") op read(): Result;',
  '@post @route("/settings") op write(@body body: Result): void;',
])("reports inherited models and property types from operation roots: %s", async (operation) => {
  await tester
    .expect(
      `
    model SettingsData { value: string; }
    model BaseData { settings: SettingsData; }
    model Result extends BaseData {}
    ${operation}
  `,
    )
    .toEmitDiagnostics([
      { code, message: /model 'BaseData'/ },
      { code, message: /model 'SettingsData'/ },
    ]);
});

it("does not expose unused concrete or template descendants of a reachable model", async () => {
  await tester
    .expect(
      `
    model Settings { value: string; }
    model UnusedData extends Settings {}
    model UnusedTemplateData<T> extends Settings { item: T; }
    @get @route("/settings") op read(): Settings;
  `,
    )
    .toBeValid();
});

it("prunes internal paths without hiding a shared public model", async () => {
  await tester
    .expect(
      `
    model HiddenPropertyData { value: string; }
    model HiddenModelData { value: string; }
    model SharedData { value: string; }
    @access(Access.internal, "csharp")
    model InternalContainer { hidden: HiddenModelData; shared: SharedData; }
    model Result {
      @access(Access.internal, "csharp") hidden: HiddenPropertyData;
      @access(Access.internal, "csharp") privateShared: SharedData;
      internalContainer: InternalContainer;
      shared: SharedData;
    }
    @get @route("/settings") op read(): Result;
  `,
    )
    .toEmitDiagnostics({ code, message: /model 'SharedData'/ });
});

it("prunes internal operation parameters", async () => {
  await tester
    .expect(
      `
    model HiddenData { value: string; }
    @post @route("/settings")
    op configure(@access(Access.internal, "csharp") @body body: HiddenData): void;
  `,
    )
    .toBeValid();
});

it("reports a shared model once across operation roots and recursive properties", async () => {
  await tester
    .expect(
      `
    model SettingsData { next?: SettingsData; }
    @post @route("/settings") op configure(@body body: SettingsData): SettingsData;
    @get @route("/settings") op read(): SettingsData;
  `,
    )
    .toEmitDiagnostics({ code, message: /model 'SettingsData'/ });
});

it("reports exposed discriminator variants but not arbitrary descendants or templates", async () => {
  await tester
    .expect(
      `
    @discriminator("kind") model Settings { kind: string; }
    model PolymorphicData extends Settings { kind: "concrete"; }
    model OrphanData extends PolymorphicData {}
    model TemplateData<T> extends Settings { kind: "template"; value: T; }
    @access(Access.internal, "csharp")
    model InternalData extends Settings { kind: "internal"; }
    @get @route("/settings") op read(): Settings;
  `,
    )
    .toEmitDiagnostics({ code, message: /model 'PolymorphicData'/ });
});

it("excludes a data-plane service without the ARM library loaded", async () => {
  const dataPlaneTester = createLinterRuleTester(
    await SimpleTesterWithService.createInstance(),
    csharpModelSuffixRule,
    libraryName,
  );
  await dataPlaneTester
    .expect(
      `
    model EventData { value: string; } @get op read(): EventData;
  `,
    )
    .toBeValid();
});

it("excludes a nested data-plane service even with the ARM library loaded", async () => {
  await tester
    .expect(
      `
    namespace Nested {
      @service namespace Events {
        model EventData { value: string; }
        @get @route("/events") op read(): EventData;
      }
    }
  `,
    )
    .toBeValid();
});

it("does not report framework-owned Azure library models", async () => {
  await tester
    .expect(
      `
    model Result {
      systemData: Azure.ResourceManager.CommonTypes.SystemData;
      error: Azure.Core.Foundations.Error;
    }
    @get @route("/settings") op read(): Result;
  `,
    )
    .toBeValid();
});

it("does not report consumed third-party declarations", async () => {
  const runner = await ArmTesterWithService.files({
    "node_modules/third-party/package.json": JSON.stringify({
      name: "third-party",
      version: "1.0.0",
      tspMain: "main.tsp",
    }),
    "node_modules/third-party/main.tsp":
      "namespace ThirdParty; model PayloadData { value: string; }",
  })
    .import("third-party")
    .createInstance();
  const importedTester = createLinterRuleTester(runner, csharpModelSuffixRule, libraryName);
  await importedTester
    .expect(
      `
    @get @route("/settings") op read(): ThirdParty.PayloadData;
  `,
    )
    .toBeValid();
});

it("traverses library model properties without reporting library names", async () => {
  const runner = await ArmTesterWithService.files({
    "node_modules/third-party/package.json": JSON.stringify({
      name: "third-party",
      version: "1.0.0",
      tspMain: "main.tsp",
    }),
    "node_modules/third-party/main.tsp":
      "namespace ThirdParty; model EnvelopeData<T> { value: T; }",
  })
    .import("third-party")
    .createInstance();
  const importedTester = createLinterRuleTester(runner, csharpModelSuffixRule, libraryName);
  await importedTester
    .expect(
      `
    model SettingsData { value: string; }
    @get @route("/settings") op read(): ThirdParty.EnvelopeData<SettingsData>;
  `,
    )
    .toEmitDiagnostics({ code, message: /model 'SettingsData'/ });
});

it("does not offer an arbitrary semantic rename for Data", async () => {
  const diagnostics = await ArmTesterWithService.diagnose(
    `
    model WidgetSettingsData { size: int32; }
    @get @route("/settings") op read(): WidgetSettingsData;
  `,
    { compilerOptions: { linterRuleSet: { enable: { [code]: true } } } },
  );
  expect(diagnostics.map(({ code }) => code)).toEqual([code]);
  expect(diagnostics[0].codefixes?.filter((fix) => fix.id !== "suppress") ?? []).toEqual([]);
});
