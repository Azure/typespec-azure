import { Tester } from "#test/tester.js";
import {
  type LinterRuleTester,
  type TesterInstance,
  createLinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";

import { armResourcePathInvalidCharsRule } from "../../src/rules/arm-resource-path-invalid-chars.js";

let runner: TesterInstance;
let tester: LinterRuleTester;

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    armResourcePathInvalidCharsRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

it("succeed when segment is not using any invalid chars", async () => {
  await tester
    .expect(
      `
        @armProviderNamespace namespace MyService;

        model FooResource is TrackedResource<{}> {
          @visibility(Lifecycle.Read)
          @key("foo")
          @segment("foo")
          @path
          name: string;
        }
      `,
    )
    .toBeValid();
});

it("emit warning when using `/` in arm resource segments", async () => {
  await tester
    .expect(
      `
        @armProviderNamespace namespace MyService;

        model FooResource is TrackedResource<{}> {
          @visibility(Lifecycle.Read)
          @key("foo")
          @segment("/foo/bar")
          @path
          name: string;
        }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/arm-resource-path-segment-invalid-chars",
      message: `'/foo/bar' is an invalid path segment. Segments may start with a separator must consist of alphanumeric characters or dashes, starting with a lower case letter.`,
    });
});

it("emit warning when ResourceNameParameter spread uses an invalid SegmentName", async () => {
  await tester
    .expect(
      `
        @armProviderNamespace namespace MyService;

        model FooResource is TrackedResource<{}> {
          ...ResourceNameParameter<FooResource, SegmentName = "/foo/bar">;
        }

        model BarResource is TrackedResource<{}> {
          ...ResourceNameParameter<BarResource, SegmentName = "IotHubs">;
        }

        @armResourceOperations
        interface BarResources {
          get is ArmResourceRead<BarResource>;
        }
      `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-path-segment-invalid-chars",
        message: `'IotHubs' is an invalid path segment. Segments may start with a separator must consist of alphanumeric characters or dashes, starting with a lower case letter.`,
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-path-segment-invalid-chars",
        message: `'/foo/bar' is an invalid path segment. Segments may start with a separator must consist of alphanumeric characters or dashes, starting with a lower case letter.`,
      },
    ]);
});

it("emit warning for custom ARM resource models and operation-level path segments", async () => {
  await tester
    .expect(
      `
        @armProviderNamespace namespace MyService;

        @Azure.ResourceManager.Legacy.customAzureResource
        model CustomBase {
          id?: string;
        }

        model CustomPolicy extends CustomBase {
          @visibility(Lifecycle.Read)
          @path
          @key("policyName")
          @segment("FrontDoorPolicies")
          name: string;
        }

        @armResourceOperations
        interface CustomPolicies {
          get is ArmResourceRead<CustomPolicy>;
        }

        model Component is TrackedResource<{}> {
          ...ResourceNameParameter<Component>;
        }

        @singleton("MSDeploy")
        @parentResource(Component)
        model DeployStatus is ProxyResource<{}> {
          ...ResourceNameParameter<DeployStatus, SegmentName = "extensions">;
        }

        @armResourceOperations
        interface DeployStatuses {
          get is ArmResourceRead<DeployStatus>;
        }

        @armResourceOperations
        interface Components {
          @post
          @action("disasterRecoveryConfigs/CheckNameAvailability")
          checkName is ArmResourceActionSync<Component, void, OkResponse>;
        }

        interface RawRoutes {
          @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/components/{componentName}/Annotations")
          @get
          list(
            ...ApiVersionParameter,
            ...SubscriptionIdParameter,
            ...ResourceGroupParameter,
            @path componentName: string,
          ): OkResponse;
        }
      `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-path-segment-invalid-chars",
        message: `'FrontDoorPolicies' is an invalid path segment. Segments may start with a separator must consist of alphanumeric characters or dashes, starting with a lower case letter.`,
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-path-segment-invalid-chars",
        message: `'MSDeploy' is an invalid path segment. Segments may start with a separator must consist of alphanumeric characters or dashes, starting with a lower case letter.`,
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-path-segment-invalid-chars",
        message: `'CheckNameAvailability' is an invalid path segment. Segments may start with a separator must consist of alphanumeric characters or dashes, starting with a lower case letter.`,
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-path-segment-invalid-chars",
        message: `'Annotations' is an invalid path segment. Segments may start with a separator must consist of alphanumeric characters or dashes, starting with a lower case letter.`,
      },
    ]);
});

it("emit warning when LegacyOperations overrides a valid model segment with an invalid segment", async () => {
  await tester
    .expect(
      `
        @armProviderNamespace namespace MyService;

        model AuthRule is ProxyResource<{}> {
          ...ResourceNameParameter<AuthRule, SegmentName = "authorizationRules">;
        }

        @armResourceOperations
        interface AuthRuleOps
          extends Azure.ResourceManager.Legacy.LegacyOperations<
              {
                ...ApiVersionParameter,
                ...SubscriptionIdParameter,
                ...ResourceGroupParameter,
                ...Azure.ResourceManager.Legacy.Provider,
              },
              {
                @path
                @key
                @segment("AuthorizationRules")
                ruleName: string,
              }
            > {}

        @armResourceOperations
        interface AuthRules {
          get is AuthRuleOps.Read<AuthRule>;
        }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/arm-resource-path-segment-invalid-chars",
      message: `'AuthorizationRules' is an invalid path segment. Segments may start with a separator must consist of alphanumeric characters or dashes, starting with a lower case letter.`,
    });
});

it("ignore path parameter placeholders and provider namespaces", async () => {
  await tester
    .expect(
      `
        @armProviderNamespace namespace MyService;

        model VirtualWan is TrackedResource<{}> {
          ...ResourceNameParameter<VirtualWan, KeyName = "VirtualWANName", SegmentName = "virtualWans">;
        }

        @armResourceOperations
        interface VirtualWans {
          get is ArmResourceRead<VirtualWan>;
        }

        interface ExtensionRoutes {
          @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Network/publicIPAddresses/{PublicIPName}/providers/Microsoft.Insights/diagnosticSettings")
          @get
          list(
            ...ApiVersionParameter,
            ...SubscriptionIdParameter,
            ...ResourceGroupParameter,
            @path PublicIPName: string,
          ): OkResponse;
        }
      `,
    )
    .toBeValid();
});
