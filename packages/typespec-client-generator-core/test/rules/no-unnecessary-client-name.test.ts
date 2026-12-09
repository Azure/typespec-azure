import { createLinterRuleTester, type LinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";
import { noUnnecessaryClientNameRule } from "../../src/rules/no-unnecessary-client-name.js";
import { ArmTester, SimpleTester } from "../tester.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  tester = createLinterRuleTester(
    await SimpleTester.createInstance(),
    noUnnecessaryClientNameRule,
    "@azure-tools/typespec-client-generator-core",
  );
});

const diagnostic = (name: string) => ({
  code: "@azure-tools/typespec-client-generator-core/no-unnecessary-client-name",
  severity: "warning" as const,
  message: `The '@clientName("${name}")' decorator is unnecessary because it matches the existing name '${name}'.`,
});

describe("reports unnecessary @clientName on properties and parameters", () => {
  it("reports on model property matching its own name", async () => {
    await tester
      .expect(
        `
        model Widget {
          @clientName("name")
          name: string;
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("name"));
  });

  it("reports on operation parameters matching their own names", async () => {
    await tester
      .expect(
        `
        @get
        @route("/widgets/{id}")
        op getWidget(
          @path @clientName("id") id: string,
          @query @clientName("filter") filter?: string,
          @header @clientName("traceId") traceId?: string,
        ): void;
      `,
      )
      .toEmitDiagnostics([diagnostic("id"), diagnostic("filter"), diagnostic("traceId")]);
  });

  it("reports on @@clientName augment decorator", async () => {
    await tester
      .expect(
        `
        model Widget {
          name: string;
        }
        @@clientName(Widget.name, "name");
      `,
      )
      .toEmitDiagnostics(diagnostic("name"));
  });

  it("reports language-scoped @clientName when no unscoped rename exists", async () => {
    await tester
      .expect(
        `
        model Widget {
          @clientName("name", "python")
          name: string;

          @clientName("sku", #{ scope: "csharp" })
          sku: string;

          @clientName("kind", "!java")
          kind: string;
        }
      `,
      )
      .toEmitDiagnostics([diagnostic("name"), diagnostic("sku"), diagnostic("kind")]);
  });

  it("reports unscoped redundant @clientName even when another language has a real rename", async () => {
    await tester
      .expect(
        `
        model Widget {
          @clientName("name")
          @clientName("widgetName", "python")
          name: string;
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("name"));
  });

  it("reports even when wire name differs via @encodedName or HTTP parameter name", async () => {
    await tester
      .expect(
        `
        model Widget {
          @encodedName("application/json", "wire_name")
          @clientName("name")
          name: string;
        }

        @get
        op list(@query("$filter") @clientName("filter") filter?: string): void;
      `,
      )
      .toEmitDiagnostics([diagnostic("name"), diagnostic("filter")]);
  });

  it("reports only once for spread or template-instantiated properties", async () => {
    await tester
      .expect(
        `
        model Base<T> {
          @clientName("value")
          value: T;
        }
        model First {
          ...Base<string>;
        }
        model Second {
          ...Base<int32>;
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("value"));
  });
});

describe("allows valid @clientName and ignores non-property targets", () => {
  it("allows real renames and case-only renames", async () => {
    await tester
      .expect(
        `
        model Widget {
          @clientName("widgetName")
          name: string;

          @clientName("Sku")
          sku: string;
        }

        @get
        op list(@query @clientName("Filter") filter?: string): void;
      `,
      )
      .toBeValid();
  });

  it("allows @clientName with exact() even when the inner name matches", async () => {
    await tester
      .expect(
        `
        model Widget {
          @clientName(exact("name"))
          name: string;
        }
      `,
      )
      .toBeValid();
  });

  it("allows scoped @clientName restoring the original name over an unscoped or negated rename", async () => {
    await tester
      .expect(
        `
        model Widget {
          @clientName("widgetName")
          @clientName("name", "python")
          name: string;

          @clientName("sku", "python")
          @clientName("widgetSku")
          sku: string;

          @clientName("widgetKind", "!java")
          kind: string;

          @clientName("widgetTag")
          tag: string;

          @clientName("widgetCode", "python, csharp")
          code: string;

          @clientName("title")
          @clientName("widgetTitle", "!java")
          title: string;
        }
        @@clientName(Widget.kind, "kind", "python");
        @@clientName(Widget.tag, "tag", "!java");
        @@clientName(Widget.code, "code", "python");
      `,
      )
      .toBeValid();
  });

  it("does not falsely report @clientName copied from a differently named sourceProperty", async () => {
    const armTester = createLinterRuleTester(
      await ArmTester.createInstance(),
      noUnnecessaryClientNameRule,
      "@azure-tools/typespec-client-generator-core",
    );
    await armTester
      .expect(
        `
        @armProviderNamespace
        @service
        @armCommonTypesVersion(CommonTypes.Versions.v5)
        namespace Contoso.Updates;

        model UpdateRun is TrackedResource<UpdateRunProperties> {
          @key("updateRunName")
          @segment("updateRuns")
          @path
          name: string;
        }

        model UpdateRunProperties {
          provisioningState?: ResourceProvisioningState;
        }

        @@clientName(UpdateRun.name, "updateRunName", "csharp");

        @armResourceOperations
        interface UpdateRuns {
          get is ArmResourceRead<UpdateRun>;
        }
      `,
      )
      .toBeValid();
  });

  it("allows @clientName on properties renamed across API versions", async () => {
    await tester
      .expect(
        `
        @versioned(Versions)
        @service
        namespace TestService {
          enum Versions {
            v1,
            v2,
          }

          model Widget {
            @renamedFrom(Versions.v2, "oldName")
            @clientName("name")
            name: string;
          }
        }
      `,
      )
      .toBeValid();
  });

  it("retains shared @clientName when needed on a cloned derived property", async () => {
    await tester
      .expect(
        `
        model Base {
          @clientName("value", "python")
          value: string;
        }
        model Derived is Base;
        @@clientName(Derived.value, "derivedValue");
      `,
      )
      .toBeValid();
  });

  it("ignores non-property targets such as models, operations, interfaces, enums, and unions", async () => {
    await tester
      .expect(
        `
        @clientName("MyService")
        @service
        namespace MyService {
          @clientName("Status")
          enum Status {
            @clientName("Active")
            Active: "active",
          }

          @clientName("Payload")
          union Payload {
            @clientName("text")
            text: string,
          }

          @clientName("Widget")
          model Widget {
            id: string;
          }

          @clientName("Widgets")
          interface Widgets {
            @clientName("list")
            @get
            op list(): Widget[];
          }
        }
      `,
      )
      .toBeValid();
  });
});
