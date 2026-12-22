import { deepStrictEqual, ok, strictEqual } from "assert";

import type { ApiKeyAuth, Oauth2Auth, OAuth2Flow } from "@typespec/http";
import { it } from "vitest";

import type {
  SdkCredentialParameter,
  SdkCredentialType,
  SdkEndpointParameter,
  SdkEndpointType,
} from "../../src/interfaces.js";
import {
  ArmTesterWithService,
  AzureCoreTester,
  AzureCoreTesterWithService,
  createClientCustomizationInput,
  createSdkContextForTester,
  SimpleBaseTester,
  SimpleTester,
} from "../tester.js";

it("name", async () => {
  const { program } = await SimpleTester.compile(`
        @client({name: "MyClient", service: NotMyClient})
        @service
        namespace NotMyClient;
        op myOp(): void;
      `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);
  strictEqual(sdkPackage.clients[0].name, "MyClient");
  strictEqual(sdkPackage.clients[0].kind, "client");
  strictEqual(sdkPackage.clients[0].parent, undefined);
});

it("initialization default endpoint no credential", async () => {
  const { program } = await SimpleTester.compile(`
        @server("http://localhost:3000", "endpoint")
        @service
        namespace My.Service;
        op myOp(): void;
      `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);
  const client = sdkPackage.clients[0];
  strictEqual(client.name, "ServiceClient");
  strictEqual(client.clientInitialization.name, "ServiceClientOptions");
  strictEqual(client.clientInitialization.parameters.length, 1);
  const endpointParam = client.clientInitialization.parameters[0];
  strictEqual(endpointParam.kind, "endpoint");
  strictEqual(endpointParam.name, "endpoint");
  strictEqual(endpointParam.onClient, true);
  strictEqual(endpointParam.optional, false);
  strictEqual(endpointParam.type.kind, "endpoint");
  strictEqual(endpointParam.type.serverUrl, "{endpoint}");
  strictEqual(endpointParam.urlEncode, false);
  strictEqual(endpointParam.type.templateArguments.length, 1);
  const templateArg = endpointParam.type.templateArguments[0];
  strictEqual(templateArg.kind, "path");
  strictEqual(templateArg.name, "endpoint");
  strictEqual(templateArg.serializedName, "endpoint");
  strictEqual(templateArg.allowReserved, true);
  strictEqual(templateArg.type.kind, "url");
  strictEqual(templateArg.optional, false);
  strictEqual(templateArg.onClient, true);
  strictEqual(templateArg.clientDefaultValue, "http://localhost:3000");
});

it("initialization default endpoint with apikey auth", async () => {
  const { program } = await SimpleTester.compile(`
        @server("http://localhost:3000", "endpoint")
        @useAuth(ApiKeyAuth<ApiKeyLocation.header, "x-ms-api-key">)
        @service
        namespace My.Service;
        op myOp(): void;
      `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);
  const client = sdkPackage.clients[0];
  strictEqual(client.name, "ServiceClient");
  strictEqual(client.clientInitialization.parameters.length, 2);

  const endpointParam = client.clientInitialization.parameters.filter(
    (p): p is SdkEndpointParameter => p.kind === "endpoint",
  )[0];
  strictEqual(endpointParam.type.kind, "endpoint");
  strictEqual(endpointParam.type.serverUrl, "{endpoint}");
  strictEqual(endpointParam.type.templateArguments.length, 1);
  const templateArg = endpointParam.type.templateArguments[0];
  strictEqual(templateArg.kind, "path");
  strictEqual(templateArg.allowReserved, true);
  strictEqual(templateArg.type.kind, "url");
  strictEqual(templateArg.clientDefaultValue, "http://localhost:3000");

  const credentialParam = client.clientInitialization.parameters.filter(
    (p): p is SdkCredentialParameter => p.kind === "credential",
  )[0];
  strictEqual(credentialParam.name, "credential");
  strictEqual(credentialParam.onClient, true);
  strictEqual(credentialParam.optional, false);
  strictEqual(credentialParam.type.kind, "credential");
  const scheme = credentialParam.type.scheme;
  strictEqual(scheme.type, "apiKey");
  strictEqual(scheme.in, "header");
  strictEqual(scheme.name, "x-ms-api-key");
});

