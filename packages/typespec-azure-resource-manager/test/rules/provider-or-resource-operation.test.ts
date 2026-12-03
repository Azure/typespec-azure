import { Tester } from "#test/tester.js";
import {
  type LinterRuleTester,
  createLinterRuleTester,
  expectDiagnosticEmpty,
} from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";
import { resolveArmResources } from "../../src/resource.js";
import { providerOrResourceOperationRule } from "../../src/rules/provider-or-resource-operation.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    providerOrResourceOperationRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

const code = "@azure-tools/typespec-azure-resource-manager/provider-or-resource-operation";
const root =
  "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test";
const widget = `model Widget is ProxyResource<{}> { ...ResourceNameParameter<Widget>; }`;
function service(content: string): string {
  return `@armProviderNamespace namespace Microsoft.Test; ${content}`;
}
function operation(verb: string, suffix: string, decorators = ""): string {
  const path = `${root}/${suffix}`;
  const params = [...path.matchAll(/\{([^}]+)\}/g)].map((m) => `@path ${m[1]}: string`);
  return `@route("${path}") @${verb} ${decorators} op test(${params.join(", ")}): void;`;
}

describe("structural inference", () => {
  it.each([
    ["get", "widgets/{name}", "read"],
    ["put", "widgets/{name}", "createOrUpdate"],
    ["patch", "widgets/{name}", "update"],
    ["delete", "widgets/{name}", "delete"],
    ["head", "widgets/{name}", "checkExistence"],
    ["post", "widgets/{name}/restart", "action"],
    ["get", "widgets/{name}/parts/{part}", "read"],
    ["get", "widgets/{name}/providers/Microsoft.Extension/parts/{part}", "read"],
  ])("detects %s %s without any registered model", async (verb, path, kind) => {
    await tester.expect(service(operation(verb, path))).toEmitDiagnostics({
      code,
      message: `This ${kind} operation looks like an ARM resource operation. Use an ARM resource operation decorator or template associated with a registered resource model.`,
    });
  });

  it.each([
    ["get", "widgets/default"],
    ["put", "{type}/{name}"],
    ["post", "checkNameAvailability"],
    ["get", "usages"],
    ["get", "widgets/{name}/parts/current/extra"],
  ])("requires provider registration for %s %s", async (verb, path) => {
    await tester.expect(service(operation(verb, path))).toEmitDiagnostics({
      code,
      message:
        "This operation is not classified as an ARM resource operation. Mark it with @providerOperation or use a standard provider operation template.",
    });
  });

  it("allows explicit provider registration to exempt inference", async () => {
    await tester
      .expect(service(operation("get", "widgets/{name}", "@providerOperation")))
      .toBeValid();
  });
});

