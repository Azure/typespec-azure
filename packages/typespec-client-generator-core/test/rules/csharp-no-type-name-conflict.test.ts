import { getSourceLocation } from "@typespec/compiler";
import { createLinterRuleTester, type LinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, expect, it } from "vitest";
import { csharpNoTypeNameConflictRule } from "../../src/rules/csharp-no-type-name-conflict.js";
import { ArmTester, AzureCoreTester, SimpleTester } from "../tester.js";

const libraryName = "@azure-tools/typespec-client-generator-core";
const ruleCode = `${libraryName}/csharp-no-type-name-conflict`;
let tester: LinterRuleTester;

beforeEach(async () => {
  tester = createLinterRuleTester(
    await SimpleTester.createInstance(),
    csharpNoTypeNameConflictRule,
    libraryName,
  );
});

it.each([
  "model Operation { value: string; }",
  'enum Operation { first: "first", second: "second" }',
  'union Operation { first: "first", second: "second" }',
  'union Operation { first: "first", second: "second", string }',
  "union Operation { first: 1, second: 2 }",
])("reports reachable reserved declarations: %s", async (declaration) => {
  await tester
    .expect(
      `
    @service namespace Example;
    ${declaration}
    op read(): Operation;
  `,
    )
    .toEmitDiagnostics({
      code: ruleCode,
      severity: "warning",
      message:
        "Public C# type 'Operation' conflicts with reserved type 'Azure.Operation' from package 'Azure.Core'. Choose a descriptive name that explains the service/domain concept and use a C#-scoped @clientName override; review the name in context rather than adding a generic prefix or suffix.",
    });
});

it.each([
  "model operation {}",
  '@clientName("operation", "csharp") model Widget {}',
  '@clientName("Operation") model Widget {}',
  '@clientName("Widget", "python") @clientName("Operation", "csharp") model Widget {}',
  '@friendlyName("Operation") model Widget {}',
])("checks normalized effective C# names: %s", async (declaration) => {
  const typeName = declaration.includes("model operation") ? "operation" : "Widget";
  await tester
    .expect(
      `
    @service namespace Example;
    ${declaration}
    op read(): ${typeName};
  `,
    )
    .toEmitDiagnostics({ code: ruleCode });
});

it.each([
  '@clientName("Operation", "csharp") enum Widget { a, b }',
  '@clientName("Operation", "csharp") union Widget { "a", "b" }',
])("checks enum and union overrides: %s", async (declaration) => {
  await tester
    .expect(`@service namespace Example; ${declaration} op read(): Widget;`)
    .toEmitDiagnostics({ code: ruleCode });
});

it.each([
  "model Widget {} op read(): Widget;",
  "enum Widget { a, b } op read(): Widget;",
  'union Widget { "a", "b" } op read(): Widget;',
  '@clientName("WidgetOperation", "csharp") model Operation {} op read(): Operation;',
  '@clientName("WidgetOperation", "csharp") enum Operation { a, b } op read(): Operation;',
  '@clientName("WidgetOperation", "csharp") union Operation { "a", "b" } op read(): Operation;',
  '@clientName("Operation", "python") model Widget {} op read(): Widget;',
  '@clientName("Operation") @clientName("WidgetOperation", "csharp") model Widget {} op read(): Widget;',
  '@clientName(exact("operation"), "csharp") model Widget {} op read(): Widget;',
  "model Operation {}",
  '@access(Access.internal, "csharp") model Operation {} op read(): Operation;',
  '@access(Access.internal, "csharp") enum Operation { a, b } op read(): Operation;',
  '@access(Access.internal, "csharp") union Operation { "a", "b" } op read(): Operation;',
  'model Operation {} @access(Access.internal, "csharp") op read(): Operation;',
  'model Operation {} model Widget { @access(Access.internal, "csharp") value: Operation; } op read(): Widget;',
  'model Operation {} @access(Access.internal, "csharp") model Hidden { value: Operation; } op read(): Hidden;',
  "model Widget {} model Operation extends Widget {} op read(): Widget;",
  "model Operation is Array<string>; op read(): Operation;",
  "model Operation is Record<string>; op read(): Operation;",
])("accepts nonreserved names and excludes unused/internal declarations: %s", async (code) => {
  await tester.expect(`@service namespace Example; ${code}`).toBeValid();
});

it("does not lint declarations without a service", async () => {
  await tester.expect("namespace Example; model Operation {} op read(): Operation;").toBeValid();
});

it("respects namespace access and scoped public overrides", async () => {
  await tester
    .expect(
      `
    @service namespace Example;
    @access(Access.internal, "csharp") namespace Hidden {
      model Response {}
      op read(): Response;
      @access(Access.public, "csharp") model Operation {}
      @route("/public") @access(Access.public, "csharp") op readPublic(): Operation;
    }
  `,
    )
    .toEmitDiagnostics({ code: ruleCode });
});

it("ignores non-C# internal access", async () => {
  await tester
    .expect(
      `
    @service namespace Example;
    @access(Access.internal, "python") model Operation {}
    op read(): Operation;
  `,
    )
    .toEmitDiagnostics({ code: ruleCode });
});

it.each([
  "model Widget {} union Operation { Widget, null }",
  'union Operation { "a", "b", null }',
  'union Choices { "a", "b" } union Operation { Choices, "c" }',
  'enum Choices { a, b } union Operation { Choices, "c" }',
  'union Operation { "a" }',
  'union Operation { "a", 1 }',
  "model Widget {} union Operation { Widget, string }",
  "union Operation { string }",
])("excludes nullable, flattened, literal-only, and arbitrary unions: %s", async (declaration) => {
  await tester
    .expect(`@service namespace Example; ${declaration} op read(): Operation;`)
    .toBeValid();
});