it("initialization default endpoint with bearer auth", async () => {
  const { program } = await SimpleTester.compile(`
        @server("http://localhost:3000", "endpoint")
        @useAuth(OAuth2Auth<[MyFlow]>)
        @service
        namespace My.Service;
        op myOp(): void;

        model MyFlow {
          type: OAuth2FlowType.implicit;
          authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize";
          scopes: ["https://security.microsoft.com/.default"];
        }
      `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);
  const client = sdkPackage.clients[0];
  strictEqual(client.name, "ServiceClient");
  strictEqual(client.clientInitialization.parameters.length, 2);

  const endpointParam = client.clientInitialization.parameters.filter(
    (p): p is SdkEndpointParameter => p.kind === "endpoint",
  )[0];
  strictEqual(endpointParam.type.kind, "endpoint");
  strictEqual(endpointParam.type.serverUrl, "{endpoint}");
  strictEqual(endpointParam.type.templateArguments.length, 1);
  const templateArg = endpointParam.type.templateArguments[0];
  strictEqual(templateArg.kind, "path");
  strictEqual(templateArg.allowReserved, true);
  strictEqual(templateArg.type.kind, "url");
  strictEqual(templateArg.optional, false);
  strictEqual(templateArg.onClient, true);
  strictEqual(templateArg.clientDefaultValue, "http://localhost:3000");

  const credentialParam = client.clientInitialization.parameters.filter(
    (p): p is SdkCredentialParameter => p.kind === "credential",
  )[0];
  strictEqual(credentialParam.name, "credential");
  strictEqual(credentialParam.onClient, true);
  strictEqual(credentialParam.optional, false);
  strictEqual(credentialParam.type.kind, "credential");
  const scheme = credentialParam.type.scheme;
  strictEqual(scheme.type, "oauth2");
  strictEqual(scheme.flows.length, 1);
  strictEqual(scheme.flows[0].type, "implicit");
  strictEqual(
    scheme.flows[0].authorizationUrl,
    "https://login.microsoftonline.com/common/oauth2/authorize",
  );
  strictEqual(scheme.flows[0].scopes.length, 1);
  strictEqual(scheme.flows[0].scopes[0].value, "https://security.microsoft.com/.default");
});

it("initialization default endpoint with union auth", async () => {
  const { program } = await SimpleTester.compile(`
        @server("http://localhost:3000", "endpoint")
        @useAuth(ApiKeyAuth<ApiKeyLocation.header, "x-ms-api-key"> | OAuth2Auth<[MyFlow]>)
        @service
        namespace My.Service;
        op myOp(): void;

        model MyFlow {
          type: OAuth2FlowType.implicit;
          authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize";
          scopes: ["https://security.microsoft.com/.default"];
        }
      `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);
  const client = sdkPackage.clients[0];
  strictEqual(client.name, "ServiceClient");
  strictEqual(client.clientInitialization.parameters.length, 2);

  const endpointParam = client.clientInitialization.parameters.filter(
    (p): p is SdkEndpointParameter => p.kind === "endpoint",
  )[0];
  strictEqual(endpointParam.type.kind, "endpoint");
  strictEqual(endpointParam.type.serverUrl, "{endpoint}");
  strictEqual(endpointParam.type.templateArguments.length, 1);
  const templateArg = endpointParam.type.templateArguments[0];
  strictEqual(templateArg.kind, "path");
  strictEqual(templateArg.name, "endpoint");
  strictEqual(templateArg.clientDefaultValue, "http://localhost:3000");

  const credentialParam = client.clientInitialization.parameters.filter(
    (p): p is SdkCredentialParameter => p.kind === "credential",
  )[0];
  strictEqual(credentialParam.name, "credential");
  strictEqual(credentialParam.onClient, true);
  strictEqual(credentialParam.optional, false);
  strictEqual(credentialParam.type.kind, "union");
  strictEqual(credentialParam.type.name, "ServiceCredentialUnion");
  strictEqual(credentialParam.type.isGeneratedName, true);
  strictEqual(credentialParam.type.variantTypes.length, 2);
  deepStrictEqual([...credentialParam.type.variants.values()], credentialParam.type.variantTypes);
  strictEqual(credentialParam.type.variants.size, 2);
  for (const key of credentialParam.type.variants.keys()) {
    strictEqual(typeof key, "symbol");
  }
  const schemes = credentialParam.type.variantTypes
    .filter((v): v is SdkCredentialType => v.kind === "credential")
    .map((s) => s.scheme);
  strictEqual(schemes.length, 2);
  const apiKeyScheme = schemes.filter(
    (s): s is ApiKeyAuth<"header", "x-ms-api-key"> => s.type === "apiKey",
  )[0];
  strictEqual(apiKeyScheme.type, "apiKey");
  strictEqual(apiKeyScheme.in, "header");
  strictEqual(apiKeyScheme.name, "x-ms-api-key");

  const oauth2Scheme = schemes.filter((s): s is Oauth2Auth<OAuth2Flow[]> => s.type === "oauth2")[0];
  strictEqual(oauth2Scheme.flows.length, 1);
  strictEqual(oauth2Scheme.flows[0].type, "implicit");
  strictEqual(
    oauth2Scheme.flows[0].authorizationUrl,
    "https://login.microsoftonline.com/common/oauth2/authorize",
  );
  strictEqual(oauth2Scheme.flows[0].scopes.length, 1);
  strictEqual(oauth2Scheme.flows[0].scopes[0].value, "https://security.microsoft.com/.default");
});

it("preserves OR authentication requirements", async () => {
  const { program } = await SimpleTester.compile(`
    @service
    @useAuth(ApiKeyAuth<ApiKeyLocation.header, "x-ms-api-key"> | OAuth2Auth<[MyFlow]>)
    namespace My.Service;

    op myOp(): void;

    model MyFlow {
      type: OAuth2FlowType.implicit;
      authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize";
      scopes: ["https://security.microsoft.com/.default"];
    }
  `);
  const context = await createSdkContextForTester(program);
  const client = context.sdkPackage.clients[0];

  ok(client.authentication);
  strictEqual(client.authentication.options.length, 2);
  strictEqual(client.authentication.options[0].schemes.length, 1);
  strictEqual(client.authentication.options[1].schemes.length, 1);
  strictEqual(client.authentication.options[0].schemes[0].type, "apiKey");
  strictEqual(client.authentication.options[1].schemes[0].type, "oauth2");
});