describe("resource registration", () => {
  it.each([
    ["get", "armResourceRead"],
    ["put", "armResourceCreateOrUpdate"],
    ["patch", "armResourceUpdate"],
    ["delete", "armResourceDelete"],
    ["head", "armResourceCheckExistence"],
    ["get", "armResourceList"],
    ["post", "armResourceAction"],
  ])("rejects custom-only registration for %s @%s", async (verb, decorator) => {
    await tester
      .expect(
        service(`
      @Legacy.customAzureResource model Widget {}
      interface Widgets {
        ${operation(verb, "widgets/{name}", `@${decorator}(Widget)`).replace("op test", "test")}
      }
    `),
      )
      .toEmitDiagnostics({
        code,
        message:
          'The resource "Widget" for this operation is not a registered ARM resource. Use a standard resource template or a resource registration decorator.',
      });
  });

  it.each([
    "@Legacy.customAzureResource(#{isAzureResource: true}) model Widget {}",
    "model Widget is Legacy.CustomAzureResource {}",
    "model Widget is Legacy.CustomAzureProxyResource {}",
  ])("rejects an unregistered custom model: %s", async (model) => {
    await tester
      .expect(
        service(`${model}
      interface Widgets { @get @route("/information") @armResourceRead(Widget) read(): void; }
    `),
      )
      .toEmitDiagnostics({ code, message: /not a registered ARM resource/ });
  });

  it("checks a standalone decorator even when interface-only registration skipped it", async () => {
    await tester
      .expect(
        service(`
      @Legacy.customAzureResource model Widget {}
      ${operation("get", "information", "@armResourceRead(Widget)")}
    `),
      )
      .toEmitDiagnostics({ code, message: /not a registered ARM resource/ });
  });

  it.each([
    'legacyResourceOperation(Custom, "read")',
    'legacyExtensionResourceOperation(Custom, "read")',
    'extensionResourceOperation(Widget, Custom, "read")',
    'builtInResourceOperation(Widget, Custom, "read")',
  ])("checks the operated-on model of @Private.%s", async (decorator) => {
    await tester
      .expect(
        service(`
          ${widget}
          @Legacy.customAzureResource model Custom {}
          interface Widgets {
            @Azure.ResourceManager.Private.${decorator}
            @get @route("/information") read(): void;
          }
        `),
      )
      .toEmitDiagnostics({ code, message: /The resource "Custom".*not a registered ARM resource/ });
  });

  it("does not allow provider registration to conceal an unregistered model", async () => {
    await tester
      .expect(
        service(`
      @Legacy.customAzureResource model Widget {}
      interface Widgets {
        @providerOperation @armResourceRead(Widget) @get @route("/information") read(): void;
      }
    `),
      )
      .toEmitDiagnostics({ code, message: /not a registered ARM resource/ });
  });

  it("warns about mixed valid resource and provider registration", async () => {
    await tester
      .expect(
        service(`${widget}
      interface Widgets {
        @providerOperation @armResourceRead(Widget) @get @route("/information") read(): void;
      }
    `),
      )
      .toEmitDiagnostics({ code, message: /both a provider operation and a resource operation/ });
  });

  it("accepts a registered list-only resource without a resolved identity", async () => {
    await tester
      .expect(
        service(`${widget}
      @armResourceOperations interface Widgets { list is ArmResourceListByParent<Widget>; }
    `),
      )
      .toBeValid();
  });

  it.each([
    "@Azure.ResourceManager.Private.armResourceInternal({})",
    '@Azure.ResourceManager.Private.armResourceWithParameter({}, "widgets", "name")',
    "@armVirtualResource",
  ])("accepts custom operations with actual registration: %s", async (registration) => {
    await tester
      .expect(
        service(`
      ${registration} @Legacy.customAzureResource
      model Widget { @key @path @segment("widgets") name: string; }
      interface Widgets { @get @route("/information") @armResourceRead(Widget) read(): void; }
    `),
      )
      .toBeValid();
  });

  it("does not match another registered model by name", async () => {
    await tester
      .expect(
        service(`
      namespace Registered { ${widget} }
      namespace Custom { @Legacy.customAzureResource model Widget {} }
      interface Widgets {
        @get @route("/information") @armResourceRead(Custom.Widget) read(): void;
      }
    `),
      )
      .toEmitDiagnostics({ code, message: /not a registered ARM resource/ });
  });

  it("does not accept an unregistered derived model in place of its registered base", async () => {
    await tester
      .expect(
        service(`
      ${widget}
      @Legacy.customAzureResource model Custom extends Widget {}
      interface Widgets {
        @get @route("/information") @armResourceRead(Custom) read(): void;
      }
    `),
      )
      .toEmitDiagnostics({ code, message: /not a registered ARM resource/ });
  });

  it("checks every model association rather than accepting the first registered model", async () => {
    await tester
      .expect(
        service(`
      ${widget}
      @Legacy.customAzureResource model Custom {}
      interface Widgets {
        @armResourceRead(Widget) @armResourceRead(Custom)
        @get @route("/information") read(): void;
      }
    `),
      )
      .toEmitDiagnostics({ code, message: /The resource "Custom".*not a registered ARM resource/ });
  });
});

