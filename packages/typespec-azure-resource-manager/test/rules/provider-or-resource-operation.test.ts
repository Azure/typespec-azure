import {
  type LinterRuleTester,
  createLinterRuleTester,
  expectDiagnosticEmpty,
} from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";

import { Tester } from "#test/tester.js";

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
const part = `@parentResource(Widget) model Part is ProxyResource<{}> { ...ResourceNameParameter<Part>; }`;
const looksLikeResource = /looks like an ARM resource operation/;
const needsProvider = /Mark it with @providerOperation/;
const unregistered = (name: string) => ({
  code,
  message: new RegExp(`The resource "${name}" for this operation is not a registered ARM resource`),
});

function service(content: string): string {
  return `@armProviderNamespace namespace Microsoft.Test; ${content}`;
}
function operation(verb: string, suffix: string, decorators = "", name = "test"): string {
  const path = `${root}/${suffix}`;
  const params = [...path.matchAll(/\{([^}]+)\}/g)].map((m) => `@path ${m[1]}: string`);
  return `@route("${path}") @${verb} ${decorators} op ${name}(${params.join(", ")}): void;`;
}
function operations(cases: [verb: string, suffix: string, decorators?: string][]): string {
  return cases
    .map(([verb, suffix, decorators], i) => operation(verb, suffix, decorators, `case${i}`))
    .join("\n");
}

describe("structural inference", () => {
  it("classifies unclassified operations by route shape", async () => {
    const resourceShaped: [string, string, string][] = [
      ["get", "widgets/{name}", "read"],
      ["put", "widgets/{name}", "createOrUpdate"],
      ["patch", "widgets/{name}", "update"],
      ["delete", "widgets/{name}", "delete"],
      ["head", "widgets/{name}", "checkExistence"],
      ["post", "widgets/{name}/restart", "action"],
      ["get", "widgets/{name}/parts/{part}", "read"],
      ["get", "widgets/{name}/providers/Microsoft.Extension/parts/{part}", "read"],
    ];
    const providerShaped: [string, string, string?][] = [
      ["get", "widgets/default"],
      ["put", "{type}/{name}"],
      ["post", "checkNameAvailability"],
      ["get", "usages"],
      ["get", "widgets/{name}/parts/current/extra"],
      // The collection-action flag is neither provider nor resource registration.
      ["post", "checkOtherAvailability", "@armResourceCollectionAction"],
    ];
    await tester
      .expect(
        service(
          operations([
            ...resourceShaped.map(([verb, path]): [string, string] => [verb, path]),
            ...providerShaped,
            ["get", "gadgets/{name}", "@providerOperation"],
          ]),
        ),
      )
      .toEmitDiagnostics([
        ...resourceShaped.map(([, , kind]) => ({
          code,
          message: `This ${kind} operation looks like an ARM resource operation. Use an ARM resource operation decorator or template associated with a registered resource model.`,
        })),
        ...providerShaped.map(() => ({
          code,
          message:
            "This operation is not classified as an ARM resource operation. Mark it with @providerOperation or use a standard provider operation template.",
        })),
      ]);
  });
});

