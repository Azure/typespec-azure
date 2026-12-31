import { expectDiagnostics } from "@typespec/compiler/testing";
import { deepStrictEqual, strictEqual } from "assert";
import { describe, expect, it } from "vitest";
import {
  compileOpenAPI,
  compileVersionedOpenAPI,
  diagnoseOpenApiFor,
  emitOpenApiWithDiagnostics,
  openApiFor,
} from "./test-host.js";

it("set a basic auth", async () => {
  const res = await openApiFor(`
    @service
    @useAuth(BasicAuth)
    namespace MyService {}
  `);
  deepStrictEqual(res.securityDefinitions, {
    BasicAuth: {
      type: "basic",
    },
  });
  deepStrictEqual(res.security, [{ BasicAuth: [] }]);
});

it("using custom http auth emit warning and doesn't include it", async () => {
  const [res, diagnostics] = await emitOpenApiWithDiagnostics(`
    @service
    @useAuth({ type: AuthType.http, scheme: "SharedAccessKey" })
    namespace MyService {}
  `);
  expectDiagnostics(diagnostics, {
    code: "@azure-tools/typespec-autorest/unsupported-http-auth-scheme",
    message:
      "The specified HTTP authentication scheme is not supported by this emitter: SharedAccessKey.",
  });
  expect(res.securityDefinitions).not.toBeDefined();
  expect(res.security).not.toBeDefined();
});

it("set a ApiKeyAuth ", async () => {
  const res = await openApiFor(`
    @service
    @useAuth(ApiKeyAuth<ApiKeyLocation.header, "x-my-header">)
    namespace MyService {}
  `);
  deepStrictEqual(res.securityDefinitions, {
    ApiKeyAuth: {
      type: "apiKey",
      in: "header",
      name: "x-my-header",
    },
  });
  deepStrictEqual(res.security, [{ ApiKeyAuth: [] }]);
});

it("set multiple ApiKeyAuth", async () => {
  const res = await compileOpenAPI(`
    @service
    @useAuth(ApiKeyAuth<ApiKeyLocation.header, "x-my-header"> | ApiKeyAuth<ApiKeyLocation.query, "x-my-query">)
    namespace MyService {}
  `);
  expect(res.securityDefinitions).toEqual({
    ApiKeyAuth: {
      type: "apiKey",
      in: "header",
      name: "x-my-header",
    },
    ApiKeyAuth_: {
      in: "query",
      name: "x-my-query",
      type: "apiKey",
    },
  });
  expect(res.security).toEqual([{ ApiKeyAuth: [] }, { ApiKeyAuth_: [] }]);
});

it("set a oauth2 auth", async () => {
  const res = await openApiFor(`
    @service
    @useAuth(OAuth2Auth<[MyFlow]>)
    namespace MyService {
      model MyFlow {
        type: OAuth2FlowType.implicit;
        authorizationUrl: "https://api.example.com/oauth2/authorize";
        refreshUrl: "https://api.example.com/oauth2/refresh";
        scopes: ["read", "write"];
      }
    }
  `);
  deepStrictEqual(res.securityDefinitions, {
    OAuth2Auth: {
      type: "oauth2",
      flow: "implicit",
      authorizationUrl: "https://api.example.com/oauth2/authorize",
      scopes: {
        read: "",
        write: "",
      },
    },
  });
  deepStrictEqual(res.security, [{ OAuth2Auth: ["read", "write"] }]);
});

it("can specify custom auth name with description", async () => {
  const res = await openApiFor(
    `
      @service
      @useAuth(MyAuth)
      namespace Foo {
        @doc("My custom basic auth")
        model MyAuth is BasicAuth;
      }
      `,
  );
  deepStrictEqual(res.securityDefinitions, {
    MyAuth: {
      type: "basic",
      description: "My custom basic auth",
    },
  });
  deepStrictEqual(res.security, [{ MyAuth: [] }]);
});

it("can use multiple auth", async () => {
  const res = await openApiFor(`
    @service
    @useAuth(BasicAuth | [ApiKeyAuth<ApiKeyLocation.header, "x-my-header">, BasicAuth])
    namespace MyService {}
  `);
  deepStrictEqual(res.securityDefinitions, {
    ApiKeyAuth: {
      in: "header",
      name: "x-my-header",
      type: "apiKey",
    },
    BasicAuth: {
      type: "basic",
    },
  });
  deepStrictEqual(res.security, [
    {
      BasicAuth: [],
    },
    {
      ApiKeyAuth: [],
      BasicAuth: [],
    },
  ]);
});