describe("singleton inference", () => {
  it.each(["get", "put", "patch", "delete", "head"])(
    "detects %s on a registered singleton without identity operations",
    async (verb) => {
      await tester
        .expect(
          service(`
      @singleton ${widget}
      ${operation(verb, "widgets/default")}
    `),
        )
        .toEmitDiagnostics({ code, message: /looks like an ARM resource operation/ });
    },
  );

  it.each([
    ["widgets/current", true],
    ["widgets/default", false],
    ["other/current", false],
    ["widgets/current/parts", true],
    ["widgets/current/restart", true],
  ])("matches the registered singleton path %s: %s", async (path, matches) => {
    await tester
      .expect(
        service(`
      @singleton("current") ${widget}
      @parentResource(Widget) model Part is ProxyResource<{}> { ...ResourceNameParameter<Part>; }
      ${operation(path.endsWith("restart") ? "post" : "get", path)}
    `),
      )
      .toEmitDiagnostics({
        code,
        message: matches
          ? /looks like an ARM resource operation/
          : /Mark it with @providerOperation/,
      });
  });

  it("does not borrow singleton evidence from another service", async () => {
    await tester
      .expect(
        `
      @armProviderNamespace("Microsoft.Test") namespace A { @singleton ${widget} }
      @armProviderNamespace("Microsoft.Test") namespace B {
        ${operation("get", "widgets/default")}
      }
    `,
      )
      .toEmitDiagnostics({ code, message: /Mark it with @providerOperation/ });
  });

  it("does not match a singleton in another scope", async () => {
    await tester
      .expect(
        service(`
      @subscriptionResource @singleton ${widget}
      ${operation("get", "widgets/default")}
    `),
      )
      .toEmitDiagnostics({ code, message: /Mark it with @providerOperation/ });
  });

  it("matches singleton children of a library-defined location parent in each service", async () => {
    const declarations = `
      @parentResource(ArmLocationResource<"ResourceGroup">) @singleton ${widget}
      ${operation("get", "locations/{location}/widgets/default")}
    `;
    await tester
      .expect(
        `
        @armProviderNamespace("Microsoft.Test") namespace A { ${declarations} }
        @armProviderNamespace("Microsoft.Test") namespace B { ${declarations} }
      `,
      )
      .toEmitDiagnostics([
        { code, message: /looks like an ARM resource operation/ },
        { code, message: /looks like an ARM resource operation/ },
      ]);
  });

  it("matches a closed singleton key union", async () => {
    await tester
      .expect(
        service(`
      @singleton model Widget is ProxyResource<{}> {
        @key @path @segment("widgets") name: "primary" | "secondary";
      }
      ${operation("get", "widgets/secondary")}
    `),
      )
      .toEmitDiagnostics({ code, message: /looks like an ARM resource operation/ });
  });

  it.each([true, false])(
    "matches singleton ancestors independently of declaration order: %s",
    async (resourceFirst) => {
      const models = `
      @singleton ${widget}
      @parentResource(Widget) model Part is ProxyResource<{}> { ...ResourceNameParameter<Part>; }
    `;
      const candidate = operation("get", "widgets/default/parts/{name}");
      await tester
        .expect(service(resourceFirst ? models + candidate : candidate + models))
        .toEmitDiagnostics({ code, message: /looks like an ARM resource operation/ });
    },
  );

  it.each([
    ["widgets", /This list operation looks like/],
    ["widgets/{name}/parts", /This list operation looks like/],
    ["gadgets", /Mark it with @providerOperation/],
    ["widgets/{name}/usages", /Mark it with @providerOperation/],
  ])("infers a GET list only when %s ends in a registered type", async (path, message) => {
    await tester
      .expect(
        service(`
      ${widget}
      @parentResource(Widget) model Part is ProxyResource<{}> { ...ResourceNameParameter<Part>; }
      @armResourceOperations interface Widgets { get is ArmResourceRead<Widget>; }
      @armResourceOperations interface Parts { get is ArmResourceRead<Part>; }
      ${operation("get", path)}
    `),
      )
      .toEmitDiagnostics({ code, message });
  });

  it("does not infer an action when the terminal segment is a known child resource type", async () => {
    await tester
      .expect(
        service(`
      ${widget}
      @parentResource(Widget) model Part is ProxyResource<{}> { ...ResourceNameParameter<Part>; }
      ${operation("post", "widgets/{name}/parts")}
    `),
      )
      .toEmitDiagnostics({ code, message: /Mark it with @providerOperation/ });
  });
});

