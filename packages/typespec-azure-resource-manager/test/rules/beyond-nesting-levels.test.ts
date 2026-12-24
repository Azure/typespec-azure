import { Tester } from "#test/tester.js";
import {
  type LinterRuleTester,
  type TesterInstance,
  createLinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";

import { beyondNestingRule } from "../../src/rules/beyond-nesting-levels.js";

let runner: TesterInstance;
let tester: LinterRuleTester;

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    beyondNestingRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

it("is valid if there is only 3 level of nested resource", async () => {
  await tester
    .expect(
      `
        @Azure.ResourceManager.armProviderNamespace
              namespace MyService;

        model A is TrackedResource<{}> {
          ...ResourceNameParameter<A>;
        }

        @parentResource(A)
        model B is TrackedResource<{}> {
          ...ResourceNameParameter<B>;
        }

        @parentResource(B)
        model C is TrackedResource<{}> {
          ...ResourceNameParameter<C>;
        }

        @armResourceOperations
        interface Cs {
          get is ArmResourceRead<C>;
        }
      `,
    )
    .toBeValid();
});

it("emit warnings if there is more than 3 nested resources", async () => {
  await tester
    .expect(
      `
        @Azure.ResourceManager.armProviderNamespace
              namespace MyService;

        model A is TrackedResource<{}> {
          ...ResourceNameParameter<A>;
        }

        @parentResource(A)
        model B is TrackedResource<{}> {
          ...ResourceNameParameter<B>;
        }

        @parentResource(B)
        model C is TrackedResource<{}> {
          ...ResourceNameParameter<C>;
        }

        // 4th nesting A > B > C > D
        @parentResource(C)
        model D is TrackedResource<{}> {
          ...ResourceNameParameter<D>;
        }

        @armResourceOperations
        interface Ds {
          get is ArmResourceRead<D>;
        }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/beyond-nesting-levels",
      message: `Tracked Resources must use 3 or fewer levels of nesting.`,
    });
});

it("emits warning for tracked resource mounted beyond 3 levels via LegacyOperations", async () => {
  await tester
    .expect(
      `
        @Azure.ResourceManager.armProviderNamespace
        namespace MyService;

        model Schedule is ProxyResource<{}> {
          ...ResourceNameParameter<Schedule>;
          ...Azure.ResourceManager.Foundations.ArmTagsProperty;
          location?: string;
        }

        @armResourceOperations
        interface ServiceFabricScheduleOps
          extends Azure.ResourceManager.Legacy.LegacyOperations<
              {
                ...ApiVersionParameter,
                ...SubscriptionIdParameter,
                ...ResourceGroupParameter,
                ...Azure.ResourceManager.Legacy.Provider,
                @path @segment("labs") labName: string,
                @path @segment("users") userName: string,
                @path @segment("servicefabrics") serviceFabricName: string,
              },
              KeysOf<ResourceNameParameter<Schedule>>
            > {}

        @armResourceOperations
        interface ServiceFabricSchedules {
          get is ServiceFabricScheduleOps.Read<Schedule>;
          createOrUpdate is ServiceFabricScheduleOps.CreateOrUpdateSync<Schedule>;
        }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/beyond-nesting-levels",
      message: `Tracked Resources must use 3 or fewer levels of nesting.`,
    });
});

