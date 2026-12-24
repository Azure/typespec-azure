import { getClient } from "@azure-rest/core-client";
import { AzureKeyCredential, isKeyCredential } from "@azure/core-auth";
import { createHttpHeaders, type PipelineRequest } from "@azure/core-rest-pipeline";
import { format } from "prettier";
import { ts } from "ts-morph";
import { afterEach, assert, describe, expect, it } from "vitest";
import { clearContexts, useContext } from "../../src/context-manager.js";
import { useBinder } from "../../src/framework/hooks/binder.js";
import { prettierTypeScriptOptions } from "../../src/lib.js";
import { buildClassicalClient } from "../../src/modular/build-classical-client.js";
import { buildClientContext } from "../../src/modular/build-client-context.js";
import { transformModularEmitterOptions } from "../../src/modular/build-modular-options.js";
import { buildRootIndex, buildSubClientIndexFile } from "../../src/modular/build-root-index.js";
import { buildSubpathIndexFile } from "../../src/modular/build-subpath-index.js";
import { transformClientOptions } from "../../src/transform/transform-client-options.js";
import { getClientHierarchyMap } from "../../src/utils/client-utils.js";
import {
  clearCompileCache,
  compileTypeSpecFor,
  createDpgContextTestHelper,
} from "../util/test-util.js";

