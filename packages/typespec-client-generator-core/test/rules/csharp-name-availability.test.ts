import { createLinterRuleTester, type LinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, expect, it } from "vitest";

import { csharpNameAvailabilityRule } from "../../src/rules/csharp-name-availability.js";
import { ArmTester, SimpleTester, SimpleTesterWithService } from "../tester.js";

const libraryName = "@azure-tools/typespec-client-generator-core";
const code = `${libraryName}/csharp-name-availability`;
let tester: LinterRuleTester;

beforeEach(async () => {
  tester = createLinterRuleTester(
    await SimpleTesterWithService.createInstance(),
    csharpNameAvailabilityRule,
    libraryName,
  );
});

it.each(["checkNameAvailability", "CheckNameAvailability", "checkNameAvailabilityAsync"])(
  "reports generic public service operation %s without contract inference",
  async (name) => {
    await tester.expect(`op ${name}(): void;`).toEmitDiagnostics({
      code,
      severity: "warning",
      message: `C# name '${name}' is too generic. Choose a resource- or provider-qualified name and use @clientName("<chosen name>", "csharp") if needed.`,
    });
  },
);

it.each([
  "NameAvailabilityContent",
  "NameAvailabilityResult",
  "NameAvailabilityRequest",
  "NameAvailabilityResponse",
  "NameAvailabilityParameters",
  "CheckNameAvailabilityContent",
  "CheckNameAvailabilityResult",
  "CheckNameAvailabilityRequest",
  "CheckNameAvailabilityResponse",
  "CheckNameAvailabilityParameters",
])("reports public source model %s without requiring operation reachability", async (name) => {
  await tester.expect(`model ${name} { value: string; }`).toEmitDiagnostics({ code });
});

it.each([
  "NameUnavailableReason",
  "NameUnavailabilityReason",
  "CheckNameAvailabilityReason",
  "CheckNameUnavailableReason",
])("reports generic enum %s", async (name) => {
  await tester.expect(`enum ${name} { Invalid, AlreadyExists }`).toEmitDiagnostics({ code });
});

it.each(['Invalid: "Invalid", AlreadyExists: "AlreadyExists"', 'Invalid: "Invalid", string'])(
  "reports a generic enum-like union with variants %s",
  async (variants) => {
    await tester.expect(`union NameUnavailableReason { ${variants} }`).toEmitDiagnostics({ code });
  },
);

it("reports a public source generic model even when used by an unrelated action", async () => {
  await tester
    .expect(
      `
      model NameAvailabilityRequest { name: string; }
      @post @action("validate")
      op validate(@body body: NameAvailabilityRequest): void;
    `,
    )
    .toEmitDiagnostics({ code });
});

it("honors C# name overrides that remove generic names", async () => {
  await tester
    .expect(
      `
      @clientName("WidgetNameAvailabilityContent", "csharp")
      model NameAvailabilityContent { name: string; }
      @clientName("WidgetNameAvailabilityResult", "csharp")
      model NameAvailabilityResult { nameAvailable: boolean; }
      @clientName("WidgetNameUnavailableReason", "csharp")
      enum NameUnavailableReason { Invalid }
      @clientName("WidgetChildNameUnavailableReason", "csharp")
      union CheckNameAvailabilityReason { Invalid: "Invalid", string }
      @clientName("CheckWidgetNameAvailability", "csharp")
      op checkNameAvailability(): void;
    `,
    )
    .toBeValid();
});