it("emits warning for tracked resource mounted beyond 3 levels via RoutedOperations and @route", async () => {
  await tester
    .expect(
      `
        @Azure.ResourceManager.armProviderNamespace
        namespace MyService;

        model ExtensionImage is TrackedResource<{}> {
          ...ResourceNameParameter<ExtensionImage, KeyName = "type", SegmentName = "types">;
        }

        interface ExtensionImageOps
          extends Azure.ResourceManager.Legacy.RoutedOperations<
              {
                ...ApiVersionParameter,
                ...SubscriptionIdParameter,
                ...LocationResourceParameter,
                @path @segment("publishers") publisherName: string,
                ...KeysOf<ExtensionImage>,
              },
              {
                @path @segment("versions") version: string,
              },
              Azure.ResourceManager.CommonTypes.ErrorResponse,
              #{
                useStaticRoute: true,
                route: "/subscriptions/{subscriptionId}/providers/MyService/locations/{location}/publishers/{publisherName}/artifacttypes/vmextension/types",
              }
            > {}

        @armResourceOperations(#{ allowStaticRoutes: true })
        interface ExtensionImages {
          @route("/subscriptions/{subscriptionId}/providers/MyService/locations/{location}/publishers/{publisherName}/artifacttypes/vmextension/types/{type}/versions/{version}")
          get is ExtensionImageOps.Read<ExtensionImage>;
        }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/beyond-nesting-levels",
      message: `Tracked Resources must use 3 or fewer levels of nesting.`,
    });
});

it("reports once when a shared tracked model is mounted at multiple 4-level paths", async () => {
  await tester
    .expect(
      `
        @Azure.ResourceManager.armProviderNamespace
        namespace MyService;

        model ThroughputSettings is ProxyResource<{}> {
          ...ResourceNameParameter<ThroughputSettings>;
          ...Azure.ResourceManager.Foundations.ArmTagsProperty;
          location?: string;
        }

        @armResourceOperations
        interface SqlContainerThroughputOps
          extends Azure.ResourceManager.Legacy.LegacyOperations<
              {
                ...ApiVersionParameter,
                ...SubscriptionIdParameter,
                ...ResourceGroupParameter,
                ...Azure.ResourceManager.Legacy.Provider,
                @path @segment("accounts") accountName: string,
                @path @segment("sqlDatabases") databaseName: string,
                @path @segment("containers") containerName: string,
              },
              KeysOf<ResourceNameParameter<ThroughputSettings>>
            > {}

        @armResourceOperations
        interface CassandraTableThroughputOps
          extends Azure.ResourceManager.Legacy.LegacyOperations<
              {
                ...ApiVersionParameter,
                ...SubscriptionIdParameter,
                ...ResourceGroupParameter,
                ...Azure.ResourceManager.Legacy.Provider,
                @path @segment("accounts") accountName: string,
                @path @segment("cassandraKeyspaces") keyspaceName: string,
                @path @segment("tables") tableName: string,
              },
              KeysOf<ResourceNameParameter<ThroughputSettings>>
            > {}

        @armResourceOperations
        interface ThroughputOps {
          getSql is SqlContainerThroughputOps.Read<ThroughputSettings>;
          getCassandra is CassandraTableThroughputOps.Read<ThroughputSettings>;
        }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/beyond-nesting-levels",
      message: `Tracked Resources must use 3 or fewer levels of nesting.`,
    });
});

it("does not emit warning for read-only sub-route on a 3-level tracked resource", async () => {
  await tester
    .expect(
      `
        @Azure.ResourceManager.armProviderNamespace
        namespace MyService;

        model Vault is TrackedResource<{}> {
          ...ResourceNameParameter<Vault>;
        }

        @parentResource(Vault)
        model Fabric is TrackedResource<{}> {
          ...ResourceNameParameter<Fabric>;
        }

        @parentResource(Fabric)
        model Container is TrackedResource<{}> {
          ...ResourceNameParameter<Container>;
        }

        @armResourceOperations
        interface Containers {
          get is ArmResourceRead<Container>;
          createOrUpdate is ArmResourceCreateOrReplaceSync<Container>;
        }

        @armResourceOperations
        interface ContainerOperationResultOps
          extends Azure.ResourceManager.Legacy.LegacyOperations<
              {
                ...ApiVersionParameter,
                ...SubscriptionIdParameter,
                ...ResourceGroupParameter,
                ...Azure.ResourceManager.Legacy.Provider,
                @path @segment("vaults") vaultName: string,
                @path @segment("fabrics") fabricName: string,
                @path @segment("containers") containerName: string,
              },
              {
                @path @segment("operationResults") operationId: string,
              }
            > {}

        @armResourceOperations
        interface ContainerOperationResults {
          get is ContainerOperationResultOps.Read<Container>;
        }
      `,
    )
    .toBeValid();
});
