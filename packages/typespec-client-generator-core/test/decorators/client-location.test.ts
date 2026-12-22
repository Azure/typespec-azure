import { deepStrictEqual, ok, strictEqual } from "assert";

import { expectDiagnostics } from "@typespec/compiler/testing";
import { describe, it } from "vitest";

import type { SdkHttpOperation, SdkServiceMethod } from "../../src/interfaces.js";
import {
  ArmTester,
  createClientCustomizationInput,
  createSdkContextForTester,
  SimpleBaseTester,
  SimpleTester,
  SimpleTesterWithService,
} from "../tester.js";

describe("Operation", () => {
  it("preserves exact names for distinct language-scoped operation groups", async () => {
    const { program } = await SimpleBaseTester.compile(
      createClientCustomizationInput(
        `
        @service
        namespace TestService;

        interface ElasticMonitorResources {
          @route("/hosts")
          vMHostList(): void;
          @route("/details")
          details(): void;
          @route("/collection")
          vMCollectionUpdate(): void;
        }
        `,
        `
        @@clientLocation(TestService.ElasticMonitorResources.vMHostList, exact("vMHost"), "javascript");
        @@clientLocation(TestService.ElasticMonitorResources.details, exact("vMIngestion"), "javascript");
        @@clientLocation(TestService.ElasticMonitorResources.vMCollectionUpdate, exact("vMCollection"), "javascript");
        `,
      ),
    );

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-ts",
    });
    const clients = context.sdkPackage.clients[0].children;
    ok(clients);
    deepStrictEqual(
      clients.map((client) => ({
        name: client.name,
        isExactName: client.isExactName,
        methods: client.methods.map((method) => method.name),
      })),
      [
        { name: "vMHost", isExactName: true, methods: ["vMHostList"] },
        { name: "vMIngestion", isExactName: true, methods: ["details"] },
        { name: "vMCollection", isExactName: true, methods: ["vMCollectionUpdate"] },
      ],
    );
    for (const client of clients) {
      strictEqual(client.__raw.clientPath, `TestServiceClient.${client.name}`);
      strictEqual(client.clientInitialization.name, `${client.name}Options`);
    }

    const pythonContext = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-python",
    });
    const pythonClients = pythonContext.sdkPackage.clients[0].children;
    strictEqual(pythonClients?.length, 1);
    strictEqual(pythonClients[0].name, "ElasticMonitorResources");
    strictEqual(pythonClients[0].isExactName, false);
    strictEqual(pythonClients[0].methods.length, 3);
  });

  it.each([
    ['exact("vMHost")', 'exact("vMHost")'],
    ['exact("vMHost")', '"vMHost"'],
    ['"vMHost"', 'exact("vMHost")'],
  ])("shares a virtual group for targets %s and %s", async (first, second) => {
    const { program } = await SimpleTesterWithService.compile(`
      @route("/first")
      @clientLocation(${first})
      op first(): void;
      @route("/second")
      @clientLocation(${second})
      op second(): void;
    `);
    const context = await createSdkContextForTester(program);
    const clients = context.sdkPackage.clients[0].children;
    strictEqual(clients?.length, 1);
    strictEqual(clients[0].name, "vMHost");
    strictEqual(clients[0].isExactName, true);
    deepStrictEqual(
      clients[0].methods.map((method) => method.name),
      ["first", "second"],
    );
  });

  it("moves an operation to an existing group with an exact name", async () => {
    const { program } = await SimpleTesterWithService.compile(`
      @route("/moved")
      @clientLocation(exact("vMHost"))
      op moved(): void;

      @clientName("vMHost")
      interface Hosts {
        @route("/existing")
        existing(): void;
      }
    `);
    const context = await createSdkContextForTester(program);
    const clients = context.sdkPackage.clients[0].children;
    strictEqual(clients?.length, 1);
    strictEqual(clients[0].name, "vMHost");
    strictEqual(clients[0].isExactName, true);
    deepStrictEqual(
      clients[0].methods.map((method) => method.name),
      ["moved", "existing"],
    );
  });

  it("@clientLocation client-location-wrong-type", async () => {
    const [{ program }, diagnostics] = await SimpleTester.compileAndDiagnose(
      `
    @service
    namespace TestService{
      @clientLocation(Test)
      op test(): string;
    }

    namespace Test{
    }
  `,
    );

    const context = await createSdkContextForTester(program);
    expectDiagnostics(diagnostics, {
      code: "@azure-tools/typespec-client-generator-core/client-location-wrong-type",
    });
    const sdkPackage = context.sdkPackage;
    const rootClient = sdkPackage.clients.find((c) => c.name === "TestServiceClient");
    ok(rootClient);
    strictEqual(rootClient.children, undefined);
    strictEqual(rootClient.methods.length, 1);
    strictEqual(rootClient.methods[0].name, "test");
  });

  it("@clientLocation to an exist og with string target", async () => {
    const { program } = await SimpleTester.compile(
      `
    @service
    namespace TestService;

    interface A {
      @route("/a1")
      op a1(): void;

      @route("/a2")
      @clientLocation("B")
      op a2(): void;
    }

    interface B {
      @route("/b")
      op b(): void;
    }
  `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const rootClient = sdkPackage.clients.find((c) => c.name === "TestServiceClient");
    ok(rootClient);
    strictEqual(rootClient.children?.length, 2);
    const aClient = rootClient.children.find((c) => c.name === "A");
    ok(aClient);
    strictEqual(aClient.methods.length, 1);
    strictEqual(aClient.methods[0].name, "a1");

    const bClient = rootClient.children.find((c) => c.name === "B");
    ok(bClient);
    strictEqual(bClient.methods.length, 2);
    strictEqual(bClient.methods[0].name, "a2");
    strictEqual(bClient.methods[1].name, "b");
  });

  it("move an operation to another sub client", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
    interface A {
      @route("/a1")
      op a1(): void;

      @route("/a2")
      @clientLocation(B)
      op a2(): void;
    }

    interface B {
      @route("/b")
      op b(): void;
    }
  `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const rootClient = sdkPackage.clients.find((c) => c.name === "TestServiceClient");
    ok(rootClient);
    strictEqual(rootClient.children?.length, 2);
    const aClient = rootClient.children.find((c) => c.name === "A");
    ok(aClient);
    strictEqual(aClient.methods.length, 1);
    strictEqual(aClient.methods[0].name, "a1");
    const bClient = rootClient.children.find((c) => c.name === "B");
    ok(bClient);
    strictEqual(bClient.methods.length, 2);
    strictEqual(bClient.methods[0].name, "b");
    strictEqual(bClient.methods[1].name, "a2");
  });

  it("move an operation to another sub client and omit the original sub client", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
    interface A {
      @route("/a")
      @clientLocation(B)
      op a(): void;
    }

    interface B {
      @route("/b")
      op b(): void;
    }
  `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const rootClient = sdkPackage.clients.find((c) => c.name === "TestServiceClient");
    ok(rootClient);
    strictEqual(rootClient.children?.length, 1);
    const bClient = rootClient.children.find((c) => c.name === "B");
    ok(bClient);
    strictEqual(bClient.methods.length, 2);
    strictEqual(bClient.methods[0].name, "b");
    strictEqual(bClient.methods[1].name, "a");
  });

  it("move an operation to a new opeartion group", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
    interface A {
      @route("/a1")
      op a1(): void;

      @route("/a2")
      @clientLocation("B")
      op a2(): void;
    }
  `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const rootClient = sdkPackage.clients.find((c) => c.name === "TestServiceClient");
    ok(rootClient);
    strictEqual(rootClient.children?.length, 2);
    const aClient = rootClient.children.find((c) => c.name === "A");
    ok(aClient);
    strictEqual(aClient.methods.length, 1);
    strictEqual(aClient.methods[0].name, "a1");
    const bClient = rootClient.children.find((c) => c.name === "B");
    ok(bClient);
    strictEqual(bClient.methods.length, 1);
    strictEqual(bClient.methods[0].name, "a2");
  });

  it("move an operation to a new sub client and omit the original sub client", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
    interface A {
      @route("/a")
      @clientLocation("B")
      op a(): void;
    }
  `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const rootClient = sdkPackage.clients.find((c) => c.name === "TestServiceClient");
    ok(rootClient);
    strictEqual(rootClient.children?.length, 1);
    const bClient = rootClient.children.find((c) => c.name === "B");
    ok(bClient);
    strictEqual(bClient.methods.length, 1);
    strictEqual(bClient.methods[0].name, "a");
  });

  it("move an operation to root client", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
    interface A {
      @route("/a1")
      op a1(): void;

      @route("/a2")
      @clientLocation(TestService)
      op a2(): void;
    }
  `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const rootClient = sdkPackage.clients.find((c) => c.name === "TestServiceClient");
    ok(rootClient);
    strictEqual(rootClient.children?.length, 1);
    const aClient = rootClient.children.find((c) => c.name === "A");
    ok(aClient);
    strictEqual(aClient.methods.length, 1);
    strictEqual(aClient.methods[0].name, "a1");
    strictEqual(rootClient.methods.length, 1);
    strictEqual(rootClient.methods[0].name, "a2");
  });

  it("move an operation to root client and omit the original sub client", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
    interface A {
      @route("/a")
      @clientLocation(TestService)
      op a(): void;
    }
  `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const rootClient = sdkPackage.clients.find((c) => c.name === "TestServiceClient");
    ok(rootClient);
    strictEqual(rootClient.children, undefined);
    strictEqual(rootClient.methods.length, 1);
    strictEqual(rootClient.methods[0].name, "a");
  });

  it("move an operation to another sub client with api version", async () => {
    const { program } = await SimpleTester.compile(
      `
    @service
    @versioned(Versions)
    namespace TestService;
    enum Versions {
      v1: "v1",
      v2: "v2",
    }

    interface A {
      @route("/a1")
      op a1(@query apiVersion: string): void;

      @route("/a2")
      @clientLocation(B)
      op a2(@query apiVersion: string): void;
    }

    interface B {
      @route("/b")
      op b(@query apiVersion: string): void;
    }
  `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const rootClient = sdkPackage.clients.find((c) => c.name === "TestServiceClient");
    ok(rootClient);
    strictEqual(rootClient.children?.length, 2);
    const bClient = rootClient.children.find((c) => c.name === "B");
    ok(bClient);
    const bClientApiVersionParam = bClient.clientInitialization.parameters.find(
      (p) => p.name === "apiVersion",
    );

    strictEqual(bClient.methods.length, 2);
    const a2Method = bClient.methods.find(
      (m) => m.name === "a2",
    ) as SdkServiceMethod<SdkHttpOperation>;
    ok(a2Method);
    strictEqual(a2Method.parameters.length, 0);
    strictEqual(a2Method.operation.parameters.length, 1);
    strictEqual(a2Method.operation.parameters[0].name, "apiVersion");
    strictEqual(a2Method.operation.parameters[0].methodParameterSegments.length, 1);
    strictEqual(
      a2Method.operation.parameters[0].methodParameterSegments[0][0],
      bClientApiVersionParam,
    );
  });

  it("preserves the source service api version when moving an operation across services", async () => {
    const { program } = await SimpleTester.compile(
      `
    @service
    @versioned(Versions)
    namespace Network {
      enum Versions {
        v2026: "2026-01-01",
      }

      interface PublicIPAddresses {
        @get
        @route("/network/publicIPs")
        op list(@query("api-version") apiVersion: string): string;
      }
    }

    @service
    @versioned(Versions)
    namespace Compute {
      enum Versions {
        v2018: "2018-10-01",
      }

      interface PublicIPAddresses {
        @get
        @route("/compute/vmss/publicIPs")
        op listVmss(@query("api-version") apiVersion: string): string;
      }
    }

    @client({ service: [Network, Compute], autoMergeService: true })
    namespace Combined {}

    @@clientName(Network.PublicIPAddresses, "PublicIpAddresses", "java");
    @@clientLocation(Compute.PublicIPAddresses.listVmss, Network.PublicIPAddresses, "java");
  `,
    );

    const context = await createSdkContextForTester(program, {
      emitterName: "@azure-tools/typespec-java",
    });
    const client = context.sdkPackage.clients[0].children?.find(
      (c) => c.name === "PublicIpAddresses",
    );
    ok(client);
    const method = client.methods.find(
      (m) => m.name === "listVmss",
    ) as SdkServiceMethod<SdkHttpOperation>;
    ok(method);
    const apiVersionParam = method.operation.parameters.find((p) => p.isApiVersionParam);
    ok(apiVersionParam);
    strictEqual(apiVersionParam.clientDefaultValue, "2018-10-01");
  });

  it("move an operation to a new opeartion group with api version", async () => {
    const { program } = await SimpleTester.compile(
      `
    @service
    @versioned(Versions)
    namespace TestService;
    enum Versions {
      v1: "v1",
      v2: "v2",
    }

    interface A {
      @route("/a1")
      op a1(@query apiVersion: string): void;

      @route("/a2")
      @clientLocation("B")
      op a2(@query apiVersion: string): void;
    }
  `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const rootClient = sdkPackage.clients.find((c) => c.name === "TestServiceClient");
    ok(rootClient);
    strictEqual(rootClient.children?.length, 2);
    const bClient = rootClient.children.find((c) => c.name === "B");
    ok(bClient);
    const bClientApiVersionParam = bClient.clientInitialization.parameters.find(
      (p) => p.name === "apiVersion",
    );

    strictEqual(bClient.methods.length, 1);
    const a2Method = bClient.methods.find(
      (m) => m.name === "a2",
    ) as SdkServiceMethod<SdkHttpOperation>;
    ok(a2Method);
    strictEqual(a2Method.parameters.length, 0);
    strictEqual(a2Method.operation.parameters.length, 1);
    strictEqual(a2Method.operation.parameters[0].name, "apiVersion");
    strictEqual(a2Method.operation.parameters[0].methodParameterSegments.length, 1);
    strictEqual(
      a2Method.operation.parameters[0].methodParameterSegments[0][0],
      bClientApiVersionParam,
    );
  });

  it("move an operation to root client with api version", async () => {
    const { program } = await SimpleTester.compile(
      `
    @service
    @versioned(Versions)
    namespace TestService;
    enum Versions {
      v1: "v1",
      v2: "v2",
    }

    interface A {
      @route("/a1")
      op a1(@query apiVersion: string): void;

      @route("/a2")
      @clientLocation(TestService)
      op a2(@query apiVersion: string): void;
    }
  `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const rootClient = sdkPackage.clients.find((c) => c.name === "TestServiceClient");
    ok(rootClient);
    const rootClientApiVersionParam = rootClient.clientInitialization.parameters.find(
      (p) => p.name === "apiVersion",
    );

    strictEqual(rootClient.methods.length, 1);
    strictEqual(rootClient.methods[0].name, "a2");
    const a2Method = rootClient.methods.find(
      (m) => m.name === "a2",
    ) as SdkServiceMethod<SdkHttpOperation>;
    ok(a2Method);
    strictEqual(a2Method.parameters.length, 0);
    strictEqual(a2Method.operation.parameters.length, 1);
    strictEqual(a2Method.operation.parameters[0].name, "apiVersion");
    strictEqual(a2Method.operation.parameters[0].methodParameterSegments.length, 1);
    strictEqual(
      a2Method.operation.parameters[0].methodParameterSegments[0][0],
      rootClientApiVersionParam,
    );
  });

  it("all operations have been moved", async () => {
    const { program } = await SimpleTester.compile(
      `
    @service
    @versioned(Versions)
    namespace TestService;
    enum Versions {
      v1: "v1",
      v2: "v2",
    }

    interface A {
      @route("/a1")
      @clientLocation("B")
      op a1(@query apiVersion: string): void;

      @route("/a2")
      @clientLocation("C")
      op a2(@query apiVersion: string): void;
    }
  `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const rootClient = sdkPackage.clients.find((c) => c.name === "TestServiceClient");
    ok(rootClient);
    const rootClientApiVersionParam = rootClient.clientInitialization.parameters.find(
      (p) => p.name === "apiVersion",
    );
    ok(rootClientApiVersionParam);

    strictEqual(rootClient.children?.length, 2);

    const bClient = rootClient.children.find((c) => c.name === "B");
    ok(bClient);
    const bClientApiVersionParam = bClient.clientInitialization.parameters.find(
      (p) => p.name === "apiVersion",
    );
    ok(bClientApiVersionParam);

    const cClient = rootClient.children.find((c) => c.name === "C");
    ok(cClient);
    const cClientApiVersionParam = cClient.clientInitialization.parameters.find(
      (p) => p.name === "apiVersion",
    );
    ok(cClientApiVersionParam);
  });
});

describe("Parameter", () => {
  it("move parameter from operation to client", async () => {
    const { program } = await SimpleTesterWithService.compile(
      `
      interface A {
        @route("/a")
        op a(@query @clientLocation(TestService) apiKey: string, data: string): void;
      }
      `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const rootClient = sdkPackage.clients.find((c) => c.name === "TestServiceClient");
    ok(rootClient);

    // apiKey should be moved to client initialization
    const clientApiKeyParam = rootClient.clientInitialization.parameters.find(
      (p) => p.name === "apiKey",
    );
    ok(clientApiKeyParam);
    ok(clientApiKeyParam.onClient);

    // Operation should not have apiKey as method parameter
    const aClient = rootClient.children?.find((c) => c.name === "A");
    ok(aClient);
    const aMethod = aClient.methods.find(
      (m) => m.name === "a",
    ) as SdkServiceMethod<SdkHttpOperation>;
    ok(aMethod);

    // Should only have 'data' parameter, not 'apiKey'
    strictEqual(aMethod.parameters.length, 2);
    strictEqual(aMethod.parameters[0].name, "data");
    strictEqual(aMethod.parameters[1].name, "contentType");

    // But the HTTP operation should still reference the client parameter
    const httpApiKeyParam = aMethod.operation.parameters.find((p) => p.name === "apiKey");
    ok(httpApiKeyParam);
    strictEqual(httpApiKeyParam.methodParameterSegments.length, 1);
    strictEqual(httpApiKeyParam.methodParameterSegments[0][0], clientApiKeyParam);
  });

  it("detect parameter name conflict when moving to client", async () => {
    const [, diagnostics] = await SimpleBaseTester.compileAndDiagnose(
      createClientCustomizationInput(
        `
      @service
      namespace MyService;
      model TestParams {
        @query apiKey: string;
      }

      @route("/test")
      op test(...TestParams): void;
      `,
        `
      model MyClientOptions {
        apiKey: string;
      }

      @@clientInitialization(MyService, MyClientOptions);
      @@clientLocation(MyService.TestParams.apiKey, MyService);
      `,
      ),
    );
    // not sure why it's showing up twice, there seems to be some compiler stuff going on here
    expectDiagnostics(diagnostics, [
      {
        code: "@azure-tools/typespec-client-generator-core/client-location-conflict",
      },
      {
        code: "@azure-tools/typespec-client-generator-core/client-location-conflict",
      },
    ]);
  });

  it("detect type conflict when moving templated parameter to client", async () => {
    const diagnostics = await SimpleTester.diagnose(
      `
      @service
      namespace Default;

      union FeatureOptInKeys {
        insights_v1_preview: "Insights.V1Preview",
        schedules_v1_preview: "Schedules.V1Preview",
      }

      alias WithPreviewHeader<T extends FeatureOptInKeys> = {
        @clientLocation(Default)
        @header("x-preview-features")
        previewFeatures: T;
      };

      @route("/insights")
      op getInsights(...WithPreviewHeader<FeatureOptInKeys.insights_v1_preview>): void;

      @route("/schedules")
      op getSchedules(...WithPreviewHeader<FeatureOptInKeys.schedules_v1_preview>): void;
      `,
    );
    expectDiagnostics(diagnostics, [
      {
        code: "@azure-tools/typespec-client-generator-core/client-location-conflict",
        message: /different types/,
      },
    ]);
  });

  it("templated parameter type conflict reproduces broken client/method parameters", async () => {
    // This characterizes the broken behavior the validation guards against (issue #4671):
    // `@clientLocation` on a templated parameter that is instantiated with different types
    // collapses, by name, into a single client parameter typed as the *last* method's
    // instantiation. As a result the last method loses its parameter, while other methods
    // keep a method-level parameter with their own type.
    const [{ program }, diagnostics] = await SimpleTester.compileAndDiagnose(
      `
      @service
      namespace Default;

      union FeatureOptInKeys {
        insights_v1_preview: "Insights.V1Preview",
        schedules_v1_preview: "Schedules.V1Preview",
      }

      alias WithPreviewHeader<T extends FeatureOptInKeys> = {
        @clientLocation(Default)
        @header("x-preview-features")
        previewFeatures: T;
      };

      @route("/insights")
      op getInsights(...WithPreviewHeader<FeatureOptInKeys.insights_v1_preview>): void;

      @route("/schedules")
      op getSchedules(...WithPreviewHeader<FeatureOptInKeys.schedules_v1_preview>): void;
      `,
    );
    // The validation still only warns, so the broken SDK output below is produced.
    expectDiagnostics(diagnostics, [
      {
        code: "@azure-tools/typespec-client-generator-core/client-location-conflict",
        message: /different types/,
      },
    ]);

    const context = await createSdkContextForTester(program);
    const client = context.sdkPackage.clients[0];
    ok(client);

    // The single elevated client parameter is typed as the *last* method's instantiation.
    const clientPreviewParam = client.clientInitialization.parameters.find(
      (p) => p.name === "previewFeatures",
    );
    ok(clientPreviewParam);
    strictEqual(clientPreviewParam.type.kind, "enumvalue");
    strictEqual((clientPreviewParam.type as { name: string }).name, "schedules_v1_preview");

    const getInsights = client.methods.find((m) => m.name === "getInsights");
    const getSchedules = client.methods.find((m) => m.name === "getSchedules");
    ok(getInsights);
    ok(getSchedules);

    // The non-last method keeps a method-level parameter with its own type ...
    const insightsParam = getInsights.parameters.find((p) => p.name === "previewFeatures");
    ok(insightsParam);
    strictEqual(insightsParam.onClient, false);
    strictEqual(insightsParam.type.kind, "enumvalue");
    strictEqual((insightsParam.type as { name: string }).name, "insights_v1_preview");

    // ... while the last method loses its parameter entirely.
    strictEqual(
      getSchedules.parameters.find((p) => p.name === "previewFeatures"),
      undefined,
    );
  });

  it("no type conflict when moving same-typed parameter to client from multiple operations", async () => {
    const diagnostics = await SimpleTester.diagnose(
      `
      @service
      namespace Default;

      alias WithPreviewHeader = {
        @clientLocation(Default)
        @header("x-preview-features")
        previewFeatures: string;
      };

      @route("/insights")
      op getInsights(...WithPreviewHeader): void;

      @route("/schedules")
      op getSchedules(...WithPreviewHeader): void;
      `,
    );
    expectDiagnostics(diagnostics, []);
  });

  it("can not move model properties to string", async () => {
    const diagnostics = await SimpleTester.diagnose(
      `
      @service
      namespace MyService;

      op test(@clientLocation("test") param: string): void;
      `,
    );
    expectDiagnostics(diagnostics, [
      {
        code: "@azure-tools/typespec-client-generator-core/client-location-conflict",
      },
    ]);
  });

  it("subId from client to operation", async () => {
    const { program } = await ArmTester.compile(
      `
    @armProviderNamespace("My.Service")
    @service(#{ title: "My.Service" })
    @versioned(Versions)
    @armCommonTypesVersion(CommonTypes.Versions.v5)
    namespace My.Service;

    enum Versions {
          V2024_04_01_PREVIEW: "2024-04-01-preview",
    }

    @autoRoute
    @action("test")
    op test is ArmProviderActionSync<
      Request = {},
      Response = {},
      Scope = SubscriptionActionScope,
      Parameters = {},
      OptionalRequestBody = true
    >;

    @@clientLocation(CommonTypes.SubscriptionIdParameter.subscriptionId, test);
    `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const client = sdkPackage.clients[0];
    ok(client);
    for (const p of client.clientInitialization.parameters) {
      ok(p.onClient);
    }
    // since there's only one operation and the subscription id is moved to the operation, it should not be in the client parameters
    ok(!client.clientInitialization.parameters.some((p) => p.name === "subscriptionId"));
    strictEqual(client.methods.length, 1);
    const testMethod = client.methods.find((m) => m.name === "test");
    ok(testMethod);
    strictEqual(testMethod.parameters.length, 3);
    const subIdMethodParam = testMethod.parameters.find((p) => p.name === "subscriptionId");
    ok(subIdMethodParam);
    ok(testMethod.parameters.some((p) => p.name === "contentType"));
    const testOperation = testMethod.operation;
    ok(testOperation);
    strictEqual(testOperation.parameters.length, 3);
    const subIdOperationParam = testOperation.parameters.find((p) => p.name === "subscriptionId");
    ok(subIdOperationParam);
    strictEqual(subIdOperationParam.methodParameterSegments.length, 1);
    strictEqual(subIdOperationParam.methodParameterSegments[0][0], subIdMethodParam);
    ok(testOperation.parameters.some((p) => p.name === "contentType"));
    ok(testOperation.parameters.some((p) => p.name === "apiVersion"));
  });

  it("subId from client to operation for two methods, stays on client for others", async () => {
    const { program } = await ArmTester.compile(
      `
    @armProviderNamespace("My.Service")
    @service(#{ title: "My.Service" })
    @versioned(Versions)
    @armCommonTypesVersion(CommonTypes.Versions.v5)
    namespace My.Service;

    enum Versions {
          V2024_04_01_PREVIEW: "2024-04-01-preview",
    }

    @subscriptionResource
    model MyModel is ProxyResource<{}> {
      @key("extendedZoneName")
      @segment("extendedZones")
      @path
      name: string;
    }

    // Since we could not locate to the method parameter subscriptionId, we need to define a base parameter model to work around it.
    model GetBaseParameter is Azure.ResourceManager.Foundations.DefaultBaseParameters<MyModel>{}
    model PutBaseParameter is Azure.ResourceManager.Foundations.DefaultBaseParameters<MyModel>{}

    op get is ArmResourceRead<MyModel, BaseParameters = GetBaseParameter>;
    op put is ArmResourceCreateOrReplaceAsync<MyModel, BaseParameters = PutBaseParameter>;
    op delete is ArmResourceDeleteWithoutOkAsync<MyModel>;

    @@clientLocation(GetBaseParameter.subscriptionId, get);
    @@clientLocation(PutBaseParameter.subscriptionId, put);
    `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const client = sdkPackage.clients[0];
    ok(client);
    for (const p of client.clientInitialization.parameters) {
      ok(p.onClient);
    }
    // since there's only one operation and the subscription id is moved to the operation, it should not be in the client parameters
    const subIdClientParam = client.clientInitialization.parameters.find(
      (p) => p.name === "subscriptionId",
    );
    ok(subIdClientParam);
    strictEqual(client.methods.length, 3);

    const getMethod = client.methods.find((m) => m.name === "get");
    ok(getMethod);
    strictEqual(getMethod.parameters.length, 3);
    let subIdMethodParam = getMethod.parameters.find((p) => p.name === "subscriptionId");
    ok(subIdMethodParam);
    ok(getMethod.parameters.some((p) => p.name === "extendedZoneName"));
    ok(getMethod.parameters.some((p) => p.name === "accept"));
    const getOperation = getMethod.operation;
    ok(getOperation);
    strictEqual(getOperation.parameters.length, 4);
    const subIdOperationParam = getOperation.parameters.find((p) => p.name === "subscriptionId");
    ok(subIdOperationParam);
    strictEqual(subIdOperationParam.methodParameterSegments.length, 1);
    strictEqual(subIdOperationParam.methodParameterSegments[0][0], subIdMethodParam);

    const putMethod = client.methods.find((m) => m.name === "put");
    ok(putMethod);
    strictEqual(putMethod.parameters.length, 5);
    subIdMethodParam = putMethod.parameters.find((p) => p.name === "subscriptionId");
    ok(putMethod.parameters.some((p) => p.name === "extendedZoneName"));
    ok(putMethod.parameters.some((p) => p.name === "contentType"));
    ok(putMethod.parameters.some((p) => p.name === "accept"));
    ok(putMethod.parameters.some((p) => p.name === "resource"));
    ok(subIdMethodParam);
    const putOperation = putMethod.operation;
    ok(putOperation);
    strictEqual(putOperation.parameters.length, 5);
    const putSubIdOperationParam = putOperation.parameters.find((p) => p.name === "subscriptionId");
    ok(putSubIdOperationParam);
    strictEqual(putSubIdOperationParam.methodParameterSegments.length, 1);
    strictEqual(putSubIdOperationParam.methodParameterSegments[0][0], subIdMethodParam);

    const deleteMethod = client.methods.find((m) => m.name === "delete");
    ok(deleteMethod);
    strictEqual(deleteMethod.parameters.length, 1);
    // The subscriptionId parameter should not be moved to the operation
    ok(!deleteMethod.parameters.some((p) => p.name === "subscriptionId"));
    const deleteOperation = deleteMethod.operation;
    ok(deleteOperation);
    strictEqual(deleteOperation.parameters.length, 3);
    const deleteSubIdOperationParam = deleteOperation.parameters.find(
      (p) => p.name === "subscriptionId",
    );
    ok(deleteSubIdOperationParam);
    strictEqual(deleteSubIdOperationParam.methodParameterSegments.length, 1);
    strictEqual(deleteSubIdOperationParam.methodParameterSegments[0][0], subIdClientParam);
  });

  it("move to `@clientInitialization` for grandparent client", async () => {
    const { program } = await SimpleTester.compile(
      `
      @service
      namespace Grandparent;

      namespace Parent {
        model Blob {
          id: string;
          name: string;
          size: int32;
          path: string;
        }
        interface Child {
          @route("/blob")
          @get
          getBlob(
            @query
            @global.Azure.ClientGenerator.Core.clientLocation(Grandparent)
            storageAccount: string,

            @query container: string,
            @query blob: string,
          ): Blob;
        }
      }
      `,
    );
    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const grandparentClient = sdkPackage.clients.find((c) => c.name === "GrandparentClient");
    ok(grandparentClient);
    strictEqual(grandparentClient.clientInitialization.parameters.length, 2);
    ok(grandparentClient.clientInitialization.parameters.find((p) => p.name === "endpoint"));
    ok(grandparentClient.clientInitialization.parameters.find((p) => p.name === "storageAccount"));

    const parentClient = grandparentClient.children?.find((c) => c.name === "Parent");
    ok(parentClient);
    strictEqual(parentClient.clientInitialization.parameters.length, 2);
    ok(parentClient.clientInitialization.parameters.find((p) => p.name === "endpoint"));
    ok(parentClient.clientInitialization.parameters.find((p) => p.name === "storageAccount"));

    const childClient = parentClient.children?.find((c) => c.name === "Child");
    ok(childClient);
    strictEqual(childClient.clientInitialization.parameters.length, 2);
    ok(childClient.clientInitialization.parameters.find((p) => p.name === "endpoint"));
    ok(childClient.clientInitialization.parameters.find((p) => p.name === "storageAccount"));

    const method = childClient.methods.find((m) => m.name === "getBlob");
    ok(method);
    strictEqual(method.parameters.length, 3);
    ok(method.parameters.find((p) => p.name === "container"));
    ok(method.parameters.find((p) => p.name === "blob"));
    ok(method.parameters.find((p) => p.name === "accept"));
  });

  it("move to `@clientInitialization` for parent client", async () => {
    const { program } = await SimpleTester.compile(
      `
      @service
      namespace Grandparent;

      namespace Parent {
        model Blob {
          id: string;
          name: string;
          size: int32;
          path: string;
        }
        interface Child {
          @route("/blob")
          @get
          getBlob(
            @query
            @global.Azure.ClientGenerator.Core.clientLocation(Parent)
            storageAccount: string,

            @query container: string,
            @query blob: string,
          ): Blob;
        }
      }
      `,
    );
    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const grandparentClient = sdkPackage.clients.find((c) => c.name === "GrandparentClient");
    ok(grandparentClient);
    strictEqual(grandparentClient.clientInitialization.parameters.length, 1);
    ok(grandparentClient.clientInitialization.parameters.find((p) => p.name === "endpoint"));

    const parentClient = grandparentClient.children?.find((c) => c.name === "Parent");
    ok(parentClient);
    strictEqual(parentClient.clientInitialization.parameters.length, 2);
    ok(parentClient.clientInitialization.parameters.find((p) => p.name === "endpoint"));
    ok(parentClient.clientInitialization.parameters.find((p) => p.name === "storageAccount"));

    const childClient = parentClient.children?.find((c) => c.name === "Child");
    ok(childClient);
    strictEqual(childClient.clientInitialization.parameters.length, 2);
    ok(childClient.clientInitialization.parameters.find((p) => p.name === "endpoint"));
    ok(childClient.clientInitialization.parameters.find((p) => p.name === "storageAccount"));

    const method = childClient.methods.find((m) => m.name === "getBlob");
    ok(method);
    strictEqual(method.parameters.length, 3);
    ok(method.parameters.find((p) => p.name === "container"));
    ok(method.parameters.find((p) => p.name === "blob"));
    ok(method.parameters.find((p) => p.name === "accept"));
  });

  it("with @override", async () => {
    const { program } = await ArmTester.compile(
      `
        @armProviderNamespace
        @service(#{ title: "ContosoProviderHubClient" })
        @versioned(Versions)
        namespace Microsoft.ContosoProviderHub;

        enum Versions {
          @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
          "2021-10-01-preview",
        }

        model Employee is TrackedResource<EmployeeProperties> {
          ...ResourceNameParameter<Employee>;
        }

        model EmployeeProperties {
          prop: string;
        }

        @armResourceOperations
        interface Employees {
          get is ArmResourceRead<Employee>;
        }

        op employeeGet(
          ...ApiVersionParameter,

          #suppress "@azure-tools/typespec-azure-core/documentation-required" "customization"
          @clientLocation(employeeGet, "java,python,go,javascript")
          subscriptionId: Azure.Core.uuid,

          ...ResourceGroupParameter,
          ...Azure.ResourceManager.ProviderNamespace<Employee>,
          #suppress "@azure-tools/typespec-azure-core/documentation-required" "customization"
          employeeName: string,
        ): Employee;

        @@override(Employees.get, employeeGet);
      `,
    );
    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const client = sdkPackage.clients[0];
    ok(client);

    strictEqual(client.clientInitialization.parameters.length, 3);
    ok(client.clientInitialization.parameters.find((p) => p.name === "endpoint"));
    ok(client.clientInitialization.parameters.find((p) => p.name === "credential"));
    ok(client.clientInitialization.parameters.find((p) => p.name === "apiVersion"));

    const method = client.children?.[0].methods?.[0];
    ok(method);
    strictEqual(method.name, "get");
    strictEqual(method.parameters.length, 4);
    ok(method.parameters.find((p) => p.name === "subscriptionId"));
    ok(method.parameters.find((p) => p.name === "resourceGroupName"));
    ok(method.parameters.find((p) => p.name === "employeeName"));
    ok(method.parameters.find((p) => p.name === "accept"));

    const operation = method.operation;
    ok(operation);
    strictEqual(operation.parameters.length, 5);
    const subIdParam = operation.parameters.find((p) => p.name === "subscriptionId");
    ok(subIdParam);
    const subIdMethodParam = method.parameters.find((p) => p.name === "subscriptionId");
    ok(subIdMethodParam);
    strictEqual(subIdParam.methodParameterSegments.length, 1);
    strictEqual(subIdParam.methodParameterSegments[0][0], subIdMethodParam);
  });

  it("with @override for listByResourceGroup when subscriptionId also exists on client", async () => {
    const { program } = await ArmTester.compile(
      `
        @armProviderNamespace
        @service(#{ title: "ContosoProviderHubClient" })
        @versioned(Versions)
        namespace Microsoft.ContosoProviderHub;

        enum Versions {
          @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
          "2021-10-01-preview",
        }

        model Employee is TrackedResource<EmployeeProperties> {
          ...ResourceNameParameter<Employee>;
        }

        model EmployeeProperties {
          prop: string;
        }

        @armResourceOperations
        interface Employees {
          get is ArmResourceRead<Employee>;
          createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
          delete is ArmResourceDeleteWithoutOkAsync<Employee>;
          listByResourceGroup is ArmResourceListByParent<Employee>;
        }

        op listByResourceGroupOverride(
          ...ApiVersionParameter,

          #suppress "@azure-tools/typespec-azure-core/documentation-required" "customization"
          @clientLocation(listByResourceGroupOverride)
          subscriptionId: Azure.Core.uuid,

          ...ResourceGroupParameter,
          ...Azure.ResourceManager.ProviderNamespace<Employee>,
        ): Azure.ResourceManager.ArmResponse<Azure.ResourceManager.ResourceListResult<Employee>>;

        @@override(Employees.listByResourceGroup, listByResourceGroupOverride);
      `,
    );
    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const client = sdkPackage.clients[0];
    ok(client);

    // subscriptionId should still be on the client (for get, createOrUpdate, delete)
    ok(client.clientInitialization.parameters.find((p) => p.name === "subscriptionId"));

    const employeesClient = client.children?.[0];
    ok(employeesClient);

    const listMethod = employeesClient.methods?.find(
      (m) => m.name === "listByResourceGroup",
    ) as SdkServiceMethod<SdkHttpOperation>;
    ok(listMethod);

    // subscriptionId should be a method parameter for listByResourceGroup
    const subIdMethodParam = listMethod.parameters.find((p) => p.name === "subscriptionId");
    ok(subIdMethodParam);
    strictEqual(subIdMethodParam.onClient, false);

    const operation = listMethod.operation;
    ok(operation);

    const subIdParam = operation.parameters.find((p) => p.name === "subscriptionId");
    ok(subIdParam);

    // methodParameterSegments should point to the method-level subscriptionId, not the client-level one
    strictEqual(subIdParam.methodParameterSegments.length, 1);
    strictEqual(subIdParam.methodParameterSegments[0][0], subIdMethodParam);
  });

  it("subscriptionId on client when clientLocation moves it to method level for some operations in nested sub clients", async () => {
    const { program } = await ArmTester.compile(
      `
      @armProviderNamespace("Microsoft.Contoso")
      @service(#{
        title: "Microsoft.Contoso management service",
      })
      @versioned(Microsoft.Contoso.Versions)
      namespace Microsoft.Contoso;

      enum Versions {
        @armCommonTypesVersion(CommonTypes.Versions.v5)
        v2021_10_01_preview: "2021-10-01-preview",
      }

      model Employee is TrackedResource<EmployeeProperties> {
        ...ResourceNameParameter<Employee>;
      }

      model EmployeeProperties {
        age?: int32;
      }

      model EmployeeBaseParameter
          is Azure.ResourceManager.Foundations.DefaultBaseParameters<Employee>;

      namespace AnotherLayer {
        @armResourceOperations
        interface Employees {
          createOrUpdate is ArmResourceCreateOrReplaceAsync<
            Employee,
            BaseParameters = EmployeeBaseParameter
          >;
          get is ArmResourceRead<Employee>;
        }
      }
      @@clientLocation(EmployeeBaseParameter.subscriptionId, AnotherLayer.Employees.createOrUpdate);
      `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const client = sdkPackage.clients[0];
    ok(client);

    // The subscriptionId should exist at the client level because 'get' operation doesn't have clientLocation
    // specified for subscriptionId, so it should remain on the client
    const subIdClientParam = client.clientInitialization.parameters.find(
      (p) => p.name === "subscriptionId",
    );
    ok(subIdClientParam);

    // Check the AnotherLayer sub client
    const anotherLayer = client.children?.find((c) => c.name === "AnotherLayer");
    ok(anotherLayer);

    // The sub client should also have subscriptionId in its parameters
    const subIdNsParam = anotherLayer.clientInitialization.parameters.find(
      (p) => p.name === "subscriptionId",
    );
    ok(subIdNsParam);

    // Check the Employees sub client
    const employees = anotherLayer.children?.find((c) => c.name === "Employees");
    ok(employees);

    // The sub client should also have subscriptionId in its parameters
    const subIdOgParam = employees.clientInitialization.parameters.find(
      (p) => p.name === "subscriptionId",
    );
    ok(subIdOgParam);

    // The createOrUpdate method should have subscriptionId as a method parameter (not client)
    const createOrUpdateMethod = employees.methods.find((m) => m.name === "createOrUpdate");
    ok(createOrUpdateMethod);
    const createOrUpdateSubIdParam = createOrUpdateMethod.parameters.find(
      (p) => p.name === "subscriptionId",
    );
    ok(createOrUpdateSubIdParam);

    // The get method should NOT have subscriptionId as a method parameter (it's on client)
    const getMethod = employees.methods.find((m) => m.name === "get");
    ok(getMethod);
    const getSubIdMethodParam = getMethod.parameters.find((p) => p.name === "subscriptionId");
    ok(!getSubIdMethodParam);

    // But the get operation should reference the client subscriptionId parameter
    const getOperation = getMethod.operation;
    ok(getOperation);
    const getSubIdOpParam = getOperation.parameters.find((p) => p.name === "subscriptionId");
    ok(getSubIdOpParam);
    strictEqual(getSubIdOpParam.methodParameterSegments[0][0], subIdOgParam);
  });

  it("subscriptionId stays on client for foo but moves to method for bar when using ArmProviderActionSync with shared parameters", async () => {
    const { program } = await ArmTester.compile(
      `
      @armProviderNamespace("My.Service")
      @service(#{ title: "My.Service" })
      @versioned(Versions)
      @armCommonTypesVersion(CommonTypes.Versions.v5)
      namespace My.Service;

      enum Versions {
        V2024_04_01_PREVIEW: "2024-04-01-preview",
      }

      @autoRoute
      @action("foo")
      op foo is ArmProviderActionSync<
        Request = {},
        Response = {},
        Scope = SubscriptionActionScope,
        Parameters = {},
        OptionalRequestBody = true
      >;

      @autoRoute
      @action("bar")
      op bar is ArmProviderActionSync<
        Request = {},
        Response = {},
        Scope = SubscriptionActionScope,
        Parameters = {},
        OptionalRequestBody = true
      >;

      @@clientLocation(bar::parameters.subscriptionId, bar);
      `,
    );

    const context = await createSdkContextForTester(program);
    const sdkPackage = context.sdkPackage;
    const client = sdkPackage.clients[0];
    ok(client);

    // The subscriptionId should exist at the client level because 'foo' operation doesn't have
    // clientLocation specified for subscriptionId, so it should remain on the client
    const subIdClientParam = client.clientInitialization.parameters.find(
      (p) => p.name === "subscriptionId",
    );
    ok(subIdClientParam);

    // The foo method should NOT have subscriptionId as a method parameter (it's on client)
    const fooMethod = client.methods.find((m) => m.name === "foo") as
      | SdkServiceMethod<SdkHttpOperation>
      | undefined;
    ok(fooMethod);
    const fooSubIdMethodParam = fooMethod.parameters.find((p) => p.name === "subscriptionId");
    ok(!fooSubIdMethodParam);

    // The bar method SHOULD have subscriptionId as a method parameter (moved to method level)
    const barMethod = client.methods.find((m) => m.name === "bar") as
      | SdkServiceMethod<SdkHttpOperation>
      | undefined;
    ok(barMethod);
    const barSubIdMethodParam = barMethod.parameters.find((p) => p.name === "subscriptionId");
    ok(barSubIdMethodParam);

    // The bar operation should reference the method-level subscriptionId
    const barOperation = barMethod.operation;
    ok(barOperation);
    const barSubIdOpParam = barOperation.parameters.find((p) => p.name === "subscriptionId");
    ok(barSubIdOpParam);
    strictEqual(barSubIdOpParam.methodParameterSegments[0][0], barSubIdMethodParam);
  });
});