it("preserves AND authentication requirements", async () => {
  const { program } = await SimpleTester.compile(`
    @service
    @useAuth([
      ApiKeyAuth<ApiKeyLocation.header, "x-ms-api-key">,
      OAuth2Auth<[MyFlow]>
    ])
    namespace My.Service;

    op myOp(): void;

    model MyFlow {
      type: OAuth2FlowType.implicit;
      authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize";
      scopes: ["https://security.microsoft.com/.default"];
    }
  `);
  const context = await createSdkContextForTester(program);
  const client = context.sdkPackage.clients[0];

  ok(client.authentication);
  strictEqual(client.authentication.options.length, 1);
  strictEqual(client.authentication.options[0].schemes.length, 2);
  strictEqual(client.authentication.options[0].schemes[0].type, "apiKey");
  strictEqual(client.authentication.options[0].schemes[1].type, "oauth2");
});

it("preserves the required credential projection when NoAuth is an alternative", async () => {
  const { program } = await SimpleTester.compile(`
    @service
    @useAuth(
      NoAuth
      | ApiKeyAuth<ApiKeyLocation.header, "x-ms-api-key">
      | OAuth2Auth<[MyFlow]>
    )
    namespace My.Service;

    op myOp(): void;

    model MyFlow {
      type: OAuth2FlowType.implicit;
      authorizationUrl: "https://login.microsoftonline.com/common/oauth2/authorize";
      scopes: ["https://security.microsoft.com/.default"];
    }
  `);
  const context = await createSdkContextForTester(program);
  const client = context.sdkPackage.clients[0];
  const credentialParam = client.clientInitialization.parameters.find(
    (parameter): parameter is SdkCredentialParameter => parameter.kind === "credential",
  );

  ok(credentialParam);
  strictEqual(credentialParam.optional, false);
  strictEqual(credentialParam.type.kind, "union");
  strictEqual(credentialParam.type.variantTypes.length, 3);
  strictEqual(credentialParam.type.variantTypes[0].scheme.type, "noAuth");
  ok(client.authentication);
  strictEqual(client.authentication.options.length, 3);
  strictEqual(client.authentication.options[0].schemes[0].type, "noAuth");
});

it("preserves the credential parameter when only NoAuth is configured", async () => {
  const { program } = await SimpleTester.compile(`
    @service
    @useAuth(NoAuth)
    namespace My.Service;

    op myOp(): void;
  `);
  const context = await createSdkContextForTester(program);
  const client = context.sdkPackage.clients[0];
  const credentialParam = client.clientInitialization.parameters.find(
    (parameter): parameter is SdkCredentialParameter => parameter.kind === "credential",
  );

  ok(credentialParam);
  strictEqual(credentialParam.optional, false);
  strictEqual(credentialParam.type.kind, "credential");
  strictEqual(credentialParam.type.scheme.type, "noAuth");
  ok(client.authentication);
  strictEqual(client.authentication.options.length, 1);
  strictEqual(client.authentication.options[0].schemes[0].type, "noAuth");
});

it("initialization one server parameter with apikey auth", async () => {
  const { program } = await SimpleTester.compile(`
        @server(
          "{endpointInput}",
          "Testserver endpoint",
          {
            endpointInput: url,
          }
        )
        @useAuth(ApiKeyAuth<ApiKeyLocation.header, "x-ms-api-key">)
        @service
        namespace My.Service;
        op myOp(): void;
      `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);
  const client = sdkPackage.clients[0];
  strictEqual(client.name, "ServiceClient");
  strictEqual(client.clientInitialization.parameters.length, 2);

  const endpointParam = client.clientInitialization.parameters.filter(
    (p): p is SdkEndpointParameter => p.kind === "endpoint",
  )[0];
  strictEqual(endpointParam.clientDefaultValue, undefined);
  strictEqual(endpointParam.urlEncode, false);
  strictEqual(endpointParam.name, "endpoint");
  strictEqual(endpointParam.type.kind, "endpoint");
  strictEqual(endpointParam.onClient, true);
  strictEqual(endpointParam.optional, false);
  strictEqual(endpointParam.kind, "endpoint");
  strictEqual(endpointParam.type.templateArguments.length, 1);
  const templateArg = endpointParam.type.templateArguments[0];
  strictEqual(templateArg.kind, "path");
  strictEqual(templateArg.name, "endpointInput");
  strictEqual(templateArg.allowReserved, true);
  strictEqual(templateArg.optional, false);
  strictEqual(templateArg.onClient, true);
  strictEqual(templateArg.clientDefaultValue, undefined);
  strictEqual(templateArg.doc, undefined);

  const credentialParam = client.clientInitialization.parameters.filter(
    (p): p is SdkCredentialParameter => p.kind === "credential",
  )[0];
  strictEqual(credentialParam.name, "credential");
  strictEqual(credentialParam.onClient, true);
  strictEqual(credentialParam.optional, false);
  strictEqual(credentialParam.type.kind, "credential");
  const scheme = credentialParam.type.scheme;
  strictEqual(scheme.type, "apiKey");
  strictEqual(scheme.in, "header");
  strictEqual(scheme.name, "x-ms-api-key");
});

