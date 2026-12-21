import { execFileSync } from "child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import os from "os";
import path from "path";

import { describe, expect, it } from "vitest";

import { emitGoFor } from "./scenario-runner.js";

describe("Generated local names", () => {
  it("don't collide with request handler parameters", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(`
        @service
        namespace Locals;

        model Widget {
          name: string;
        }

        union Color {
          red: "red",
          blue: "blue",
        }

        @route("/path/{urlPath}{/segment}")
        @post op pathLocals(
          @path urlPath: string,
          @path segment?: string,
          @query optionalSegment: string,
          @query reqQP: string,
          @query firstPage: string,
        ): void;

        @route("/items{/items*}")
        @post op pathItems(items: int32[], @query itemsParam: string, @query value: string): void;

        @route("/color/{color}")
        @post op pathDefault(
          @Azure.ClientGenerator.Core.Legacy.clientDefaultValue(Color.blue)
          @path
          color: Color,

          @query colorDefault: string,
        ): void;

        @route("/values{?values*}")
        @post op queryValues(values: Record<int32>, @query keys: string, @query key: string): void;

        @route("/collision{;parts*}")
        @post op collision(parts: Record<int32>, @query rawQueryValues: string): void;

        @route("/multi")
        @post op multi(@query(#{ explode: true }) tags: string[], @query qv: string): void;

        @route("/headers")
        @post op headers(
          @Azure.ClientGenerator.Core.Legacy.clientDefaultValue("fast")
          @header("x-mode")
          xMode?: string,

          @query xModeDefault: string,
          @header stamps: utcDateTime[],
          @query encodedStamps: string,
          @query i: string,
        ): void;

        @route("/text")
        @put op textBody(
          @query body: string,
          @header contentType: "text/plain",
          @body payload: string,
        ): void;

        @route("/times")
        @post op timesBody(
          @query aux: string,
          @query utcTime: string,
          @query i: string,
          @body payload: utcDateTime[],
        ): void;

        @route("/time-map")
        @post op timeMapBody(
          @query aux: string,
          @query k: string,
          @query v: string,
          @body payload: Record<utcDateTime>,
        ): void;

        @route("/xml")
        @post op xmlBody(
          @query wrapper: string,
          @header contentType: "application/xml",
          @body payload: Widget[],
        ): void;

        @route("/multipart")
        @post op multipart(
          @query formData: string,
          @header contentType: "multipart/form-data",
          @multipartBody payload: { name: HttpPart<string> },
        ): void;
      `);

    compileGo(files);
  });

  it("don't collide with fixed signature names", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(
      `
        @service
        namespace Signatures;

        model Item {
          name: string;
        }

        model Status {
          @Azure.Core.lroStatus
          status: "Running" | "Succeeded" | "Failed";
        }

        @route("/fixed")
        @post op fixed(
          @query client: string,
          @query ctx: string,
          @query resp: string,
          @query errResp: string,
          @query options: string,
          @query opts: string,
          @query clientParam: string,
          @query mode?: string,
        ): void;

        @route("/status")
        @get op getStatus(): Status;

        @route("/lro")
        @Azure.Core.pollingOperation(getStatus)
        @put op lro(@query options: string, @query mode?: string): {
          @statusCode _: 202;
          @header("operation-location") location: string;
        };

        model Body {
          @Azure.ClientGenerator.Core.Legacy.clientDefaultValue("fast")
          @header("x-mode")
          mode?: string;

          name?: string;
        }

        @route("/spread")
        @post op spread(@query options: string, ...Body): void;

        @route("/pager")
        @list op pager(@query nextLink: string, @query resp: string): {
          @pageItems items: Item[];
          @nextLink next?: url;
        };
      `,
      { "generate-fakes": true, "inject-spans": true },
    );
    compileGo(files);
  });

  it("don't collide with public method parameters", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(
      `
        using TypeSpec.SSE;

        @service
        namespace Bodies;

        model Thing {
          name: string;
        }

        model Status {
          @Azure.Core.lroStatus
          status: "Running" | "Succeeded" | "Failed";
        }

        model Info {
          message: string;
        }

        @TypeSpec.Events.events
        union Events {
          message: Info,
        }

        @route("/sync")
        @get op sync(
          @query req: string,
          @query err: string,
          @query httpResp: string,
          @query endSpan: string,
          @query operationName: string,
          @query resp: string,
          @query response: string,
        ): Thing;

        @route("/pager")
        @list op pager(
          @query page: string,
          @query req: string,
          @query err: string,
          @query resp: string,
          @query nextLink: string,
        ): {
          @pageItems items: Thing[];
          @nextLink next?: url;
        };

        @route("/token")
        @list op tokenPager(
          @query page: string,
          @query nextOpts: string,
          @continuationToken @query token?: string,
        ): {
          @pageItems items: Thing[];
          @continuationToken @header("x-token") next?: string;
        };

        @route("/status")
        @get op getStatus(): Status;

        @route("/lro")
        @Azure.Core.pollingOperation(getStatus)
        @put op lro(
          @query req: string,
          @query err: string,
          @query resp: string,
          @query poller: string,
          @query httpResp: string,
        ): {
          @statusCode _: 202;
          @header("operation-location") location: string;
        };

        @route("/events")
        @get op receive(
          @query err: string,
          @query req: string,
          @query connectionOptions: string,
          @query connect: string,
          @query reader: string,
          @query lastEventID: string,
          @query httpResp: string,
          @query respErr: string,
        ): SSEStream<Events>;
      `,
      { "generate-fakes": true, "inject-spans": true },
    );
    compileGo(files);
  });

  it("don't collide with response header fields", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(`
        @service
        namespace Headers;

        @route("/headers")
        @get op headers(): {
          @header("x-result") result: int32;
          @header("x-resp") resp: int64;
          @header("x-val") val: boolean;
          @header("x-err") err: float32;
          @header("x-success-codes") successCodes: int32;
          @header("x-type") \`type\`: utcDateTime;
          @header("x-map") \`map\`: bytes;
          @header("x-time") time: int64;
          @header("x-strconv") strconv: int32;

          @header("x-sec")
          @encode(DateTimeKnownEncoding.unixTimestamp, int64)
          sec: utcDateTime;
        };

        @route("/text")
        @get op text(): {
          @header("x-body") body: int32;
          @header contentType: "text/plain";
          @body value: int32;
        };
      `);
    compileGo(files);
  });

  it(
    "don't collide with constructor and client accessor parameters",
    { timeout: 240_000 },
    async () => {
      const files = await emitGoFor(`
        @service
        @server(
          "{endpoint}/{cl}/{host}/{err}/{c}/{ok}/{options}/{credential}",
          "Service host",
          {
            endpoint: url,
            cl: string,
            host: string,
            err: string,
            c: string,
            ok: string,
            options: string,
            credential: string,
          }
        )
        @useAuth(OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/token";
          scopes: ["https://api.example.com/.default"];
        }]>)
        namespace Ctor;

        @route("/root")
        @get op root(): void;

        model ChildParams {
          client: string;
          cl: string;
        }

        @Azure.ClientGenerator.Core.clientInitialization({
          parameters: ChildParams,
          initializedBy:
            | Azure.ClientGenerator.Core.InitializedBy.individually
            | Azure.ClientGenerator.Core.InitializedBy.parent,
        })
        @route("/child")
        interface Child {
          @route("/{client}/{cl}")
          @get op get(@path client: string, @path cl: string): void;
        }
      `);
      compileGo(files);
    },
  );

  it("don't collide with ARM client factory parameters", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(`
        @armProviderNamespace
        namespace Microsoft.Test;

        model Widget is TrackedResource<WidgetProperties> {
          @path
          @key("widgetName")
          @segment("widgets")
          name: string;
        }

        model WidgetProperties {
          description?: string;
        }

        model WidgetParams {
          @query c: string;
          @query err: string;
          @query options: string;
          @query credential: string;
        }

        @armResourceOperations
        @Azure.ClientGenerator.Core.clientInitialization({ parameters: WidgetParams })
        interface Widgets {
          get is ArmResourceRead<Widget, Parameters = WidgetParams>;
        }
      `);
    compileGo(files);
  });

  it("don't collide with fake server dispatch locals", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(
      `
        @service
        namespace Fakes;

        model Fields {
          name: string;
          parts: string;
        }

        @route("/groups/{regex}{?req,body}")
        @post op groups(
          @path regex: string,
          req: Fields,
          body: Fields,
          @query qp: string,
          @query matches: string,
          @query respr: string,
          @query errRespr: string,
        ): void;

        @route("/content")
        @post op content(
          @header contentType: "multipart/form-data",
          @multipartBody body: { content: HttpPart<string> },
        ): void;

        @route("/part")
        @post op part(
          @header contentType: "multipart/form-data",
          @multipartBody body: { part: HttpPart<int32> },
        ): void;

        @route("/reader")
        @post op reader(
          @header contentType: "multipart/form-data",
          @multipartBody body: { reader: HttpPart<string> },
        ): void;

        @route("/text")
        @put op text(@query bodyRaw: string, @body body?: int32): void;
      `,
      { "generate-fakes": true },
    );
    compileGo(files);
  });

  it("don't collide with the generated package in examples", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(
      `
        @service
        @useAuth(OAuth2Auth<[{ type: OAuth2FlowType.clientCredentials, tokenUrl: "https://login.example.com", scopes: ["https://example.com/.default"] }]>)
        namespace Examples;

        model Widget {
          name: string;
        }

        @route("/widgets")
        @put op put(@body body: Widget): Widget;
      `,
      { module: "client", "generate-samples": true },
      {
        "examples/put.json": JSON.stringify({
          operationId: "put",
          title: "put",
          parameters: { body: { name: "w" } },
          responses: { "200": { body: { name: "w" } } },
        }),
      },
    );
    compileGo(files);
  });

  it("don't collide with runtime value header locals", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(`
        @service
        namespace RuntimeValues;

        @post op action(
          @header("Repeatability-Request-ID") rid?: string,
          @header("Repeatability-First-Sent") sent?: utcDateTime,
          @query req: string,
          @query uuidV: string,
          @query uuidErr: string,
        ): void;
      `);
    const client = [...files].find(([name]) => name.endsWith("_client.go"))![1];
    expect(client).toContain("if uuidV1, uuidErr1 := runtime.NewUUID(); uuidErr1 != nil {");
    expect(client).toContain('req1.Raw().Header["Repeatability-Request-ID"] = []string{uuidV1}');
    compileGo(files);
  });

  it("don't collide with JSON model serde locals", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(`
        @service
        namespace Serde;

        model Item {
          times: utcDateTime[];
          stamps: utcDateTime[];
          blobs: bytes[];
        }

        model Value {
          @encode(string) count: int32;
        }

        @route("/item") @post op item(@body body: Item): Item;
        @route("/value") @post op value(@body body: Value): Value;
      `);
    compileGo(files);
  });

  it("don't collide with XML model serde locals", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(`
        @service
        namespace Serde;

        @Xml.name("inner") model Inner { name: string; }
        @Xml.name("auxx") model Aux { name: string; }
        @Xml.name("aliasx") model Alias { name: string; }
        @Xml.name("startx") model Start { name: string; }
        @Xml.name("props") model AdditionalProperties { name: string; }

        model Outer {
          @Xml.name("first") first: Inner;
          @Xml.name("second") second: Inner;
          @Xml.name("a") a: Aux;
          @Xml.name("b") b: Alias;
          @Xml.name("c") c: Start;
          @Xml.name("d") d: AdditionalProperties;
          meta: Record<string>;
          ts: utcDateTime;
        }

        @route("/x")
        @post op x(@header contentType: "application/xml", @body body: Outer): {
          @header contentType: "application/xml";
          @body body: Outer;
        };
      `);
    compileGo(files);
  });

  it(
    "don't rename a parameter group shared with another method",
    { timeout: 240_000 },
    async () => {
      const files = await emitGoFor(`
        @service
        namespace Groups;

        model Headers {
          @header a: string;
        }

        @route("/one") @post op one(@query headersParam: string, headers: Headers): void;
        @route("/two") @post op two(@query headers: string, h: Headers): void;
      `);
      const client = [...files].find(([name]) => name.endsWith("_client.go"))![1];
      expect(client).toContain("One(ctx context.Context, headersParam string, headers Headers,");
      expect(client).toContain("Two(ctx context.Context, headers string, h Headers,");
      compileGo(files);
    },
  );

  it("don't collide with multipart part names", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(
      `
        @service
        namespace Parts;

        @route("/parts")
        @post op parts(
          @header contentType: "multipart/form-data",
          @multipartBody body: { ctx: HttpPart<string> },
        ): void;
      `,
      { "generate-fakes": true },
    );
    const client = [...files].find(([name]) => name.endsWith("_client.go"))![1];
    expect(client).toContain('formData["ctx"] = ctxParam');
    compileGo(files);
  });

  it("escapes multipart part names", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(
      `
        @service
        namespace Parts;

        @route("/parts")
        @post op parts(
          @header contentType: "multipart/form-data",
          @multipartBody body: { part: HttpPart<string, #{ name: "x\\"y" }> },
        ): void;
      `,
      { "generate-fakes": true },
    );
    const client = [...files].find(([name]) => name.endsWith("_client.go"))![1];
    expect(client).toContain('formData["x\\"y"] = part');
    const server = [...files].find(
      ([name]) => name.startsWith("fake/") && name.endsWith("_server.go"),
    )![1];
    expect(server).toContain('case "x\\"y":');
    compileGo(files);
  });

  it("don't shadow azcore packages with parameters", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(`
        @service
        namespace Packages;

        @route("/packages")
        @post op packages(
          @query datetime: utcDateTime,
          @query to: string,
          @header policy: string,
        ): void;
      `);
    compileGo(files);
  });

  it(
    "passes the credential to the ARM client factory in examples",
    { timeout: 240_000 },
    async () => {
      const files = await emitGoFor(
        `
        @armProviderNamespace
        namespace Microsoft.Test;

        model Widget is TrackedResource<WidgetProperties> {
          @path
          @key("widgetName")
          @segment("widgets")
          name: string;
        }

        model WidgetProperties {
          description?: string;
        }

        model WidgetParams {
          @query credential: string;
        }

        @armResourceOperations
        @Azure.ClientGenerator.Core.clientInitialization({ parameters: WidgetParams })
        interface Widgets {
          get is ArmResourceRead<Widget, Parameters = WidgetParams>;
        }
      `,
        { "generate-samples": true },
        {
          "examples/get.json": JSON.stringify({
            operationId: "Widgets_Get",
            title: "get",
            parameters: {
              subscriptionId: "sub",
              resourceGroupName: "rg",
              widgetName: "w",
              credential: "actual",
              "api-version": "2023-01-01",
            },
            responses: { "200": { body: { location: "eastus" } } },
          }),
        },
      );
      compileGo(files);
    },
  );

  it("don't shadow predeclared identifiers with parameters", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(
      `
        @service
        namespace Predeclared;

        @route("/parts")
        @post op parts(
          @header contentType: "multipart/form-data",
          @query any: string,
          @multipartBody body: { content: HttpPart<string> },
        ): void;
      `,
      { "generate-fakes": true },
    );
    compileGo(files);
  });

  it("don't shadow generated package functions with parameters", { timeout: 240_000 }, async () => {
    const files = await emitGoFor(
      `
        using TypeSpec.SSE;

        @service
        namespace Generated;

        model Info {
          message: string;
        }

        @TypeSpec.Events.events
        union Events {
          message: Info,
        }

        @route("/events")
        @get op receive(
          @query decodeEvents: string,
          @query encodeEvents: string,
          @query encodeQuery: string,
        ): SSEStream<Events>;
      `,
      { "generate-fakes": true },
    );
    compileGo(files);
  });
});

