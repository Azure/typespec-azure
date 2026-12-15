import { createLinterRuleTester, type LinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, expect, it } from "vitest";
import { csharpNameAvailabilityRule } from "../../src/rules/csharp-name-availability.js";
import { ArmTester, SimpleTesterWithService } from "../tester.js";

const code = "@azure-tools/typespec-client-generator-core/csharp-name-availability";
let tester: LinterRuleTester;

beforeEach(async () => {
  tester = createLinterRuleTester(
    await SimpleTesterWithService.createInstance(),
    csharpNameAvailabilityRule,
    "@azure-tools/typespec-client-generator-core",
  );
});

it("reports an unqualified name availability family identified by its action", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityRequest { name: string; }
      model NameAvailabilityResponse { nameAvailable: boolean; reason?: CheckNameAvailabilityReason; }
      enum CheckNameAvailabilityReason { Invalid, AlreadyExists }
      @post @action("checkNameAvailability")
      op checkNameAvailability(@body body: NameAvailabilityRequest): NameAvailabilityResponse;
    `,
    )
    .toEmitDiagnostics([{ code }, { code }, { code }, { code }]);
});

it("accepts a qualified child domain and C# scoped overrides", async () => {
  await tester
    .expect(
      `
      @clientName("WidgetChildNameAvailabilityContent", "csharp")
      model NameAvailabilityRequest { name: string; }
      @clientName("WidgetChildNameAvailabilityResult", "csharp")
      model NameAvailabilityResponse { nameAvailable: boolean; reason?: CheckNameAvailabilityReason; }
      @clientName("WidgetChildNameUnavailableReason", "csharp")
      enum CheckNameAvailabilityReason { Invalid, AlreadyExists }
      @clientName("CheckWidgetChildNameAvailability", "csharp")
      @post @action("checkNameAvailability")
      op checkNameAvailability(@body body: NameAvailabilityRequest): NameAvailabilityResponse;
    `,
    )
    .toBeValid();
});

it("honors C# augment overrides on the associated family", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityContent { name: string; }
      model NameAvailabilityResult { nameAvailable: boolean; reason?: NameUnavailableReason; }
      enum NameUnavailableReason { Invalid, AlreadyExists }
      @post @action("checkNameAvailability")
      op checkNameAvailability(@body body: NameAvailabilityContent): NameAvailabilityResult;
      @@clientName(NameAvailabilityContent, "WidgetNameAvailabilityContent", "csharp");
      @@clientName(NameAvailabilityResult, "WidgetNameAvailabilityResult", "csharp");
      @@clientName(NameUnavailableReason, "WidgetNameUnavailableReason", "csharp");
      @@clientName(checkNameAvailability, "CheckWidgetNameAvailability", "csharp");
    `,
    )
    .toBeValid();
});

it("does not report unrelated same-token declarations", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityRequest { name: string; }
      enum FailureReason { Invalid }
      @post @action("validate")
      op validate(@body body: NameAvailabilityRequest): FailureReason;
    `,
    )
    .toBeValid();
});

it("reports incorrect qualified transport roles and a C# override that introduces a generic name", async () => {
  await tester
    .expect(
      `
      @clientName(exact("WidgetNameAvailabilityRequest"), "csharp")
      model WidgetNameAvailabilityRequest { name: string; }
      @clientName(exact("WidgetNameAvailabilityResponse"), "csharp")
      model WidgetNameAvailabilityResponse { nameAvailable: boolean; reason?: WidgetNameUnavailabilityReason; }
      enum WidgetNameUnavailabilityReason { Invalid }
      @clientName("CheckNameAvailabilityAsync", "csharp")
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: WidgetNameAvailabilityRequest): WidgetNameAvailabilityResponse;
    `,
    )
    .toEmitDiagnostics([{ code }, { code }, { code }, { code }]);
});

it("accepts non-exact request and response names normalized by the C# emitter", async () => {
  await tester
    .expect(
      `
      model WidgetNameAvailabilityRequest { name: string; }
      model WidgetNameAvailabilityResponse { nameAvailable: boolean; reason?: WidgetNameUnavailableReason; }
      enum WidgetNameUnavailableReason { Invalid }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: WidgetNameAvailabilityRequest): WidgetNameAvailabilityResponse;
    `,
    )
    .toBeValid();
});

it("reports inconsistent qualified names within the same availability family", async () => {
  await tester
    .expect(
      `
      model WidgetChildNameAvailabilityContent { name: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; reason?: WidgetNameUnavailableReason; }
      enum WidgetNameUnavailableReason { Invalid, AlreadyExists }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: WidgetChildNameAvailabilityContent): WidgetNameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([{ code }]);
});

it("keeps widget and child availability families distinct", async () => {
  await tester
    .expect(
      `
      model WidgetNameAvailabilityContent { name: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; reason?: WidgetNameUnavailableReason; }
      enum WidgetNameUnavailableReason { Invalid, AlreadyExists }
      model WidgetChildNameAvailabilityContent { name: string; }
      model WidgetChildNameAvailabilityResult { nameAvailable: boolean; reason?: WidgetChildNameUnavailableReason; }
      enum WidgetChildNameUnavailableReason { Invalid, AlreadyExists }
      @route("/widgets") @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: WidgetNameAvailabilityContent): WidgetNameAvailabilityResult;
      @route("/children") @post @action("checkNameAvailability")
      op checkWidgetChildNameAvailability(@body body: WidgetChildNameAvailabilityContent): WidgetChildNameAvailabilityResult;
    `,
    )
    .toBeValid();
});