it("preserves the server URL placeholder when its parameter is renamed", async () => {
  const { program } = await SimpleTester.compile(`
    @server("{service_url}", "Service endpoint", {
      @clientName("endpoint")
      service_url: url,
    })
    @service
    namespace My.Service;
    op myOp(): void;
  `);
  const context = await createSdkContextForTester(program);
  const client = context.sdkPackage.clients[0];
  const endpointParam = client.clientInitialization.parameters[0];

  strictEqual(endpointParam.kind, "endpoint");
  strictEqual(endpointParam.type.kind, "endpoint");
  strictEqual(endpointParam.type.serverUrl, "{service_url}");
  strictEqual(endpointParam.type.templateArguments.length, 1);
  const templateArg = endpointParam.type.templateArguments[0];
  strictEqual(templateArg.name, "endpoint");
  strictEqual(templateArg.serializedName, "service_url");
});

it("initialization multiple server parameters with apikey auth", async () => {
  const { program } = await SimpleTester.compile(`
        @versioned(Versions)
        @server(
          "{endpoint}/server/path/multiple/{apiVersion}",
          "Test server with path parameters.",
          {
            
            endpoint: url,

            
            apiVersion: Versions,
          }
        )
        @useAuth(ApiKeyAuth<ApiKeyLocation.header, "x-ms-api-key">)
        @service
        namespace My.Service;
        op myOp(): void;

        enum Versions {
          
          v1_0: "v1.0",
        }
      `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);
  const client = sdkPackage.clients[0];
  strictEqual(client.name, "ServiceClient");
  strictEqual(client.clientInitialization.parameters.length, 2);
  strictEqual(client.apiVersions.length, 1);
  strictEqual(client.apiVersions[0], "v1.0");

  const endpointParams = client.clientInitialization.parameters.filter(
    (p): p is SdkEndpointParameter => p.kind === "endpoint",
  );
  strictEqual(endpointParams.length, 1);
  const endpointParam = endpointParams[0];
  strictEqual(endpointParam.clientDefaultValue, undefined);
  strictEqual(endpointParam.urlEncode, false);
  strictEqual(endpointParam.name, "endpoint");
  strictEqual(endpointParam.onClient, true);
  strictEqual(endpointParam.optional, false);
  strictEqual(endpointParam.kind, "endpoint");

  const endpointParamType = endpointParam.type;
  strictEqual(endpointParamType.kind, "union");
  strictEqual(endpointParamType.variantTypes.length, 2);
  deepStrictEqual([...endpointParamType.variants.values()], endpointParamType.variantTypes);
  strictEqual(endpointParamType.variants.size, 2);
  for (const key of endpointParamType.variants.keys()) {
    strictEqual(typeof key, "symbol");
  }

  const overridableEndpoint = endpointParamType.variantTypes.find(
    (x) => x.kind === "endpoint" && x.serverUrl === "{endpoint}",
  ) as SdkEndpointType;
  ok(overridableEndpoint);
  strictEqual(overridableEndpoint.templateArguments.length, 1);
  strictEqual(overridableEndpoint.templateArguments[0].name, "endpoint");
  strictEqual(overridableEndpoint.templateArguments[0].clientDefaultValue, undefined);

  const templatedEndpoint = endpointParamType.variantTypes.find(
    (x) => x.kind === "endpoint" && x.serverUrl === "{endpoint}/server/path/multiple/{apiVersion}",
  ) as SdkEndpointType;
  ok(templatedEndpoint);
  strictEqual(templatedEndpoint.templateArguments.length, 2);
  const endpointTemplateArg = templatedEndpoint.templateArguments[0];
  strictEqual(endpointTemplateArg.name, "endpoint");
  strictEqual(endpointTemplateArg.onClient, true);
  strictEqual(endpointTemplateArg.optional, false);
  strictEqual(endpointTemplateArg.allowReserved, true);
  strictEqual(endpointTemplateArg.kind, "path");

  const apiVersionParam = templatedEndpoint.templateArguments[1];
  strictEqual(apiVersionParam.clientDefaultValue, "v1.0");
  strictEqual(apiVersionParam.allowReserved, false);
  strictEqual(apiVersionParam.name, "apiVersion");
  strictEqual(apiVersionParam.onClient, true);
  strictEqual(apiVersionParam.optional, false);
  strictEqual(apiVersionParam.kind, "path");
  deepStrictEqual(client.apiVersions, ["v1.0"]);

  const credentialParam = client.clientInitialization.parameters.find(
    (p): p is SdkCredentialParameter => p.kind === "credential",
  );
  ok(credentialParam);
  strictEqual(credentialParam.name, "credential");
  strictEqual(credentialParam.onClient, true);
  strictEqual(credentialParam.optional, false);
  strictEqual(credentialParam.type.kind, "credential");
  const scheme = credentialParam.type.scheme;
  strictEqual(scheme.type, "apiKey");
  strictEqual(scheme.in, "header");
  strictEqual(scheme.name, "x-ms-api-key");
});