const azidentityPath = "github.com/Azure/azure-sdk-for-go/sdk/azidentity";

/** a minimal stand-in for azidentity so examples compile without fetching the real module */
const azidentityStub = `package azidentity

import (
	"context"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore"
	"github.com/Azure/azure-sdk-for-go/sdk/azcore/policy"
)

type DefaultAzureCredentialOptions struct{}

type DefaultAzureCredential struct{}

func NewDefaultAzureCredential(*DefaultAzureCredentialOptions) (*DefaultAzureCredential, error) {
	return &DefaultAzureCredential{}, nil
}

func (*DefaultAzureCredential) GetToken(context.Context, policy.TokenRequestOptions) (azcore.AccessToken, error) {
	return azcore.AccessToken{}, nil
}
`;

/** writes the generated files to a temporary module and runs go vet on it */
function compileGo(files: Map<string, string>): void {
  const templateModDir = path.resolve(import.meta.dirname, "../local/containingmod");
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "tsp-go-locals-"));
  try {
    const modulePath = /^module\s+(\S+)/m.exec(files.get("go.mod") ?? "")?.[1] ?? "testmodule";
    let goMod = readFileSync(path.join(templateModDir, "go.mod"), "utf8").replace(
      /^module\s+\S+/m,
      `module ${modulePath}`,
    );
    if ([...files.values()].some((content) => content.includes(`"${azidentityPath}"`))) {
      // the version must outrank any azidentity required by the fixture's dependencies (e.g. sdk/internal)
      goMod += `\nrequire ${azidentityPath} v1.999.0\n\nreplace ${azidentityPath} => ./azidentity\n`;
      mkdirSync(path.join(tmpDir, "azidentity"));
      writeFileSync(
        path.join(tmpDir, "azidentity", "go.mod"),
        `module ${azidentityPath}\n\ngo 1.26.0\n\nrequire github.com/Azure/azure-sdk-for-go/sdk/azcore v1.24.0\n`,
        "utf8",
      );
      writeFileSync(path.join(tmpDir, "azidentity", "azidentity.go"), azidentityStub, "utf8");
    }
    writeFileSync(path.join(tmpDir, "go.mod"), goMod, "utf8");
    writeFileSync(
      path.join(tmpDir, "go.sum"),
      readFileSync(path.join(templateModDir, "go.sum"), "utf8"),
      "utf8",
    );
    for (const [relPath, content] of files) {
      if (relPath === "go.mod") {
        continue;
      }
      const fullPath = path.join(tmpDir, relPath);
      mkdirSync(path.dirname(fullPath), { recursive: true });
      writeFileSync(fullPath, content, "utf8");
    }
    execFileSync("go", ["vet", "-mod=readonly", "./..."], {
      cwd: tmpDir,
      encoding: "utf8",
      stdio: "pipe",
    });
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}
