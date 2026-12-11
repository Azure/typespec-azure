import {
  createLinterRuleTester,
  expectDiagnosticEmpty,
  expectDiagnostics,
  type LinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { csharpUseOnSuffixRule } from "../../src/rules/csharp-use-on-suffix.js";
import { SimpleTester, SimpleTesterWithService } from "../tester.js";

const code = "@azure-tools/typespec-client-generator-core/csharp-use-on-suffix";
let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await SimpleTesterWithService.createInstance();
  tester = createLinterRuleTester(
    runner,
    // The tester uses defaultOptions at runtime, but its signature only accepts optionless rules.
    csharpUseOnSuffixRule as unknown as Parameters<typeof createLinterRuleTester>[1],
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

  it("checks timestamp properties in both used and unused model declarations", async () => {
    await tester
      .expect(
        `
      model Widget { createdAt: utcDateTime; }
      model Unused { updatedAt: utcDateTime; }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics([
        { code, message: /'createdAt' should end with 'On'/ },
        { code, message: /'updatedAt' should end with 'On'/ },
      ]);
  });

  it("checks model declarations outside SDK clients but excludes their operation parameters", async () => {
    const diagnostics = await SimpleTester.diagnose(
      `
      namespace Helpers {
        model Unused { createdAt: utcDateTime; }
        @get op read(@query startedAt: utcDateTime): Unused;
      }
      @service namespace TestService { @get op read(): void; }
    `,
      { compilerOptions: { linterRuleSet: { enable: { [code]: true } } } },
    );
    expectDiagnostics(diagnostics, [{ code, message: /'createdAt' should end with 'On'/ }]);
  });

  it.each([
    '@access(Access.internal, "csharp")',
    '@scope("python")',
    '@convenientAPI(false, "csharp")',
  ])(
    "checks model declarations even when used only by non-public C# operations: %s",
    async (decorator) => {
      await tester
        .expect(
          `
      model Widget { createdAt: utcDateTime; }
      ${decorator} @post op create(@body input: Widget, @query startedAt: utcDateTime): Widget;
    `,
        )
        .toEmitDiagnostics({ code, message: /'createdAt' should end with 'On'/ });
    },
  );

  it("excludes internal operation parameters", async () => {
    await tester
      .expect(
        `
      @access(Access.internal, "csharp")
      @get op read(@query createdAt: utcDateTime): void;
    `,
      )
      .toBeValid();
  });

  it("checks nullable timestamp properties and derived scalar parameters", async () => {
    await tester
      .expect(
        `
      scalar Timestamp extends utcDateTime;
      model Widget { createdAt?: utcDateTime | null; }
      @get op read(@query startedAt?: Timestamp): Widget;
    `,
      )
      .toEmitDiagnostics([
        { code, message: /'createdAt' should end with 'On'/ },
        { code, message: /'startedAt' should end with 'On'/ },
      ]);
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
        .toEmitDiagnostics({ code, message: new RegExp(`'${name}' should end with 'On'`) });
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
      .toEmitDiagnostics({ code, message: /'createdAt' should end with 'On'/ });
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
        { code, message: /'createdAt' should end with 'On'/ },
        { code, message: /'updatedAt' should end with 'On'/ },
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

  it("reports public client initialization parameters", async () => {
    await tester
      .expect(
        `
      model Initialization { startedAt: utcDateTime; }
      @@clientInitialization(TestService, {parameters: Initialization});
      @get op read(): void;
    `,
      )
      .toEmitDiagnostics({ code, message: /'startedAt' should end with 'On'/ });
  });

  it("honors namespace access and convenience method overrides", async () => {
    await tester
      .expect(
        `
      @access(Access.internal, "csharp")
      @route("/internal")
      namespace Internal {
        model Widget { createdAt: utcDateTime; }
        @get op read(@query startedAt: utcDateTime): Widget;
      }
      @convenientAPI(false, "csharp")
      @route("/protocol")
      namespace Protocol {
        @get op read(@query startedAt: utcDateTime): void;
      }
    `,
      )
      .toBeValid();
  });

  it("honors negated property and operation scopes", async () => {
    await tester
      .expect(
        `
      model Widget { @scope("!csharp") createdAt: utcDateTime; }
      @scope("!csharp") @get op read(@query startedAt: utcDateTime): Widget;
    `,
      )
      .toBeValid();
  });

  it("uses alternate types inherited from base scalars", async () => {
    await tester
      .expect(
        `
      @alternateType(string, "csharp") scalar TextTimestamp extends utcDateTime;
      scalar Derived extends TextTimestamp;
      model Widget { createdAt: Derived | null; }
      @get op read(@query startedAt: Derived): Widget;
    `,
      )
      .toBeValid();
  });

  it("honors nullable property and named union alternate types", async () => {
    await tester
      .expect(
        `
      @alternateType(string, "csharp") union TextTimestamp { utcDateTime, null }
      @alternateType(utcDateTime, "csharp") union ActualTimestamp { string, null }
      model Widget {
        @alternateType(string, "csharp") textAt: utcDateTime | null;
        serializedAt: TextTimestamp;
        createdAt: ActualTimestamp;
        @alternateType(utcDateTime | null, "csharp") updatedAt: string;
      }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics([
        { code, message: /'createdAt' should end with 'On'/ },
        { code, message: /'updatedAt' should end with 'On'/ },
      ]);
  });

  it("excludes properties of models replaced by C# alternate types", async () => {
    await tester
      .expect(
        `
      @alternateType({identity: "Custom.Widget"}, "csharp")
      model External { createdAt: utcDateTime; }
      @alternateType(string, "csharp")
      model Replaced { updatedAt: utcDateTime; }
      @get op read(): { external: External; replaced: Replaced };
    `,
      )
      .toBeValid();
  });

  it("does not treat mixed, multiple-timestamp, or recursive unions as a timestamp", async () => {
    await tester
      .expect(
        `
      union Recursive { utcDateTime, Recursive }
      model Widget {
        mixed: utcDateTime | string | null;
        timestamps: utcDateTime | offsetDateTime;
        recursive: Recursive;
      }
      @get op read(): Widget;
    `,
      )
      .toBeValid();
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
        message:
          "Timestamp property or parameter 'createdOn' should end with 'At' for C#. Choose a meaningful name such as 'CreatedAt', 'UpdatedAt', 'StartedAt', or 'ExpiresAt'. Use a C#-scoped @clientName override to preserve the wire name.",
      },
      { code, message: /'startTime' should end with 'At'/ },
    ]);
  });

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
    expectDiagnostics(diagnostics, [{ code, message: /'time' should end with 'On'/ }]);
    expect(diagnostics[0].codefixes?.every((fix) => fix.id === "suppress") ?? true).toBe(true);
  });
});
