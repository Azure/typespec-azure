import {
  createLinterRuleTester,
  expectDiagnosticEmpty,
  expectDiagnostics,
  type LinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, describe, expect, it } from "vitest";

import { csharpTimestampSuffixRule } from "../../src/rules/csharp-timestamp-suffix.js";
import { SimpleTester, SimpleTesterWithService } from "../tester.js";

const code = "@azure-tools/typespec-client-generator-core/csharp-timestamp-suffix";
let tester: LinterRuleTester;
let atTester: LinterRuleTester;

beforeEach(async () => {
  const runner = await SimpleTesterWithService.createInstance();
  tester = createLinterRuleTester(
    runner,
    // The tester uses defaultOptions at runtime, but its signature only accepts optionless rules.
    csharpTimestampSuffixRule as unknown as Parameters<typeof createLinterRuleTester>[1],
    "@azure-tools/typespec-client-generator-core",
  );
  atTester = createLinterRuleTester(
    runner,
    {
      ...csharpTimestampSuffixRule,
      defaultOptions: { suffix: "At" },
    } as unknown as Parameters<typeof createLinterRuleTester>[1],
    "@azure-tools/typespec-client-generator-core",
  );
});

describe("csharp-timestamp-suffix", () => {
  it("reports public timestamp properties using effective C# names", async () => {
    await tester
      .expect(
        `
      model Widget { @clientName("expiry", "csharp") createdOn: utcDateTime; }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics({
        code,
        severity: "warning",
        message:
          "Timestamp property or parameter 'Expiry' should end with 'On' for C#. Choose a meaningful name such as 'CreatedOn', 'UpdatedOn', 'StartedOn', or 'ExpiresOn'. Use @clientName(exact(\"<chosen name>\"), \"csharp\") to preserve the wire name and bypass C# name normalization; exact() prevents 'At' names from being normalized to 'On'.",
      });
  });

  it("reports generator-preserved names with PascalCase properties and camelCase parameters", async () => {
    await tester
      .expect(
        `
      model Widget {
        lastModified: utcDateTime;
        timestamp: utcDateTime;
        notBefore: utcDateTime;
      }
      @get op read(
        @query expiry: offsetDateTime,
        @clientName("LastModified", "csharp") @query modifiedOn: utcDateTime,
        @query timestamp: utcDateTime,
        @query notBefore: utcDateTime,
      ): Widget;
    `,
      )
      .toEmitDiagnostics([
        { code, message: /'LastModified' should end with 'On'/ },
        { code, message: /'Timestamp' should end with 'On'/ },
        { code, message: /'NotBefore' should end with 'On'/ },
        { code, message: /'expiry' should end with 'On'/ },
        { code, message: /'lastModified' should end with 'On'/ },
        { code, message: /'timestamp' should end with 'On'/ },
        { code, message: /'notBefore' should end with 'On'/ },
      ]);
  });

  it("accepts On names and names the generator normalizes to On", async () => {
    await tester
      .expect(
        `
      model Widget {
        @clientName("CreatedAt", "csharp") createdOn?: utcDateTime | null;
        startTime: utcDateTime;
        creationTime: utcDateTime;
        endTime: offsetDateTime;
        expiresOn: offsetDateTime;
      }
      @get op read(@query startedAt: utcDateTime): Widget;
    `,
      )
      .toBeValid();
  });

  it("checks plainDate properties and parameters", async () => {
    await tester
      .expect(
        `
      model Widget { expiry: plainDate; }
      @get op read(@query notBefore: plainDate): Widget;
    `,
      )
      .toEmitDiagnostics([
        { code, message: /'Expiry' should end with 'On'/ },
        { code, message: /'notBefore' should end with 'On'/ },
      ]);
  });

  it.each(["", '@convenientAPI(false, "csharp")'])(
    "normalizes parameter suffixes before identifier cleanup: %s",
    async (decorator) => {
      await tester
        .expect(
          `
      model Widget { created_at: utcDateTime; }
      ${decorator}
      @get op read(@query created_at: utcDateTime): Widget;
    `,
        )
        .toEmitDiagnostics({ code, message: /'createdAt' should end with 'On'/ });
    },
  );

  it.each([
    ["csharp", "createdOn", "expiry", true],
    ["python", "createdOn", "expiry", false],
    ["csharp", "expiry", "createdOn", false],
  ] as const)(
    "checks effective convenience parameters for %s override from %s to %s",
    async (scope, originalName, overrideName, reports) => {
      const diagnostics = await SimpleTester.diagnose(
        `
      @service namespace TestService {
        @get op read(@query ${originalName}: utcDateTime): void;
      }
      namespace Customizations {
        op read(@clientName("${overrideName}", "csharp") ${originalName}: utcDateTime): void;
      }
      @@override(TestService.read, Customizations.read, "${scope}");
    `,
        { compilerOptions: { linterRuleSet: { enable: { [code]: true } } } },
      );
      expectDiagnostics(
        diagnostics,
        reports ? [{ code, message: /'expiry' should end with 'On'/ }] : [],
      );
    },
  );

  it("excludes non-timestamp types", async () => {
    await tester
      .expect(
        `
      model Widget {
        notBefore: plainTime;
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
      model Widget { expiry: utcDateTime; }
      model Unused { lastModified: utcDateTime; }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics([
        { code, message: /'Expiry' should end with 'On'/ },
        { code, message: /'LastModified' should end with 'On'/ },
      ]);
  });

  it("checks model declarations outside SDK clients but excludes their operation parameters", async () => {
    const diagnostics = await SimpleTester.diagnose(
      `
      namespace Helpers {
        model Unused { expiry: utcDateTime; }
        @get op read(@query notBefore: utcDateTime): Unused;
      }
      @service namespace TestService { @get op read(): void; }
    `,
      { compilerOptions: { linterRuleSet: { enable: { [code]: true } } } },
    );
    expectDiagnostics(diagnostics, [{ code, message: /'Expiry' should end with 'On'/ }]);
  });

  it.each([
    '@access(Access.internal, "csharp")',
    '@scope("python")',
    '@convenientAPI(false, "csharp") @protocolAPI(false, "csharp")',
  ])(
    "checks model declarations even when used only by non-public C# operations: %s",
    async (decorator) => {
      await tester
        .expect(
          `
      model Widget { expiry: utcDateTime; }
      ${decorator} @post op create(@body input: Widget, @query notBefore: utcDateTime): Widget;
    `,
        )
        .toEmitDiagnostics({ code, message: /'Expiry' should end with 'On'/ });
    },
  );

  it("excludes internal operation parameters", async () => {
    await tester
      .expect(
        `
      @access(Access.internal, "csharp")
      @get op read(@query expiry: utcDateTime): void;
    `,
      )
      .toBeValid();
  });

  it("checks nullable timestamp properties and derived scalar parameters", async () => {
    await tester
      .expect(
        `
      scalar Timestamp extends utcDateTime;
      model Widget { expiry?: utcDateTime | null; }
      @get op read(@query notBefore?: Timestamp): Widget;
    `,
      )
      .toEmitDiagnostics([
        { code, message: /'Expiry' should end with 'On'/ },
        { code, message: /'notBefore' should end with 'On'/ },
      ]);
  });

  it("reports generator exclusions and a bare Date without inventing On names", async () => {
    await tester
      .expect(
        `
      model Widget {
        firstDateTime: utcDateTime;
        lastTimestamp: utcDateTime;
        fromDate: utcDateTime;
        toTime: utcDateTime;
        restorePointInTime: utcDateTime;
        statusTimestamp: utcDateTime;
        statusTimeStamp: utcDateTime;
        date: plainDate;
      }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics(
        [
          "FirstDateTime",
          "LastTimestamp",
          "FromDate",
          "ToTime",
          "RestorePointInTime",
          "StatusTimestamp",
          "StatusTimeStamp",
          "Date",
        ].map((name) => ({ code, message: new RegExp(`'${name}' should end with 'On'`) })),
      );
  });

  it("honors exact names without casing or suffix normalization", async () => {
    await tester
      .expect(
        `
      model Widget {
        @clientName(exact("expiry"), "csharp") createdOn: utcDateTime;
        @clientName(exact("CreatedAt"), "csharp") creationTime: utcDateTime;
      }
      @get op read(@clientName(exact("NotBefore"), "csharp") @query startedOn: utcDateTime): Widget;
    `,
      )
      .toEmitDiagnostics([
        { code, message: /'expiry' should end with 'On'/ },
        { code, message: /'CreatedAt' should end with 'On'/ },
        { code, message: /'NotBefore' should end with 'On'/ },
      ]);
  });

  it("honors inline, augmented, and unscoped client names", async () => {
    await tester
      .expect(
        `
      model Widget {
        @clientName("CreatedOn", "csharp") expiry: utcDateTime;
        @clientName("ExpiresOn") notBefore: offsetDateTime;
        lastModified: utcDateTime;
      }
      @get op read(@query timestamp: utcDateTime): Widget;
      @@clientName(Widget.lastModified, "UpdatedOn", "csharp");
      @@clientName(read::parameters.timestamp, "startedOn", "csharp");
    `,
      )
      .toBeValid();
  });

  it("does not use another language's client names", async () => {
    await tester
      .expect(
        `
      model Widget { @clientName("CreatedOn", "java") expiry: utcDateTime; }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics({ code, message: /'Expiry' should end with 'On'/ });
  });

  it("uses C# property and scalar alternate types in both directions", async () => {
    await tester
      .expect(
        `
      @alternateType(string, "csharp") scalar TextTimestamp extends utcDateTime;
      @alternateType(utcDateTime, "csharp") scalar ActualTimestamp extends string;
      model Widget {
        @alternateType(string, "csharp") serialized: utcDateTime;
        text: TextTimestamp;
        @alternateType(utcDateTime, "csharp") expiry: string;
        lastModified: ActualTimestamp;
      }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics([
        { code, message: /'Expiry' should end with 'On'/ },
        { code, message: /'LastModified' should end with 'On'/ },
      ]);
  });

  it("does not use another language's alternate type", async () => {
    await tester
      .expect(
        `
      model Widget { @alternateType(string, "python") expiry: utcDateTime; }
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
      model Widget { expiry: CustomDateTime; }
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
      model Internal { expiry: utcDateTime; }
      model Widget {
        @access(Access.internal, "csharp") expiry: utcDateTime;
        @invisible(Lifecycle) lastModified: utcDateTime;
        @scope("python") notBefore: utcDateTime;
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
      model Widget { @access(Access.internal, "python") expiry: utcDateTime; }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics({ code });
  });

  it("excludes operations outside the C# scope or with no generated methods", async () => {
    await tester
      .expect(
        `
      @scope("python") @get @route("/python")
      op pythonOnly(@query expiry: utcDateTime): void;
      @convenientAPI(false, "csharp") @protocolAPI(false, "csharp")
      @get @route("/disabled") op disabled(@query expiry: utcDateTime): void;
    `,
      )
      .toBeValid();
  });

  it.each(["@body expiry: utcDateTime", "expiry: utcDateTime"])(
    "checks protocol-only query parameters but not BinaryContent body members: %s",
    async (body) => {
      await tester
        .expect(
          `
      @convenientAPI(false, "csharp")
      @post op create(${body}, @query notBefore: utcDateTime): void;
    `,
        )
        .toEmitDiagnostics({ code, message: /'notBefore' should end with 'On'/ });
    },
  );

  it("checks protocol-only query parameters inferred from a URI template", async () => {
    await tester
      .expect(
        `
      @convenientAPI(false, "csharp")
      @get @route("/widgets{?expiry}") op read(expiry: utcDateTime): void;
    `,
      )
      .toEmitDiagnostics({ code, message: /'expiry' should end with 'On'/ });
  });

  it("checks subclient method parameters", async () => {
    await tester
      .expect(
        `
      interface Widgets { @get read(@query notBefore: utcDateTime): void; }
    `,
      )
      .toEmitDiagnostics({ code, message: /'notBefore' should end with 'On'/ });
  });

  it("reports public client initialization parameters", async () => {
    await tester
      .expect(
        `
      model Initialization { expiry: utcDateTime; }
      @@clientInitialization(TestService, {parameters: Initialization});
      @get op read(): void;
    `,
      )
      .toEmitDiagnostics({ code, message: /'Expiry' should end with 'On'/ });
  });

  it("honors namespace access and method generation overrides", async () => {
    await tester
      .expect(
        `
      @access(Access.internal, "csharp")
      @route("/internal")
      namespace Internal {
        model Widget { expiry: utcDateTime; }
        @get op read(@query notBefore: utcDateTime): Widget;
      }
      @convenientAPI(false, "csharp")
      @route("/protocol")
      namespace Protocol {
        @get op read(@query expiry: utcDateTime): void;
      }
      @convenientAPI(false, "csharp") @protocolAPI(false, "csharp")
      @route("/disabled")
      namespace Disabled {
        @get op read(@query timestamp: utcDateTime): void;
      }
    `,
      )
      .toEmitDiagnostics({ code, message: /'expiry' should end with 'On'/ });
  });

  it("honors negated property and operation scopes", async () => {
    await tester
      .expect(
        `
      model Widget { @scope("!csharp") expiry: utcDateTime; }
      @scope("!csharp") @get op read(@query notBefore: utcDateTime): Widget;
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
      model Widget { expiry: Derived | null; }
      @get op read(@query notBefore: Derived): Widget;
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
        @alternateType(string, "csharp") text: utcDateTime | null;
        serialized: TextTimestamp;
        expiry: ActualTimestamp;
        @alternateType(utcDateTime | null, "csharp") lastModified: string;
      }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics([
        { code, message: /'Expiry' should end with 'On'/ },
        { code, message: /'LastModified' should end with 'On'/ },
      ]);
  });

  it("excludes properties of models replaced by C# alternate types", async () => {
    await tester
      .expect(
        `
      @alternateType({identity: "Custom.Widget"}, "csharp")
      model External { expiry: utcDateTime; }
      @alternateType(string, "csharp")
      model Replaced { lastModified: utcDateTime; }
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
      model Base { expiry: utcDateTime; }
      model Spread { ...Base; }
      model Copy is Base;
      model Derived extends Base { copy: Copy; spread: Spread; }
      @post op read(...Base): Derived;
    `,
      )
      .toEmitDiagnostics({ code, message: /'Expiry' should end with 'On'/ });
  });

  it("checks different C# names on copies of the same declaration", async () => {
    await tester
      .expect(
        `
      model Base { expiry: utcDateTime; }
      model Copy is Base;
      @@clientName(Copy.expiry, "LastModified", "csharp");
      model Widget { base: Base; copy: Copy; }
      @get op read(): Widget;
    `,
      )
      .toEmitDiagnostics([
        { code, message: /'Expiry' should end with 'On'/ },
        { code, message: /'LastModified' should end with 'On'/ },
      ]);
  });

  it("allows suppression to preserve a shipped C# API", async () => {
    const diagnostics = await SimpleTesterWithService.diagnose(
      `
      model Widget {
        #suppress "${code}" "Preserve the shipped public C# name."
        expiry: utcDateTime;
      }
      @get op read(): Widget;
    `,
      { compilerOptions: { linterRuleSet: { enable: { [code]: true } } } },
    );
    expectDiagnosticEmpty(diagnostics);
  });

  it("accepts exact At names through options on the inherited C# rule", async () => {
    const diagnostics = await SimpleTesterWithService.diagnose(
      `
      model Widget {
        @clientName(exact("CreatedAt"), "csharp") createdOn: utcDateTime;
        @clientName(exact("ExpiresAt"), "csharp") expiry?: offsetDateTime | null;
      }
      @get op read(@clientName(exact("startedAt"), "csharp") @query notBefore: utcDateTime): Widget;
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

  it("reports normalized On names when At is required, including non-exact CreatedAt", async () => {
    await atTester
      .expect(
        `
      model Widget {
        @clientName("CreatedAt", "csharp") createdOn: utcDateTime;
        startTime: utcDateTime;
        creationTime: plainDate;
        endTime: offsetDateTime;
      }
      @get op read(@query createdAt: utcDateTime): Widget;
    `,
      )
      .toEmitDiagnostics([
        {
          code,
          message:
            "Timestamp property or parameter 'CreatedOn' should end with 'At' for C#. Choose a meaningful name such as 'CreatedAt', 'UpdatedAt', 'StartedAt', or 'ExpiresAt'. Use @clientName(exact(\"<chosen name>\"), \"csharp\") to preserve the wire name and bypass C# name normalization; exact() prevents 'At' names from being normalized to 'On'.",
        },
        { code, message: /'StartsOn' should end with 'At'/ },
        { code, message: /'CreatedOn' should end with 'At'/ },
        { code, message: /'EndsOn' should end with 'At'/ },
        { code, message: /'createdOn' should end with 'At'/ },
      ]);
  });

  it("uses generator noun, compound, and identifier normalization in reported names", async () => {
    const names = [
      ["changeDate", "ChangedOn"],
      ["deletionDateTime", "DeletedOn"],
      ["expirationTimestamp", "ExpiresOn"],
      ["expireTimeStamp", "ExpiresOn"],
      ["modificationOn", "ModifiedOn"],
      ["resourceCreationTime", "ResourceCreatedOn"],
      ["resourcecreationTime", "ResourcecreationOn"],
      ["lastSyncTimestamp", "LastSyncOn"],
      ["creation_time", "CreatedOn"],
      ["CREATION_TIME", "CREATIONTIME"],
    ];
    await atTester
      .expect(
        `
      model Widget {
        ${names.map(([name]) => `${name}: utcDateTime;`).join("\n")}
      }
      @get op read(
        @query resourceExpirationTime: utcDateTime,
        @query tokenExpirationTime: utcDateTime,
      ): Widget;
    `,
      )
      .toEmitDiagnostics([
        ...names.map(([, name]) => ({
          code,
          message: new RegExp(`'${name}' should end with 'At'`),
        })),
        { code, message: /'resourceExpiresOn' should end with 'At'/ },
        { code, message: /'tokenExpirationTime' should end with 'At'/ },
      ]);
  });

  it("enables the rule through the C# ruleset without offering an unsafe automatic rename", async () => {
    const diagnostics = await SimpleTesterWithService.diagnose(
      `
      model Widget { expiry: utcDateTime; }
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
    expectDiagnostics(diagnostics, [{ code, message: /'Expiry' should end with 'On'/ }]);
    expect(diagnostics[0].codefixes?.every((fix) => fix.id === "suppress") ?? true).toBe(true);
  });
});
