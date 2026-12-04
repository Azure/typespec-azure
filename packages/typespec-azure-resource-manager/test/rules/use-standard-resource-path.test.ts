import { Tester } from "#test/tester.js";
import { createLinterRuleTester, type LinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";
import { useStandardResourcePathRule } from "../../src/rules/use-standard-resource-path.js";

let tester: LinterRuleTester;
const code = "@azure-tools/typespec-azure-resource-manager/use-standard-resource-path";

function diagnostic(message: string) {
  return { code, severity: "warning" as const, message };
}

function service(contents: string, providerNamespace = "Microsoft.Contoso") {
  return `
    @armProviderNamespace("${providerNamespace}")
    namespace Microsoft.Contoso {
      ${contents}
    }
  `;
}

function operation(path: string, verb: string, name = "test"): string {
  const parameters = [...new Set([...path.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].map(
    (parameter) => `@path ${parameter}: string`,
  );
  return `@route("${path}") @${verb} op ${name}(${parameters.join(", ")}): void;`;
}

beforeEach(async () => {
  tester = createLinterRuleTester(
    await Tester.createInstance(),
    useStandardResourcePathRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

it("checks provider casing and service namespace matching on every HTTP path", async () => {
  await tester
    .expect(service(operation("/providers/Microsoft.contoso/widgets", "post")))
    .toEmitDiagnostics([
      diagnostic(
        "Provider namespace 'Microsoft.contoso' in path '/providers/Microsoft.contoso/widgets' must use PascalCase.",
      ),
      diagnostic(
        "The last provider namespace 'Microsoft.contoso' in path '/providers/Microsoft.contoso/widgets' must match the ARM service namespace 'Microsoft.Contoso'.",
      ),
    ]);
});

it("reports an invalid service namespace once on its declaration", async () => {
  await tester
    .expect(
      service(
        [
          operation("/providers/Microsoft.contoso/widgets/{name}", "get", "readWidget"),
          operation("/providers/Microsoft.contoso/gadgets/{name}", "get", "readGadget"),
        ].join("\n"),
        "Microsoft.contoso",
      ),
    )
    .toEmitDiagnostics(
      diagnostic("ARM provider namespace 'Microsoft.contoso' must use PascalCase."),
    );
});

it("uses literal dots between PascalCase provider namespace components", async () => {
  await tester
    .expect(service(operation("/providers/Microsoft.contoso.Service/widgets", "post")))
    .toEmitDiagnostics([
      diagnostic(
        "Provider namespace 'Microsoft.contoso.Service' in path '/providers/Microsoft.contoso.Service/widgets' must use PascalCase.",
      ),
      diagnostic(
        "The last provider namespace 'Microsoft.contoso.Service' in path '/providers/Microsoft.contoso.Service/widgets' must match the ARM service namespace 'Microsoft.Contoso'.",
      ),
    ]);
});

it("accepts a PascalCase provider namespace", async () => {
  await tester
    .expect(
      service(operation("/providers/Microsoft.ServiceBus/widgets", "post"), "Microsoft.ServiceBus"),
    )
    .toBeValid();
});

it("accepts uppercase letters anywhere in provider namespace components", async () => {
  for (const namespace of ["MICROSOFT.SQL2.API", "M.X"]) {
    await tester
      .expect(service(operation(`/providers/${namespace}/widgets`, "post"), namespace))
      .toBeValid();
  }
});

it("requires a literal dot between provider namespace components", async () => {
  await tester
    .expect(service(operation("/providers/MicrosoftContoso/widgets", "post")))
    .toEmitDiagnostics([
      diagnostic(
        "Provider namespace 'MicrosoftContoso' in path '/providers/MicrosoftContoso/widgets' must use PascalCase.",
      ),
      diagnostic(
        "The last provider namespace 'MicrosoftContoso' in path '/providers/MicrosoftContoso/widgets' must match the ARM service namespace 'Microsoft.Contoso'.",
      ),
    ]);
});

it("matches the last provider segment to the ARM service namespace", async () => {
  await tester
    .expect(
      service(operation("/providers/Microsoft.Contoso/providers/Microsoft.Other/widgets", "post")),
    )
    .toEmitDiagnostics(
      diagnostic(
        "The last provider namespace 'Microsoft.Other' in path '/providers/Microsoft.Contoso/providers/Microsoft.Other/widgets' must match the ARM service namespace 'Microsoft.Contoso'.",
      ),
    );
});

// Skipped until resolveArmResources covers malformed resource paths: https://github.com/Azure/typespec-azure/issues/6219
it.skip("reports an invalid leaf type on each operation while allowing a singleton parent", async () => {
  await tester
    .expect(
      service(`
        @singleton("main")
        model Parent is ProxyResource<{}> {
          ...ResourceNameParameter<Parent>;
        }
        @parentResource(Parent)
        model Child is ProxyResource<{}> {
          ...ResourceNameParameter<Child>;
        }
        interface Children {
          @route("/providers/Microsoft.Contoso/parents/main/children/{childName}")
          @get
          @armResourceRead(Child)
          op readValid(@path childName: string): Child;

          @route("/providers/Microsoft.Contoso/parents/main/{childType}/{childName}")
          @get
          @armResourceRead(Child)
          op readMalformed(@path childType: string, @path childName: string): Child;

          @route("/providers/Microsoft.Contoso/parents/main/{childType}/{childName}")
          @delete
          @armResourceDelete(Child)
          op deleteMalformed(@path childType: string, @path childName: string): void;
        }
      `),
    )
    .toEmitDiagnostics([
      diagnostic(
        "The path for a resource operation must use the declared resource type/name structure.",
      ),
      diagnostic(
        "The path for a resource operation must use the declared resource type/name structure.",
      ),
    ]);
});

it.skip("checks list-only resources and requires list paths to end at the collection type", async () => {
  await tester
    .expect(
      service(`
        model Parent is ProxyResource<{}> {
          ...ResourceNameParameter<Parent>;
        }
        @parentResource(Parent)
        model Child is ProxyResource<{}> {
          ...ResourceNameParameter<Child>;
        }
        interface Children {
          @route("/subscriptions/{subscriptionId}/providers/Microsoft.Contoso/parents/{parentName}/children")
          @get
          @armResourceList(Child)
          op list(
            @path subscriptionId: string,
            @path parentName: string,
          ): void;

          @route("/subscriptions/{subscriptionId}/providers/Microsoft.Contoso/parents/{parentName}/children/{childName}")
          @get
          @armResourceList(Child)
          op listMalformed(
            @path subscriptionId: string,
            @path parentName: string,
            @path childName: string,
          ): void;
        }
      `),
    )
    .toEmitDiagnostics(
      diagnostic(
        "The path for a resource operation must use the declared resource type/name structure.",
      ),
    );
});

it("accepts ancestor pairs without requiring them to match the declared hierarchy", async () => {
  await tester
    .expect(
      service(`
        model Parent is ProxyResource<{}> {
          ...ResourceNameParameter<Parent>;
        }
        @parentResource(Parent)
        model Child is ProxyResource<{}> {
          ...ResourceNameParameter<Child>;
        }
        interface Children {
          @route("/providers/Microsoft.Contoso/otherParents/{parentName}/locations/global/children/{childName}")
          @get
          @armResourceRead(Child)
          op read(
            @path parentName: string,
            @path childName: string,
          ): Child;
        }
      `),
    )
    .toBeValid();
});

// PATCH-only malformed routes are not resolved: https://github.com/Azure/typespec-azure/issues/6219
it.skip.each([
  "parents/main/extra/settings/current",
  "parents/main/{settingType}/current",
  "parents/main/settings/other",
])("checks PATCH path parity and singleton name for %s", async (suffix) => {
  const patch = (suffix: string) => {
    const parameters = [...suffix.matchAll(/\{(\w+)\}/g)]
      .map((match) => `@path ${match[1]}: string`)
      .join(", ");
    return service(`
      @singleton("current")
      model Setting is ProxyResource<{}> {
        ...ResourceNameParameter<Setting>;
      }

      interface Settings {
        @route("/providers/Microsoft.Contoso/${suffix}")
        @patch(#{implicitOptionality: false})
        @armResourceUpdate(Setting)
        op update(${parameters}): Setting;
      }
    `);
  };

  await tester
    .expect(patch(suffix))
    .toEmitDiagnostics(
      diagnostic(
        "The path for a resource operation must use the declared resource type/name structure.",
      ),
    );
});

it("checks a PATCH operation's singleton leaf name", async () => {
  const patch = (name: string) =>
    service(`
      @singleton("current")
      model Setting is ProxyResource<{}> {
        ...ResourceNameParameter<Setting>;
      }

      interface Settings {
        @route("/providers/Microsoft.Contoso/parents/main/settings/${name}")
        @get
        @armResourceRead(Setting)
        op read(): Setting;

        @route("/providers/Microsoft.Contoso/parents/main/settings/${name}")
        @patch(#{implicitOptionality: false})
        @armResourceUpdate(Setting)
        op update(): Setting;
      }
    `);

  await tester.expect(patch("current")).toBeValid();
  await tester
    .expect(patch("other"))
    .toEmitDiagnostics([
      diagnostic(
        "The path for a resource operation must use the declared resource type/name structure.",
      ),
      diagnostic(
        "The path for a resource operation must use the declared resource type/name structure.",
      ),
    ]);
});

it("accepts a literal resource key as a singleton name", async () => {
  await tester
    .expect(
      service(`
        model Widget is ProxyResource<{}> {
          @key("name")
          @path
          @segment("widgets")
          name: "fixed";
        }

        interface Widgets {
          @route("/providers/Microsoft.Contoso/widgets/fixed")
          @get
          @armResourceRead(Widget)
          op read(): Widget;
        }
      `),
    )
    .toBeValid();
});

it("does not apply resource path shape checks to REST actions", async () => {
  await tester
    .expect(
      service(`
        model Widget is ProxyResource<{}> {
          ...ResourceNameParameter<Widget>;
        }

        interface Widgets {
          @route("/providers/Microsoft.Contoso/widgets/{widgetName}/reconcile")
          @post
          @action("reconcile")
          @armResourceRead(Widget)
          op reconcile(@path widgetName: string): Widget;
        }
      `),
    )
    .toBeValid();
});

it("accepts read and list routes nested by an ARM helper", async () => {
  await tester
    .expect(
      service(`
        model Registry is ProxyResource<{}> {
          ...ResourceNameParameter<Registry>;
        }
        model RegistryPrivateLink is PrivateLink;
        alias RegistryPrivateLinks = PrivateLinks<RegistryPrivateLink>;

        @armResourceOperations
        interface RegistryPrivateLinkOperations {
          read is RegistryPrivateLinks.Read<Registry>;
          list is RegistryPrivateLinks.ListByParent<Registry>;
        }
      `),
    )
    .toBeValid();
});

it("checks generated lifecycle paths from ARM operation bindings", async () => {
  await tester
    .expect(
      service(`
        model Widget is TrackedResource<{}> {
          ...ResourceNameParameter<Widget>;
        }
        @armResourceOperations
        interface Widgets {
          read is ArmResourceRead<Widget>;
        }
      `),
    )
    .toBeValid();
});

it("accepts paths under provider-less virtual location parents", async () => {
  await tester
    .expect(
      service(`
        @parentResource(SubscriptionLocationResource)
        model Quota is ProxyResource<{}> {
          ...ResourceNameParameter<Quota, KeyName = "quotaName", SegmentName = "quotas">;
        }
        @armResourceOperations
        interface Quotas {
          read is ArmResourceRead<Quota>;
          listByLocation is ArmResourceListByParent<Quota>;
        }
      `),
    )
    .toBeValid();
});

it.skip("reports a missing resource type for a resource lifecycle operation", async () => {
  await tester
    .expect(
      service(`
        model Widget is ProxyResource<{}> {
          ...ResourceNameParameter<Widget>;
        }
        interface Widgets {
          @route("/providers/Microsoft.Contoso")
          @get
          @armResourceRead(Widget)
          op read(): Widget;
        }
      `),
    )
    .toEmitDiagnostics(
      diagnostic(
        "The path for a resource lifecycle (CRUD) operation must contain a resource type after the provider namespace.",
      ),
    );
});

it("checks resource-group scope for a bound resource model with location", async () => {
  await tester
    .expect(
      service(`
        model Widget is ProxyResource<{}> {
          location: string;
          ...ResourceNameParameter<Widget>;
        }
        interface Widgets {
          @route("/subscriptions/{subscriptionId}/providers/Microsoft.Contoso/widgets/{widgetName}")
          @get
          @armResourceRead(Widget)
          op read(
            @path subscriptionId: string,
            @path widgetName: string,
          ): Widget;
        }
      `),
    )
    .toEmitDiagnostics(
      diagnostic(
        "Tracked resource lifecycle operation paths must use resource-group scope under /subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}.",
      ),
    );
});

it("does not apply tracked-resource scope checks to lists", async () => {
  await tester
    .expect(
      service(`
        model Widget is TrackedResource<{}> {
          ...ResourceNameParameter<Widget>;
        }
        interface Widgets {
          read is ArmResourceRead<Widget>;
          @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Contoso/widgets")
          @get
          @armResourceList(Widget)
          op listByResourceGroup(
            @path subscriptionId: string,
            @path resourceGroupName: string,
          ): void;
          @route("/subscriptions/{subscriptionId}/providers/Microsoft.Contoso/widgets")
          @get
          @armResourceList(Widget)
          op list(@path subscriptionId: string): void;
        }
      `),
    )
    .toBeValid();
});

it("does not apply tracked-resource scope checks to generated lists", async () => {
  await tester
    .expect(
      service(`
        model Widget is TrackedResource<{}> {
          ...ResourceNameParameter<Widget>;
        }
        @armResourceOperations
        interface Widgets {
          read is ArmResourceRead<Widget>;
          listBySubscription is ArmListBySubscription<Widget>;
        }
      `),
    )
    .toBeValid();
});

it("does not apply resource and tracked checks to unbound operations", async () => {
  await tester
    .expect(
      service(`
        @route("/providers/Microsoft.Contoso/widgets/{name}/action")
        @get
        op get(@path name: string): { location: string };
      `),
    )
    .toBeValid();
});

it("does not accept an undeclared fixed resource name", async () => {
  await tester
    .expect(
      service(`
        model Widget is ProxyResource<{}> {
          ...ResourceNameParameter<Widget>;
        }
        interface Widgets {
          @route("/providers/Microsoft.Contoso/widgets/fixed")
          @get
          @armResourceRead(Widget)
          op read(): Widget;
        }
      `),
    )
    .toEmitDiagnostics(
      diagnostic(
        "The path for a resource operation must use the declared resource type/name structure.",
      ),
    );
});