it("non-versioning service with api version param in endpoint", async () => {
  const { program } = await SimpleTester.compile(`
        @server(
          "{endpoint}/server/path/multiple/{apiVersion}",
          "Test server with path parameters.",
          {
            
            endpoint: url = "http://localhost:3000",

            
            apiVersion: string = "v1",
          }
        )
        @service
        namespace My.Service;
        op myOp(): void;
      `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);
  const client = sdkPackage.clients[0];
  strictEqual(client.name, "ServiceClient");
  strictEqual(client.clientInitialization.parameters.length, 1);

  const endpointParams = client.clientInitialization.parameters.filter(
    (p): p is SdkEndpointParameter => p.kind === "endpoint",
  );
  strictEqual(endpointParams.length, 1);
  const endpointParam = endpointParams[0];
  strictEqual(endpointParam.clientDefaultValue, undefined);
  strictEqual(endpointParam.urlEncode, false);
  strictEqual(endpointParam.name, "endpoint");
  strictEqual(endpointParam.onClient, true);
  strictEqual(endpointParam.optional, false);
  strictEqual(endpointParam.kind, "endpoint");

  const endpointParamType = endpointParam.type;
  strictEqual(endpointParamType.kind, "union");
  strictEqual(endpointParamType.variantTypes.length, 2);

  const overridableEndpoint = endpointParamType.variantTypes.find(
    (x) => x.kind === "endpoint" && x.serverUrl === "{endpoint}",
  ) as SdkEndpointType;
  ok(overridableEndpoint);
  strictEqual(overridableEndpoint.templateArguments.length, 1);
  strictEqual(overridableEndpoint.templateArguments[0].name, "endpoint");
  strictEqual(overridableEndpoint.templateArguments[0].clientDefaultValue, undefined);

  const templatedEndpoint = endpointParamType.variantTypes.find(
    (x) => x.kind === "endpoint" && x.serverUrl === "{endpoint}/server/path/multiple/{apiVersion}",
  ) as SdkEndpointType;
  ok(templatedEndpoint);
  strictEqual(templatedEndpoint.templateArguments.length, 2);
  const endpointTemplateArg = templatedEndpoint.templateArguments[0];
  strictEqual(endpointTemplateArg.name, "endpoint");
  strictEqual(endpointTemplateArg.onClient, true);
  strictEqual(endpointTemplateArg.optional, false);
  strictEqual(endpointTemplateArg.kind, "path");
  strictEqual(endpointTemplateArg.clientDefaultValue, "http://localhost:3000");

  const apiVersionParam = templatedEndpoint.templateArguments[1];
  strictEqual(apiVersionParam.clientDefaultValue, "v1");
  strictEqual(apiVersionParam.name, "apiVersion");
  strictEqual(apiVersionParam.onClient, true);
  strictEqual(apiVersionParam.optional, false);
  strictEqual(apiVersionParam.kind, "path");
});

it("endpoint with path param default value", async () => {
  const { program } = await SimpleTester.compile(`
        @server(
          "{endpoint}",
          "Test server endpoint",
          {
            endpoint: string = "http://localhost:3000",
          }
        )
        @service
        namespace MyService;
        op myOp(): void;
      `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);
  const client = sdkPackage.clients[0];
  strictEqual(client.clientInitialization.parameters.length, 1);

  const endpointParam = client.clientInitialization.parameters.filter(
    (p): p is SdkEndpointParameter => p.kind === "endpoint",
  )[0];
  strictEqual(endpointParam.type.kind, "endpoint");
  strictEqual(endpointParam.type.serverUrl, "{endpoint}");

  strictEqual(endpointParam.type.templateArguments.length, 1);
  const endpointTemplateArg = endpointParam.type.templateArguments[0];
  strictEqual(endpointTemplateArg.name, "endpoint");
  strictEqual(endpointTemplateArg.onClient, true);
  strictEqual(endpointTemplateArg.optional, false);
  strictEqual(endpointTemplateArg.kind, "path");
  strictEqual(endpointTemplateArg.clientDefaultValue, "http://localhost:3000");
});

function getServiceNoDefaultApiVersion(op: string) {
  return `
    @server(
      "{endpoint}",
      "Testserver endpoint",
      {
        endpoint: url,
      }
    )
    @service
    namespace Server.Versions.NotVersioned;

    ${op}
    `;
}

it("service with no default api version, method with no api version param", async () => {
  const { program } = await AzureCoreTester.compile(
    getServiceNoDefaultApiVersion(`
        @route("/without-api-version")
        @head
        op withoutApiVersion(): OkResponse;
        `),
  );
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);

  const client = sdkPackage.clients[0];
  strictEqual(client.clientInitialization.parameters.length, 1);
  strictEqual(client.clientInitialization.parameters[0].name, "endpoint");

  strictEqual(client.methods.length, 1);

  const withoutApiVersion = client.methods[0];
  strictEqual(withoutApiVersion.name, "withoutApiVersion");
  strictEqual(withoutApiVersion.kind, "basic");
  strictEqual(withoutApiVersion.parameters.length, 0);
  strictEqual(withoutApiVersion.operation.parameters.length, 0);
});