it("reports effective C# overrides that introduce generic names", async () => {
  await tester
    .expect(
      `
      model Input { name: string; }
      enum Failure { Invalid }
      union FailureKind { Invalid: "Invalid", string }
      op validate(): void;
      @@clientName(Input, "NameAvailabilityContent", "csharp");
      @@clientName(Failure, "NameUnavailableReason", "csharp");
      @@clientName(FailureKind, "CheckNameAvailabilityReason", "csharp");
      @@clientName(validate, exact("CheckNameAvailability"), "csharp");
    `,
    )
    .toEmitDiagnostics([
      { code, message: /C# name 'NameAvailabilityContent' is too generic/ },
      { code, message: /C# name 'CheckNameAvailability' is too generic/ },
      { code, message: /C# name 'CheckNameAvailabilityReason' is too generic/ },
      { code, message: /C# name 'NameUnavailableReason' is too generic/ },
    ]);
});

it("does not use other-language overrides to qualify C# names", async () => {
  await tester
    .expect(
      `
      @clientName("WidgetNameAvailabilityResult", "python")
      model NameAvailabilityResult { value: string; }
      @clientName("CheckWidgetNameAvailability", "python")
      op checkNameAvailability(): void;
    `,
    )
    .toEmitDiagnostics([{ code }, { code }]);
});

it("normalizes only the first letter unless an exact name preserves it", async () => {
  await tester
    .expect(
      `
      model nameAvailabilityContent {}
      enum nameUnavailableReason { Invalid }
      namespace Exact {
        @clientName(exact("nameAvailabilityResult"), "csharp")
        model Result {}
        @clientName(exact("nameUnavailableReason"), "csharp")
        enum Reason { Invalid }
        @clientName(exact("checkNameAvailability"), "csharp")
        op check(): void;
      }
    `,
    )
    .toEmitDiagnostics([{ code }, { code }]);
});

it("accepts arbitrary qualified names without comparing nouns or enforcing model suffixes", async () => {
  await tester
    .expect(
      `
      model FooNameAvailabilityRequest { name: string; }
      model BarNameAvailabilityResponse { nameAvailable: boolean; reason?: BazNameUnavailabilityReason; }
      enum BazNameUnavailabilityReason { Invalid }
      union OtherNameUnavailableReason { Invalid: "Invalid", string }
      @post @action("checkNameAvailability")
      op checkQuuxNameAvailability(@body body: FooNameAvailabilityRequest): BarNameAvailabilityResponse;
    `,
    )
    .toBeValid();
});

it("accepts unrelated and complex names without guessing identifier projection", async () => {
  await tester
    .expect(
      `
      @clientName("widget_name_availability_content", "csharp")
      model Input { name: string; type: string; }
      model Output { nameAvailable: boolean; reason?: FailureReason; }
      enum FailureReason { Invalid }
      model NameAvailabilityContentDetails {}
      enum NameUnavailableReasonDetails { Invalid }
      @post @route("/checkNameAvailability")
      op probe(@body body: Input): Output;
      namespace Other {
        @clientName("check_name_availability", "csharp")
        op checkNameAvailability(): void;
      }
    `,
    )
    .toBeValid();
});

it("does not treat a non-enum union as a reason enum", async () => {
  await tester
    .expect(
      `
      model Details { message: string; }
      union NameUnavailableReason { string, Details }
    `,
    )
    .toBeValid();
});

it("ignores C# internal declarations, including namespace access", async () => {
  await tester
    .expect(
      `
      @access(Access.internal, "csharp")
      model NameAvailabilityContent {}
      @access(Access.internal, "csharp")
      enum NameUnavailableReason { Invalid }
      @access(Access.internal, "csharp")
      union CheckNameAvailabilityReason { Invalid: "Invalid", string }
      @access(Access.internal, "csharp")
      op checkNameAvailability(): void;
      @access(Access.internal, "csharp")
      @route("/hidden")
      namespace Hidden {
        model NameAvailabilityResult {}
        op checkNameAvailability(): void;
      }
    `,
    )
    .toBeValid();
});

it("ignores excluded operations and operations with both APIs disabled", async () => {
  await tester
    .expect(
      `
      @scope("python")
      op checkNameAvailability(): void;
      @route("/disabled")
      namespace Disabled {
        @protocolAPI(false, "csharp") @convenientAPI(false, "csharp")
        op checkNameAvailability(): void;
      }
    `,
    )
    .toBeValid();
});

it("checks protocol-only and convenience-only service operations", async () => {
  await tester
    .expect(
      `
      @convenientAPI(false, "csharp")
      op checkNameAvailability(): void;
      @route("/convenience")
      namespace Convenience {
        @protocolAPI(false, "csharp")
        op checkNameAvailability(): void;
      }
    `,
    )
    .toEmitDiagnostics([{ code }, { code }]);
});

it("checks public source types outside services but not non-service operations", async () => {
  const nonServiceTester = createLinterRuleTester(
    await SimpleTester.createInstance(),
    csharpNameAvailabilityRule,
    libraryName,
  );
  await nonServiceTester
    .expect(`model NameAvailabilityResult {} op checkNameAvailability(): void;`)
    .toEmitDiagnostics({ code });
});

it("ignores C# alternate-mapped types", async () => {
  await tester
    .expect(
      `
      @alternateType({ identity: "External.Content" }, "csharp")
      model NameAvailabilityContent {}
      @alternateType({ identity: "External.Reason" }, "csharp")
      enum NameUnavailableReason { Invalid }
      @alternateType({ identity: "External.ReasonKind" }, "csharp")
      union CheckNameAvailabilityReason { Invalid: "Invalid", string }
    `,
    )
    .toBeValid();
});

it("ignores imported Azure.Core and Azure.ResourceManager declarations", async () => {
  const libraryTester = createLinterRuleTester(
    await ArmTester.createInstance(),
    csharpNameAvailabilityRule,
    libraryName,
  );
  await libraryTester
    .expect(
      `
      alias Input = Azure.ResourceManager.CommonTypes.CheckNameAvailabilityRequest;
      alias Output = Azure.ResourceManager.CommonTypes.CheckNameAvailabilityResponse;
      alias Reason = Azure.ResourceManager.CommonTypes.CheckNameAvailabilityReason;
      alias Error = Azure.Core.Foundations.ErrorResponse;
    `,
    )
    .toBeValid();
});

it("does not offer naming fixes (compiler suppression is allowed)", async () => {
  const runner = await SimpleTesterWithService.createInstance();
  const [, diagnostics] = await runner.compileAndDiagnose(`op checkNameAvailability(): void;`, {
    compilerOptions: { linterRuleSet: { enable: { [code]: true } } },
  });
  expect(diagnostics).toHaveLength(1);
  expect(diagnostics[0].code).toBe(code);
  expect((diagnostics[0].codefixes ?? []).filter((fix) => fix.id !== "suppress")).toHaveLength(0);
});
