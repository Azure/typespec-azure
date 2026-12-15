import { createLinterRuleTester, type LinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, expect, it } from "vitest";
import { csharpNameAvailabilityRule } from "../../src/rules/csharp-name-availability.js";
import {
  ArmTester,
  createClientCustomizationInput,
  SimpleBaseTester,
  SimpleTesterWithService,
} from "../tester.js";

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

it("requests review instead of renaming a domain model and failure enum", async () => {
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
    .toEmitDiagnostics([
      { code, message: /request model needs generated-surface review/ },
      { code, message: /reason type needs generated-surface review/ },
    ]);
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

it.each([
  "@action",
  "@collectionAction(Widget)",
  '@collectionAction(Widget, "checkNameAvailability")',
])("recognizes %s metadata", async (action) => {
  await tester
    .expect(
      `
      @segment("widgets") model Widget { @key name: string; }
      model WidgetNameAvailabilityContent { name: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; }
      @autoRoute @post ${action}
      op checkNameAvailability(@body body: WidgetNameAvailabilityContent): WidgetNameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([{ code, message: /name-availability method/ }]);
});

it("recognizes a manually routed POST with an availability contract", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityContent { name: string; }
      model NameAvailabilityResult { nameAvailable: boolean; reason?: NameUnavailableReason; }
      enum NameUnavailableReason { Invalid, AlreadyExists }
      @route("/widgets/checkNameAvailability") @post
      op probe(@body body: NameAvailabilityContent): NameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([{ code }, { code }, { code }, { code }]);
});

it("requires a complete final action segment, POST, and contract evidence for manual routes", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityContent { name: string; }
      model NameAvailabilityResult { nameAvailable: boolean; }
      @route("/widgets/precheckNameAvailability") @post
      op first(@body body: NameAvailabilityContent): NameAvailabilityResult;
      @route("/widgets/checkNameAvailability/child") @post
      op second(@body body: NameAvailabilityContent): NameAvailabilityResult;
      @route("/widgets/{checkNameAvailability}") @post
      op third(@path checkNameAvailability: string, @body body: NameAvailabilityContent): NameAvailabilityResult;
      @route("/widgets/checkNameAvailability") @get
      op fourth(): NameAvailabilityResult;
      @route("/other/checkNameAvailability") @post
      op fifth(@body body: NameAvailabilityContent): string;
    `,
    )
    .toBeValid();
});

it("uses method and availability-contract evidence when the route was renamed", async () => {
  await tester
    .expect(
      `
      model WidgetNameAvailabilityContent { name: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; }
      @clientName("Probe", "csharp")
      @route("/widgets/probe") @post
      op checkWidgetNameAvailability(@body body: WidgetNameAvailabilityContent): WidgetNameAvailabilityResult;
      @route("/widgets/validate") @post
      op validate(@body body: string): string;
    `,
    )
    .toEmitDiagnostics([{ code, message: /name-availability method/ }]);
});

it("finds inherited wire-named fields and unwraps a nullable reason enum", async () => {
  await tester
    .expect(
      `
      model AvailabilityFields {
        @encodedName("application/json", "nameAvailable") available: boolean;
        @encodedName("application/json", "reason") failure?: NameUnavailableReason | null;
      }
      model NameAvailabilityResult extends AvailabilityFields {}
      enum NameUnavailableReason { Invalid, AlreadyExists }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(): NameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([
      { code, message: /response model/ },
      { code, message: /reason type/ },
    ]);
});

it("does not use hidden or non-payload properties as availability evidence", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityResult {
        @visibility(Lifecycle.Create) nameAvailable: boolean;
        @header reason?: NameUnavailableReason;
      }
      enum NameUnavailableReason { Invalid }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(): NameAvailabilityResult;
    `,
    )
    .toBeValid();
});

it("deduplicates equivalent success bodies across statuses and media without losing a body to no-content", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityResult { nameAvailable: boolean; }
      model JsonResult {
        @statusCode status: 200;
        @header contentType: "application/json";
        @body body: NameAvailabilityResult;
      }
      model OtherResult {
        @statusCode status: 200;
        @header contentType: "application/vnd.contoso+json";
        @body body: NameAvailabilityResult;
      }
      model CreatedResult {
        @statusCode status: 201;
        @body body: NameAvailabilityResult;
      }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(): JsonResult | OtherResult | CreatedResult | NoContentResponse;
    `,
    )
    .toEmitDiagnostics([{ code, message: /response model/ }]);
});

it("checks a response whose only successful status is a range", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityResult {
        @statusCode @minValue(200) @maxValue(299) status: int32;
        nameAvailable: boolean;
      }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(): NameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([{ code, message: /response model/ }]);
});

it("checks each distinct success payload without descending into unrelated nested models", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityResult { nameAvailable: boolean; }
      model NameAvailabilityResponse { nameAvailable: boolean; }
      model Envelope { value: NameAvailabilityResult; }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability():
        { @statusCode status: 200; @body body: NameAvailabilityResult; } |
        { @statusCode status: 201; @body body: NameAvailabilityResponse; } |
        { @statusCode status: 202; @body body: Envelope; };
    `,
    )
    .toEmitDiagnostics([
      { code, message: /response model/ },
      { code, message: /response model/ },
    ]);
});