describe("provider templates and scope", () => {
  it.each(["Azure.ResourceManager.Operations", "Legacy.Operations"])(
    "accepts standard provider templates with %s",
    async (operations) => {
      await tester
        .expect(
          service(`
      interface Operations extends ${operations} {}
      @armResourceOperations interface Provider {
        sync is ArmProviderActionSync;
        asynchronous is ArmProviderActionAsync;
        global is checkGlobalNameAvailability;
        localCheck is checkLocalNameAvailability;
        status is GetResourceOperationStatus;
      }
    `),
        )
        .toBeValid();
    },
  );

  it("ignores non-ARM services and uninstantiated templates", async () => {
    await tester
      .expect(
        `
      @service namespace Other { @get op information(): void; }
      @armProviderNamespace namespace Microsoft.Test {
        @get op Template<T>(): T;
        interface Generic<T> { @get info(): T; }
      }
    `,
      )
      .toBeValid();
  });

  it("does not lint a nested non-ARM service as part of its enclosing ARM service", async () => {
    await tester
      .expect(
        service(`
      @service namespace DataPlane { @get @route("/information") op information(): void; }
    `),
      )
      .toBeValid();
  });

  it("checks concrete inherited template operations", async () => {
    await tester
      .expect(
        service(`
      @Legacy.customAzureResource model Widget {}
      interface Template<T extends {}> {
        @armResourceRead(T) @get @route("/information") read(): void;
      }
      interface Widgets extends Template<Widget> {}
    `),
      )
      .toEmitDiagnostics({ code, message: /not a registered ARM resource/ });
  });

  it("does not accept the collection-action flag as provider or resource-model registration", async () => {
    await tester
      .expect(service(operation("post", "checkNameAvailability", "@armResourceCollectionAction")))
      .toEmitDiagnostics({ code, message: /Mark it with @providerOperation/ });
  });

  it("supports compiler suppression on the exposed operation", async () => {
    expectDiagnosticEmpty(
      await Tester.diagnose(
        service(`
      #suppress "${code}" "Migration tracked separately."
      ${operation("get", "widgets/{name}")}
    `),
        { compilerOptions: { linterRuleSet: { enable: { [code]: true } } } },
      ),
    );
  });

  it("keeps declaration-view diagnostics after selected-version resolution", async () => {
    const spec = `
      @versioned(Versions) @armProviderNamespace namespace Microsoft.Test;
      enum Versions { v1: "2025-01-01", v2: "2026-01-01" }
      @Legacy.customAzureResource model Widget {}
      interface Widgets {
        @armResourceRead(Widget) @get @route("/information") read(): void;
      }
    `;
    const expected = { code, message: /not a registered ARM resource/ };
    await tester.expect(spec).toEmitDiagnostics(expected);
    const projectedTester = createLinterRuleTester(
      await Tester.createInstance(),
      {
        ...providerOrResourceOperationRule,
        create(context) {
          resolveArmResources(context.program, { version: "2025-01-01" });
          resolveArmResources(context.program, { version: "2026-01-01" });
          return { operation: providerOrResourceOperationRule.create(context).operation };
        },
      },
      "@azure-tools/typespec-azure-resource-manager",
    );
    await projectedTester.expect(spec).toEmitDiagnostics(expected);
  });
});