it("reaches models through arbitrary unions without linting the union name", async () => {
  await tester
    .expect(
      `
    @service namespace Example;
    model Response {}
    union Operation { Response, string }
    op read(): Operation;
  `,
    )
    .toEmitDiagnostics({ code: ruleCode, message: /C# type 'Response'/ });
});

it("traverses inherited properties, bases, arrays, dictionaries, and cycles once", async () => {
  await tester
    .expect(
      `
    @service namespace Example;
    model Operation { next?: Operation; }
    model Response { items: Operation[]; }
    model Widget extends Response { values: Record<Operation>; }
    interface Widgets { read(): Widget; write(input: Widget): Widget; }
  `,
    )
    .toEmitDiagnostics([
      { code: ruleCode, message: /C# type 'Operation'/ },
      { code: ruleCode, message: /C# type 'Response'/ },
    ]);
});

it("reaches types used only in operation parameters", async () => {
  await tester
    .expect(
      `
    @service namespace Example;
    enum Operation { first, second }
    op write(value: Operation): void;
  `,
    )
    .toEmitDiagnostics({ code: ruleCode });
});

it("follows actual discriminator variants but not unrelated subclasses", async () => {
  await tester
    .expect(
      `
    @service namespace Example;
    @discriminator("kind") model Widget { kind: string; }
    model Operation extends Widget { kind: "operation"; }
    model Other {}
    model Response extends Other {}
    op read(): Widget;
  `,
    )
    .toEmitDiagnostics({ code: ruleCode, message: /C# type 'Operation'/ });
});

it("does not conflate TypeSpec specialization with CLR generic arity", async () => {
  await tester
    .expect(
      `
    @service namespace Example;
    model AsyncPageable<T> { value: T; }
    op read(): AsyncPageable<string>;
  `,
    )
    .toBeValid();
});

it("does not reserve a CLR generic metadata name's non-generic spelling", async () => {
  await tester
    .expect(
      `
    @service namespace Example;
    model AsyncPageable {}
    op read(): AsyncPageable;
  `,
    )
    .toBeValid();
});

it("excludes imported models, enums, and unions", async () => {
  const libraryTester = createLinterRuleTester(
    await SimpleTester.files({
      "node_modules/reserved-library/package.json": JSON.stringify({
        name: "reserved-library",
        version: "1.0.0",
        tspMain: "main.tsp",
      }),
      "node_modules/reserved-library/main.tsp": `
        namespace External;
        model Operation {}
        enum Response { a, b }
        union Request { "a", "b" }
      `,
    })
      .import("reserved-library")
      .createInstance(),
    csharpNoTypeNameConflictRule,
    libraryName,
  );
  await libraryTester
    .expect(
      `
    @service namespace Example;
    op read(): { modelValue: External.Operation; enumValue: External.Response; unionValue: External.Request; };
  `,
    )
    .toBeValid();
});

it("still checks a specialized template's effective non-generic name", async () => {
  await tester
    .expect(
      `
    @service namespace Example;
    @clientName("Operation", "csharp") model Wrapper<T> { value: T; }
    op read(): Wrapper<string>;
  `,
    )
    .toEmitDiagnostics({ code: ruleCode });
});

it("excludes imported Azure.Core types and framework containers but traverses their arguments", async () => {
  const coreTester = createLinterRuleTester(
    await AzureCoreTester.createInstance(),
    csharpNoTypeNameConflictRule,
    libraryName,
  );
  await coreTester
    .expect(
      `
    @service namespace Example;
    @@clientName(Azure.Core.Foundations.ErrorResponse, "Response", "csharp");
    model Operation {}
    op read(): { error: Foundations.ErrorResponse; values: Operation[]; };
  `,
    )
    .toEmitDiagnostics({ code: ruleCode, message: /C# type 'Operation'/ });
});

it("checks management-plane project types but excludes imported ARM models", async () => {
  const armTester = createLinterRuleTester(
    await ArmTester.createInstance(),
    csharpNoTypeNameConflictRule,
    libraryName,
  );
  await armTester
    .expect(
      `
    @armProviderNamespace @service namespace Example;
    model Operation {}
    op read(): { value: Operation; resource: CommonTypes.Resource; };
  `,
    )
    .toEmitDiagnostics({ code: ruleCode, message: /C# type 'Operation'/ });
});

it("reports at the declaration and never supplies an automatic semantic rename", async () => {
  const runner = await SimpleTester.createInstance();
  const rule = {
    ...csharpNoTypeNameConflictRule,
    async: true as const,
    create(context: Parameters<typeof csharpNoTypeNameConflictRule.create>[0]) {
      const listener = csharpNoTypeNameConflictRule.create({
        ...context,
        reportDiagnostic(diagnostic) {
          expect(diagnostic.codefixes ?? []).toEqual([]);
          context.reportDiagnostic(diagnostic);
        },
      });
      return {
        ...listener,
        async exit() {
          await listener.exit?.(context.program);
        },
      };
    },
  };
  await createLinterRuleTester(runner, rule, libraryName)
    .expect(
      `
    @service namespace Example;
    model Operation {}
    op read(): Operation;
  `,
    )
    .toEmitDiagnostics(({ program }) => {
      const model = program
        .getGlobalNamespaceType()
        .namespaces.get("Example")!
        .models.get("Operation")!;
      const location = getSourceLocation(model);
      return { code: ruleCode, pos: location.pos, end: location.end };
    });
});
