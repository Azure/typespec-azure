import { type CompilerOptions, createTypeSpecLibrary } from "@typespec/compiler";
import { expectDiagnostics, mockFile } from "@typespec/compiler/testing";
import { it } from "vitest";
import { AzureCoreTester } from "../tester.js";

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
    { code: rule, message: /C# model.*WidgetSubmissionResult/ },
  );
});

const publicStatus = `
  @access(Access.public, "csharp")
  model WidgetDeploymentOperation { progress: int32; }
  @get op getStatus(): WidgetDeploymentOperation;
`;

it("does not apply the data-plane projection to the management emitter", async () => {
  expectDiagnostics(await diagnose(publicStatus, managementCsharp), []);
});

it("recognizes default public access with keepAll, even in a lint-only compile", async () => {
  const status = `
    model WidgetDeploymentOperation { progress: int32; }
    @get op getStatus(): WidgetDeploymentOperation;
  `;
  expectDiagnostics(await diagnose(status), []);
  expectDiagnostics(
    await diagnose(status, coreCsharp, {
      noEmit: true,
      options: { [coreCsharp]: { "unreferenced-types-handling": "keepAll" } },
    }),
    { code: rule },
  );
});

it("skips unreferenced, internal, and inherited models", async () => {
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
    [],
  );
});

it("skips ambiguous projected names", async () => {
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
    [],
  );
});