it("compares established method and request nouns even without an availability response", async () => {
  await tester
    .expect(
      `
      model WidgetChildNameAvailabilityContent { name: string; }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: WidgetChildNameAvailabilityContent): NoContentResponse;
    `,
    )
    .toEmitDiagnostics([{ code, message: /different resource nouns/ }]);
});

it("compares established nouns containing acronyms and digits", async () => {
  await tester
    .expect(
      `
      @clientName(exact("IPv4NameAvailabilityContent"), "csharp")
      model Input { name: string; type: string; }
      @clientName(exact("IPv6NameAvailabilityResult"), "csharp")
      model Output { nameAvailable: boolean; }
      @clientName(exact("CheckIPv4NameAvailability"), "csharp")
      @post @action("checkNameAvailability")
      op check(@body body: Input): Output;
    `,
    )
    .toEmitDiagnostics([{ code, message: /different resource nouns/ }]);
});

it("rejects structurally generic Check qualifiers", async () => {
  await tester
    .expect(
      `
      model CheckNameAvailabilityContent { name: string; }
      model CheckNameAvailabilityResult { nameAvailable: boolean; reason?: CheckNameUnavailableReason; }
      enum CheckNameUnavailableReason { Invalid }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: CheckNameAvailabilityContent): CheckNameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([{ code }, { code }, { code }]);
});

it("classifies a name/type request wrapper independently of payload spelling", async () => {
  await tester
    .expect(
      `
      model AvailabilityInput { name: string; type: string; }
      model AvailabilityOutput { nameAvailable: boolean; reason?: FailureReason; }
      enum FailureReason { Invalid, AlreadyExists }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: AvailabilityInput): AvailabilityOutput;
    `,
    )
    .toEmitDiagnostics([
      { code, message: /request model should use/ },
      { code, message: /response model should use/ },
      { code, message: /reason type needs generated-surface review/ },
    ]);
});

it.each(["Global", "Local"])(
  "does not infer transport dedication from the standard ARM %s template",
  async (scope) => {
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
      model AvailabilityInput { name: string; }
      model AvailabilityOutput { nameAvailable: boolean; reason?: FailureReason; }
      enum FailureReason { Invalid, AlreadyExists }
      op checkWidgetNameAvailability is Azure.ResourceManager.check${scope}NameAvailability<AvailabilityInput, AvailabilityOutput>;
    `,
      )
      .toEmitDiagnostics([
        { code, message: /request model needs generated-surface review/ },
        { code, message: /response model should use/ },
        { code, message: /reason type needs generated-surface review/ },
      ]);
  },
);

