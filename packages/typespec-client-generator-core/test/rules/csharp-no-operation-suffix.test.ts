import { type CompilerOptions, createTypeSpecLibrary } from "@typespec/compiler";
import { expectDiagnostics, mockFile } from "@typespec/compiler/testing";
import { it } from "vitest";
import { ArmTester, AzureCoreTester } from "../tester.js";

const rule = "@azure-tools/typespec-client-generator-core/csharp-no-operation-suffix";
const coreCsharp = "@typespec/http-client-csharp";
const azureCsharp = "@azure-typespec/http-client-csharp";
const managementCsharp = "@azure-typespec/http-client-csharp-mgmt";
const serviceTester = AzureCoreTester.wrap((code) => `@service namespace TestService;\n${code}`);

function diagnose(code: string, emitter = coreCsharp, options?: CompilerOptions) {
  return serviceTester
    .files({
      [`node_modules/${emitter}/package.json`]: JSON.stringify({ name: emitter, main: "index.js" }),
      [`node_modules/${emitter}/index.js`]: mockFile.js({
        $lib: createTypeSpecLibrary({ name: emitter, diagnostics: {} }),
        $onEmit() {},
      }),
    })
    .diagnose(code, {
      compilerOptions: { emit: [emitter], linterRuleSet: { enable: { [rule]: true } }, ...options },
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
      @access(Access.public, "csharp")
      model WidgetDeploymentOperation { progress: int32; }
      @@clientName(WidgetDeploymentOperation, "WidgetDeploymentStatus", "csharp");

      @access(Access.public, "csharp")
      @clientName("WidgetSubmissionOperation", "csharp")
      model WidgetSubmissionResult { id: string; }

      @access(Access.public, "csharp")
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
  @access(Access.public, "csharp")
  model WidgetDeploymentOperation { progress: int32; }
  @get op getStatus(): WidgetDeploymentOperation;
`;

it("also checks management-plane DTOs", async () => {
  expectDiagnostics(await diagnose(publicStatus, managementCsharp), { code: rule });
});

it("checks default-public models without requiring keepAll", async () => {
  const status = `
    model WidgetDeploymentOperation { progress: int32; }
    @get op getStatus(): WidgetDeploymentOperation;
  `;
  expectDiagnostics(await diagnose(status), { code: rule });
  expectDiagnostics(
    await diagnose(status, coreCsharp, {
      noEmit: true,
      options: { [coreCsharp]: { "unreferenced-types-handling": "keepAll" } },
    }),
    { code: rule },
  );
});

it("checks project declarations and inherited DTOs, but excludes internal models", async () => {
  expectDiagnostics(
    await diagnose(`
      @access(Access.public, "csharp")
      model UnusedOperation { id: string; }
      @access(Access.internal, "csharp")
      model InternalOperation { id: string; }
      @access(Access.internal, "csharp")
      @get @route("/internal") op getInternal(): InternalOperation;

      model BaseModel { id: string; }
      @access(Access.public, "csharp")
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
      namespace First {
        @access(Access.public, "csharp")
        model WidgetOperation { id: string; }
      }
      namespace Second {
        @access(Access.public, "csharp")
        model WidgetOperation { id: string; }
      }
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
      @access(Access.internal, "csharp")
      namespace Hidden {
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
        `
      @service namespace TestService;
      @get op getStatus(): Foreign.ForeignOperation;
      `,
        { compilerOptions: { noEmit: true, linterRuleSet: { enable: { [rule]: true } } } },
      ),
    [],
  );
});
