import {
  createLinterRuleTester,
  expectDiagnosticEmpty,
  expectDiagnostics,
  type LinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { csharpUseOnSuffixRule } from "../../src/rules/csharp-use-on-suffix.js";
import { ArmTester, SimpleTesterWithService } from "../tester.js";

const code = "@azure-tools/typespec-client-generator-core/csharp-use-on-suffix";
let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await SimpleTesterWithService.createInstance();
  tester = createLinterRuleTester(
    runner,
    csharpUseOnSuffixRule,
    "@azure-tools/typespec-client-generator-core",
  );
});

describe("csharp-use-on-suffix", () => {
  it("reports public timestamp properties using effective C# names", async () => {
    await tester
      .expect(
        `
      model Widget { @clientName("CreatedAt", "csharp") createdOn: utcDateTime; }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics({
        code,
        severity: "warning",
        message:
          "Timestamp property or parameter 'CreatedAt' should end with 'On' for C#. Choose a meaningful name such as 'CreatedOn', 'UpdatedOn', 'StartedOn', or 'ExpiresOn'. Use a C#-scoped @clientName override to preserve the wire name.",
      });
  });

  it("reports public method parameters", async () => {
    await tester
      .expect(
        `
      @get op read(@query startedAt: offsetDateTime): void;
    `,
      )
      .toEmitDiagnostics({ code });
  });

  it("accepts On for properties and parameters", async () => {
    await tester
      .expect(
        `
      model Widget { createdOn?: utcDateTime | null; expiresOn: offsetDateTime; }
      @get op read(@query startedOn: utcDateTime): Widget;
    `,
      )
      .toBeValid();
  });

  it("excludes non-timestamp types", async () => {
    await tester
      .expect(
        `
      model Widget {
        creationDate: plainDate;
        startTime: plainTime;
        expiration: duration;
        timestamp: string;
        timestamps: utcDateTime[];
      }
      @get op read(): Widget;
    `,
      )
      .toBeValid();
  });

  it("excludes unused models and internal operations", async () => {
    await tester
      .expect(
        `
      model Unused { createdAt: utcDateTime; }
      @access(Access.internal, "csharp")
      @get op read(@query createdAt: utcDateTime): void;
    `,
      )
      .toBeValid();
  });

  it.each([
    ["utcDateTime", ""],
    ["offsetDateTime", ""],
    ["utcDateTime | null", ""],
    ["NullableTimestamp", "union NullableTimestamp { utcDateTime, null }"],
    ["Timestamp", "scalar Timestamp extends utcDateTime;"],
    ["Timestamp", "scalar Base extends offsetDateTime; scalar Timestamp extends Base;"],
    ["Timestamp", "alias Timestamp = utcDateTime;"],
    ["Timestamp", '@encode("unixTimestamp", int64) scalar Timestamp extends utcDateTime;'],
  ])("checks optional properties and parameters of type %s (%s)", async (type, declaration) => {
    await tester
      .expect(
        `
      ${declaration}
      model Widget { createdAt?: ${type}; }
      @get op read(@query startedAt?: ${type}): Widget;
    `,
      )
      .toEmitDiagnostics([{ code }, { code }]);
  });

  it.each(["createdAt", "startTime", "time", "createdon", "Onset"])(
    "rejects %s without guessing event semantics",
    async (name) => {
      await tester
        .expect(
          `
        model Widget { ${name}: utcDateTime; }
        @get op read(): Widget;
      `,
        )
        .toEmitDiagnostics({ code, target: name });
    },
  );

  it("honors inline, augmented, and unscoped client names", async () => {
    await tester
      .expect(
        `
      model Widget {
        @clientName("CreatedOn", "csharp") createdAt: utcDateTime;
        @clientName("ExpiresOn") expirationTime: offsetDateTime;
        updatedAt: utcDateTime;
      }
      @get op read(@query startedAt: utcDateTime): Widget;
      @@clientName(Widget.updatedAt, "UpdatedOn", "csharp");
      @@clientName(read::parameters.startedAt, "startedOn", "csharp");
    `,
      )
      .toBeValid();
  });

  it("does not use another language's client names", async () => {
    await tester
      .expect(
        `
      model Widget { @clientName("CreatedOn", "java") createdAt: utcDateTime; }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics({ code, target: "createdAt" });
  });

  it("uses C# property and scalar alternate types in both directions", async () => {
    await tester
      .expect(
        `
      @alternateType(string, "csharp") scalar TextTimestamp extends utcDateTime;
      @alternateType(utcDateTime, "csharp") scalar ActualTimestamp extends string;
      model Widget {
        @alternateType(string, "csharp") serializedAt: utcDateTime;
        textAt: TextTimestamp;
        @alternateType(utcDateTime, "csharp") createdAt: string;
        updatedAt: ActualTimestamp;
      }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics([
        { code, target: "createdAt" },
        { code, target: "updatedAt" },
      ]);
  });

  it("does not use another language's alternate type", async () => {
    await tester
      .expect(
        `
      model Widget { @alternateType(string, "python") createdAt: utcDateTime; }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics({ code });
  });

  it("does not misclassify external C# types as DateTimeOffset", async () => {
    await tester
      .expect(
        `
      @alternateType({identity: "System.DateTime"}, "csharp")
      scalar CustomDateTime extends utcDateTime;
      model Widget { createdAt: CustomDateTime; }
      @get op read(): Widget;
    `,
      )
      .toBeValid();
  });

  it("excludes internal models and internal or hidden properties", async () => {
    await tester
      .expect(
        `
      @access(Access.internal, "csharp")
      model Internal { createdAt: utcDateTime; }
      model Widget {
        @access(Access.internal, "csharp") createdAt: utcDateTime;
        @invisible(Lifecycle) updatedAt: utcDateTime;
        @scope("python") startedAt: utcDateTime;
      }
      @get @route("/public") op read(): Widget;
      @access(Access.internal, "csharp")
      @get @route("/internal") op readInternal(): Internal;
    `,
      )
      .toBeValid();
  });

  it("does not exclude a public member because it is internal in another language", async () => {
    await tester
      .expect(
        `
      @access(Access.internal, "python")
      model Widget { @access(Access.internal, "python") createdAt: utcDateTime; }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics({ code });
  });

  it("excludes operations outside the C# scope or without convenience methods", async () => {
    await tester
      .expect(
        `
      @scope("python") @get @route("/python")
      op pythonOnly(@query createdAt: utcDateTime): void;
      @convenientAPI(false, "csharp") @get @route("/protocol")
      op protocolOnly(@query createdAt: utcDateTime): void;
    `,
      )
      .toBeValid();
  });

  it("checks subclient method parameters", async () => {
    await tester
      .expect(
        `
      interface Widgets { @get read(@query startedAt: utcDateTime): void; }
    `,
      )
      .toEmitDiagnostics({ code });
  });

  it("checks client initialization parameters", async () => {
    await tester
      .expect(
        `
      model Initialization { startedAt: utcDateTime; }
      @@clientInitialization(TestService, {parameters: Initialization});
      @get op read(@query startedAt: utcDateTime): void;
    `,
      )
      .toEmitDiagnostics({ code });
  });

  it("deduplicates inherited, spread, model-is, and parameter copies", async () => {
    await tester
      .expect(
        `
      model Base { createdAt: utcDateTime; }
      model Spread { ...Base; }
      model Copy is Base;
      model Derived extends Base { copy: Copy; spread: Spread; }
      @post op read(...Base): Derived;
    `,
      )
      .toEmitDiagnostics({ code });
  });

  it("checks different C# names on copies of the same declaration", async () => {
    await tester
      .expect(
        `
      model Base { createdAt: utcDateTime; }
      model Copy is Base;
      @@clientName(Copy.createdAt, "UpdatedAt", "csharp");
      model Widget { base: Base; copy: Copy; }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics([{ code }, { code }]);
  });

  it("ignores timestamps declared in Azure.Core and Azure.ResourceManager libraries", async () => {
    const libraryTester = createLinterRuleTester(
      await ArmTester.createInstance(),
      csharpUseOnSuffixRule,
      "@azure-tools/typespec-client-generator-core",
    );
    await libraryTester
      .expect(
        `
      @service namespace TestService;
      model Widget {
        systemData: Azure.ResourceManager.CommonTypes.SystemData;
        error: Azure.Core.Foundations.Error;
      }
      @get op read(): Widget;
    `,
      )
      .toBeValid();
  });

  it("allows suppression to preserve a shipped C# API", async () => {
    const diagnostics = await SimpleTesterWithService.diagnose(
      `
      model Widget {
        #suppress "${code}" "Preserve the shipped public C# name."
        createdAt: utcDateTime;
      }
      @get op read(): Widget;
    `,
      { compilerOptions: { linterRuleSet: { enable: { [code]: true } } } },
    );
    expectDiagnosticEmpty(diagnostics);
  });

  it("checks At names for AI projects through options on the inherited C# rule", async () => {
    const diagnostics = await SimpleTesterWithService.diagnose(
      `
      model Widget {
        @clientName("CreatedAt", "csharp") createdOn: utcDateTime;
        expiresAt?: offsetDateTime | null;
      }
      @get op read(@query startedAt: utcDateTime): Widget;
    `,
      {
        compilerOptions: {
          linterRuleSet: {
            extends: ["@azure-tools/typespec-client-generator-core/best-practices:csharp"],
            enable: { [code]: { suffix: "At" } },
          },
        },
      },
    );
    expectDiagnosticEmpty(diagnostics);
  });

  it("reports On and other suffixes when AI projects require At", async () => {
    const diagnostics = await SimpleTesterWithService.diagnose(
      `
      model Widget { createdOn: utcDateTime; }
      @get op read(@query startTime: utcDateTime): Widget;
    `,
      { compilerOptions: { linterRuleSet: { enable: { [code]: { suffix: "At" } } } } },
    );
    expectDiagnostics(diagnostics, [
      {
        code,
        target: "createdOn",
        message:
          "Timestamp property or parameter 'createdOn' should end with 'At' for C#. Choose a meaningful name such as 'CreatedAt', 'UpdatedAt', 'StartedAt', or 'ExpiresAt'. Use a C#-scoped @clientName override to preserve the wire name.",
      },
      { code, target: "startTime" },
    ]);
  });

  it("keeps On as the default when configured with an empty options object", async () => {
    const diagnostics = await SimpleTesterWithService.diagnose(
      `model Widget { createdAt: utcDateTime; } @get op read(): Widget;`,
      { compilerOptions: { linterRuleSet: { enable: { [code]: {} } } } },
    );
    expectDiagnostics(diagnostics, [{ code, target: "createdAt" }]);
  });

  it.each([{ suffix: "Time" }, { suffix: true }, { sdk: "ai" }])(
    "rejects invalid rule options %j",
    async (options) => {
      const diagnostics = await SimpleTesterWithService.diagnose(`@get op read(): void;`, {
        compilerOptions: { linterRuleSet: { enable: { [code]: options } } },
      });
      expectDiagnostics(diagnostics, [{ code: "invalid-rule-options" }]);
    },
  );

  it("enables the rule through the C# ruleset without offering an unsafe automatic rename", async () => {
    const diagnostics = await SimpleTesterWithService.diagnose(
      `
      model Widget { time: utcDateTime; }
      @get op read(): Widget;
    `,
      {
        compilerOptions: {
          linterRuleSet: {
            extends: ["@azure-tools/typespec-client-generator-core/best-practices:csharp"],
          },
        },
      },
    );
    expectDiagnostics(diagnostics, [{ code, target: "time" }]);
    expect(diagnostics[0].codefixes?.every((fix) => fix.id === "suppress") ?? true).toBe(true);
  });
});