it.each(["Global", "Local"])(
  "does not treat a richer domain model passed to the ARM %s template as dedicated content",
  async (scope) => {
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
      model Widget { name: string; type: string; properties: Record<string>; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; reason?: WidgetNameUnavailableReason; }
      enum WidgetNameUnavailableReason { Invalid, AlreadyExists }
      op checkWidgetNameAvailability is Azure.ResourceManager.check${scope}NameAvailability<Widget, WidgetNameAvailabilityResult>;
    `,
      )
      .toEmitDiagnostics([{ code, message: /request model needs generated-surface review/ }]);
  },
);

it.each(["Widget", "WidgetChild"])(
  "compares both ARM availability owners of a shared family against the %s method noun",
  async (noun) => {
    const armTester = createLinterRuleTester(
      await ArmTester.createInstance(),
      csharpNameAvailabilityRule,
      "@azure-tools/typespec-client-generator-core",
    );
    const result = armTester.expect(
      `
      @service @armProviderNamespace
      namespace Microsoft.Contoso;
      model WidgetNameAvailabilityContent { name: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; reason?: WidgetNameUnavailableReason; }
      enum WidgetNameUnavailableReason { Invalid, AlreadyExists }
      namespace Global {
        op check${noun}NameAvailability is Azure.ResourceManager.checkGlobalNameAvailability<WidgetNameAvailabilityContent, WidgetNameAvailabilityResult>;
      }
      namespace Local {
        op check${noun}NameAvailability is Azure.ResourceManager.checkLocalNameAvailability<WidgetNameAvailabilityContent, WidgetNameAvailabilityResult>;
      }
    `,
    );
    if (noun === "Widget") {
      await result.toBeValid();
    } else {
      await result.toEmitDiagnostics([
        { code, message: /different resource nouns/ },
        { code, message: /different resource nouns/ },
      ]);
    }
  },
);

it("does not assume the emitter's request suffix replacement is safe when an exposed type occupies the target", async () => {
  await tester
    .expect(
      `
      model WidgetNameAvailabilityContent { id: string; }
      model WidgetNameAvailabilityRequest { name: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; }
      @route("/other") @get op getContent(): WidgetNameAvailabilityContent;
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: WidgetNameAvailabilityRequest): WidgetNameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([{ code, message: /collision.*review|review.*collision/i }]);
});