it("checks protocol-only methods without treating protocol bodies as exposed models", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityRequest { name: string; }
      model NameAvailabilityResponse { nameAvailable: boolean; reason?: CheckNameAvailabilityReason; }
      enum CheckNameAvailabilityReason { Invalid }
      @convenientAPI(false, "csharp")
      @post @action("checkNameAvailability")
      op checkNameAvailability(@body body: NameAvailabilityRequest): NameAvailabilityResponse;
    `,
    )
    .toEmitDiagnostics([{ code }]);
});

it("checks convenience-only methods and their payloads", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityContent { name: string; }
      model NameAvailabilityResult { nameAvailable: boolean; reason?: NameUnavailableReason; }
      enum NameUnavailableReason { Invalid, AlreadyExists }
      @protocolAPI(false, "csharp")
      @post @action("checkNameAvailability")
      op checkNameAvailability(@body body: NameAvailabilityContent): NameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([{ code }, { code }, { code }, { code }]);
});

it("ignores an internal availability operation", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityRequest { name: string; }
      model NameAvailabilityResponse { nameAvailable: boolean; reason?: CheckNameAvailabilityReason; }
      enum CheckNameAvailabilityReason { Invalid }
      @access(Access.internal, "csharp")
      @post @action("checkNameAvailability")
      op checkNameAvailability(@body body: NameAvailabilityRequest): NameAvailabilityResponse;
    `,
    )
    .toBeValid();
});

it("ignores operations excluded from C# or without either public API", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityContent { name: string; }
      model NameAvailabilityResult { nameAvailable: boolean; }
      @scope("python")
      @route("/first") @post @action("checkNameAvailability")
      op checkFirst(@body body: NameAvailabilityContent): NameAvailabilityResult;
      @protocolAPI(false, "csharp") @convenientAPI(false, "csharp")
      @route("/second") @post @action("checkNameAvailability")
      op checkSecond(@body body: NameAvailabilityContent): NameAvailabilityResult;
    `,
    )
    .toBeValid();
});

it("ignores a convenience-only method made internal by its request type", async () => {
  await tester
    .expect(
      `
      @access(Access.internal, "csharp")
      model NameAvailabilityContent { name: string; }
      model NameAvailabilityResult { nameAvailable: boolean; }
      @protocolAPI(false, "csharp")
      @post @action("checkNameAvailability")
      op checkNameAvailability(@body body: NameAvailabilityContent): NameAvailabilityResult;
    `,
    )
    .toBeValid();
});

it("checks the public protocol method when the convenience method is internal", async () => {
  await tester
    .expect(
      `
      @access(Access.internal, "csharp")
      model NameAvailabilityContent { name: string; }
      model NameAvailabilityResult { nameAvailable: boolean; }
      @post @action("checkNameAvailability")
      op checkNameAvailability(@body body: NameAvailabilityContent): NameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-client-generator-core/csharp-name-availability",
        message:
          "The C# name for this name-availability method should use Check<Resource>NameAvailability. Choose the actual resource or provider domain and review generated-name collisions and compatibility before applying a C#-scoped @clientName override.",
      },
    ]);
});

it("does not mistake a non-enum reason union for a generated enum", async () => {
  await tester
    .expect(
      `
      model WidgetNameAvailabilityContent { name: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; reason?: FailureReason; }
      model FailureDetails { details: string; }
      union FailureReason { string, FailureDetails }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: WidgetNameAvailabilityContent): WidgetNameAvailabilityResult;
    `,
    )
    .toBeValid();
});

it("does not treat a domain model and failure enum as dedicated transport types", async () => {
  await tester
    .expect(
      `
      model Widget { name: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; reason?: FailureReason; }
      enum FailureReason { Invalid }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: Widget): WidgetNameAvailabilityResult;
    `,
    )
    .toBeValid();
});

it("follows the ARM name-availability operation template", async () => {
  const armTester = createLinterRuleTester(
    await ArmTester.createInstance(),
    csharpNameAvailabilityRule,
    "@azure-tools/typespec-client-generator-core",
  );
  await armTester
    .expect(
      `
      @service @armProviderNamespace
      namespace Microsoft.Contoso;
      model NameAvailabilityContent { name: string; }
      model NameAvailabilityResult { nameAvailable: boolean; reason?: NameUnavailableReason; }
      union NameUnavailableReason { Invalid: "Invalid", AlreadyExists: "AlreadyExists", string }
      op checkNameAvailability is Azure.ResourceManager.checkGlobalNameAvailability<NameAvailabilityContent, NameAvailabilityResult>;
    `,
    )
    .toEmitDiagnostics([{ code }, { code }, { code }, { code }]);
});

it("does not offer a rename when a plausible target already exists", async () => {
  const runner = await SimpleTesterWithService.createInstance();
  const [, diagnostics] = await runner.compileAndDiagnose(
    `
      model WidgetNameAvailabilityContent { id: string; }
      model NameAvailabilityContent { name: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: NameAvailabilityContent): WidgetNameAvailabilityResult;
    `,
    { compilerOptions: { linterRuleSet: { enable: { [code]: true } } } },
  );
  expect(diagnostics).toHaveLength(1);
  expect(diagnostics[0].code).toBe(code);
  expect((diagnostics[0].codefixes ?? []).filter((fix) => fix.id !== "suppress")).toHaveLength(0);
});