describe("standard resource templates", () => {
  const lifecycle = [
    "ArmResourceRead<Widget>",
    "ArmResourceCheckExistence<Widget>",
    "ArmListBySubscription<Widget>",
    "ArmListBySubscriptionScope<Widget>",
    "ArmResourceListByParent<Widget>",
    "ArmResourceListAtScope<Widget>",
    "ArmResourceCreateOrUpdateAsync<Widget>",
    "ArmResourceCreateOrUpdateSync<Widget>",
    "ArmResourceCreateOrReplaceSync<Widget>",
    "ArmResourceCreateOrReplaceAsync<Widget>",
    "ArmTagsPatchAsync<Widget>",
    "ArmResourcePatchAsync<Widget, {}>",
    "ArmCustomPatchAsync<Widget, {}>",
    "ArmTagsPatchSync<Widget>",
    "ArmResourcePatchSync<Widget, {}>",
    "ArmCustomPatchSync<Widget, {}>",
    "ArmResourceDeleteAsync<Widget>",
    "ArmResourceDeleteWithoutOkAsync<Widget>",
    "ArmResourceDeleteSync<Widget>",
    "ArmResourceActionAsync<Widget, void, void>",
    "ActionAsync<Widget, void, void>",
    "ArmResourceActionSync<Widget, void, void>",
    "ArmResourceActionNoContentAsync<Widget, void>",
    "ArmResourceActionNoResponseContentAsync<Widget, void>",
    "ArmResourceActionNoContentSync<Widget, void>",
  ];
  const extension = [
    "Read",
    "CheckExistence",
    "ListByTarget",
    "CreateOrUpdateAsync",
    "CreateOrReplaceSync",
    "CreateOrReplaceAsync",
    "CustomPatchAsync",
    "CustomPatchSync",
    "DeleteAsync",
    "DeleteWithoutOkAsync",
    "DeleteSync",
    "ActionAsync",
    "ActionSync",
    "ActionNoResponseContentAsync",
    "ActionNoContentSync",
  ].map(
    (name) =>
      `Extension.${name}<Extension.Subscription, Widget${name.startsWith("ActionNo") ? ", void" : name.startsWith("Action") ? ", void, void" : ""}>`,
  );

  it.each([
    [
      "modern",
      `model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }`,
      lifecycle,
    ],
    [
      "extension",
      `model Widget is ExtensionResource<{}> { ...ResourceNameParameter<Widget>; }`,
      extension,
    ],
  ])("accepts batched %s operation variants", async (_family, model, templates) => {
    await tester
      .expect(
        service(
          model +
            templates
              .map(
                (template, index) => `
      #suppress "deprecated" "Compatibility coverage for supported legacy templates."
      @route("/case${index}") @armResourceOperations(#{allowStaticRoutes: true})
      interface Case${index} { perform is ${template}; }
    `,
              )
              .join("\n"),
        ),
      )
      .toBeValid();
  });

  it.each([
    ["TrackedResource", "TrackedResourceOperations"],
    ["ProxyResource", "ProxyResourceOperations"],
  ])("accepts the %s aggregate interface", async (model, operations) => {
    await tester
      .expect(
        service(`
      model Widget is ${model}<{}> { ...ResourceNameParameter<Widget>; }
      @armResourceOperations interface Widgets extends ${operations}<Widget, {}> {}
    `),
      )
      .toBeValid();
  });

  it.each(["Legacy.LegacyOperations", "Legacy.RoutedOperations"])(
    "accepts %s with a registered generic resource",
    async (operations) => {
      await tester
        .expect(
          service(`
      model Widget is Legacy.GenericResource<{}>;
      alias Routes = ${operations}<
        { ...SubscriptionIdParameter; ...Legacy.Provider; },
        { @path @key @segment("widgets") name: string; }
      >;
      @armResourceOperations interface Widgets {
        read is Routes.Read<Widget>;
        create is Routes.CreateOrUpdateSync<Widget>;
        update is Routes.CustomPatchSync<Widget>;
        delete is Routes.DeleteSync<Widget>;
        list is Routes.List<Widget>;
      }
    `),
        )
        .toBeValid();
    },
  );

  it("accepts specialized built-in models and validates the operated-on model rather than its parent", async () => {
    await tester
      .expect(
        `
      @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
      @versioned(Versions)
      @armProviderNamespace namespace Microsoft.Test;
      enum Versions {
        @useDependency(Azure.ResourceManager.CommonTypes.Versions.v5)
        v1: "2025-01-01"
      }
      ${widget}
      model Connection is PrivateEndpointConnectionResource;
      model Link is PrivateLink;
      model Configuration is CommonTypes.NspConfigurationResource<"configurationName">;
      alias Connections = PrivateEndpoints<Connection>;
      alias Links = PrivateLinks<Link>;
      alias Configurations = CommonTypes.NspConfigurationOperations<Configuration, "configurationName">;
      @armResourceOperations interface Widgets {
        connection is Connections.Read<Widget>;
        connections is Connections.ListByParent<Widget>;
        link is Links.Read<Widget>;
        links is Links.ListByParent<Widget>;
        configuration is Configurations.Read<Widget>;
        configurations is Configurations.ListByParent<Widget>;
      }
    `,
      )
      .toBeValid();
  });

  it.each([
    "Extension.Tenant",
    "Extension.Subscription",
    "Extension.ResourceGroup",
    "Extension.ManagementGroup",
    "Extension.ServiceGroup",
    "Extension.ScopeParameter",
  ])("accepts extension resources at %s scope", async (scope) => {
    await tester
      .expect(
        service(`
        model Widget is ExtensionResource<{}> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface Widgets {
          read is Extension.Read<${scope}, Widget>;
          list is Extension.ListByTarget<${scope}, Widget>;
        }
      `),
      )
      .toBeValid();
  });
});