it("emits a diagnostic for unsupported HTTP authentication schemes", async () => {
  const diagnostics = await diagnoseOpenApiFor(`
    @service
    @useAuth(BearerAuth)
    namespace MyService {}
  `);

  expectDiagnostics(diagnostics, {
    code: "@azure-tools/typespec-autorest/unsupported-http-auth-scheme",
  });
});

it("does not emit a custom auth scheme model under definitions", async () => {
  // A custom auth scheme model declared inside the service namespace
  // belongs only in `securityDefinitions`. Previously
  // `processUnreferencedSchemas` also emitted it under
  // `definitions` because no payload references it.
  const res = await openApiFor(
    `
    @useAuth(ApiKeyAuth<ApiKeyLocation.header, "x-api-key">)
    @service
    namespace MyService;

    @route("/ping")
    op ping(): { @statusCode _: 200; ok: boolean };
    `,
  );
  deepStrictEqual(res.securityDefinitions, {
    ApiKeyAuth: {
      type: "apiKey",
      in: "header",
      name: "x-api-key",
    },
  });
  expect(res.definitions?.ApiKeyAuth).toBeUndefined();
});

it("does not emit a custom auth scheme model declared in service namespace under definitions", async () => {
  const res = await openApiFor(
    `
    @useAuth(myApiKey)
    @service
    namespace MyService;

    model myApiKey {
      type: AuthType.apiKey;
      in: ApiKeyLocation.header;
      name: "x-my-key";
    }

    @route("/ping")
    op ping(): { @statusCode _: 200; ok: boolean };
    `,
  );
  deepStrictEqual(res.securityDefinitions, {
    myApiKey: {
      type: "apiKey",
      in: "header",
      name: "x-my-key",
    },
  });
  expect(res.definitions?.myApiKey).toBeUndefined();
});

