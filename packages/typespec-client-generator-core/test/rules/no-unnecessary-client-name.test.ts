import { createLinterRuleTester, type LinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";
import { noUnnecessaryClientNameRule } from "../../src/rules/no-unnecessary-client-name.js";
import { SimpleTester } from "../tester.js";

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
  message: `The '@clientName("${name}")' decorator is unnecessary because it matches the existing name and removing it does not change the generated SDK name.`,
});

describe("reports unnecessary @clientName", () => {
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

  it("reports on models, operations, interfaces, namespaces, enums, unions, and scalars", async () => {
    await tester
      .expect(
        `
        @clientName("MyServiceClient")
        @service
        namespace MyServiceClient {
          @clientName("Sub")
          namespace Sub {}

          @clientName("MyScalar")
          scalar MyScalar extends string;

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
      .toEmitDiagnostics([
        diagnostic("MyServiceClient"),
        diagnostic("Sub"),
        diagnostic("MyScalar"),
        diagnostic("Active"),
        diagnostic("Status"),
        diagnostic("text"),
        diagnostic("Payload"),
        diagnostic("Widget"),
        diagnostic("list"),
        diagnostic("Widgets"),
      ]);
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

  it("reports language-scoped @clientName when no broader override exists", async () => {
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

  it("reports scoped @clientName when broader override excludes that scope", async () => {
    await tester
      .expect(
        `
        model Widget {
          @clientName("renamed", "!csharp")
          @clientName("name", "csharp")
          name: string;
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("name"));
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

  it("reports @clientName matching @friendlyName when removing it does not change SDK name", async () => {
    await tester
      .expect(
        `
        @friendlyName("FriendlyGadget")
        @clientName("FriendlyGadget")
        model Gadget {}
      `,
      )
      .toEmitDiagnostics(diagnostic("FriendlyGadget"));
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

describe("allows necessary @clientName", () => {
  it("allows real renames and case-only renames", async () => {
    await tester
      .expect(
        `
        @clientName("widget")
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

  it("allows scoped @clientName restoring the original name over an unscoped rename in either order", async () => {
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
        }

        model Gadget {
          a: string;
          b: string;
        }
        @@clientName(Gadget.a, "renamedA");
        @@clientName(Gadget.a, "a", "python");
        @@clientName(Gadget.b, "b", "python");
        @@clientName(Gadget.b, "renamedB");
      `,
      )
      .toBeValid();
  });

  it("allows multi-scope @clientName when removing it changes at least one targeted language", async () => {
    await tester
      .expect(
        `
        model Widget {
          @clientName("name", "csharp, python")
          @clientName("renamed", "!csharp")
          name: string;
        }
      `,
      )
      .toBeValid();
  });

  it("reports multi-scope @clientName when a later negated scope overwrites the non-excluded language", async () => {
    await tester
      .expect(
        `
        model Widget {
          @clientName("renamed", "!csharp")
          @clientName("name", "csharp, python")
          name: string;
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("name"));
  });

  it("allows @clientName that overrides @friendlyName with a different name", async () => {
    await tester
      .expect(
        `
        @friendlyName("FriendlyWidget")
        @clientName("CustomWidget")
        model Widget {}
      `,
      )
      .toBeValid();
  });

  it("does not report inherited model @clientName copied via model is", async () => {
    await tester
      .expect(
        `
        namespace Other {
          @clientName("Derived")
          model Base {
            id: string;
          }
        }
        model Derived is Other.Base;
      `,
      )
      .toBeValid();
  });

  it("allows @clientName on @service namespace when removing it would add the implicit Client suffix", async () => {
    await tester
      .expect(
        `
        @clientName("MyService")
        @service
        namespace MyService {}
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @versioned(Versions)
        @clientName("MyService")
        @service
        namespace MyService {
          enum Versions {
            v1,
            v2,
          }
        }

        @added(MyService.Versions.v2)
        @client({ service: MyService })
        interface VersionedClient {}
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @clientName("MyService")
        @service
        namespace MyService {}

        namespace Customizations {
          @client({ service: MyService })
          interface CustomClient {}
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("MyService"));
  });

  it("retains @clientName when removing it changes a dependent @friendlyName target", async () => {
    await tester
      .expect(
        `
        @friendlyName("FriendlyGadget")
        @clientName("FriendlyGadget")
        model Gadget {}

        @friendlyName("{name}Response", Gadget)
        model Resp {}
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @friendlyName("FriendlyGadget")
        @clientName("FriendlyGadget")
        model Gadget {}

        @friendlyName("{name}Response", T)
        model Envelope<T> {
          value: T;
        }

        model Holder {
          resp: Envelope<Gadget>;
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @clientName("Gadget")
        model Gadget {}

        @friendlyName("{name}Response", Gadget)
        model Resp {}
      `,
      )
      .toEmitDiagnostics(diagnostic("Gadget"));

    await tester
      .expect(
        `
        @versioned(Versions)
        namespace VersionedService {
          enum Versions {
            v1,
            v2,
          }

          @friendlyName("FriendlyGadget")
          @clientName("FriendlyGadget")
          model Gadget {}

          @renamedFrom(Versions.v2, "OldResp")
          @friendlyName("{name}Response", Gadget)
          @clientName("OldResp")
          model Resp {}
        }
      `,
      )
      .toBeValid();
  });

  it("allows @clientName matching type name when @friendlyName differs (AutoRest override precedence)", async () => {
    await tester
      .expect(
        `
        @friendlyName("FriendlyWidget")
        @clientName("Widget")
        model Widget {}
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @friendlyName("FriendlyWidget")
        @clientName("Widget", "autorest")
        model Widget {}
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @friendlyName("FriendlyWidget")
        @clientName("Widget", "python")
        model Widget {}
      `,
      )
      .toEmitDiagnostics(diagnostic("Widget"));
  });

  it("allows @clientName on nested-namespace schema types when removing it changes AutoRest namespaced fallback", async () => {
    await tester
      .expect(
        `
        @service
        namespace MyService {
          namespace LiftrBase {
            @clientName("MarketplaceDetails")
            model MarketplaceDetails {}
          }
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @service
        namespace MyService {
          namespace LiftrBase {
            @clientName("MarketplaceDetails", "autorest")
            model MarketplaceDetails {}
          }
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @service
        namespace MyService {
          namespace LiftrBase {
            @clientName("MarketplaceDetails", "python")
            model MarketplaceDetails {}
          }
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("MarketplaceDetails"));

    await tester
      .expect(
        `
        @service
        namespace Microsoft.Widgets {
          @clientName("Widget")
          model Widget {
            id: string;
          }
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("Widget"));
  });

  it("allows @clientName on reserved-word operations when it suppresses JavaScript disambiguation", async () => {
    await tester
      .expect(
        `
        @route("/conversations")
        interface Conversations {
          @delete
          @clientName("delete")
          delete(@path conversationName: string): void;
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @route("/conversations")
        interface Conversations {
          @delete
          @clientName("delete", "python")
          delete(@path conversationName: string): void;
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("delete"));
  });

  it("handles @friendlyName referencing a source type with @clientName under both naming modes", async () => {
    await tester
      .expect(
        `
        @clientName("CustomWidget")
        model Widget {}

        @friendlyName("{name}Response", Widget)
        @clientName("WidgetResponse")
        model Resp {}
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @clientName("CustomWidget")
        model Widget {}

        @friendlyName("{name}Response", Widget)
        @clientName("CustomWidgetResponse")
        model Resp {}
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        model Widget {}

        @friendlyName("{name}Response", Widget)
        @clientName("WidgetResponse")
        model Resp {}
      `,
      )
      .toEmitDiagnostics(diagnostic("WidgetResponse"));
  });

  it("handles @client({ name }) targets when @clientName restores or duplicates the client name", async () => {
    await tester
      .expect(
        `
        @service
        namespace MyService {}

        @client({ service: MyService, name: "CustomClient" })
        @clientName("Foo", "python")
        interface Foo {}
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @service
        namespace MyService {}

        @client({ service: MyService, name: "CustomClient" })
        @clientName("CustomClient")
        interface Foo {}
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @service
        namespace MyService {}

        @client({ service: MyService, name: "CustomClient" })
        @clientName("CustomClient", "autorest")
        interface Foo {}
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @service
        namespace MyService {}

        @client({ service: MyService, name: "CustomClient" })
        @clientName("CustomClient", "python")
        interface Foo {}
      `,
      )
      .toEmitDiagnostics(diagnostic("CustomClient"));
  });

  it("retains @clientName on operations, enums, and unions when removing it changes AutoRest raw-name fallback", async () => {
    await tester
      .expect(
        `
        @friendlyName("fetch")
        @clientName("fetch")
        op read(): void;
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @friendlyName("fetch")
        @clientName("fetch", "python")
        op read(): void;
      `,
      )
      .toEmitDiagnostics(diagnostic("fetch"));

    await tester
      .expect(
        `
        @friendlyName("FriendlyStatus")
        @clientName("FriendlyStatus")
        enum Status {
          a,
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @friendlyName("FriendlyStatus")
        @clientName("FriendlyStatus", "autorest")
        enum Status {
          a,
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @friendlyName("FriendlyStatus")
        @clientName("FriendlyStatus", "python")
        enum Status {
          a,
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("FriendlyStatus"));

    await tester
      .expect(
        `
        @friendlyName("FriendlyStatus")
        @clientName("FriendlyStatus")
        union Status {
          a: "a",
          string,
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @friendlyName("FriendlyStatus")
        @clientName("FriendlyStatus", "autorest")
        union Status {
          a: "a",
          string,
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @friendlyName("FriendlyStatus")
        @clientName("FriendlyStatus", "python")
        union Status {
          a: "a",
          string,
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("FriendlyStatus"));

    await tester
      .expect(
        `
        model Widget {
          @friendlyName("sdkName")
          @clientName("sdkName")
          name: string;

          @friendlyName("autorestName")
          @clientName("autorestName", "autorest")
          title: string;
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        model Widget {
          @friendlyName("sdkName")
          @clientName("sdkName", "python")
          name: string;
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("sdkName"));

    await tester
      .expect(
        `
        enum Status {
          @friendlyName("FriendlyActive")
          @clientName("FriendlyActive")
          Active,

          @friendlyName("FriendlyIdle")
          @clientName("FriendlyIdle", "autorest")
          Idle,
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        enum Status {
          @friendlyName("FriendlyActive")
          @clientName("FriendlyActive", "python")
          Active,
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("FriendlyActive"));

    await tester
      .expect(
        `
        union Payload {
          @friendlyName("friendlyText")
          @clientName("friendlyText")
          text: "text",

          @friendlyName("friendlyNumber")
          @clientName("friendlyNumber", "autorest")
          num: "num",
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        union Payload {
          @friendlyName("friendlyText")
          @clientName("friendlyText", "python")
          text: "text",
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("friendlyText"));
  });

  it("flags only the shadowed duplicate when two restoring @clientName decorators exist", async () => {
    await tester
      .expect(
        `
        model Widget {
          @clientName("name", "python")
          @clientName("name", "python")
          @clientName("widgetName")
          name: string;
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("name"));
  });

  it("retains @clientName on @renamedFrom types when removing it changes an earlier api-version name", async () => {
    await tester
      .expect(
        `
        @versioned(Versions)
        namespace VersionedService {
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

  it("retains @clientName on @friendlyName target when its source has @renamedFrom", async () => {
    await tester
      .expect(
        `
        @versioned(Versions)
        namespace VersionedService {
          enum Versions {
            v1,
            v2,
          }

          @renamedFrom(Versions.v2, "OldWidget")
          model Widget {}

          @friendlyName("{name}Response", Widget)
          @clientName("WidgetResponse", "python")
          model Resp {}
        }
      `,
      )
      .toBeValid();
  });

  it("retains @clientName on @renamedFrom explicit @client with inferred name", async () => {
    await tester
      .expect(
        `
        @service
        @versioned(Versions)
        namespace VersionedService {
          enum Versions {
            v1,
            v2,
          }

          @client({ service: VersionedService })
          @renamedFrom(Versions.v2, "OldClient")
          @clientName("NewClient", "python")
          interface NewClient {}
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @service
        @versioned(Versions)
        namespace VersionedService {
          enum Versions {
            v1,
            v2,
          }

          @client({ service: VersionedService, name: "NewClient" })
          @renamedFrom(Versions.v2, "OldClient")
          @clientName("NewClient", "python")
          interface NewClient {}
        }
      `,
      )
      .toEmitDiagnostics(diagnostic("NewClient"));
  });

  it("ignores imported-library @client declarations when checking implicit service clients", async () => {
    const runner = await SimpleTester.files({
      "node_modules/imported-clients/package.json": JSON.stringify({
        name: "imported-clients",
        exports: {
          ".": { typespec: "./main.tsp" },
        },
      }),
      "node_modules/imported-clients/main.tsp": `
        import "@azure-tools/typespec-client-generator-core";
        using Azure.ClientGenerator.Core;

        namespace ImportedLib {
          @service
          namespace ImportedService {}

          @client({ service: ImportedService })
          interface ImportedClient {}
        }
      `,
    })
      .import("imported-clients")
      .createInstance();
    const importedTester = createLinterRuleTester(
      runner,
      noUnnecessaryClientNameRule,
      "@azure-tools/typespec-client-generator-core",
    );

    await importedTester
      .expect(
        `
        @service
        @clientName("MyService")
        namespace MyService {}
      `,
      )
      .toBeValid();
  });

  it("retains shared @clientName node when a cloned property or template instance requires it", async () => {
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

    await tester
      .expect(
        `
        model Box<T, Name extends valueof string> {
          @clientName(Name)
          value: T;
        }
        model Holder {
          same: Box<string, "value">;
          renamed: Box<string, "other">;
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        model Box<T, Name extends valueof string> {
          @clientName("renamed")
          @clientName("value", "!java")
          @clientName(Name, "python")
          @clientName("special", "java")
          value: T;
        }
        model First {
          ...Box<string, "value">;
        }
        model Second {
          ...Box<string, "renamed">;
        }
      `,
      )
      .toBeValid();
  });

  it("retains @clientName when a decorator-reachable template instance depends on it via @friendlyName", async () => {
    await tester
      .expect(
        `
        @friendlyName("FriendlyGadget")
        @clientName("FriendlyGadget")
        model Gadget {}

        @friendlyName("{name}Response", T)
        model Envelope<T> {
          value: T;
        }

        @alternateType(Envelope<Gadget>, "python")
        model Target {}

        op getTarget(): Target;
      `,
      )
      .toBeValid();
  });

  it("retains @clientName on an operation when its resolved JavaScript @friendlyName is a reserved method name", async () => {
    await tester
      .expect(
        `
        @clientName("delete", "javascript")
        model Widget {}

        interface Conversations {
          @friendlyName("{name}", Widget)
          @clientName("read", "javascript")
          op read(): void;
        }
      `,
      )
      .toBeValid();

    await tester
      .expect(
        `
        @versioned(Versions)
        namespace VersionedService {
          enum Versions {
            v1,
            v2,
          }

          @renamedFrom(Versions.v2, "delete")
          model Widget {}

          interface Conversations {
            @friendlyName("{name}", Widget)
            @clientName("read", "javascript")
            op read(): void;
          }
        }
      `,
      )
      .toBeValid();
  });
});
