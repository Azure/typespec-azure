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
            createWithLocation is ArmResourceCreateOrReplaceSync<WidgetWithLocation>;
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

  it("finds tracked resources when PATCH is their only lifecycle operation", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @service namespace Microsoft.Foo {
          model Widget is TrackedResource<{}> {
            ...ResourceNameParameter<Widget>;
          }

          @armResourceOperations
          interface Widgets {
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

  it("checks required operations for each API version", async () => {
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
      .toEmitDiagnostics([
        {
          code: "@azure-tools/typespec-azure-resource-manager/tracked-resource-required-operations",
          message: "Tracked resource 'Widget' must have a PUT operation for 2024-01-01.",
        },
        {
          code: "@azure-tools/typespec-azure-resource-manager/tracked-resource-required-operations",
          message: "Tracked resource 'Widget' must have a PATCH operation for 2024-01-01.",
        },
      ]);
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
});