it("service with no default api version, method with api version param", async () => {
  const { program } = await AzureCoreTester.compile(
    getServiceNoDefaultApiVersion(`
      @route("/with-query-api-version")
      @head
      op withQueryApiVersion(@query("api-version") apiVersion: string): OkResponse;
        `),
  );
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);
  const client = sdkPackage.clients[0];

  strictEqual(client.clientInitialization.parameters.length, 1);
  strictEqual(client.clientInitialization.parameters[0].name, "endpoint");

  strictEqual(sdkPackage.clients[0].methods.length, 1);
  const withApiVersion = sdkPackage.clients[0].methods[0];
  strictEqual(withApiVersion.kind, "basic");
  strictEqual(withApiVersion.parameters.length, 1);
  const apiVersionMethodParam = withApiVersion.parameters[0];
  strictEqual(apiVersionMethodParam.name, "apiVersion");
  strictEqual(apiVersionMethodParam.kind, "method");
  strictEqual(apiVersionMethodParam.isApiVersionParam, false);
  strictEqual(apiVersionMethodParam.optional, false);
  strictEqual(apiVersionMethodParam.onClient, false);
  strictEqual(apiVersionMethodParam.type.kind, "string");
  strictEqual(apiVersionMethodParam.clientDefaultValue, undefined);

  strictEqual(withApiVersion.operation.parameters.length, 1);
  const apiVersionParam = withApiVersion.operation.parameters[0];
  strictEqual(apiVersionParam.kind, "query");
  strictEqual(apiVersionParam.isApiVersionParam, false);
  strictEqual(apiVersionParam.optional, false);
  strictEqual(apiVersionParam.onClient, false);
  strictEqual(apiVersionParam.type.kind, "string");
  strictEqual(apiVersionParam.clientDefaultValue, undefined);
  strictEqual(apiVersionParam.correspondingMethodParams.length, 1);
  strictEqual(apiVersionParam.correspondingMethodParams[0], apiVersionMethodParam);
});

it("service with default api version, method without api version param", async () => {
  const { program } = await AzureCoreTesterWithService.compile(
    `
      @route("/without-api-version")
      @head
      op withoutApiVersion(): OkResponse;
      `,
  );
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);

  const client = sdkPackage.clients[0];
  strictEqual(client.clientInitialization.parameters.length, 1);
  strictEqual(client.clientInitialization.parameters[0].name, "endpoint");

  const withoutApiVersion = client.methods[0];
  strictEqual(withoutApiVersion.kind, "basic");
  strictEqual(withoutApiVersion.parameters.length, 0);
  strictEqual(withoutApiVersion.operation.parameters.length, 0);
  strictEqual(withoutApiVersion.crossLanguageDefinitionId, "My.Service.withoutApiVersion");
});

it("service with default api version, method with api version param", async () => {
  const { program } = await AzureCoreTesterWithService.compile(
    `
      @route("/with-query-api-version")
      @head
      op withQueryApiVersion(@query("api-version") apiVersion: string): OkResponse;
    `,
  );
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);

  const client = sdkPackage.clients[0];
  strictEqual(client.clientInitialization.parameters.length, 2);
  strictEqual(client.clientInitialization.parameters[0].name, "endpoint");

  const clientApiVersionParam = client.clientInitialization.parameters[1];
  strictEqual(clientApiVersionParam.name, "apiVersion");
  strictEqual(clientApiVersionParam.onClient, true);
  strictEqual(clientApiVersionParam.optional, true);
  strictEqual(clientApiVersionParam.kind, "method");
  strictEqual(clientApiVersionParam.clientDefaultValue, "v1");
  strictEqual(clientApiVersionParam.isApiVersionParam, true);
  strictEqual(clientApiVersionParam.type.kind, "string");
  strictEqual(client.methods.length, 1);

  const withApiVersion = client.methods[0];
  strictEqual(withApiVersion.name, "withQueryApiVersion");
  strictEqual(withApiVersion.kind, "basic");
  strictEqual(withApiVersion.crossLanguageDefinitionId, "My.Service.withQueryApiVersion");
  strictEqual(withApiVersion.parameters.length, 0);
  strictEqual(withApiVersion.operation.parameters.length, 1);

  const apiVersionParam = withApiVersion.operation.parameters[0];
  strictEqual(apiVersionParam.kind, "query");
  strictEqual(apiVersionParam.isApiVersionParam, true);
  strictEqual(apiVersionParam.optional, false);
  strictEqual(apiVersionParam.onClient, true);
  strictEqual(apiVersionParam.type.kind, "string");
  strictEqual(apiVersionParam.clientDefaultValue, "v1");
  strictEqual(apiVersionParam.correspondingMethodParams.length, 1);
  strictEqual(
    apiVersionParam.correspondingMethodParams[0],
    client.clientInitialization.parameters.find((x) => x.isApiVersionParam),
  );
});