it("hands complex C# identifier projection to review rather than silently accepting it", async () => {
  await tester
    .expect(
      `
      @clientName("widget_name_availability_content", "csharp")
      model WidgetNameAvailabilityContent { name: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: WidgetNameAvailabilityContent): WidgetNameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([{ code, message: /needs generated-surface review/ }]);
});

it("does not treat internal non-body parameter types as a public convenience signature", async () => {
  await tester
    .expect(
      `
      @access(Access.internal, "csharp") enum Mode { Standard }
      model NameAvailabilityContent { name: string; }
      model NameAvailabilityResult { nameAvailable: boolean; }
      @post @action("checkNameAvailability")
      op checkNameAvailability(@query mode: Mode, @body body: NameAvailabilityContent): NameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([{ code, message: /name-availability method/ }]);
});

it("does not infer a dedicated wrapper from name/type fields on a richer domain model", async () => {
  await tester
    .expect(
      `
      model Widget { name: string; type: string; properties: Record<string>; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; reason?: FailureReason; }
      enum FailureReason { Invalid }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: Widget): WidgetNameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([
      { code, message: /request model needs generated-surface review/ },
      { code, message: /reason type needs generated-surface review/ },
    ]);
});

it("unwraps a nullable request before checking its transport role", async () => {
  await tester
    .expect(
      `
      model AvailabilityInput { name: string; type: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: AvailabilityInput | null): WidgetNameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([{ code, message: /request model should use/ }]);
});

it.each(["void", "int32"])(
  "checks the original response and override parameters when a parameter-only override declares %s",
  async (returnType) => {
    const overrideTester = createLinterRuleTester(
      await SimpleBaseTester.createInstance(),
      csharpNameAvailabilityRule,
      "@azure-tools/typespec-client-generator-core",
    );
    await overrideTester
      .expect(
        createClientCustomizationInput(
          `
          @service namespace TestService;
          model NameAvailabilityContent { name: string; }
          model NameAvailabilityResult { nameAvailable: boolean; reason?: NameUnavailableReason; }
          enum NameUnavailableReason { Invalid }
          @post @action("checkNameAvailability")
          op checkWidgetNameAvailability(@body body: NameAvailabilityContent): NameAvailabilityResult;
        `,
          `
          namespace Customizations;
          op check(body: TestService.NameAvailabilityContent): ${returnType};
          @@override(TestService.checkWidgetNameAvailability, check, "csharp");
        `,
        ),
      )
      .toEmitDiagnostics([
        { code, message: /request model should use/ },
        { code, message: /response model should use/ },
        { code, message: /reason type should use/ },
      ]);
  },
);

it("requests review for reshaped override parameters without losing response checks", async () => {
  const overrideTester = createLinterRuleTester(
    await SimpleBaseTester.createInstance(),
    csharpNameAvailabilityRule,
    "@azure-tools/typespec-client-generator-core",
  );
  await overrideTester
    .expect(
      createClientCustomizationInput(
        `
        @service namespace TestService;
        model NameAvailabilityContent { name: string; }
        model NameAvailabilityResult { nameAvailable: boolean; }
        @post @action("checkNameAvailability")
        op checkWidgetNameAvailability(@body body: NameAvailabilityContent): NameAvailabilityResult;
      `,
        `
        namespace Customizations;
        model Options { body: TestService.NameAvailabilityContent; }
        op check(options: Options): void;
        @@override(TestService.checkWidgetNameAvailability, check, "csharp");
      `,
      ),
    )
    .toEmitDiagnostics([
      { code, message: /request model needs generated-surface review.*overridden parameters/ },
      { code, message: /response model should use/ },
    ]);
});

it("does not check a result intentionally replaced with void", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityResult { nameAvailable: boolean; }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(): NameAvailabilityResult;
      #suppress "@azure-tools/typespec-client-generator-core/override-response-replacement" "Intentional test replacement."
      @@override(checkWidgetNameAvailability, replaceResponseWithVoid(checkWidgetNameAvailability), "csharp");
    `,
    )
    .toBeValid();
});

it.each(['@access(Access.internal, "csharp")', '@scope("python")'])(
  "uses wire nameAvailable as role evidence despite %s on that member",
  async (customization) => {
    await tester
      .expect(
        `
        model NameAvailabilityResult {
          ${customization} nameAvailable: boolean;
          reason?: NameUnavailableReason;
        }
        enum NameUnavailableReason { Invalid }
        @route("/widgets/checkNameAvailability") @post
        op probe(): NameAvailabilityResult;
      `,
      )
      .toEmitDiagnostics([
        { code, message: /name-availability method should use/ },
        { code, message: /response model should use/ },
        { code, message: /reason type should use/ },
      ]);
  },
);

it("does not check an enum exposed only by an internal reason member", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityResult {
        nameAvailable: boolean;
        @access(Access.internal, "csharp") reason?: NameUnavailableReason;
      }
      enum NameUnavailableReason { Invalid }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(): NameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([{ code, message: /response model should use/ }]);
});

it("requests review for request/result/reason contracts reused by unrelated APIs", async () => {
  await tester
    .expect(
      `
      model Widget { name: string; type: string; }
      model WidgetState { nameAvailable: boolean; reason?: FailureReason; }
      enum FailureReason { Invalid }
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: Widget): WidgetState;
      @route("/widgets") @post
      op createWidget(@body body: Widget): WidgetState;
    `,
    )
    .toEmitDiagnostics([
      { code, message: /request model needs generated-surface review.*reusable domain type/ },
      { code, message: /response model needs generated-surface review.*reusable domain type/ },
      { code, message: /reason type needs generated-surface review.*reusable domain type/ },
    ]);
});

it("requests review once for an ambiguous enum shared only by availability contracts", async () => {
  await tester
    .expect(
      `
      model WidgetNameAvailabilityContent { name: string; type: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; reason?: FailureReason; }
      model WidgetChildNameAvailabilityContent { name: string; type: string; }
      model WidgetChildNameAvailabilityResult { nameAvailable: boolean; reason?: FailureReason; }
      enum FailureReason { Invalid, AlreadyExists }
      @route("/widgets") @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: WidgetNameAvailabilityContent): WidgetNameAvailabilityResult;
      @route("/children") @post @action("checkNameAvailability")
      op checkWidgetChildNameAvailability(@body body: WidgetChildNameAvailabilityContent): WidgetChildNameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([{ code, message: /reason type needs generated-surface review/ }]);
});