describe("@azureServiceConfigurations", () => {
  it("emits host and auth from the default public configuration for fixed multi-cloud URLs", async () => {
    const res = await compileOpenAPI(
      `
      model PublicLogsAuth is OAuth2Auth<[
        {
          type: OAuth2FlowType.implicit;
          authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize";
          scopes: ["https://api.loganalytics.io/.default"];
        }
      ]>;
      model GovernmentLogsAuth is OAuth2Auth<[
        {
          type: OAuth2FlowType.implicit;
          authorizationUrl: "https://login.microsoftonline.us/common/oauth2/authorize";
          scopes: ["https://api.loganalytics.us/.default"];
        }
      ]>;
      model ChinaLogsAuth is OAuth2Auth<[
        {
          type: OAuth2FlowType.implicit;
          authorizationUrl: "https://login.chinacloudapi.cn/common/oauth2/authorize";
          scopes: ["https://api.loganalytics.azure.cn/.default"];
        }
      ]>;

      const LogsConfigurations: AzureServiceConfigurations = #{
        government: #{
          endpoint: "https://api.loganalytics.us",
          description: "Azure US Government",
          authentication: typeref(GovernmentLogsAuth),
        },
        public: #{
          endpoint: "https://api.loganalytics.io",
          description: "Azure Public Cloud",
          authentication: typeref(PublicLogsAuth),
        },
        china: #{
          endpoint: "https://api.loganalytics.azure.cn",
          description: "Azure China",
          authentication: typeref(ChinaLogsAuth),
        },
      };

      @service
      @azureServiceConfigurations(LogsConfigurations)
      namespace MyService {
        @route("/query")
        @get
        op query(): void;
      }
      `,
      { preset: "azure" },
    );
    strictEqual(res.host, "api.loganalytics.io");
    strictEqual(res["x-ms-parameterized-host"], undefined);
    deepStrictEqual(res.schemes, ["https"]);
    deepStrictEqual(res.securityDefinitions, {
      PublicLogsAuth: {
        type: "oauth2",
        flow: "implicit",
        authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize",
        scopes: {
          "https://api.loganalytics.io/.default": "",
        },
      },
    });
    deepStrictEqual(res.security, [{ PublicLogsAuth: ["https://api.loganalytics.io/.default"] }]);
  });

  it("keeps fixed catalog endpoints containing paths in x-ms-parameterized-host", async () => {
    const res = await compileOpenAPI(
      `
      model PublicAuth is OAuth2Auth<[
        {
          type: OAuth2FlowType.implicit;
          authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize";
          scopes: ["https://example.azure.com/.default"];
        }
      ]>;
      model GovernmentAuth is OAuth2Auth<[
        {
          type: OAuth2FlowType.implicit;
          authorizationUrl: "https://login.microsoftonline.us/common/oauth2/authorize";
          scopes: ["https://example.azure.us/.default"];
        }
      ]>;

      const Configurations: AzureServiceConfigurations = #{
        public: #{
          endpoint: "http://localhost:3000/public",
          description: "Public endpoint with path",
          authentication: typeref(PublicAuth),
        },
        government: #{
          endpoint: "http://localhost:3000/government",
          description: "Government endpoint with path",
          authentication: typeref(GovernmentAuth),
        },
      };

      @service
      @azureServiceConfigurations(Configurations)
      namespace MyService {
        @route("/ping")
        @get
        op ping(): void;
      }
      `,
      { preset: "azure" },
    );
    strictEqual(res.host, undefined);
    deepStrictEqual(res["x-ms-parameterized-host"], {
      hostTemplate: "http://localhost:3000/public",
      useSchemePrefix: false,
      parameters: [],
    });
    deepStrictEqual(res.securityDefinitions, {
      PublicAuth: {
        type: "oauth2",
        flow: "implicit",
        authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize",
        scopes: {
          "https://example.azure.com/.default": "",
        },
      },
    });
    deepStrictEqual(res.security, [{ PublicAuth: ["https://example.azure.com/.default"] }]);
  });

  it("preserves parameterized endpoint template and public auth across clouds", async () => {
    const res = await compileOpenAPI(
      `
      model EndpointParam {
        /** Regional metrics endpoint */
        endpoint: url;
      }
      model PublicMetricsAuth is OAuth2Auth<[
        {
          type: OAuth2FlowType.implicit;
          authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize";
          scopes: ["https://metrics.monitor.azure.com/.default"];
        }
      ]>;
      model GovernmentMetricsAuth is OAuth2Auth<[
        {
          type: OAuth2FlowType.implicit;
          authorizationUrl: "https://login.microsoftonline.us/common/oauth2/authorize";
          scopes: ["https://metrics.monitor.azure.us/.default"];
        }
      ]>;

      const MetricsConfigurations: AzureServiceConfigurations = #{
        public: #{
          endpoint: "{endpoint}",
          description: "Azure Monitor Metrics Query Service",
          parameters: typeref(EndpointParam),
          authentication: typeref(PublicMetricsAuth),
        },
        government: #{
          endpoint: "{endpoint}",
          description: "Azure Monitor Metrics Query Service (Government)",
          parameters: typeref(EndpointParam),
          authentication: typeref(GovernmentMetricsAuth),
        },
      };

      @service
      @azureServiceConfigurations(MetricsConfigurations)
      namespace MyService {
        @route("/batch")
        @post
        op batch(): void;
      }
      `,
      { preset: "azure" },
    );
    strictEqual(res.host, undefined);
    deepStrictEqual(res["x-ms-parameterized-host"], {
      hostTemplate: "{endpoint}",
      useSchemePrefix: false,
      parameters: [
        {
          description: "Regional metrics endpoint",
          format: "uri",
          in: "path",
          name: "endpoint",
          required: true,
          type: "string",
          "x-ms-skip-url-encoding": true,
        },
      ],
    });
    deepStrictEqual(res.securityDefinitions, {
      PublicMetricsAuth: {
        type: "oauth2",
        flow: "implicit",
        authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize",
        scopes: {
          "https://metrics.monitor.azure.com/.default": "",
        },
      },
    });
    deepStrictEqual(res.security, [
      { PublicMetricsAuth: ["https://metrics.monitor.azure.com/.default"] },
    ]);
  });

  it("preserves versioned host parameters and excludes non-default auth models from definitions", async () => {
    const docs = await compileVersionedOpenAPI(
      `
      @service
      @versioned(Versions)
      @azureServiceConfigurations(LogsConfigurations)
      namespace MyService {
        enum Versions {
          v1: "v1",
          v2: "v2",
        }

        model ServerParams {
          endpoint: url = "https://api.loganalytics.io";
          apiVersion: Versions;
        }
        model GovServerParams {
          endpoint: url = "https://api.loganalytics.us";
          apiVersion: Versions;
        }

        model PublicAuth is OAuth2Auth<[
          {
            type: OAuth2FlowType.implicit;
            authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize";
            scopes: ["https://api.loganalytics.io/.default"];
          }
        ]>;
        model GovernmentAuth is OAuth2Auth<[
          {
            type: OAuth2FlowType.implicit;
            authorizationUrl: "https://login.microsoftonline.us/common/oauth2/authorize";
            scopes: ["https://api.loganalytics.us/.default"];
          }
        ]>;
        model KeyAuth is ApiKeyAuth<ApiKeyLocation.header, "x-api-key">;

        const LogsConfigurations: AzureServiceConfigurations = #{
          public: #{
            endpoint: "{endpoint}/{apiVersion}",
            description: "Azure Public Cloud",
            parameters: typeref(ServerParams),
            authentication: typeref(PublicAuth | KeyAuth),
          },
          government: #{
            endpoint: "{endpoint}/{apiVersion}",
            description: "Azure US Government",
            parameters: typeref(GovServerParams),
            authentication: typeref(GovernmentAuth | KeyAuth),
          },
        };

        @route("/query")
        @get
        op query(): void;
      }
      `,
      ["v1", "v2"],
      { preset: "azure" },
    );

    expect(docs.v1["x-ms-parameterized-host"]).toEqual({
      hostTemplate: "{endpoint}/{apiVersion}",
      useSchemePrefix: false,
      parameters: [
        {
          default: "https://api.loganalytics.io",
          format: "uri",
          in: "path",
          name: "endpoint",
          required: true,
          type: "string",
          "x-ms-skip-url-encoding": true,
        },
        {
          enum: ["v1"],
          in: "path",
          name: "apiVersion",
          required: true,
          type: "string",
          "x-ms-enum": {
            modelAsString: true,
            name: "Versions",
            values: [{ name: "v1", value: "v1" }],
          },
        },
      ],
    });
    expect(docs.v2["x-ms-parameterized-host"]?.parameters?.[1]).toEqual({
      enum: ["v2"],
      in: "path",
      name: "apiVersion",
      required: true,
      type: "string",
      "x-ms-enum": {
        modelAsString: true,
        name: "Versions",
        values: [{ name: "v2", value: "v2" }],
      },
    });
    expect(docs.v1.securityDefinitions).toEqual({
      PublicAuth: {
        type: "oauth2",
        flow: "implicit",
        authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize",
        scopes: {
          "https://api.loganalytics.io/.default": "",
        },
      },
      KeyAuth: {
        type: "apiKey",
        in: "header",
        name: "x-api-key",
      },
    });
    expect(docs.v1.security).toEqual([
      { PublicAuth: ["https://api.loganalytics.io/.default"] },
      { KeyAuth: [] },
    ]);
    expect(docs.v1.definitions?.PublicAuth).toBeUndefined();
    expect(docs.v1.definitions?.GovernmentAuth).toBeUndefined();
    expect(docs.v1.definitions?.KeyAuth).toBeUndefined();
  });

  it("does not inherit a parent namespace catalog when a nested service defines its own servers and auth", async () => {
    const res = await compileOpenAPI(
      `
      model PublicParentAuth is OAuth2Auth<[
        {
          type: OAuth2FlowType.implicit;
          authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize";
          scopes: ["https://parent.azure.com/.default"];
        }
      ]>;
      model GovParentAuth is OAuth2Auth<[
        {
          type: OAuth2FlowType.implicit;
          authorizationUrl: "https://login.microsoftonline.us/common/oauth2/authorize";
          scopes: ["https://parent.azure.us/.default"];
        }
      ]>;

      const ParentConfigurations: AzureServiceConfigurations = #{
        public: #{
          endpoint: "https://parent.azure.com",
          description: "Parent Public",
          authentication: typeref(PublicParentAuth),
        },
        government: #{
          endpoint: "https://parent.azure.us",
          description: "Parent Gov",
          authentication: typeref(GovParentAuth),
        },
      };

      @azureServiceConfigurations(ParentConfigurations)
      namespace Parent {
        @service
        @server("https://child-a.example.com", "Child A")
        @server("https://child-b.example.com", "Child B")
        @useAuth(BasicAuth)
        namespace Child {
          @route("/ping")
          @get
          op ping(): void;
        }
      }
      `,
      { preset: "azure" },
    );
    strictEqual(res.host, undefined);
    deepStrictEqual(res["x-ms-parameterized-host"], {
      hostTemplate: "{url}",
      useSchemePrefix: false,
      parameters: [
        {
          description: "Url",
          format: "uri",
          in: "path",
          name: "url",
          type: "string",
          "x-ms-skip-url-encoding": true,
        },
      ],
    });
    deepStrictEqual(res.securityDefinitions, {
      BasicAuth: {
        type: "basic",
      },
    });
    deepStrictEqual(res.security, [{ BasicAuth: [] }]);
  });
});