it("service with default api version, method with path api version param", async () => {
  const { program } = await AzureCoreTesterWithService.compile(
    `
      @route("/with-path-api-version")
      @head
      op withPathApiVersion(@path apiVersion: string): OkResponse;
    `,
  );
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);

  const client = sdkPackage.clients[0];
  strictEqual(client.clientInitialization.parameters.length, 2);
  strictEqual(client.clientInitialization.parameters[0].name, "endpoint");

  const clientApiVersionParam = client.clientInitialization.parameters[1];
  strictEqual(clientApiVersionParam.name, "apiVersion");
  strictEqual(clientApiVersionParam.onClient, true);
  strictEqual(clientApiVersionParam.optional, true);
  strictEqual(clientApiVersionParam.kind, "method");
  strictEqual(clientApiVersionParam.clientDefaultValue, "v1");
  strictEqual(clientApiVersionParam.isApiVersionParam, true);
  strictEqual(clientApiVersionParam.type.kind, "string");
  strictEqual(client.methods.length, 1);

  const withApiVersion = client.methods[0];
  strictEqual(withApiVersion.name, "withPathApiVersion");
  strictEqual(withApiVersion.kind, "basic");
  strictEqual(withApiVersion.crossLanguageDefinitionId, "My.Service.withPathApiVersion");
  strictEqual(withApiVersion.parameters.length, 0);
  strictEqual(withApiVersion.operation.parameters.length, 1);

  const apiVersionParam = withApiVersion.operation.parameters[0];
  strictEqual(apiVersionParam.kind, "path");
  strictEqual(apiVersionParam.serializedName, "apiVersion");
  strictEqual(apiVersionParam.name, "apiVersion");
  strictEqual(apiVersionParam.isApiVersionParam, true);
  strictEqual(apiVersionParam.optional, false);
  strictEqual(apiVersionParam.onClient, true);
  strictEqual(apiVersionParam.type.kind, "string");
  strictEqual(apiVersionParam.clientDefaultValue, "v1");
  strictEqual(apiVersionParam.correspondingMethodParams.length, 1);
  strictEqual(
    apiVersionParam.correspondingMethodParams[0],
    client.clientInitialization.parameters.find((x) => x.isApiVersionParam),
  );
});