it("reports a suffix collision only once for a contract shared by availability operations", async () => {
  await tester
    .expect(
      `
      model WidgetNameAvailabilityContent { id: string; }
      model WidgetNameAvailabilityRequest { name: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; }
      @route("/other") @get op getContent(): WidgetNameAvailabilityContent;
      namespace Global {
        @route("/global") @post @action("checkNameAvailability")
        op checkWidgetNameAvailability(@body body: WidgetNameAvailabilityRequest): WidgetNameAvailabilityResult;
      }
      namespace Local {
        @route("/local") @post @action("checkNameAvailability")
        op checkWidgetNameAvailability(@body body: WidgetNameAvailabilityRequest): WidgetNameAvailabilityResult;
      }
    `,
    )
    .toEmitDiagnostics([
      { code, message: /request model needs generated-surface review.*collision/ },
    ]);
});

it("finds a suffix collision in an inherited exposed base model", async () => {
  await tester
    .expect(
      `
      model WidgetNameAvailabilityContent { id: string; }
      model Widget extends WidgetNameAvailabilityContent { value: string; }
      model WidgetNameAvailabilityRequest { name: string; }
      model WidgetNameAvailabilityResult { nameAvailable: boolean; }
      @route("/widgets") @get op getWidget(): Widget;
      @post @action("checkNameAvailability")
      op checkWidgetNameAvailability(@body body: WidgetNameAvailabilityRequest): WidgetNameAvailabilityResult;
    `,
    )
    .toEmitDiagnostics([
      { code, message: /request model needs generated-surface review.*collision/ },
    ]);
});

it.each([
  { namespace: "Other", name: "WidgetNameAvailabilityContent", collision: false },
  { namespace: "TestService", name: "WidgetNameAvailabilityContent", collision: true },
  { namespace: "TestService", name: "widgetNameAvailabilityContent", collision: false },
  { namespace: "testService", name: "WidgetNameAvailabilityContent", collision: false },
])(
  "scopes suffix collisions to exact C# identifiers: %j",
  async ({ namespace, name, collision }) => {
    const result = tester.expect(
      `
    namespace Domain {
      @clientNamespace("${namespace}", "csharp")
      @clientName(exact("${name}"), "csharp")
      model Content { id: string; }
    }
    model WidgetNameAvailabilityRequest { name: string; }
    model WidgetNameAvailabilityResult { nameAvailable: boolean; }
    @route("/other") @get op getContent(): Domain.Content;
    @post @action("checkNameAvailability")
    op checkWidgetNameAvailability(@body body: WidgetNameAvailabilityRequest): WidgetNameAvailabilityResult;
  `,
    );
    if (collision) {
      await result.toEmitDiagnostics([
        { code, message: /request model needs generated-surface review.*collision/ },
      ]);
    } else {
      await result.toBeValid();
    }
  },
);