function evaluateContextModule(contextText: string): Record<string, any> {
  const { outputText } = ts.transpileModule(contextText, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exportsObj: Record<string, any> = {};
  const moduleObj = { exports: exportsObj };
  const runtimeRequire = (specifier: string) => {
    if (specifier === "@azure-rest/core-client") {
      return { getClient };
    }
    if (specifier === "@azure/core-auth") {
      return { isKeyCredential };
    }
    if (specifier === "@azure/core-rest-pipeline") {
      return {
        bearerTokenAuthenticationPolicyName: "bearerTokenAuthenticationPolicy",
      };
    }
    if (specifier === "../logger.js") {
      return { logger: { info: () => undefined, warning: () => undefined } };
    }
    if (specifier.endsWith("/package.json")) {
      return { version: "1.0.0" };
    }
    throw new Error(`Unexpected runtime import in test: ${specifier}`);
  };
  const fn = new Function("exports", "module", "require", outputText);
  fn(exportsObj, moduleObj, runtimeRequire);
  return moduleObj.exports;
}

async function emitClientSurface(code: string) {
  const { program } = await compileTypeSpecFor(code);
  expect(program.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  const context = await createDpgContextTestHelper(program);
  expect(context.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  context.generationPathDetail = {
    rootDir: "/package",
    metadataDir: "/package",
    sourcesDir: "/package/src",
  };
  context.emitterOptions = transformClientOptions({}, context);
  const modularOptions = transformModularEmitterOptions(context, "/package/src", {
    casing: "camel",
  });
  const binder = useBinder();
  const project = useContext("outputProject");
  const rootIndexFile = project.createSourceFile("/package/src/index.ts", "", { overwrite: true });
  const clientMaps = Array.from(getClientHierarchyMap(context));
  const contextFile = buildClientContext(context, clientMaps[0]!, modularOptions);
  const classicalFile = buildClassicalClient(context, clientMaps[0]!, modularOptions);
  buildSubpathIndexFile(modularOptions, "api", clientMaps[0]!, { recursive: true });
  buildRootIndex(context, modularOptions, rootIndexFile, clientMaps[0]!);
  binder.resolveAllReferences("/package/src");
  return {
    contextText: await format(contextFile.getFullText(), prettierTypeScriptOptions),
    classicalText: await format(classicalFile.getFullText(), prettierTypeScriptOptions),
    rootIndexText: await format(rootIndexFile.getFullText(), prettierTypeScriptOptions),
  };
}

describe("serviceConfigurations modular generation", () => {
  afterEach(() => {
    clearCompileCache();
    clearContexts();
  });

  it("emits KnownAudience enum, audience option, default public endpoint/scope, and root re-exports", async () => {
    const { contextText, classicalText, rootIndexText } = await emitClientSurface(`
      import "@typespec/http";
      import "@azure-tools/typespec-azure-core";
      using TypeSpec.Http;
      using Azure.Core;

      @service(#{ title: "Configurations" })
      @azureServiceConfigurations(#{
        government: #{
          endpoint: "https://api.loganalytics.us/v1",
          authentication: typeref(
            OAuth2Auth<[
              {
                type: OAuth2FlowType.clientCredentials;
                tokenUrl: "https://login.microsoftonline.us/common/oauth2/v2.0/token";
                scopes: ["https://api.loganalytics.us/.default"];
              }
            ]>
          ),
        },
        public: #{
          endpoint: "https://api.loganalytics.io/v1",
          authentication: typeref(
            OAuth2Auth<[
              {
                type: OAuth2FlowType.clientCredentials;
                tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token";
                scopes: ["https://api.loganalytics.io/.default"];
              }
            ]>
          ),
        },
      })
      namespace Configurations;

      @route("/query")
      @get
      op query(): void;
    `);

    assert.notInclude(contextText, "ServiceConfiguration");
    assert.notInclude(contextText, "serviceConfiguration?:");
    assert.include(contextText, "export enum KnownConfigurationsAudience");
    assert.include(contextText, 'AzureGovernment = "https://api.loganalytics.us"');
    assert.include(contextText, 'AzurePublicCloud = "https://api.loganalytics.io"');
    assert.include(contextText, "audience?: string;");
    assert.include(
      contextText,
      "export function createConfigurations(\n  credential: TokenCredential,\n  options: ConfigurationsClientOptionalParams = {},\n): ConfigurationsContext",
    );
    assert.notInclude(contextText, "endpointParam");
    assert.include(
      contextText,
      'const endpointUrl = options.endpoint ?? "https://api.loganalytics.io/v1";',
    );
    assert.notInclude(contextText, "resolveAudienceScope");
    assert.include(contextText, 'options.audience.endsWith("/.default")');
    assert.include(contextText, "`${options.audience}/.default`");
    assert.include(contextText, ': ["https://api.loganalytics.io/.default"])');

    // Runtime verification: default public endpoint/scope, audience formatting (plain, trailing slash preserved for //.default, /.default not doubled),
    // endpoint + audience override, and explicit credentials.scopes precedence.
    const mod = evaluateContextModule(contextText);
    const captureCall = async (options: Record<string, any> = {}) => {
      const requestedScopes: (string | string[])[] = [];
      const requestedUrls: string[] = [];
      const client = mod.createConfigurations(
        {
          getToken: async (scopes: string | string[]) => {
            requestedScopes.push(scopes);
            return { token: "tok", expiresOnTimestamp: Date.now() + 60_000 };
          },
        },
        {
          ...options,
          httpClient: {
            sendRequest: async (request: PipelineRequest) => {
              requestedUrls.push(request.url);
              return {
                request,
                status: 204,
                headers: createHttpHeaders(),
              };
            },
          },
        },
      );
      await client.pathUnchecked("/query").get();
      return { requestedScopes, requestedUrls };
    };

    expect(await captureCall()).toEqual({
      requestedScopes: [["https://api.loganalytics.io/.default"]],
      requestedUrls: ["https://api.loganalytics.io/v1/query"],
    });
    expect(
      await captureCall({
        endpoint: "https://api.loganalytics.us/v1",
        audience: "https://api.loganalytics.us",
      }),
    ).toEqual({
      requestedScopes: [["https://api.loganalytics.us/.default"]],
      requestedUrls: ["https://api.loganalytics.us/v1/query"],
    });
    expect(
      (await captureCall({ audience: "https://batch.core.windows.net/" })).requestedScopes,
    ).toEqual([["https://batch.core.windows.net//.default"]]);
    expect(
      (await captureCall({ audience: "https://api.loganalytics.us/.default" })).requestedScopes,
    ).toEqual([["https://api.loganalytics.us/.default"]]);
    expect(
      (
        await captureCall({
          audience: "https://api.loganalytics.us",
          credentials: { scopes: ["https://override.example.com/.default"] },
        })
      ).requestedScopes,
    ).toEqual([["https://override.example.com/.default"]]);

    assert.include(
      classicalText,
      'export { KnownConfigurationsAudience } from "./api/configurationsContext.js";',
    );
    assert.include(
      classicalText,
      'export type { ConfigurationsClientOptionalParams } from "./api/configurationsContext.js";',
    );
    assert.include(
      rootIndexText,
      'export { ConfigurationsClient, KnownConfigurationsAudience } from "./configurationsClient.js";',
    );
  });

  it("keeps positional endpointParam for caller-supplied endpoints with default public scopes and API key header", async () => {
    const { contextText } = await emitClientSurface(`
      import "@typespec/http";
      import "@azure-tools/typespec-azure-core";
      using TypeSpec.Http;
      using Azure.Core;

      @service(#{ title: "Search" })
      @azureServiceConfigurations(#{
        public: #{
          endpoint: "{endpoint}",
          parameters: typeref({ endpoint: url }),
          authentication: typeref(
            ApiKeyAuth<ApiKeyLocation.header, "api-key"> | OAuth2Auth<[
              {
                type: OAuth2FlowType.implicit;
                authorizationUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize";
                scopes: ["https://search.azure.com/.default"];
              }
            ]>
          ),
        },
        government: #{
          endpoint: "{endpoint}",
          parameters: typeref({ endpoint: url }),
          authentication: typeref(
            ApiKeyAuth<ApiKeyLocation.header, "api-key"> | OAuth2Auth<[
              {
                type: OAuth2FlowType.implicit;
                authorizationUrl: "https://login.microsoftonline.us/common/oauth2/v2.0/authorize";
                scopes: ["https://search.azure.us/.default"];
              }
            ]>
          ),
        },
      })
      namespace Search;

      @route("/docs")
      @get
      op listDocs(): void;
    `);

    assert.include(contextText, "export enum KnownSearchAudience");
    assert.include(contextText, 'AzurePublicCloud = "https://search.azure.com"');
    assert.include(contextText, 'AzureGovernment = "https://search.azure.us"');
    assert.include(
      contextText,
      "export function createSearch(\n  endpointParam: string,\n  credential: KeyCredential | TokenCredential,\n  options: SearchClientOptionalParams = {},\n): SearchContext",
    );
    assert.include(contextText, "const endpointUrl = options.endpoint ?? `${endpointParam}`;");
    assert.include(
      contextText,
      'apiKeyHeaderName: options.credentials?.apiKeyHeaderName ?? "api-key"',
    );
    assert.notInclude(contextText, "serviceConfiguration");
  });

  it("suppresses KnownAudience and credentials when add-credentials is false while keeping default public endpoint", async () => {
    const { program } = await compileTypeSpecFor(`
      import "@typespec/http";
      import "@azure-tools/typespec-azure-core";
      using TypeSpec.Http;
      using Azure.Core;

      @service(#{ title: "NoCreds" })
      @azureServiceConfigurations(#{
        government: #{
          endpoint: "https://api.example.us",
          authentication: typeref(
            OAuth2Auth<[
              {
                type: OAuth2FlowType.clientCredentials;
                tokenUrl: "https://login.microsoftonline.us/common/oauth2/v2.0/token";
                scopes: ["https://api.example.us/.default"];
              }
            ]>
          ),
        },
        public: #{
          endpoint: "https://api.example.com",
          authentication: typeref(
            OAuth2Auth<[
              {
                type: OAuth2FlowType.clientCredentials;
                tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token";
                scopes: ["https://api.example.com/.default"];
              }
            ]>
          ),
        },
      })
      namespace NoCreds;

      @route("/ping")
      @get
      op ping(): void;
    `);
    const context = await createDpgContextTestHelper(program, false, { "add-credentials": false });
    context.generationPathDetail = {
      rootDir: "/package",
      metadataDir: "/package",
      sourcesDir: "/package/src",
    };
    context.emitterOptions = transformClientOptions({ "add-credentials": false }, context);
    const modularOptions = transformModularEmitterOptions(context, "/package/src", {
      casing: "camel",
    });
    const binder = useBinder();
    const project = useContext("outputProject");
    const rootIndexFile = project.createSourceFile("/package/src/index.ts", "", {
      overwrite: true,
    });
    const clientMaps = Array.from(getClientHierarchyMap(context));
    const contextFile = buildClientContext(context, clientMaps[0]!, modularOptions);
    buildClassicalClient(context, clientMaps[0]!, modularOptions);
    buildSubpathIndexFile(modularOptions, "api", clientMaps[0]!, { recursive: true });
    buildRootIndex(context, modularOptions, rootIndexFile, clientMaps[0]!);
    binder.resolveAllReferences("/package/src");
    const contextText = await format(contextFile.getFullText(), prettierTypeScriptOptions);
    const rootIndexText = await format(rootIndexFile.getFullText(), prettierTypeScriptOptions);

    assert.include(
      contextText,
      'const endpointUrl = options.endpoint ?? "https://api.example.com";',
    );
    assert.notInclude(contextText, "KnownNoCredsAudience");
    assert.notInclude(contextText, "audience?: string;");
    assert.notInclude(rootIndexText, "KnownNoCredsAudience");
  });

  it("supports KeyCredential with custom HttpAuth without triggering getClient Missing API Key Header Name", async () => {
    const { contextText } = await emitClientSurface(`
      import "@typespec/http";
      import "@azure-tools/typespec-azure-core";
      using TypeSpec.Http;
      using Azure.Core;

      @service(#{ title: "SharedKeyService" })
      @azureServiceConfigurations(#{
        government: #{
          endpoint: "https://api.example.us",
          authentication: typeref(
            OAuth2Auth<[
              {
                type: OAuth2FlowType.clientCredentials;
                tokenUrl: "https://login.microsoftonline.us/common/oauth2/v2.0/token";
                scopes: ["https://api.example.us/.default"];
              }
            ]> | {
              type: AuthType.http;
              scheme: "SharedKey";
            }
          ),
        },
        public: #{
          endpoint: "https://api.example.com",
          authentication: typeref(
            OAuth2Auth<[
              {
                type: OAuth2FlowType.clientCredentials;
                tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token";
                scopes: ["https://api.example.com/.default"];
              }
            ]> | {
              type: AuthType.http;
              scheme: "SharedKey";
            }
          ),
        },
      })
      namespace SharedKeyService;

      @route("/ping")
      @get
      op ping(): void;
    `);

    assert.include(
      contextText,
      "isKeyCredential(credential) && !options.credentials?.apiKeyHeaderName",
    );
    assert.include(contextText, "customKeyCredentialPolicy");

    const mod = evaluateContextModule(contextText);
    const capturedRequests: PipelineRequest[] = [];
    const client = mod.createSharedKeyService(new AzureKeyCredential("my-shared-secret"), {
      httpClient: {
        sendRequest: async (request: PipelineRequest) => {
          capturedRequests.push(request);
          return {
            request,
            status: 204,
            headers: createHttpHeaders(),
          };
        },
      },
    });
    await client.pathUnchecked("/ping").get();
    expect(capturedRequests).toHaveLength(1);
    expect(capturedRequests[0]!.url).toBe("https://api.example.com/ping");
    expect(capturedRequests[0]!.headers.get("authorization")).toBe("SharedKey my-shared-secret");
  });

  it("preserves single-configuration output when @azureServiceConfigurations has only one entry", async () => {
    const { contextText, rootIndexText } = await emitClientSurface(`
      import "@typespec/http";
      import "@azure-tools/typespec-azure-core";
      using TypeSpec.Http;
      using Azure.Core;

      @service(#{ title: "SingleConfig" })
      @azureServiceConfigurations(#{
        public: #{
          endpoint: "https://api.example.com",
          authentication: typeref(
            OAuth2Auth<[
              {
                type: OAuth2FlowType.clientCredentials;
                tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token";
                scopes: ["https://api.example.com/.default"];
              }
            ]>
          ),
        },
      })
      namespace SingleConfig;

      @route("/ping")
      @get
      op ping(): void;
    `);

    assert.notInclude(contextText, "KnownSingleConfigAudience");
    assert.notInclude(contextText, "audience?: string;");
    assert.notInclude(rootIndexText, "KnownSingleConfigAudience");
  });

  it("consumes @clientServiceAudience overrides and honors isExactName for enum and member names", async () => {
    const { contextText, classicalText, rootIndexText } = await emitClientSurface(`
      import "@typespec/http";
      import "@azure-tools/typespec-azure-core";
      import "@azure-tools/typespec-client-generator-core";
      using TypeSpec.Http;
      using Azure.Core;
      using Azure.ClientGenerator.Core;

      @service(#{ title: "Logs" })
      @azureServiceConfigurations(#{
        public: #{
          endpoint: "https://api.loganalytics.io/v1",
          authentication: typeref(
            OAuth2Auth<[
              {
                type: OAuth2FlowType.clientCredentials;
                tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token";
                scopes: ["https://api.loganalytics.io/.default"];
              }
            ]>
          ),
        },
        government: #{
          endpoint: "https://api.loganalytics.us/v1",
          authentication: typeref(
            OAuth2Auth<[
              {
                type: OAuth2FlowType.clientCredentials;
                tokenUrl: "https://login.microsoftonline.us/common/oauth2/v2.0/token";
                scopes: ["https://api.loganalytics.us/.default"];
              }
            ]>
          ),
        },
      })
      @clientServiceAudience(#{
        name: exact("LogsServiceAudience"),
        members: #{
          public: exact("AZURE_PUBLIC"),
          government: "AzureUsGovernment",
        },
      })
      namespace Logs;

      @route("/query")
      @get
      op query(): void;
    `);

    assert.include(contextText, "export enum LogsServiceAudience");
    assert.notInclude(contextText, "KnownLogsServiceAudience");
    assert.include(contextText, 'AZURE_PUBLIC = "https://api.loganalytics.io"');
    assert.include(contextText, 'AzureUsGovernment = "https://api.loganalytics.us"');
    assert.include(contextText, "{@link LogsServiceAudience}");
    assert.include(classicalText, 'export { LogsServiceAudience } from "./api/logsContext.js";');
    assert.include(
      rootIndexText,
      'export { LogsClient, LogsServiceAudience } from "./logsClient.js";',
    );
  });

  it("deduplicates shared serviceConfigurations.audience enum across multiple clients of the same service", async () => {
    const { program } = await compileTypeSpecFor(`
      import "@typespec/http";
      import "@azure-tools/typespec-azure-core";
      import "@azure-tools/typespec-client-generator-core";
      using TypeSpec.Http;
      using Azure.Core;
      using Azure.ClientGenerator.Core;

      @service(#{ title: "Search" })
      @azureServiceConfigurations(#{
        public: #{
          endpoint: "https://search.azure.com",
          authentication: typeref(
            OAuth2Auth<[
              {
                type: OAuth2FlowType.clientCredentials;
                tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token";
                scopes: ["https://search.azure.com/.default"];
              }
            ]>
          ),
        },
        government: #{
          endpoint: "https://search.azure.us",
          authentication: typeref(
            OAuth2Auth<[
              {
                type: OAuth2FlowType.clientCredentials;
                tokenUrl: "https://login.microsoftonline.us/common/oauth2/v2.0/token";
                scopes: ["https://search.azure.us/.default"];
              }
            ]>
          ),
        },
      })
      namespace Search {
        @client({ name: "SearchClient", service: Search })
        interface Docs {
          @route("/docs")
          @get
          listDocs(): void;
        }

        @client({ name: "SearchIndexClient", service: Search })
        interface Indexes {
          @route("/indexes")
          @get
          listIndexes(): void;
        }
      }
    `);
    expect(program.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const context = await createDpgContextTestHelper(program);
    expect(context.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    context.generationPathDetail = {
      rootDir: "/package",
      metadataDir: "/package",
      sourcesDir: "/package/src",
    };
    context.emitterOptions = transformClientOptions({}, context);
    const modularOptions = transformModularEmitterOptions(context, "/package/src", {
      casing: "camel",
    });
    const binder = useBinder();
    const project = useContext("outputProject");
    const rootIndexFile = project.createSourceFile("/package/src/index.ts", "", {
      overwrite: true,
    });
    const clientMaps = Array.from(getClientHierarchyMap(context));
    expect(clientMaps).toHaveLength(2);
    expect(clientMaps[0]![1].clientInitialization.serviceConfigurations?.audience).toBe(
      clientMaps[1]![1].clientInitialization.serviceConfigurations?.audience,
    );

    const contextFiles = [];
    for (const clientMap of clientMaps) {
      contextFiles.push(buildClientContext(context, clientMap, modularOptions));
      buildClassicalClient(context, clientMap, modularOptions);
      buildSubpathIndexFile(modularOptions, "api", clientMap, { recursive: true });
      buildSubClientIndexFile(context, clientMap, modularOptions);
      buildRootIndex(context, modularOptions, rootIndexFile, clientMap);
    }
    binder.resolveAllReferences("/package/src");

    const firstContextText = await format(
      contextFiles[0]!.getFullText(),
      prettierTypeScriptOptions,
    );
    const secondContextText = await format(
      contextFiles[1]!.getFullText(),
      prettierTypeScriptOptions,
    );
    const rootIndexText = await format(rootIndexFile.getFullText(), prettierTypeScriptOptions);

    // Only the first client context declares the enum; the second re-exports it.
    assert.include(firstContextText, "export enum KnownSearchAudience");
    assert.notInclude(secondContextText, "export enum KnownSearchAudience");
    assert.include(secondContextText, "export { KnownSearchAudience } from");
    // Root index exports KnownSearchAudience only once.
    expect(rootIndexText.match(/\bKnownSearchAudience\b/g)).toHaveLength(1);
  });

  it("omits audience enum and option while keeping only public default scopes for multi-scope OAuth2", async () => {
    const { contextText, rootIndexText } = await emitClientSurface(`
      import "@typespec/http";
      import "@azure-tools/typespec-azure-core";
      using TypeSpec.Http;
      using Azure.Core;

      @service(#{ title: "MultiScope" })
      @azureServiceConfigurations(#{
        public: #{
          endpoint: "https://api.example.com",
          authentication: typeref(
            OAuth2Auth<[
              {
                type: OAuth2FlowType.clientCredentials;
                tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token";
                scopes: ["https://api.example.com/read", "https://api.example.com/write"];
              }
            ]>
          ),
        },
        government: #{
          endpoint: "https://api.example.us",
          authentication: typeref(
            OAuth2Auth<[
              {
                type: OAuth2FlowType.clientCredentials;
                tokenUrl: "https://login.microsoftonline.us/common/oauth2/v2.0/token";
                scopes: ["https://api.example.us/read", "https://api.example.us/write"];
              }
            ]>
          ),
        },
      })
      namespace MultiScope;

      @route("/items")
      @get
      op listItems(): void;
    `);

    assert.include(contextText, '"https://api.example.com/read"');
    assert.include(contextText, '"https://api.example.com/write"');
    assert.notInclude(contextText, "https://api.example.us/read");
    assert.notInclude(contextText, "KnownMultiScopeAudience");
    assert.notInclude(contextText, "audience?: string;");
    assert.notInclude(rootIndexText, "KnownMultiScopeAudience");
  });
});