describe("resource registration", () => {
  it("reports every operation that references an unregistered model", async () => {
    const lifecycle = [
      ["get", "armResourceRead"],
      ["put", "armResourceCreateOrUpdate"],
      ["patch", "armResourceUpdate"],
      ["delete", "armResourceDelete"],
      ["head", "armResourceCheckExistence"],
      ["get", "armResourceList"],
      ["post", "armResourceAction"],
    ];
    const privateDecorators = [
      'legacyResourceOperation(Custom, "read")',
      'legacyExtensionResourceOperation(Custom, "read")',
      'extensionResourceOperation(Widget, Custom, "read")',
      'builtInResourceOperation(Widget, Custom, "read")',
    ];
    await tester
      .expect(
        service(`
      ${widget}
      @Legacy.customAzureResource model Custom {}
      @Legacy.customAzureResource(#{isAzureResource: true}) model AzureCustom {}
      model CustomResource is Legacy.CustomAzureResource {}
      model CustomProxy is Legacy.CustomAzureProxyResource {}
      @Legacy.customAzureResource model Derived extends Widget {}
      namespace Other { @Legacy.customAzureResource model Widget {} }
      interface Widgets {
        ${lifecycle
          .map(([verb, decorator], i) =>
            operation(
              verb,
              `lifecycle${i}/{name}`,
              `@${decorator}(Custom)`,
              `lifecycle${i}`,
            ).replace("op ", ""),
          )
          .join("\n")}
        @armResourceRead(AzureCustom) @get @route("/azureCustom") azureCustom(): void;
        @armResourceRead(CustomResource) @get @route("/customResource") customResource(): void;
        @armResourceRead(CustomProxy) @get @route("/customProxy") customProxy(): void;
        ${privateDecorators
          .map(
            (decorator, i) =>
              `@Azure.ResourceManager.Private.${decorator} @get @route("/private${i}") private${i}(): void;`,
          )
          .join("\n")}
        @providerOperation @armResourceRead(Custom) @get @route("/conceal") conceal(): void;
        @armResourceRead(Derived) @get @route("/derived") derived(): void;
        @armResourceRead(Other.Widget) @get @route("/sameName") sameName(): void;
        @armResourceRead(Widget) @armResourceRead(Custom) @get @route("/second") second(): void;
      }
      interface Template<T extends {}> {
        @armResourceRead(T) @get @route("/inherited") inherited(): void;
      }
      interface Inherited extends Template<Custom> {}
      ${operation("get", "standalone", "@armResourceRead(Custom)", "standalone")}
    `),
      )
      .toEmitDiagnostics([
        unregistered("Custom"),
        ...lifecycle.map(() => unregistered("Custom")),
        unregistered("AzureCustom"),
        unregistered("CustomResource"),
        unregistered("CustomProxy"),
        ...privateDecorators.map(() => unregistered("Custom")),
        unregistered("Custom"),
        unregistered("Derived"),
        unregistered("Widget"),
        unregistered("Custom"),
        unregistered("Custom"),
      ]);
  });

  it("accepts custom operations on registered models, including list-only resources", async () => {
    await tester
      .expect(
        service(`
      ${widget}
      @armResourceOperations interface Widgets { list is ArmResourceListByParent<Widget>; }
      @Azure.ResourceManager.Private.armResourceInternal({}) @Legacy.customAzureResource
      model Internal { @key @path @segment("internals") name: string; }
      @Azure.ResourceManager.Private.armResourceWithParameter({}, "parameters", "name") @Legacy.customAzureResource
      model WithParameter { @key @path @segment("parameters") name: string; }
      @armVirtualResource @Legacy.customAzureResource
      model Virtual { @key @path @segment("virtualWidgets") name: string; }
      interface Custom {
        @get @route("/internal") @armResourceRead(Internal) internalRead(): void;
        @get @route("/parameter") @armResourceRead(WithParameter) parameter(): void;
        @get @route("/virtual") @armResourceRead(Virtual) virtualRead(): void;
      }
    `),
      )
      .toBeValid();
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
});

describe("singleton and collection inference", () => {
  it("detects every lifecycle verb on a registered singleton without identity operations", async () => {
    const verbs = ["get", "put", "patch", "delete", "head"];
    await tester
      .expect(
        service(`@singleton ${widget}
          ${operations(verbs.map((verb) => [verb, "widgets/default"]))}`),
      )
      .toEmitDiagnostics(verbs.map(() => ({ code, message: looksLikeResource })));
  });

  it("matches only the registered singleton name and its descendants", async () => {
    await tester
      .expect(
        service(`
      @singleton("current") ${widget}
      ${part}
      ${operations([
        ["get", "widgets/current"],
        ["get", "widgets/default"],
        ["get", "other/current"],
        ["get", "widgets/current/parts"],
        ["post", "widgets/current/restart"],
      ])}
    `),
      )
      .toEmitDiagnostics([
        { code, message: looksLikeResource },
        { code, message: needsProvider },
        { code, message: needsProvider },
        { code, message: looksLikeResource },
        { code, message: looksLikeResource },
      ]);
  });

  it("matches a closed singleton key union but not a singleton in another scope", async () => {
    await tester
      .expect(
        service(`
      @singleton model Widget is ProxyResource<{}> {
        @key @path @segment("widgets") name: "primary" | "secondary";
      }
      @subscriptionResource @singleton model Gadget is ProxyResource<{}> {
        ...ResourceNameParameter<Gadget>;
      }
      ${operations([
        ["get", "widgets/secondary"],
        ["get", "gadgets/default"],
      ])}
    `),
      )
      .toEmitDiagnostics([
        { code, message: looksLikeResource },
        { code, message: needsProvider },
      ]);
  });

  it("scopes singleton evidence to each service, independent of declaration order", async () => {
    const models = `@singleton ${widget} ${part}`;
    const nested = operation("get", "widgets/default/parts/{name}");
    const locationChild = `
      @parentResource(ArmLocationResource<"ResourceGroup">) @singleton model Gadget is ProxyResource<{}> {
        ...ResourceNameParameter<Gadget>;
      }
      ${operation("get", "locations/{location}/gadgets/default", "", "location")}
    `;
    await tester
      .expect(
        `
      @armProviderNamespace("Microsoft.Test") namespace A { ${models} ${nested} ${locationChild} }
      @armProviderNamespace("Microsoft.Test") namespace B { ${nested} ${models} ${locationChild} }
      @armProviderNamespace("Microsoft.Test") namespace C { ${operation("get", "widgets/default")} }
    `,
      )
      .toEmitDiagnostics([
        { code, message: looksLikeResource },
        { code, message: looksLikeResource },
        { code, message: looksLikeResource },
        { code, message: looksLikeResource },
        { code, message: needsProvider },
      ]);
  });

  it("infers GET lists only for registered types and POST actions only for non-type segments", async () => {
    await tester
      .expect(
        service(`
      ${widget}
      ${part}
      @armResourceOperations interface Widgets { get is ArmResourceRead<Widget>; }
      @armResourceOperations interface Parts { get is ArmResourceRead<Part>; }
      ${operations([
        ["get", "widgets"],
        ["get", "widgets/{name}/parts"],
        ["get", "gadgets"],
        ["get", "widgets/{name}/usages"],
        ["post", "widgets/{name}/parts"],
      ])}
    `),
      )
      .toEmitDiagnostics([
        { code, message: /This list operation looks like/ },
        { code, message: /This list operation looks like/ },
        { code, message: needsProvider },
        { code, message: needsProvider },
        { code, message: needsProvider },
      ]);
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

  it("ignores non-ARM services, nested non-ARM services, and uninstantiated templates", async () => {
    await tester
      .expect(
        `
      @service namespace Other { @get op information(): void; }
      @armProviderNamespace namespace Microsoft.Test {
        @get op Template<T>(): T;
        interface Generic<T> { @get info(): T; }
        @service namespace DataPlane { @get @route("/information") op information(): void; }
      }
    `,
      )
      .toBeValid();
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
    await projectedTester.expect(spec).toEmitDiagnostics(unregistered("Widget"));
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
  const extensionScopes = [
    "Extension.Tenant",
    "Extension.Subscription",
    "Extension.ResourceGroup",
    "Extension.ManagementGroup",
    "Extension.ServiceGroup",
    "Extension.ScopeParameter",
  ].flatMap((scope) => [
    `Extension.Read<${scope}, Widget>`,
    `Extension.ListByTarget<${scope}, Widget>`,
  ]);

  it.each([
    [
      "modern",
      `model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }`,
      lifecycle,
    ],
    [
      "extension",
      `model Widget is ExtensionResource<{}> { ...ResourceNameParameter<Widget>; }`,
      [...extension, ...extensionScopes],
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

  it("accepts aggregate interfaces and legacy routed operations", async () => {
    const routes = (alias: string, operations: string, model: string, segment: string) => `
      alias ${alias} = ${operations}<
        { ...SubscriptionIdParameter; ...Legacy.Provider; },
        { @path @key @segment("${segment}") name: string; }
      >;
      @armResourceOperations interface ${model}s {
        read is ${alias}.Read<${model}>;
        create is ${alias}.CreateOrUpdateSync<${model}>;
        update is ${alias}.CustomPatchSync<${model}>;
        delete is ${alias}.DeleteSync<${model}>;
        list is ${alias}.List<${model}>;
      }
    `;
    await tester
      .expect(
        service(`
      model Tracked is TrackedResource<{}> { ...ResourceNameParameter<Tracked>; }
      model Proxy is ProxyResource<{}> { ...ResourceNameParameter<Proxy>; }
      @armResourceOperations interface TrackedOps extends TrackedResourceOperations<Tracked, {}> {}
      @armResourceOperations interface ProxyOps extends ProxyResourceOperations<Proxy, {}> {}
      model Legacy1 is Legacy.GenericResource<{}>;
      model Routed is Legacy.GenericResource<{}>;
      ${routes("LegacyRoutes", "Legacy.LegacyOperations", "Legacy1", "legacies")}
      ${routes("RoutedRoutes", "Legacy.RoutedOperations", "Routed", "routeds")}
    `),
      )
      .toBeValid();
  });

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
});
