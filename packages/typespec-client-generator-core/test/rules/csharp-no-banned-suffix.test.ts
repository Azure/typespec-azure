import { createTypeSpecLibrary, getSourceLocation, type CompilerOptions } from "@typespec/compiler";
import {
  createLinterRuleTester,
  expectDiagnostics,
  mockFile,
  t,
  type LinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { csharpNoBannedSuffixRule } from "../../src/rules/csharp-no-banned-suffix.js";
import {
  ArmTester,
  ArmTesterWithService,
  AzureCoreTester,
  d,
  SimpleBaseTester,
  SimpleTester,
  SimpleTesterWithService,
} from "../tester.js";

const libraryName = "@azure-tools/typespec-client-generator-core";

describe("Options, Request, and Response", () => {
  const ruleCode = `${libraryName}/csharp-no-banned-suffix`;
  const conventions = [
    { badSuffix: "Options", replacementSuffix: "Config" },
    { badSuffix: "Request", replacementSuffix: "Content" },
    { badSuffix: "Response", replacementSuffix: "Result" },
  ] as const;

  let tester: LinterRuleTester;

  beforeEach(async () => {
    const runner = await SimpleTester.createInstance();
    tester = createLinterRuleTester(runner, csharpNoBannedSuffixRule, libraryName);
  });

  it.each(conventions)(
    "emits warning when model name ends with $badSuffix",
    async ({ badSuffix, replacementSuffix }) => {
      await tester.expect(`model Foo${badSuffix} { id: string; }`).toEmitDiagnostics({
        code: ruleCode,
        message: `Model 'Foo${badSuffix}' ends with '${badSuffix}'. Use '${replacementSuffix}' suffix instead (e.g. 'Foo${replacementSuffix}'). Use @clientName("Foo${replacementSuffix}", "csharp") to rename it for C#.`,
      });
    },
  );

  it.each(conventions)(
    "emits warning when @clientName introduces $badSuffix suffix for C#",
    async ({ badSuffix, replacementSuffix }) => {
      await tester
        .expect(
          `@clientName("Foo${badSuffix}", "csharp") model Foo${replacementSuffix} { id: string; }`,
        )
        .toEmitDiagnostics({ code: ruleCode });
    },
  );

  it.each(conventions)(
    "is valid when model name ends with $replacementSuffix",
    async ({ replacementSuffix }) => {
      await tester.expect(`model Foo${replacementSuffix} { id: string; }`).toBeValid();
    },
  );

  it.each(conventions)(
    "is valid when C# client name uses $replacementSuffix",
    async ({ badSuffix, replacementSuffix }) => {
      await tester
        .expect(
          `@clientName("Foo${replacementSuffix}", "csharp") model Foo${badSuffix} { id: string; }`,
        )
        .toBeValid();
    },
  );

  it("does not flag ClientOptions", async () => {
    await tester.expect(`model WidgetClientOptions { id: string; }`).toBeValid();
  });

  it("is valid for RequestBody suffix", async () => {
    await tester.expect(`model FooRequestBody { id: string; }`).toBeValid();
  });

  it("emits warning for service-defined ErrorResponse", async () => {
    await tester.expect(`model ErrorResponse { code: string; }`).toEmitDiagnostics({
      code: ruleCode,
    });
  });

  it("keeps existing suffix checks on unused, internal, and alternate-type declarations", async () => {
    await tester
      .expect(
        `
      model UnusedOptions { id: string; }
      @access(Access.internal, "csharp") model HiddenRequest { id: string; }
      @alternateType({identity: "External.Payload"}, "csharp")
      model ExternalResponse { id: string; }
    `,
      )
      .toEmitDiagnostics([
        { code: ruleCode, message: /Model 'UnusedOptions'/ },
        { code: ruleCode, message: /Model 'HiddenRequest'/ },
        { code: ruleCode, message: /Model 'ExternalResponse'/ },
      ]);
  });

  it("does not flag Azure.Core library request models", async () => {
    const runner = await AzureCoreTester.createInstance();
    const azureCoreTester = createLinterRuleTester(runner, csharpNoBannedSuffixRule, libraryName);

    await azureCoreTester
      .expect(
        `model Widget {
        id: string;
      }
      alias RequestPayload = Foundations.ResourceBody<Widget>;`,
      )
      .toBeValid();
  });

  it("does not flag the standard Azure.Core ErrorResponse", async () => {
    const runner = await AzureCoreTester.createInstance();
    const azureCoreTester = createLinterRuleTester(runner, csharpNoBannedSuffixRule, libraryName);

    await azureCoreTester.expect(`alias StandardError = Foundations.ErrorResponse;`).toBeValid();
  });

  it("does not flag the standard Azure.ResourceManager CommonTypes ErrorResponse", async () => {
    await tester
      .expect(
        `namespace Azure.ResourceManager.CommonTypes;
      model ErrorResponse {
        error: string;
      }`,
      )
      .toBeValid();
  });

  describe("codefix", () => {
    it.each(conventions)(
      "writes @@clientName for $badSuffix to client.tsp",
      async ({ badSuffix, replacementSuffix }) => {
        const baseRunner = await SimpleBaseTester.createInstance();
        const baseTester = createLinterRuleTester(
          baseRunner,
          csharpNoBannedSuffixRule,
          libraryName,
        );

        await baseTester
          .expect({
            "main.tsp": `model Foo${badSuffix} { id: string; }`,
            "client.tsp": ``,
          })
          .applyCodeFix("add-clientName-in-client-tsp")
          .toEqual({
            "client.tsp": d`
            import "@azure-tools/typespec-client-generator-core";

            using Azure.ClientGenerator.Core;

            @@clientName(Foo${badSuffix}, "Foo${replacementSuffix}", "csharp");
          `,
          });
      },
    );
  });
});

describe("Operation", () => {
  const rule = `${libraryName}/csharp-no-banned-suffix`;
  const coreCsharp = "@typespec/http-client-csharp";
  const azureCsharp = "@azure-typespec/http-client-csharp";
  const managementCsharp = "@azure-typespec/http-client-csharp-mgmt";
  const serviceTester = AzureCoreTester.wrap((code) => `@service namespace TestService;\n${code}`);

  function diagnose(code: string, emitter = coreCsharp, options?: CompilerOptions) {
    return serviceTester
      .files({
        [`node_modules/${emitter}/package.json`]: JSON.stringify({
          name: emitter,
          main: "index.js",
        }),
        [`node_modules/${emitter}/index.js`]: mockFile.js({
          $lib: createTypeSpecLibrary({ name: emitter, diagnostics: {} }),
          $onEmit() {},
        }),
      })
      .diagnose(code, {
        compilerOptions: {
          emit: [emitter],
          linterRuleSet: { enable: { [rule]: true } },
          ...options,
        },
      });
  }

  it.each([coreCsharp, azureCsharp])("flags an exposed status DTO in %s", async (emitter) => {
    expectDiagnostics(
      await diagnose(
        `
      @access(Access.public, "csharp")
      model widget_deployment_operation { progress: int32; }
      @get op getStatus(): widget_deployment_operation;
      `,
        emitter,
      ),
      { code: rule, severity: "warning" },
    );
  });

  it("flags exposed LRO submission and polling DTOs", async () => {
    expectDiagnostics(
      await diagnose(
        `
      @access(Access.public, "csharp")
      model WidgetSubmissionOperation { id: string; }
      @access(Access.public, "csharp")
      model WidgetDeploymentOperation {
        @lroStatus status: "Running" | "Succeeded" | "Failed" | "Canceled";
      }
      @post @route("/jobs") op start(): {
        @statusCode statusCode: 202;
        @pollingLocation @header("Operation-Location") location: ResourceLocation<WidgetDeploymentOperation>;
        @body envelope: WidgetSubmissionOperation;
      };
      `,
        azureCsharp,
      ),
      [
        { code: rule, message: /C# model.*WidgetSubmissionOperation/ },
        { code: rule, message: /C# model.*WidgetDeploymentOperation/ },
      ],
    );
  });

  it("uses C# overrides, including exact names that do not get normalized", async () => {
    expectDiagnostics(
      await diagnose(`
      model WidgetDeploymentOperation { progress: int32; }
      @@clientName(WidgetDeploymentOperation, "WidgetDeploymentStatus", "csharp");
      @clientName("WidgetSubmissionOperation", "csharp")
      model WidgetSubmissionResult { id: string; }
      @clientName(exact("widget_polling_operation"), "csharp")
      model WidgetPollingStatus { progress: int32; }
      @get @route("/deployment") op getDeployment(): WidgetDeploymentOperation;
      @get @route("/submission") op getSubmission(): WidgetSubmissionResult;
      @get @route("/polling") op getPolling(): WidgetPollingStatus;
    `),
      { code: rule, message: /C# model.*WidgetSubmissionOperation/ },
    );
  });

  const publicStatus = `
  model WidgetDeploymentOperation { progress: int32; }
  @get op getStatus(): WidgetDeploymentOperation;
`;

  it("also checks management-plane DTOs", async () => {
    expectDiagnostics(await diagnose(publicStatus, managementCsharp), { code: rule });
  });

  it("checks default-public models without requiring keepAll", async () => {
    expectDiagnostics(await diagnose(publicStatus), { code: rule });
    expectDiagnostics(
      await diagnose(publicStatus, coreCsharp, {
        noEmit: true,
        options: { [coreCsharp]: { "unreferenced-types-handling": "keepAll" } },
      }),
      { code: rule },
    );
  });

  it("checks project declarations and inherited DTOs, but excludes internal models", async () => {
    expectDiagnostics(
      await diagnose(`
      model UnusedOperation { id: string; }
      @access(Access.internal, "csharp") model InternalOperation { id: string; }
      @access(Access.internal, "csharp")
      @get @route("/internal") op getInternal(): InternalOperation;
      model BaseModel { id: string; }
      model InheritedOperation extends BaseModel {}
      @get @route("/inherited") op getInherited(): InheritedOperation;
    `),
      [
        { code: rule, message: /C# model.*UnusedOperation/ },
        { code: rule, message: /C# model.*InheritedOperation/ },
      ],
    );
  });

  it("does not suppress violations because two models share a name", async () => {
    expectDiagnostics(
      await diagnose(`
      namespace First { model WidgetOperation { id: string; } }
      namespace Second { model WidgetOperation { id: string; } }
      @get @route("/first") op getFirst(): First.WidgetOperation;
      @get @route("/second") op getSecond(): Second.WidgetOperation;
    `),
      [{ code: rule }, { code: rule }],
    );
  });

  it("runs without an emitter configured", async () => {
    expectDiagnostics(
      await serviceTester.diagnose(publicStatus, {
        compilerOptions: { noEmit: true, linterRuleSet: { enable: { [rule]: true } } },
      }),
      { code: rule },
    );
  });

  it("checks versioned services with custom client layouts and emitter options", async () => {
    expectDiagnostics(
      await diagnose(
        `
      enum Versions { v1, v2 }
      @@versioned(TestService, Versions);
      @client({name: "WidgetsClient", service: TestService})
      namespace Widgets {
        model WidgetOperation { status: string; }
        @get op getStatus(): WidgetOperation;
      }
      `,
        coreCsharp,
        { noEmit: true, options: { [coreCsharp]: { "api-version": "v1", plugins: ["custom"] } } },
      ),
      { code: rule },
    );
  });

  it("checks multiple services", async () => {
    expectDiagnostics(
      await diagnose(`
      @service namespace Other {
        model OtherOperation { status: string; }
        @get @route("/other") op getStatus(): OtherOperation;
      }
      model WidgetOperation { status: string; }
      @get op getStatus(): WidgetOperation;
    `),
      [{ code: rule }, { code: rule }],
    );
  });

  it("does not treat a TypeSpec base named Operation as a framework operation", async () => {
    expectDiagnostics(
      await diagnose(`
      model Operation<T> { value: T; }
      model WidgetOperationBase extends Operation<string> {}
      model WidgetDeploymentOperation extends WidgetOperationBase {}
      @get op getStatus(): WidgetDeploymentOperation;
    `),
      { code: rule, message: /WidgetDeploymentOperation/ },
    );
  });

  it("excludes alternate types, including models mapped to framework operation objects", async () => {
    expectDiagnostics(
      await diagnose(`
      @alternateType({identity: "Azure.Operation"}, "csharp")
      model WidgetOperation { status: string; }
      @get op getStatus(): WidgetOperation;
    `),
      [],
    );
  });

  it("inherits internal access from namespaces", async () => {
    expectDiagnostics(
      await diagnose(`
      @access(Access.internal, "csharp") namespace Hidden {
        model HiddenOperation { status: string; }
      }
    `),
      [],
    );
  });

  it("respects language scopes and only matches the suffix", async () => {
    expectDiagnostics(
      await diagnose(`
      @clientName("PythonWidgetStatus", "python")
      model WidgetOperation { status: string; }
      model OperationStatus { status: string; }
      model WidgetOperations { status: string; }
      @clientName(exact("widgetoperation"), "csharp")
      model WidgetStatus { status: string; }
    `),
      { code: rule, message: /WidgetOperation/ },
    );
  });

  it("checks named DTOs copied from templates", async () => {
    expectDiagnostics(
      await diagnose(`
      model Payload<T> { value: T; }
      model WidgetOperation is Payload<string>;
      @get op getStatus(): WidgetOperation;
    `),
      { code: rule, message: /WidgetOperation/ },
    );
  });

  it("excludes imported models, including Azure Core and ARM library declarations", async () => {
    expectDiagnostics(
      await ArmTester.files({
        "node_modules/foreign-models/package.json": JSON.stringify({
          name: "foreign-models",
          tspMain: "main.tsp",
        }),
        "node_modules/foreign-models/main.tsp": "namespace Foreign; model ForeignOperation {}",
      })
        .import("foreign-models")
        .diagnose(
          `@service namespace TestService; @get op getStatus(): Foreign.ForeignOperation;`,
          {
            compilerOptions: { noEmit: true, linterRuleSet: { enable: { [rule]: true } } },
          },
        ),
      [],
    );
  });

  it("does not offer an arbitrary semantic rename for Operation", async () => {
    const diagnostics = await diagnose(publicStatus);
    expect(diagnostics.map(({ code }) => code)).toEqual([rule]);
    expect(diagnostics[0].codefixes?.filter((fix) => fix.id !== "suppress") ?? []).toEqual([]);
  });
});

describe("Data", () => {
  const code = `${libraryName}/csharp-no-banned-suffix`;
  let tester: LinterRuleTester;

  beforeEach(async () => {
    tester = createLinterRuleTester(
      await ArmTesterWithService.createInstance(),
      csharpNoBannedSuffixRule,
      libraryName,
    );
  });

  it("reports a public nested configuration model in an ARM service", async () => {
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

  it("reports an unused public Data model even when the ARM service has no operations", async () => {
    await tester
      .expect(`model UnusedData { value: string; }`)
      .toEmitDiagnostics({ code, message: /model 'UnusedData'/ });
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

  it("accepts non-standard resolved ARM resources without assuming their CLR base", async () => {
    await tester
      .expect(
        `
    @Azure.ResourceManager.Legacy.nonStandardResource
    model NonStandardData {
      @key("customName") @segment("customs") @path name: string;
      @visibility(Lifecycle.Read) id: string;
    }
    interface Customs {
      @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/customs/{customName}")
      @get @armResourceRead(NonStandardData)
      get(@path subscriptionId: string, @path resourceGroupName: string, @path customName: string): NonStandardData;
    }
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

  it("checks both suffixes on unused declarations in an ARM service", async () => {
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
        { code, message: /Management-plane model 'UnusedData'/ },
        { code, message: /Management-plane model 'SettingsData'/ },
      ]);
  });

  it("excludes internal models but checks public models returned by internal operations", async () => {
    await tester
      .expect(
        `
    @access(Access.internal, "csharp") model InternalData { value: string; }
    model PrivateOperationData { value: string; }
    @get @route("/internal") op read(): InternalData;
    @access(Access.internal, "csharp")
    @get @route("/private") op privateRead(): PrivateOperationData;
  `,
      )
      .toEmitDiagnostics({ code, message: /model 'PrivateOperationData'/ });
  });

  it("excludes models inheriting internal access from a namespace", async () => {
    await tester
      .expect(
        `
    @access(Access.internal, "csharp") namespace Hidden {
      model HiddenData { value: string; }
      namespace Nested { model NestedData { value: string; } }
    }
    model Result { hidden: Hidden.HiddenData; nested: Hidden.Nested.NestedData; }
    @get @route("/settings") op read(): Result;
  `,
      )
      .toBeValid();
  });

  it("excludes models mapped to a C# alternate type", async () => {
    await tester
      .expect(
        `
    @alternateType({identity: "External.Payload"}, "csharp")
    model ExternalData { value: string; }
    @get @route("/settings") op read(): ExternalData;
  `,
      )
      .toBeValid();
  });

  it("reports public base models and property types used in requests and responses", async () => {
    await tester
      .expect(
        `
    model SettingsData { value: string; }
    model BaseData { settings: SettingsData; }
    model Result extends BaseData {}
    @post @route("/settings") op configure(@body body: Result): Result;
  `,
      )
      .toEmitDiagnostics([
        { code, message: /model 'SettingsData'/ },
        { code, message: /model 'BaseData'/ },
      ]);
  });

  it("checks unused descendants and named template copies, but excludes template types", async () => {
    await tester
      .expect(
        `
    model Settings { value: string; }
    model UnusedData extends Settings {}
    model TemplateData<T> extends Settings { item: T; }
    model CopiedData is TemplateData<string>;
    @get @route("/settings") op read(): Settings;
    @get @route("/template") op readTemplate(): TemplateData<string>;
  `,
      )
      .toEmitDiagnostics([
        { code, message: /model 'UnusedData'/ },
        { code, message: /model 'CopiedData'/ },
      ]);
  });

  it("checks public declarations behind internal model and property references", async () => {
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
      .toEmitDiagnostics([
        { code, message: /model 'HiddenPropertyData'/ },
        { code, message: /model 'HiddenModelData'/ },
        { code, message: /model 'SharedData'/ },
      ]);
  });

  it("checks public models used by internal operation parameters", async () => {
    await tester
      .expect(
        `
    model HiddenData { value: string; }
    @post @route("/settings")
    op configure(@access(Access.internal, "csharp") @body body: HiddenData): void;
  `,
      )
      .toEmitDiagnostics({ code, message: /model 'HiddenData'/ });
  });

  it("reports a shared declaration once across operations and recursive properties", async () => {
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

  it("checks public discriminator descendants but excludes internal and template models", async () => {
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
      .toEmitDiagnostics([
        { code, message: /model 'PolymorphicData'/ },
        { code, message: /model 'OrphanData'/ },
      ]);
  });

  it("excludes a data-plane service without the ARM library loaded", async () => {
    const dataPlaneTester = createLinterRuleTester(
      await SimpleTesterWithService.createInstance(),
      csharpNoBannedSuffixRule,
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

  it("checks ARM namespaces but excludes models owned by a nested data-plane service", async () => {
    await tester
      .expect(
        `
    namespace Nested {
      model SettingsData { value: string; }
      @service namespace Events {
        model EventData { value: string; }
        @get @route("/events") op read(): EventData;
      }
    }
    @get @route("/settings") op read(): Nested.Events.EventData;
  `,
      )
      .toEmitDiagnostics({ code, message: /model 'SettingsData'/ });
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
    const importedTester = createLinterRuleTester(runner, csharpNoBannedSuffixRule, libraryName);
    await importedTester
      .expect(
        `
    @get @route("/settings") op read(): ThirdParty.PayloadData;
  `,
      )
      .toBeValid();
  });

  it("checks project declarations used as library template arguments, not library names", async () => {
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
    const importedTester = createLinterRuleTester(runner, csharpNoBannedSuffixRule, libraryName);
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
});

describe("Definition", () => {
  const code = `${libraryName}/csharp-no-banned-suffix`;

  it("reports a public Definition model and offers no auto-fix", async () => {
    const [{ WidgetDefinition }, diagnostics] = await SimpleTesterWithService.compileAndDiagnose(
      t.code`
      model ${t.model("WidgetDefinition")} { id: string; }
      @get op read(): WidgetDefinition;
    `,
      { compilerOptions: { linterRuleSet: { enable: { [code]: true } } } },
    );

    expectDiagnostics(diagnostics, {
      code,
      severity: "warning",
      file: /main\.tsp$/,
      pos: getSourceLocation(WidgetDefinition).pos,
      end: getSourceLocation(WidgetDefinition).end,
      message:
        "The C# model name 'WidgetDefinition' ends in 'Definition'. Choose a descriptive domain- or role-appropriate name, avoid single-word names, naming collisions, and reserved suffixes, and use @clientName(\"<chosen name>\", \"csharp\") if needed.",
    });
    expect(diagnostics[0].codefixes?.filter((fix) => fix.id !== "suppress") ?? []).toEqual([]);
  });

  it("checks unused declarations, snake_case normalization, and only matches the Definition suffix", async () => {
    const tester = createLinterRuleTester(
      await SimpleTesterWithService.createInstance(),
      csharpNoBannedSuffixRule,
      libraryName,
    );
    await tester
      .expect(
        `
      model Definition { id: string; }
      model UnusedDefinition { id: string; }
      model widget_definition { id: string; }
      model WidgetDefinitions { id: string; }
      model DefinitionInfo { id: string; }
      model Predefinition { id: string; }
    `,
      )
      .toEmitDiagnostics([
        { code, message: /'Definition'/ },
        { code, message: /'UnusedDefinition'/ },
        { code, message: /'widget_definition'/ },
      ]);
  });

  it("respects C# clientName overrides in both directions, language scopes, and exact() casing", async () => {
    const tester = createLinterRuleTester(
      await SimpleTesterWithService.createInstance(),
      csharpNoBannedSuffixRule,
      libraryName,
    );
    await tester
      .expect(
        `
      model IconDefinition { url: string; }
      @@clientName(IconDefinition, "HealthModelEntityIcon", "csharp");

      @clientName("WidgetDefinition", "csharp")
      model WidgetSpec { id: string; }

      @clientName("GlobalDefinition")
      model GlobalSpec { id: string; }

      @clientName("PythonWidget", "python")
      model ScopedDefinition { id: string; }

      @clientName("JavaDefinition", "java")
      model JavaSpec { id: string; }

      @clientName(exact("widget_definition"), "csharp")
      model ExactSnakeSpec { id: string; }

      @clientName(exact("widgetdefinition"), "csharp")
      model ExactLowerSpec { id: string; }

      @clientName(exact("ExactDefinition"), "csharp")
      model ExactPascalSpec { id: string; }
    `,
      )
      .toEmitDiagnostics([
        { code, message: /'WidgetDefinition'/ },
        { code, message: /'GlobalDefinition'/ },
        { code, message: /'ScopedDefinition'/ },
        { code, message: /'ExactDefinition'/ },
      ]);
  });

  it("checks named template copies and excludes internal, alternate-type, template, and imported declarations", async () => {
    const runner = await SimpleTesterWithService.files({
      "node_modules/third-party/package.json": JSON.stringify({
        name: "third-party",
        version: "1.0.0",
        tspMain: "main.tsp",
      }),
      "node_modules/third-party/main.tsp":
        "namespace ThirdParty; model ImportedDefinition { id: string; }",
    })
      .import("third-party")
      .createInstance();
    const importedTester = createLinterRuleTester(runner, csharpNoBannedSuffixRule, libraryName);

    await importedTester
      .expect(
        `
      @access(Access.internal, "csharp")
      model InternalDefinition { id: string; }

      @access(Access.internal, "csharp")
      namespace Hidden {
        model NestedHiddenDefinition { id: string; }
      }

      @alternateType({ identity: "External.Definition" }, "csharp")
      model ExternalDefinition { id: string; }

      model TemplateDefinition<T> { value: T; }
      model CopiedDefinition is TemplateDefinition<string>;

      @get @route("/template") op readTemplate(): TemplateDefinition<string>;
      @get @route("/imported") op readImported(): ThirdParty.ImportedDefinition;
    `,
      )
      .toEmitDiagnostics({ code, message: /'CopiedDefinition'/ });
  });

  describe("ARM", () => {
    let armTester: LinterRuleTester;

    beforeEach(async () => {
      armTester = createLinterRuleTester(
        await ArmTesterWithService.createInstance(),
        csharpNoBannedSuffixRule,
        libraryName,
      );
    });

    it.each(["TrackedResource", "ProxyResource", "ExtensionResource"])(
      "accepts registered ARM %s resources whose TypeSpec name ends in Definition",
      async (base) => {
        await armTester
          .expect(
            `
        model RoleProps { description?: string; }
        model RoleDefinition is ${base}<RoleProps> {
          ...ResourceNameParameter<RoleDefinition>;
        }
        @armResourceOperations interface Roles { get is ArmResourceRead<RoleDefinition>; }
      `,
          )
          .toBeValid();
      },
    );

    it("accepts non-standard resolved ARM resources ending in Definition", async () => {
      await armTester
        .expect(
          `
      @Azure.ResourceManager.Legacy.nonStandardResource
      model NonStandardDefinition {
        @key("customName") @segment("customs") @path name: string;
        @visibility(Lifecycle.Read) id: string;
      }
      interface Customs {
        @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/customs/{customName}")
        @get @armResourceRead(NonStandardDefinition)
        get(@path subscriptionId: string, @path resourceGroupName: string, @path customName: string): NonStandardDefinition;
      }
    `,
        )
        .toBeValid();
    });

    it("reports plain ARM models ending in Definition, including in nested data-plane services", async () => {
      await armTester
        .expect(
          `
      model WidgetProps { size?: int32; }
      model Widget is TrackedResource<WidgetProps> {
        ...ResourceNameParameter<Widget>;
      }
      @armResourceOperations interface Widgets { get is ArmResourceRead<Widget>; }

      model WidgetDefinition { id: string; }

      namespace Nested {
        @service namespace DataPlane {
          model EventDefinition { id: string; }
        }
      }
    `,
        )
        .toEmitDiagnostics([
          { code, message: /'WidgetDefinition'/ },
          { code, message: /'EventDefinition'/ },
        ]);
    });
  });
});
