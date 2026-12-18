import { Tester } from "#test/tester.js";
import { LinterRuleTester, createLinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";
import { trackedResourceRequiredOperationsRule } from "../../src/rules/tracked-resource-required-operations.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    trackedResourceRequiredOperationsRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

describe("tracked-resource-required-operations", () => {
  it("requires PATCH for tracked resources with PUT", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @service namespace Microsoft.Foo {
          model Widget is TrackedResource<{}> {
            ...ResourceNameParameter<Widget>;
          }

          @armResourceOperations
          interface Widgets {
            get is ArmResourceRead<Widget>;
            create is ArmResourceCreateOrReplaceSync<Widget>;
          }
        }
        `,
      )
      .toEmitDiagnostics({
        code: "@azure-tools/typespec-azure-resource-manager/tracked-resource-required-operations",
        message: "Tracked resource 'Widget' must have a PATCH operation.",
      });
  });

  it("requires PUT for tracked resources with PATCH", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @service namespace Microsoft.Foo {
          model Widget is TrackedResource<{}> {
            ...ResourceNameParameter<Widget>;
          }

          @armResourceOperations
          interface Widgets {
            get is ArmResourceRead<Widget>;
            update is ArmResourcePatchSync<Widget, {}>;
          }
        }
        `,
      )
      .toEmitDiagnostics({
        code: "@azure-tools/typespec-azure-resource-manager/tracked-resource-required-operations",
        message: "Tracked resource 'Widget' must have a PUT operation.",
      });
  });

  it("uses the location property to select resources regardless of resource kind", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @service namespace Microsoft.Foo {
          model WidgetWithLocation is ProxyResource<{}> {
            ...ResourceNameParameter<WidgetWithLocation>;
            location?: string;
          }

          model WidgetWithoutLocation is ProxyResource<{}> {
            ...ResourceNameParameter<WidgetWithoutLocation>;
          }

          @armResourceOperations
          interface Widgets {
            getWithLocation is ArmResourceRead<WidgetWithLocation>;
            createWithLocation is ArmResourceCreateOrReplaceSync<WidgetWithLocation>;
            getWithoutLocation is ArmResourceRead<WidgetWithoutLocation>;
            createWithoutLocation is ArmResourceCreateOrReplaceSync<WidgetWithoutLocation>;
          }
        }
        `,
      )
      .toEmitDiagnostics({
        code: "@azure-tools/typespec-azure-resource-manager/tracked-resource-required-operations",
        message: "Tracked resource 'WidgetWithLocation' must have a PATCH operation.",
      });
  });

  it("ignores ProxyResource models whose location property is an HTTP path parameter", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @service namespace Microsoft.Foo {
          model LocationBasedWidget is ProxyResource<{}> {
            @path
            @segment("locations")
            @key
            location: string;
          }

          @armResourceOperations
          interface LocationBasedWidgets {
            get is ArmResourceRead<LocationBasedWidget>;
            create is ArmResourceCreateOrReplaceSync<LocationBasedWidget>;
          }
        }
        `,
      )
      .toBeValid();
  });

  it("accepts declared operations even when they were added in a later API version", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @service @versioned(Versions)
        namespace Microsoft.Foo {
          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

          model Widget is TrackedResource<{}> {
            ...ResourceNameParameter<Widget>;
          }

          @armResourceOperations
          interface Widgets {
            get is ArmResourceRead<Widget>;
            @added(Versions.v2)
            create is ArmResourceCreateOrReplaceSync<Widget>;
            @added(Versions.v2)
            update is ArmResourcePatchSync<Widget, {}>;
          }
        }
        `,
      )
      .toBeValid();
  });

  it("does not require PATCH for private endpoint connection proxies", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @service namespace Microsoft.Foo {
          model Widget is TrackedResource<{}> {
            ...ResourceNameParameter<Widget>;
          }

          @parentResource(Widget)
          model PrivateEndpointConnectionProxy is TrackedResource<{}> {
            @key("proxyName")
            @segment("privateEndpointConnectionProxies")
            @path
            name: string;
          }

          @armResourceOperations
          interface Widgets {
            get is ArmResourceRead<Widget>;
            create is ArmResourceCreateOrReplaceSync<Widget>;
            update is ArmResourcePatchSync<Widget, {}>;
          }

          @armResourceOperations
          interface PrivateEndpointConnectionProxies {
            get is ArmResourceRead<PrivateEndpointConnectionProxy>;
            create is ArmResourceCreateOrReplaceSync<PrivateEndpointConnectionProxy>;
          }
        }
        `,
      )
      .toBeValid();
  });

  it("ignores synthetic ancestor entries for child resources with an operationless parent", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @service namespace Microsoft.Foo {
          model Registry is TrackedResource<{}> {
            ...ResourceNameParameter<Registry>;
          }

          @parentResource(Registry)
          model AgentPool is TrackedResource<{}> {
            ...ResourceNameParameter<AgentPool>;
          }

          @armResourceOperations
          interface AgentPools {
            get is ArmResourceRead<AgentPool>;
            create is ArmResourceCreateOrReplaceSync<AgentPool>;
            update is ArmResourcePatchSync<AgentPool, {}>;
          }
        }
        `,
      )
      .toBeValid();
  });

  it("reports per scope interface when one model is used at multiple scopes", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @service namespace Microsoft.Foo {
          model Widget is TrackedResource<{}> {
            ...ResourceNameParameter<Widget>;
          }

          @armResourceOperations
          interface ResourceGroupWidgets {
            get is ArmResourceRead<Widget>;
            update is ArmResourcePatchSync<Widget, {}>;
          }

          @armResourceOperations
          interface SubscriptionWidgets {
            get is ArmResourceRead<
              Widget,
              BaseParameters = Azure.ResourceManager.Foundations.SubscriptionBaseParameters
            >;
            update is ArmResourcePatchSync<
              Widget,
              {},
              BaseParameters = Azure.ResourceManager.Foundations.SubscriptionBaseParameters
            >;
          }
        }
        `,
      )
      .toEmitDiagnostics([
        {
          code: "@azure-tools/typespec-azure-resource-manager/tracked-resource-required-operations",
          message: "Tracked resource 'Widget' must have a PUT operation.",
        },
        {
          code: "@azure-tools/typespec-azure-resource-manager/tracked-resource-required-operations",
          message: "Tracked resource 'Widget' must have a PUT operation.",
        },
      ]);
  });
});