it("endpoint template argument with default value of enum member", async () => {
  const { program } = await SimpleTester.compile(`
    @server(
      "{endpoint}/client/structure/{client}",
      "",
      {
        
        endpoint: url,
    
        
        client: ClientType = ClientType.Default,
      }
    )
    @service
    namespace My.Service;
    op myOp(): void;

    enum ClientType {
      @encodedName("application/json", "wire-default")
      Default: "default",
      MultiClient: "multi-client",
      RenamedOperation: "renamed-operation",
      TwoOperationGroup: "two-operation-group",
      ClientOperationGroup: "client-operation-group",
    }
  `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  strictEqual(sdkPackage.clients.length, 1);
  const client = sdkPackage.clients[0];

  strictEqual(client.clientInitialization.parameters.length, 1);
  const parameter = client.clientInitialization.parameters[0];
  strictEqual(parameter.name, "endpoint");
  strictEqual(parameter.type.kind, "union");

  const templateArg = parameter.type.variantTypes[0];
  strictEqual(templateArg.kind, "endpoint");
  strictEqual(templateArg.templateArguments.length, 2);
  const clientTemplateArg = templateArg.templateArguments[1];
  strictEqual(clientTemplateArg.kind, "path");
  strictEqual(clientTemplateArg.name, "client");
  strictEqual(clientTemplateArg.optional, false);
  strictEqual(clientTemplateArg.onClient, true);
  strictEqual(clientTemplateArg.clientDefaultValue, "default");
});

it("client level signatures by default", async () => {
  const { program } = await ArmTesterWithService.compile(`
    model MyProperties {
      @visibility(Lifecycle.Read)
      
      displayName: string;
    }

    @subscriptionResource
    model MyModel is ProxyResource<MyProperties> {
      @key("extendedZoneName")
      @segment("extendedZones")
      @path
      name: string;
    }

    namespace MyClient {
      interface Operations extends Azure.ResourceManager.Operations {}

      @armResourceOperations
      interface MyInterface {
        get is ArmResourceRead<MyModel>;
      }
    }
  `);
  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const client = sdkPackage.clients[0].children?.[0];
  ok(client);
  for (const p of client.clientInitialization.parameters) {
    ok(p.onClient);
  }
  deepStrictEqual(client.clientInitialization.parameters.map((x) => x.name).sort(), [
    "apiVersion",
    "credential",
    "endpoint",
    "subscriptionId",
  ]);
});

it("optional client param with some methods using, some not", async () => {
  const { program } = await SimpleBaseTester.compile(
    createClientCustomizationInput(
      `
    @service
    namespace ClientOptionalParams;

    model ExpandParameter {
      @query("$expand")
      expand?: string;
    }

    namespace WithExpand {
      @route("/with-expand")
      op test(@query("$expand") expand?: string): void;
    }

    namespace WithoutExpand {
      @route("/without-expand")
      op test(): void;
    }
  `,
      `
  @@clientInitialization(ClientOptionalParams,
  {
    parameters: ClientOptionalParams.ExpandParameter
  });
  `,
    ),
  );

  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const clientOptionalParamsClient = sdkPackage.clients[0];
  strictEqual(clientOptionalParamsClient.children?.length, 2);
  strictEqual(clientOptionalParamsClient.clientInitialization.parameters.length, 2);
  ok(clientOptionalParamsClient.clientInitialization.parameters.find((p) => p.name === "endpoint"));
  const expandParam = clientOptionalParamsClient.clientInitialization.parameters.find(
    (p) => p.name === "expand",
  );
  ok(expandParam);
  strictEqual(expandParam.optional, true);
  strictEqual(expandParam.onClient, true);

  const withExpandClient = clientOptionalParamsClient.children?.find(
    (c) => c.name === "WithExpand",
  );
  ok(withExpandClient);
  strictEqual(withExpandClient.methods.length, 1);
  strictEqual(withExpandClient.clientInitialization.parameters.length, 2);
  ok(withExpandClient.clientInitialization.parameters.find((p) => p.name === "endpoint"));
  const expandClientParam = withExpandClient.clientInitialization.parameters.find(
    (p) => p.name === "expand",
  );
  ok(expandClientParam);
  strictEqual(expandClientParam.optional, true);
  strictEqual(expandClientParam.onClient, true);

  const withExpandMethod = withExpandClient.methods[0];
  strictEqual(withExpandMethod.parameters.length, 0);
  strictEqual(withExpandMethod.operation.parameters.length, 1);
  strictEqual(withExpandMethod.operation.parameters[0].correspondingMethodParams[0], expandParam);

  const withoutExpandClient = clientOptionalParamsClient.children?.find(
    (c) => c.name === "WithoutExpand",
  );
  ok(withoutExpandClient);
  strictEqual(withoutExpandClient.methods.length, 1);
  strictEqual(withoutExpandClient.clientInitialization.parameters.length, 2);
  ok(withoutExpandClient.clientInitialization.parameters.find((p) => p.name === "endpoint"));
  const withoutExpandClientParam = withoutExpandClient.clientInitialization.parameters.find(
    (p) => p.name === "expand",
  );
  ok(withoutExpandClientParam);
  strictEqual(withoutExpandClientParam.optional, true);
  strictEqual(withoutExpandClientParam.onClient, true);

  const withoutExpandMethod = withoutExpandClient.methods[0];
  strictEqual(withoutExpandMethod.parameters.length, 0);
  strictEqual(withoutExpandMethod.operation.parameters.length, 0);
});

it("child client with own initialization params should not inherit parent params", async () => {
  const { program } = await SimpleBaseTester.compile(
    createClientCustomizationInput(
      `
    @service
    namespace ClientOptionalParams;
      model ExpandParameter {
        @query("$expand")
        expand?: string;
      }

    namespace WithCustomInit {
      @route("/with-custom")
      op testCustom(@query("filter") filter?: string): void;
    }

    namespace WithDefaultInit {
      @route("/with-default")
      op testDefault(@query("filter") filter?: string): void;
    }
  `,
      `
    @@clientInitialization(ClientOptionalParams, {
      parameters: ClientOptionalParams.ExpandParameter
    });

    model CustomInitParams {
      @query("customParam")
      customParam: string;
    }

    @@clientInitialization(ClientOptionalParams.WithCustomInit, {
      parameters: CustomInitParams,
      initializedBy: InitializedBy.individually
    });

    @@clientInitialization(ClientOptionalParams.WithDefaultInit, {
      initializedBy: InitializedBy.parent
    });
  `,
    ),
  );

  const context = await createSdkContextForTester(program);
  const sdkPackage = context.sdkPackage;
  const parentClient = sdkPackage.clients[0];

  // Parent client should have endpoint and expand parameter
  strictEqual(parentClient.children?.length, 2);
  strictEqual(parentClient.clientInitialization.parameters.length, 2);
  ok(parentClient.clientInitialization.parameters.find((p) => p.name === "endpoint"));
  const parentExpandParam = parentClient.clientInitialization.parameters.find(
    (p) => p.name === "expand",
  );
  ok(parentExpandParam);
  strictEqual(parentExpandParam.optional, true);

  // Child with custom init params should NOT inherit parent's expand param
  const withCustomInitClient = parentClient.children?.find((c) => c.name === "WithCustomInit");
  ok(withCustomInitClient);
  strictEqual(withCustomInitClient.methods.length, 1);
  // Should only have endpoint and customParam, NOT expand
  strictEqual(withCustomInitClient.clientInitialization.parameters.length, 2);
  ok(withCustomInitClient.clientInitialization.parameters.find((p) => p.name === "endpoint"));
  ok(withCustomInitClient.clientInitialization.parameters.find((p) => p.name === "customParam"));
  // Should NOT have expand parameter from parent
  strictEqual(
    withCustomInitClient.clientInitialization.parameters.find((p) => p.name === "expand"),
    undefined,
  );

  // Child with InitializedBy.parent should inherit parent's params
  const withDefaultInitClient = parentClient.children?.find((c) => c.name === "WithDefaultInit");
  ok(withDefaultInitClient);
  strictEqual(withDefaultInitClient.methods.length, 1);
  // Should have endpoint and expand from parent
  strictEqual(withDefaultInitClient.clientInitialization.parameters.length, 2);
  ok(withDefaultInitClient.clientInitialization.parameters.find((p) => p.name === "endpoint"));
  const childExpandParam = withDefaultInitClient.clientInitialization.parameters.find(
    (p) => p.name === "expand",
  );
  ok(childExpandParam);
  strictEqual(childExpandParam.optional, true);
});
