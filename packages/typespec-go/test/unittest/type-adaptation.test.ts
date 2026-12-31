// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

import { execFileSync } from "child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { emitGoFor } from "./scenario-runner.js";

describe("Recursive type adaptation", () => {
  it.each([
    { type: "Pet[]", helper: "Array" },
    { type: "Record<Pet>", helper: "Map" },
    { type: "Record<Pet[]>", helper: "ArrayMap" },
    {
      type: "Pet[]",
      helper: "Array",
      models:
        '@discriminator("kind") model Pet { kind: string; } model Cat extends Pet { kind: "cat"; name: string; }',
    },
  ])(
    "decodes a fake $type request using discriminator helpers",
    async ({ type, helper, models }) => {
      const files = await emitGoFor(
        `
      @service namespace Test;
      ${models ?? "model Cat { name: string; } @discriminated union Pet { cat: Cat }"}
      @route("/pets") @post op put(@body body: ${type}): void;
    `,
        { "generate-fakes": true },
      );
      const server = files.get("fake/zz_test_server.go")!;
      expect(server).toContain("raw, err := readRequestBody(req)");
      expect(server).toContain(`body, err := unmarshalPetClassification${helper}(raw)`);
      const helpers = files.get("fake/zz_polymorphic_helpers.go")!;
      expect(helpers).toContain(`func unmarshalPetClassification${helper}(`);
      expect(helpers).toContain("func unmarshalPetClassification(");
    },
  );

  it.each([
    { type: "Pet[]", declaration: "PetArray []PetClassification", helper: "Array" },
    { type: "Record<Pet>", declaration: "Value map[string]PetClassification", helper: "Map" },
  ])(
    "decodes a top-level $type response using discriminator helpers",
    async ({ type, declaration, helper }) => {
      const files = await emitGoFor(`
      @service namespace Test;
      model Cat { name: string; }
      @discriminated union Pet { cat: Cat }
      @route("/pets") @get op list(): ${type};
    `);
      expect(files.get("zz_responses.go")).toContain(declaration);
      const client = [...files].find(([name]) => name.endsWith("_client.go"))?.[1];
      expect(client).toContain("body, err := runtime.Payload(resp)");
      expect(client).toContain(`, err = unmarshalPetClassification${helper}(body)`);
      const helpers = files.get("zz_polymorphic_helpers.go")!;
      expect(helpers).toContain(`func unmarshalPetClassification${helper}(`);
      expect(helpers).toContain("func unmarshalPetClassification(");
    },
  );

  it.each([
    { type: "Pet[][]", helper: "ArrayArray", inner: "Array" },
    { type: "Record<Pet[]>", helper: "ArrayMap", inner: "Array" },
    { type: "Record<Pet>[]", helper: "MapArray", inner: "Map" },
    { type: "Record<Record<Pet>>", helper: "MapMap", inner: "Map" },
  ])("decodes a nested $type response", async ({ type, helper, inner }) => {
    const files = await emitGoFor(`
      @service namespace Test;
      model Cat { name: string; }
      @discriminated union Pet { cat: Cat }
      @route("/pets") @get op list(): ${type};
    `);
    const client = files.get("zz_test_client.go")!;
    expect(client).toContain(`, err = unmarshalPetClassification${helper}(body)`);
    const helpers = files.get("zz_polymorphic_helpers.go")!;
    expect(helpers).toContain(`func unmarshalPetClassification${helper}(`);
    expect(helpers).toContain(`f, err := unmarshalPetClassification${inner}(rawMessage)`);
    expect(helpers).toContain(`func unmarshalPetClassification${inner}(`);
    expect(helpers).toContain("func unmarshalPetClassification(");
  });

  it.each([
    { modelName: "PetCat", unionFirst: false, kind: "variant type" },
    { modelName: "PetCat", unionFirst: true, kind: "variant type" },
    { modelName: "PetClassification", unionFirst: false, kind: "interface" },
    { modelName: "PetClassification", unionFirst: true, kind: "interface" },
  ])(
    "rejects a model named $modelName colliding with a discriminated union (union first: $unionFirst)",
    async ({ modelName, unionFirst, kind }) => {
      const modelOperation = `@route("/model") @get op getModel(): ${modelName};`;
      const unionOperation = '@route("/pet") @get op getPet(): Pet;';
      await expect(
        emitGoFor(`
          @service namespace Test;
          model Cat { meow: boolean; }
          model ${modelName} { value: string; }
          @discriminated union Pet { cat: Cat }
          ${unionFirst ? unionOperation + modelOperation : modelOperation + unionOperation}
        `),
      ).rejects.toThrow(`duplicate discriminated union ${kind} name ${modelName}`);
    },
  );

  it.each([
    { first: "model Widget { a: string; }", second: "model Widget { b: string; }" },
    { first: "model Widget { a: string; }", second: "enum Widget { x, y }" },
    { first: "union Widget { string, int32 }", second: "model Widget { b: string; }" },
  ])("rejects same-named types in different namespaces: $second", async ({ first, second }) => {
    await expect(
      emitGoFor(`
        @service namespace Test;
        namespace A {
          ${first}
          @route("/a") @put op put(@body body: Widget): void;
        }
        namespace B {
          ${second}
          @route("/b") @put op put(@body body: Widget): void;
        }
      `),
    ).rejects.toThrow(/Test\.[AB]\.Widget and Test\.[AB]\.Widget both map to type name Widget/);
  });

  it.each([
    { modelName: "CreateWidgetOptions", kind: "options type" },
    { modelName: "CreateWidgetResponse", kind: "response envelope" },
  ])("rejects a synthesized $kind colliding with model $modelName", async ({ modelName, kind }) => {
    await expect(
      emitGoFor(
        `
          @service namespace Test;
          model ${modelName} { name: string; }
          @route("/widgets") @put op createWidget(@body body: ${modelName}): ${modelName};
        `,
        { "single-client": true },
      ),
    ).rejects.toThrow(
      new RegExp(
        `${kind} ${modelName} for method \\w+\\.CreateWidget collides with model ${modelName}`,
      ),
    );
  });

  it("retains fields on mutually recursive models and union variants", async () => {
    const files = await emitGoFor(`
      @service namespace Test;
      model First { second?: Second; }
      model Second { first?: First; value?: Value; }
      union Value { First, string }
      @route("/value") @post op roundTrip(@body body: First): First;
    `);
    const models = files.get("zz_models.go")!;
    expect(models).toContain("Second *Second");
    expect(models).toContain("First *First");
    expect(models).toContain("Value *Value");
    const unions = files.get("zz_unions.go")!;
    expect(unions).toContain("First *First");
    expect(unions).toContain("String *string");
    expect(files.get("zz_models_serde.go")).toContain('populate(objectMap, "value", s.Value)');
    expect(files.get("zz_unions_serde.go")).toContain("json.Unmarshal(data, &v.First)");
  });

  it.each(["Owner", "Pet", "Cat"])(
    "completes mutually recursive discriminator hierarchies reached through %s",
    async (response) => {
      const files = await emitGoFor(`
        @service namespace Test;
        @discriminator("kind")
        model Pet { kind: string; owner?: Owner; related?: Pet; }
        @discriminator("species")
        model Mammal { species: string; pet?: Pet; }
        model Cat extends Pet { kind: "cat"; }
        model Dog extends Mammal { species: "dog"; }
        model Owner { pet?: Pet; favorite?: Mammal; }
        @route("/pets") @get op getPet(): ${response};
      `);
      const interfaces = files.get("zz_interfaces.go")!;
      expect(interfaces).toContain("type PetClassification interface");
      expect(interfaces).toContain("type MammalClassification interface");
      expect(interfaces).toContain("GetPet() *Pet");
      expect(interfaces).toContain("GetMammal() *Mammal");
      const models = files.get("zz_models.go")!;
      expect(models).toContain("Owner *Owner");
      expect(models).toContain("Related PetClassification");
      expect(models).toContain("Favorite MammalClassification");
      const polymorphics = files.get("zz_polymorphic_helpers.go")!;
      expect(polymorphics).toContain('case "dog":');
      expect(polymorphics).toContain('case "cat":');
    },
  );

  it("adapts subtypes whose discriminator has a different client name", async () => {
    const files = await emitGoFor(`
      @service namespace Test;
      union FieldKind { string, text: "text" }
      @discriminator("type") model Field { type: FieldKind; }
      model TextField extends Field { @clientName("fieldType") type: FieldKind.text; }
      @route("/field") @get op getField(): Field;
    `);
    const models = files.get("zz_models.go")!;
    expect(models).toMatch(/type TextField struct \{\s+\/\/ REQUIRED\s+FieldType \*FieldKind\s+\}/);
    expect(models).toContain("Type: t.FieldType,");
    expect(files.get("zz_models_serde.go")).toContain('objectMap["type"] = FieldKindText');
  });

  it.each([
    {
      name: "a renamed override with a different wire name",
      tsp: `@discriminator("kind") model Base { kind: string; value: string; }
            model Child extends Base {
              kind: "child";
              @clientName("renamedValue") @encodedName("application/json", "value2") value: string;
            }`,
      expected: "Value: c.RenamedValue,",
    },
    {
      name: "an unrelated field named like the base property",
      tsp: `union FieldKind { string, text: "text" }
            @discriminator("type") model Base { type: FieldKind; }
            model Child extends Base { @clientName("type") label: string; @clientName("fieldType") type: FieldKind.text; }`,
      expected: "Type: c.FieldType,",
    },
  ])("maps the base model's fields from $name", async ({ tsp, expected }) => {
    const files = await emitGoFor(`
      @service namespace Test;
      ${tsp}
      @route("/base") @get op getBase(): Base;
    `);
    const getBase = files.get("zz_models.go")!.match(/func \(c \*Child\) GetBase\(\)[^}]*\}/)![0];
    expect(getBase).toContain(expected);
  });

  it("rejects an override that narrows the base property's type", async () => {
    await expect(
      emitGoFor(`
        @service namespace Test;
        @discriminator("kind") model Base { kind: string; value: int64; }
        model Child extends Base { kind: "child"; @clientName("renamedValue") value: int32; }
        @route("/base") @get op getBase(): Base;
      `),
    ).rejects.toThrow(
      "field Child.RenamedValue of type *int32 overrides Base.Value of type *int64 which is not supported",
    );
  });

  it.each([
    {
      name: "unknown",
      tsp: `model Child extends Base { kind: "child"; value?: string; }`,
      base: "value?: unknown;",
      expected: "Value: c.Value,",
    },
    {
      name: "a discriminated base",
      tsp: `@discriminator("kind") model Pet { kind: string; }
            model Dog extends Pet { kind: "dog"; }
            model Child extends Base { kind: "child"; pet?: Dog; }`,
      base: "pet?: Pet;",
      expected: "Pet: c.Pet,",
    },
  ])(
    "accepts an override that narrows $name to an assignable type",
    async ({ tsp, base, expected }) => {
      const files = await emitGoFor(
        `
        @service namespace Test;
        @discriminator("kind") model Base { kind: string; ${base} }
        ${tsp}
        @route("/base") @get op getBase(): Base;
      `,
        { "rawjson-as-bytes": false },
      );
      const getBase = files.get("zz_models.go")!.match(/func \(c \*Child\) GetBase\(\)[^}]*\}/)![0];
      expect(getBase).toContain(expected);
    },
  );

  it("retains an inherited XML attribute when a subtype adds an element with the same name", async () => {
    const files = await emitGoFor(`
      @service namespace Test;
      model Base { @Xml.attribute @Xml.name("id") attributeId: string; }
      model Child extends Base { @Xml.name("id") elementId: string; }
      @route("/child") @get op getChild(): { @header contentType: "application/xml"; @body body: Child };
    `);
    const child = files.get("zz_models.go")!.match(/type Child struct \{[^}]*\}/)![0];
    expect(child).toContain("AttributeID *string");
    expect(child).toContain("ElementID *string");
  });

  it("adapts a discriminated hierarchy without JSON usage", async () => {
    const files = await emitGoFor(`
      @service namespace Test;
      @discriminator("kind")
      model Fish { kind: string; }
      model Shark extends Fish { kind: "shark"; }
      @@usage(Fish, Usage.output);
      @@access(Fish, Access.public);
      @route("/ping") @get op ping(): void;
    `);
    expect(files.get("zz_interfaces.go")).toContain("type FishClassification interface");
    expect(files.get("zz_models.go")).toContain("func (s *Shark) GetFish() *Fish");
  });

  it("rejects service configurations with mismatched OAuth2 scope suffixes", async () => {
    await expect(
      emitGoFor(`
        @service
        @azureServiceConfigurations(Configurations)
        namespace Test;

        model PublicCustomScope is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/public/token";
          scopes: ["https://public.example.com/.default"];
        }]>;
        model GovCustomScope is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/government/token";
          scopes: ["https://government.example.com/user_impersonation"];
        }]>;

        const Configurations: Record<AzureServiceConfiguration> = #{
          public: #{
            endpoint: "https://public.example.com",
            authentication: typeref(PublicCustomScope),
          },
          government: #{
            endpoint: "https://government.example.com",
            authentication: typeref(GovCustomScope),
          },
        };

        @get op read(): void;
      `),
    ).rejects.toThrow(/uniform OAuth2 scope suffix/);
  });

  it("rejects caller-supplied endpoint service configurations with mismatched templates across clouds", async () => {
    await expect(
      emitGoFor(`
        @service
        @azureServiceConfigurations(Configurations)
        namespace Test;

        model PublicAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/public/token";
          scopes: ["https://public.example.com/.default"];
        }]>;
        model GovAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/government/token";
          scopes: ["https://government.example.com/.default"];
        }]>;

        const Configurations: Record<AzureServiceConfiguration> = #{
          public: #{
            endpoint: "{endpoint}",
            parameters: typeref({ endpoint: url }),
            authentication: typeref(PublicAuth),
          },
          government: #{
            endpoint: "{endpoint}/v2",
            parameters: typeref({ endpoint: url }),
            authentication: typeref(GovAuth),
          },
        };

        @get op read(): void;
      `),
    ).rejects.toThrow(
      /caller-supplied endpoint service configurations must use an identical endpoint template and parameters across clouds/,
    );
  });

  it("rejects cloud endpoint template parameters with conflicting wire types across clouds", async () => {
    await expect(
      emitGoFor(`
        @service
        @azureServiceConfigurations(Configurations)
        namespace Test;

        model PublicAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/public/token";
          scopes: ["https://public.example.com/.default"];
        }]>;
        model GovAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/government/token";
          scopes: ["https://government.example.com/.default"];
        }]>;

        const Configurations: Record<AzureServiceConfiguration> = #{
          public: #{
            endpoint: "https://{port}.public.example.com",
            parameters: typeref({ port: string }),
            authentication: typeref(PublicAuth),
          },
          government: #{
            endpoint: "https://{port}.government.example.us",
            parameters: typeref({ port: int32 }),
            authentication: typeref(GovAuth),
          },
        };

        @get op read(): void;
      `),
    ).rejects.toThrow(/cloud endpoint parameter "port" has conflicting definitions/);
  });

  it("rejects a custom cloud variable that collides with another declaration in the package", async () => {
    await expect(
      emitGoFor(`
        @service
        @azureServiceConfigurations(Configurations)
        namespace Test;

        model PublicAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/public/token";
          scopes: ["https://public.example.com/.default"];
        }]>;
        model SovereignAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/sovereign/token";
          scopes: ["https://sovereign.example.org/.default"];
        }]>;

        const Configurations: Record<AzureServiceConfiguration> = #{
          public: #{
            endpoint: "https://public.example.com",
            authentication: typeref(PublicAuth),
          },
          sovereign_cloud: #{
            endpoint: "https://sovereign.example.org",
            authentication: typeref(SovereignAuth),
          },
        };

        model CloudSovereignCloud { name: string; }

        @get op read(): CloudSovereignCloud;
      `),
    ).rejects.toThrow(
      /the Go variable CloudSovereignCloud for service configuration "sovereign_cloud" collides with another declaration in the package/,
    );

    await expect(
      emitGoFor(`
        @service
        @azureServiceConfigurations(Configurations)
        namespace Test;

        model PublicAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/public/token";
          scopes: ["https://public.example.com/.default"];
        }]>;
        model SovereignAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/sovereign/token";
          scopes: ["https://sovereign.example.org/.default"];
        }]>;

        const Configurations: Record<AzureServiceConfiguration> = #{
          public: #{
            endpoint: "https://public.example.com",
            authentication: typeref(PublicAuth),
          },
          sovereign_cloud: #{
            endpoint: "https://sovereign.example.org",
            authentication: typeref(SovereignAuth),
          },
        };

        @@clientServiceAudience(Test, #{ members: #{ sovereign_cloud: exact("ServiceName") } }, "go");

        @get op read(): void;
      `),
    ).rejects.toThrow(
      /the Go variable ServiceName for service configuration "sovereign_cloud" collides with another declaration in the package/,
    );
  });

  it("rejects @clientServiceAudience member overrides when TCGC does not synthesize the audience", async () => {
    await expect(
      emitGoFor(`
        @service
        @azureServiceConfigurations(Configurations)
        namespace Test;

        model PublicAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/public/token";
          scopes: ["https://public.example.com/user_impersonation"];
        }]>;
        model SovereignAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/sovereign/token";
          scopes: ["https://sovereign.example.org/user_impersonation"];
        }]>;

        const Configurations: Record<AzureServiceConfiguration> = #{
          public: #{
            endpoint: "https://public.example.com",
            authentication: typeref(PublicAuth),
          },
          sovereign_cloud: #{
            endpoint: "https://sovereign.example.org",
            authentication: typeref(SovereignAuth),
          },
        };

        @@clientServiceAudience(Test, #{ members: #{ sovereign_cloud: exact("MySovereign") } }, "go");

        @get op read(): void;
      `),
    ).rejects.toThrow(
      /@clientServiceAudience member override for service configuration "sovereign_cloud" requires every service configuration's OAuth2 scope to have the form "<audience>\/\.default"/,
    );
  });

  it("rejects service configurations that share an endpoint and audience but bind placeholders differently", async () => {
    await expect(
      emitGoFor(`
        @service
        @azureServiceConfigurations(Configurations)
        namespace Test;

        model SharedAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/token";
          scopes: ["https://api.example.com/.default"];
        }]>;

        const Configurations: Record<AzureServiceConfiguration> = #{
          public: #{
            endpoint: "https://{region}.example.com",
            parameters: typeref({ region?: string = "eastus" }),
            authentication: typeref(SharedAuth),
          },
          government: #{
            endpoint: "https://{region}.example.com",
            parameters: typeref({ region?: string = "usgovvirginia" }),
            authentication: typeref(SharedAuth),
          },
        };

        @get op read(): void;
      `),
    ).rejects.toThrow(
      /service configurations "public" and "government" share endpoint "https:\/\/\{region\}.example.com" and audience "https:\/\/api.example.com" but bind its placeholders differently/,
    );
  });

  it("resolves a defaulted leading endpoint regardless of parameter declaration order", async () => {
    const files = await emitGoFor(`
      @service
      @versioned(Versions)
      @azureServiceConfigurations(Configurations)
      namespace Test;

      enum Versions {
        v1: "v1",
      }

      model PublicAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/public/token";
        scopes: ["https://api.loganalytics.io/.default"];
      }]>;
      model GovernmentAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/government/token";
        scopes: ["https://api.loganalytics.us/.default"];
      }]>;

      const Configurations: Record<AzureServiceConfiguration> = #{
        public: #{
          endpoint: "{endpoint}/{apiVersion}",
          parameters: typeref({
            apiVersion: Versions,
            endpoint: url = "https://api.loganalytics.io",
          }),
          authentication: typeref(PublicAuth),
        },
        government: #{
          endpoint: "{endpoint}/{apiVersion}",
          parameters: typeref({
            apiVersion: Versions,
            endpoint: url = "https://api.loganalytics.us",
          }),
          authentication: typeref(GovernmentAuth),
        },
      };

      @route("/query")
      @get op query(): void;
    `);
    const client = files.get("zz_test_client.go")!;
    expect(client).toContain(
      "func NewTestClient(credential azcore.TokenCredential, options *TestClientOptions)",
    );
    expect(client).toContain("endpoint = runtime.JoinPaths(endpoint, host)");
    const cloudConfig = files.get("zz_cloud_config.go")!;
    expect(cloudConfig).toContain('Endpoint: "https://api.loganalytics.io"');
    expect(cloudConfig).toContain('Endpoint: "https://api.loganalytics.us"');
    expect(cloudConfig).not.toContain("{endpoint}");
  });

  it("rejects mixed defaulted and caller-supplied leading endpoint service configurations", async () => {
    await expect(
      emitGoFor(`
        @service
        @versioned(Versions)
        @azureServiceConfigurations(Configurations)
        namespace Test;

        enum Versions {
          v1: "v1",
        }

        model PublicAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/public/token";
          scopes: ["https://public.example.com/.default"];
        }]>;
        model GovernmentAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/government/token";
          scopes: ["https://government.example.us/.default"];
        }]>;

        const Configurations: Record<AzureServiceConfiguration> = #{
          public: #{
            endpoint: "{endpoint}/{apiVersion}",
            parameters: typeref({ apiVersion: Versions, endpoint: url = "https://public.example.com" }),
            authentication: typeref(PublicAuth),
          },
          government: #{
            endpoint: "{endpoint}/{apiVersion}",
            parameters: typeref({ apiVersion: Versions, endpoint: url }),
            authentication: typeref(GovernmentAuth),
          },
        };

        @get op read(): void;
      `),
    ).rejects.toThrow(
      /service configurations must consistently use either cloud endpoints or an explicit endpoint parameter/,
    );
  });

  it("rejects defaulted endpoint service configurations sharing endpoint and audience with conflicting trailing paths", async () => {
    await expect(
      emitGoFor(`
        @service
        @azureServiceConfigurations(Configurations)
        namespace Test;

        model SharedAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/token";
          scopes: ["https://api.example.com/.default"];
        }]>;

        const Configurations: Record<AzureServiceConfiguration> = #{
          public: #{
            endpoint: "{endpoint}/v1",
            parameters: typeref({ endpoint: url = "https://api.example.com" }),
            authentication: typeref(SharedAuth),
          },
          government: #{
            endpoint: "{endpoint}/v2",
            parameters: typeref({ endpoint: url = "https://api.example.com" }),
            authentication: typeref(SharedAuth),
          },
        };

        @get op read(): void;
      `),
    ).rejects.toThrow(
      /service configurations "public" and "government" share endpoint "https:\/\/api.example.com" and audience "https:\/\/api.example.com" but have conflicting supplemental paths/,
    );
  });

  it("rejects a token-auth client whose audience conflicts with another client's public service configuration", async () => {
    await expect(
      emitGoFor(`
        @service
        @azureServiceConfigurations(Configurations)
        namespace First;

        model PublicAuth is OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/public/token";
          scopes: ["https://first.example.com/.default"];
        }]>;

        const Configurations: Record<AzureServiceConfiguration> = #{
          public: #{
            endpoint: "{endpoint}",
            parameters: typeref({ endpoint: url }),
            authentication: typeref(PublicAuth),
          },
        };

        @route("/read") @get op read(): void;

        @service
        @server("{endpoint}", "", { endpoint: url })
        @useAuth(OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/token";
          scopes: ["https://second.example.com/.default"];
        }]>)
        namespace Second {
          @route("/write") @get op write(): void;
        }
      `),
    ).rejects.toThrow(
      /client SecondClient uses OAuth2 audience "https:\/\/second.example.com" which conflicts with audience "https:\/\/first.example.com"/,
    );
  });

  it("rejects token-auth clients with conflicting audiences in the same module", async () => {
    await expect(
      emitGoFor(`
        @service
        @server("{endpoint}", "", { endpoint: url })
        @useAuth(OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/token";
          scopes: ["https://first.example.com/.default"];
        }]>)
        namespace First {
          @route("/read") @get op read(): void;
        }

        @service
        @server("{endpoint}", "", { endpoint: url })
        @useAuth(OAuth2Auth<[{
          type: OAuth2FlowType.clientCredentials;
          tokenUrl: "https://login.example.com/token";
          scopes: ["https://second.example.com/.default"];
        }]>)
        namespace Second {
          @route("/write") @get op write(): void;
        }
      `),
    ).rejects.toThrow(
      /client SecondClient uses OAuth2 audience "https:\/\/second.example.com" which conflicts with audience "https:\/\/first.example.com" of client \w+/,
    );
  });

  it(
    "compiles and executes generated Go clients for colliding template names, per-cloud defaults, cloud-only placeholders, token supplemental endpoints, numeric template defaults, escaped endpoints, hyphenated placeholders, and individually and parent initialized children",
    { timeout: 240_000 },
    async () => {
      const templateModDir = path.resolve(import.meta.dirname, "../local/containingmod");
      const goMod = readFileSync(path.join(templateModDir, "go.mod"), "utf8").replace(
        /^module\s+\S+/m,
        "module testmodule",
      );
      const goSum = readFileSync(path.join(templateModDir, "go.sum"), "utf8");

      const [
        cloudFiles,
        supplementalTokenFiles,
        collisionFiles,
        escapeFiles,
        hierarchyFiles,
        defaultedEndpointFiles,
        varyingSuffixFiles,
        uniformSuffixPerCloudDefaultFiles,
        reorderedCallerEndpointFiles,
      ] = await Promise.all([
        emitGoFor(
          `
      @service
      @azureServiceConfigurations(Configurations)
      namespace Test;

      model PublicAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/public/token";
        scopes: ["https://public.example.com/.default"];
      }]>;
      model SovereignAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/sovereign/token";
        scopes: ["https://sovereign.example.org/.default"];
      }]>;
      model GovernmentAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/government/token";
        scopes: ["https://government.example.us/.default"];
      }]>;

      const Configurations: Record<AzureServiceConfiguration> = #{
        public: #{
          endpoint: "https://{endpoint}.{hostEndpoint}.{region}.public.example.com",
          parameters: typeref({
            endpoint: string,
            hostEndpoint: string,
            region?: string = "eastus",
          }),
          authentication: typeref(PublicAuth),
        },
        sovereign_cloud: #{
          endpoint: "https://{endpoint}.{hostEndpoint}.{region}.sovereign.example.org",
          parameters: typeref({
            endpoint: string,
            hostEndpoint: string,
            region?: string = "sovereigneast",
          }),
          authentication: typeref(SovereignAuth),
        },
        government: #{
          endpoint: "https://{endpoint}.{hostEndpoint}.{govInstance}.government.example.us",
          parameters: typeref({
            endpoint: string,
            hostEndpoint: string,
            govInstance: string,
          }),
          authentication: typeref(GovernmentAuth),
        },
      };

      @route("/ping")
      @get op ping(): void;

      @access(Access.internal)
      @route("/internal")
      @get op hostEndpoint1(): void;
    `,
          {
            module: "testmodule/cloudpkg",
          },
        ),
        emitGoFor(
          `
      @service
      @server("{endpoint}/v1", "Versioned endpoint", { endpoint: url })
      @useAuth(OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/token";
        scopes: ["https://api.example.com/.default"];
      }]>)
      namespace Test;

      @route("/items")
      @get op list(): void;
    `,
          {
            module: "testmodule/supplementalpkg",
          },
        ),
        emitGoFor(
          `
      @service
      @azureServiceConfigurations(Configurations)
      namespace Test;

      model PublicAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/public/token";
        scopes: ["https://public.example.com/.default"];
      }]>;
      model GovernmentAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/government/token";
        scopes: ["https://government.example.us/.default"];
      }]>;

      const Configurations: Record<AzureServiceConfiguration> = #{
        public: #{
          endpoint: "https://{c}.{options}.{credential}.{runtime}.{ServiceName}.{cloud}{region_name}{regionName}.public.example.com:{port}",
          parameters: typeref({
            c: string,
            options: string,
            credential: string,
            runtime: string,
            ServiceName: string,
            cloud?: string,
            region_name?: string,
            regionName?: string,
            port?: uint16 = 443,
          }),
          authentication: typeref(PublicAuth),
        },
        government: #{
          endpoint: "https://{c}.{options}.{credential}.{runtime}.{ServiceName}.{cloud}{region_name}{regionName}.government.example.us:{port}",
          parameters: typeref({
            c: string,
            options: string,
            credential: string,
            runtime: string,
            ServiceName: string,
            cloud?: string,
            region_name?: string,
            regionName?: string,
            port?: uint16 = 443,
          }),
          authentication: typeref(GovernmentAuth),
        },
      };

      @route("/ping")
      @get op ping(): void;
    `,
          {
            module: "testmodule/collisionpkg",
          },
        ),
        emitGoFor(
          `
      @service
      @azureServiceConfigurations(Configurations)
      namespace Test;

      model PublicAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/public/token";
        scopes: ["https://public.example.com/.default"];
      }]>;
      model SovereignAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/sovereign/token";
        scopes: ["https://sovereign.example.org/.default"];
      }]>;

      const Configurations: Record<AzureServiceConfiguration> = #{
        public: #{
          endpoint: "https://{account-name}.{region}.public.example.com/\\"p\\"",
          parameters: typeref({ \`account-name\`: string, region?: string = "eastus" }),
          authentication: typeref(PublicAuth),
        },
        sovereign: #{
          endpoint: "https://{account-name}.{region}.sovereign.example.org/\\"s\\"",
          parameters: typeref({ \`account-name\`: string, region?: string = "sovereigneast" }),
          authentication: typeref(SovereignAuth),
        },
      };

      @route("/ping")
      @get op ping(): void;
    `,
          {
            module: "testmodule/escapepkg",
          },
        ),
        emitGoFor(
          `
      @service
      @azureServiceConfigurations(Configurations)
      namespace Test;

      model PublicAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/public/token";
        scopes: ["https://public.example.com/.default"];
      }]>;
      model GovernmentAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/government/token";
        scopes: ["https://government.example.us/.default"];
      }]>;

      const Configurations: Record<AzureServiceConfiguration> = #{
        public: #{
          endpoint: "https://public.example.com",
          authentication: typeref(PublicAuth),
        },
        government: #{
          endpoint: "https://government.example.us",
          authentication: typeref(GovernmentAuth),
        },
      };

      @access(Access.internal)
      @route("/endpoint")
      @get op endpoint(): void;

      @clientInitialization({ initializedBy: InitializedBy.individually | InitializedBy.parent })
      @route("/child")
      interface Child {
        @get op ping(): void;
      }
    `,
          {
            module: "testmodule/hierarchypkg",
          },
        ),
        emitGoFor(
          `
      @service
      @versioned(Versions)
      @azureServiceConfigurations(Configurations)
      namespace Test;

      enum Versions {
        v1: "v1",
      }

      model PublicAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/public/token";
        scopes: ["https://api.loganalytics.io/.default"];
      }]>;
      model GovernmentAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/government/token";
        scopes: ["https://api.loganalytics.us/.default"];
      }]>;
      model ChinaAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/china/token";
        scopes: ["https://api.loganalytics.azure.cn/.default"];
      }]>;

      const Configurations: Record<AzureServiceConfiguration> = #{
        public: #{
          endpoint: "{endpoint}/{apiVersion}",
          parameters: typeref({
            endpoint: url = "https://api.loganalytics.io",
            apiVersion: Versions,
          }),
          authentication: typeref(PublicAuth),
        },
        government: #{
          endpoint: "{endpoint}/{apiVersion}",
          parameters: typeref({
            endpoint: url = "https://api.loganalytics.us",
            apiVersion: Versions,
          }),
          authentication: typeref(GovernmentAuth),
        },
        china: #{
          endpoint: "{endpoint}/{apiVersion}",
          parameters: typeref({
            endpoint: url = "https://api.loganalytics.azure.cn",
            apiVersion: Versions,
          }),
          authentication: typeref(ChinaAuth),
        },
      };

      @route("/query")
      @get op query(): void;
    `,
          {
            module: "testmodule/defaultedendpointpkg",
          },
        ),
        emitGoFor(
          `
      @service
      @versioned(Versions)
      @azureServiceConfigurations(Configurations)
      namespace Test;

      enum Versions {
        v1: "v1",
      }

      model PublicAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/public/token";
        scopes: ["https://public.example.com/.default"];
      }]>;
      model GovernmentAuth is OAuth2Auth<[{
        type: OAuth2FlowType.clientCredentials;
        tokenUrl: "https://login.example.com/government/token";
        scopes: ["https://government.example.us/.default"];
      }]>;

      const Configurations: Record<AzureServiceConfiguration> = #{
        public: #{
          endpoint: "{endpoint}/v1",
          parameters: typeref({
            endpoint: url = "https://public.example.com",
          }),
          authentication: typeref(PublicAuth),
        },
        government: #{
          endpoint: "{endpoint}/gov/{tenant}/{apiVersion}",
          parameters: typeref({
            endpoint: url = "https://government.example.us",
            tenant: string,
            apiVersion: Versions,
          }),
          authentication: typeref(GovernmentAuth),
        },
      };

      @route("/ping")
      @get op ping(): void;
    `,
          {
            module: "testmodule/varyingsuffixpkg",
          },
        ),
        emitGoFor(
          `
      @service
      @azureServiceConfigurations(Configurations)
      namespace Test;

      model PublicAuth is OAuth2Auth<[{
      type: OAuth2FlowType.clientCredentials;
      tokenUrl: "https://login.example.com/public/token";
      scopes: ["https://public.example.com/.default"];
      }]>;
      model GovernmentAuth is OAuth2Auth<[{
      type: OAuth2FlowType.clientCredentials;
      tokenUrl: "https://login.example.com/government/token";
      scopes: ["https://government.example.us/.default"];
      }]>;

      const Configurations: Record<AzureServiceConfiguration> = #{
      public: #{
        endpoint: "{endpoint}/{region}",
        parameters: typeref({
          endpoint: url = "https://public.example.com",
          region?: string = "public",
        }),
        authentication: typeref(PublicAuth),
      },
      government: #{
        endpoint: "{endpoint}/{region}",
        parameters: typeref({
          endpoint: url = "https://government.example.us",
          region?: string = "gov",
        }),
        authentication: typeref(GovernmentAuth),
      },
      };

      @route("/ping")
      @get op ping(): void;
    `,
          {
            module: "testmodule/uniformsuffixdefaultpkg",
          },
        ),
        emitGoFor(
          `
      @service
      @azureServiceConfigurations(Configurations)
      namespace Test;

      model PublicAuth is OAuth2Auth<[{
      type: OAuth2FlowType.clientCredentials;
      tokenUrl: "https://login.example.com/public/token";
      scopes: ["https://public.example.com/.default"];
      }]>;
      model GovernmentAuth is OAuth2Auth<[{
      type: OAuth2FlowType.clientCredentials;
      tokenUrl: "https://login.example.com/government/token";
      scopes: ["https://government.example.us/.default"];
      }]>;

      const Configurations: Record<AzureServiceConfiguration> = #{
      public: #{
        endpoint: "{endpoint}/{tenant}",
        parameters: typeref({
          tenant: string,
          endpoint: url,
        }),
        authentication: typeref(PublicAuth),
      },
      government: #{
        endpoint: "{endpoint}/{tenant}",
        parameters: typeref({
          tenant: string,
          endpoint: url,
        }),
        authentication: typeref(GovernmentAuth),
      },
      };

      @route("/ping")
      @get op ping(): void;
    `,
          {
            module: "testmodule/reorderedcallerpkg",
          },
        ),
      ]);

      const tmpDir = mkdtempSync(path.join(os.tmpdir(), "tsp-go-svccfg-"));
      try {
        writeFileSync(path.join(tmpDir, "go.mod"), goMod, "utf8");
        writeFileSync(path.join(tmpDir, "go.sum"), goSum, "utf8");
        for (const [subpkg, files] of [
          ["cloudpkg", cloudFiles],
          ["supplementalpkg", supplementalTokenFiles],
          ["collisionpkg", collisionFiles],
          ["escapepkg", escapeFiles],
          ["hierarchypkg", hierarchyFiles],
          ["defaultedendpointpkg", defaultedEndpointFiles],
          ["varyingsuffixpkg", varyingSuffixFiles],
          ["uniformsuffixdefaultpkg", uniformSuffixPerCloudDefaultFiles],
          ["reorderedcallerpkg", reorderedCallerEndpointFiles],
        ] as const) {
          for (const [relPath, content] of files) {
            if (relPath === "go.mod") {
              continue;
            }
            const fullPath = path.join(tmpDir, subpkg, relPath);
            mkdirSync(path.dirname(fullPath), { recursive: true });
            writeFileSync(fullPath, content, "utf8");
          }
        }
        writeFileSync(
          path.join(tmpDir, "client_compile_test.go"),
          `package testmodule_test

import (
	"context"
	"net/http"
	"strings"
	"testing"
	"testmodule/cloudpkg"
	"testmodule/collisionpkg"
	"testmodule/defaultedendpointpkg"
	"testmodule/escapepkg"
	"testmodule/hierarchypkg"
	"testmodule/reorderedcallerpkg"
	"testmodule/supplementalpkg"
	"testmodule/uniformsuffixdefaultpkg"
	"testmodule/varyingsuffixpkg"
	"time"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore"
	"github.com/Azure/azure-sdk-for-go/sdk/azcore/cloud"
	"github.com/Azure/azure-sdk-for-go/sdk/azcore/policy"
	"github.com/Azure/azure-sdk-for-go/sdk/azcore/to"
)

type captureCred struct {
	scopes []string
}

func (c *captureCred) GetToken(_ context.Context, opts policy.TokenRequestOptions) (azcore.AccessToken, error) {
	c.scopes = append([]string(nil), opts.Scopes...)
	return azcore.AccessToken{Token: "tok", ExpiresOn: time.Now().Add(time.Hour)}, nil
}

type captureTransport struct {
	lastURL string
}

func (t *captureTransport) Do(req *http.Request) (*http.Response, error) {
	t.lastURL = req.URL.String()
	return &http.Response{
		StatusCode: http.StatusNoContent,
		Body:       http.NoBody,
		Request:    req,
	}, nil
}

func TestCloudConfigurationsEndpointResolution(t *testing.T) {
	cred := &captureCred{}
	tr := &captureTransport{}

	pubClient, err := cloudpkg.NewTestClient("acct", "edge", cred, &cloudpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{Transport: tr},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = pubClient.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://acct.edge.eastus.public.example.com/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}
	if len(cred.scopes) != 1 || cred.scopes[0] != "https://public.example.com/.default" {
		t.Fatalf("got scopes %v", cred.scopes)
	}

	sovClient, err := cloudpkg.NewTestClient("acct", "edge", cred, &cloudpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     cloudpkg.CloudSovereignCloud,
			Transport: tr,
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = sovClient.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://acct.edge.sovereigneast.sovereign.example.org/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}
	if len(cred.scopes) != 1 || cred.scopes[0] != "https://sovereign.example.org/.default" {
		t.Fatalf("got scopes %v", cred.scopes)
	}

	_, err = cloudpkg.NewTestClient("acct", "edge", cred, &cloudpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     cloud.AzureGovernment,
			Transport: tr,
		},
	})
	if err == nil || !strings.Contains(err.Error(), "options.GovInstance is required") {
		t.Fatalf("expected missing GovInstance error, got %v", err)
	}

	govClient, err := cloudpkg.NewTestClient("acct", "edge", cred, &cloudpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     cloud.AzureGovernment,
			Transport: tr,
		},
		GovInstance: to.Ptr("dod"),
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = govClient.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://acct.edge.dod.government.example.us/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}
	if len(cred.scopes) != 1 || cred.scopes[0] != "https://government.example.us/.default" {
		t.Fatalf("got scopes %v", cred.scopes)
	}
}

func TestSupplementalEndpointWithTokenAuth(t *testing.T) {
	cred := &captureCred{}
	tr := &captureTransport{}
	client, err := supplementalpkg.NewTestClient("https://custom.example.com", cred, &supplementalpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{Transport: tr},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = client.List(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://custom.example.com/v1/items" {
		t.Fatalf("got URL %q", tr.lastURL)
	}
}

func TestTemplateParameterNameCollisions(t *testing.T) {
	cred := &captureCred{}
	tr := &captureTransport{}
	client, err := collisionpkg.NewTestClient("a", "b", "d", "r", "s", cred, &collisionpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{Transport: tr},
		CloudParam:    to.Ptr("x"),
		RegionName:    to.Ptr("1"),
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = client.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://a.b.d.r.s.x1.public.example.com:443/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}

	client, err = collisionpkg.NewTestClient("a", "b", "d", "r", "s", cred, &collisionpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     cloud.AzureGovernment,
			Transport: tr,
		},
		CloudParam:      to.Ptr("x"),
		Port:            to.Ptr[uint16](8443),
		RegionName:      to.Ptr("1"),
		RegionNameParam: to.Ptr("2"),
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = client.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://a.b.d.r.s.x12.government.example.us:8443/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}
}

func TestEscapedEndpointsAndHyphenatedPlaceholders(t *testing.T) {
	cred := &captureCred{}
	tr := &captureTransport{}
	client, err := escapepkg.NewTestClient("acct", cred, &escapepkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{Transport: tr},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = client.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://acct.eastus.public.example.com/%22p%22/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}

	client, err = escapepkg.NewTestClient("acct", cred, &escapepkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     escapepkg.CloudSovereign,
			Transport: tr,
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = client.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://acct.sovereigneast.sovereign.example.org/%22s%22/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}
}

func TestIndividuallyAndParentInitializedChildEndpoint(t *testing.T) {
	cred := &captureCred{}
	tr := &captureTransport{}
	parent, err := hierarchypkg.NewTestClient(cred, &hierarchypkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{Transport: tr},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = parent.NewTestChildClient().Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://public.example.com/child" {
		t.Fatalf("got URL %q", tr.lastURL)
	}

	child, err := hierarchypkg.NewTestChildClient(cred, &hierarchypkg.TestChildClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     cloud.AzureGovernment,
			Transport: tr,
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = child.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://government.example.us/child" {
		t.Fatalf("got URL %q", tr.lastURL)
	}
}

func TestDefaultedLeadingEndpointWithSuffix(t *testing.T) {
	cred := &captureCred{}
	tr := &captureTransport{}

	pubClient, err := defaultedendpointpkg.NewTestClient(cred, &defaultedendpointpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{Transport: tr},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = pubClient.Query(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://api.loganalytics.io/v1/query" {
		t.Fatalf("got URL %q", tr.lastURL)
	}
	if len(cred.scopes) != 1 || cred.scopes[0] != "https://api.loganalytics.io/.default" {
		t.Fatalf("got scopes %v", cred.scopes)
	}

	govClient, err := defaultedendpointpkg.NewTestClient(cred, &defaultedendpointpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     cloud.AzureGovernment,
			Transport: tr,
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = govClient.Query(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://api.loganalytics.us/v1/query" {
		t.Fatalf("got URL %q", tr.lastURL)
	}

	customCloud := cloud.Configuration{
		Services: map[cloud.ServiceName]cloud.ServiceConfiguration{
			defaultedendpointpkg.ServiceName: {
				Audience: "https://custom.example",
				Endpoint: "https://custom.example",
			},
		},
	}
	customClient, err := defaultedendpointpkg.NewTestClient(cred, &defaultedendpointpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			APIVersion: "v2",
			Cloud:      customCloud,
			Transport:  tr,
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = customClient.Query(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://custom.example/v2/query" {
		t.Fatalf("got URL %q", tr.lastURL)
	}
}

func TestDefaultedLeadingEndpointWithVaryingSuffixes(t *testing.T) {
	cred := &captureCred{}
	tr := &captureTransport{}

	pubClient, err := varyingsuffixpkg.NewTestClient(cred, &varyingsuffixpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{Transport: tr},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = pubClient.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://public.example.com/v1/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}

	_, err = varyingsuffixpkg.NewTestClient(cred, &varyingsuffixpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     cloud.AzureGovernment,
			Transport: tr,
		},
	})
	if err == nil || !strings.Contains(err.Error(), "options.Tenant is required") {
		t.Fatalf("expected missing Tenant error, got %v", err)
	}

	govClient, err := varyingsuffixpkg.NewTestClient(cred, &varyingsuffixpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     cloud.AzureGovernment,
			Transport: tr,
		},
		Tenant: to.Ptr("contoso"),
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = govClient.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://government.example.us/gov/contoso/v1/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}

	proxyCloud := cloud.Configuration{
		Services: map[cloud.ServiceName]cloud.ServiceConfiguration{
			varyingsuffixpkg.ServiceName: {
				Audience: "https://public.example.com",
				Endpoint: "https://proxy.example",
			},
		},
	}
	proxyClient, err := varyingsuffixpkg.NewTestClient(cred, &varyingsuffixpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     proxyCloud,
			Transport: tr,
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = proxyClient.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://proxy.example/v1/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}

	unknownCloud := cloud.Configuration{
		Services: map[cloud.ServiceName]cloud.ServiceConfiguration{
			varyingsuffixpkg.ServiceName: {
				Audience: "https://unknown.example",
				Endpoint: "https://unknown.example",
			},
		},
	}
	_, err = varyingsuffixpkg.NewTestClient(cred, &varyingsuffixpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     unknownCloud,
			Transport: tr,
		},
	})
	if err == nil || !strings.Contains(err.Error(), "unsupported Endpoint") {
		t.Fatalf("expected unsupported Endpoint error, got %v", err)
	}
}

func TestUniformSupplementalPathAudienceFallback(t *testing.T) {
	cred := &captureCred{}
	tr := &captureTransport{}

	proxyGovCloud := cloud.Configuration{
		Services: map[cloud.ServiceName]cloud.ServiceConfiguration{
			uniformsuffixdefaultpkg.ServiceName: {
				Audience: "https://government.example.us",
				Endpoint: "https://proxy.example",
			},
		},
	}
	proxyGovClient, err := uniformsuffixdefaultpkg.NewTestClient(cred, &uniformsuffixdefaultpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     proxyGovCloud,
			Transport: tr,
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = proxyGovClient.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://proxy.example/gov/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}

	customCloud := cloud.Configuration{
		Services: map[cloud.ServiceName]cloud.ServiceConfiguration{
			uniformsuffixdefaultpkg.ServiceName: {
				Audience: "https://custom.example",
				Endpoint: "https://custom.example",
			},
		},
	}
	customClient, err := uniformsuffixdefaultpkg.NewTestClient(cred, &uniformsuffixdefaultpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     customCloud,
			Transport: tr,
		},
		Region: to.Ptr("west"),
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = customClient.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://custom.example/west/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}

	customDefaultClient, err := uniformsuffixdefaultpkg.NewTestClient(cred, &uniformsuffixdefaultpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{
			Cloud:     customCloud,
			Transport: tr,
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = customDefaultClient.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://custom.example/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}
}

func TestReorderedCallerSuppliedEndpointParameters(t *testing.T) {
	cred := &captureCred{}
	tr := &captureTransport{}

	client, err := reorderedcallerpkg.NewTestClient("https://custom.example", "contoso", cred, &reorderedcallerpkg.TestClientOptions{
		ClientOptions: azcore.ClientOptions{Transport: tr},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err = client.Ping(context.Background(), nil); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if tr.lastURL != "https://custom.example/contoso/ping" {
		t.Fatalf("got URL %q", tr.lastURL)
	}
}`,
          "utf8",
        );
        execFileSync("go", ["test", "-mod=readonly", "."], {
          cwd: tmpDir,
          encoding: "utf8",
          stdio: "pipe",
        });
      } finally {
        rmSync(tmpDir, { recursive: true, force: true });
      }
    },
  );
});

describe("External type adaptation", () => {
  it.each([
    {
      external: '{ identity: "github.com/contoso/geo" }',
      error:
        "external type identity github.com/contoso/geo must be in the format <import path>.<type name>",
    },
    {
      external:
        '{ identity: "github.com/contoso/geo.Feature", package: "github.com/contoso/other" }',
      error:
        "external type identity github.com/contoso/geo.Feature must be in package github.com/contoso/other or one of its subpackages",
    },
  ])("rejects invalid external type info $external", async ({ external, error }) => {
    await expect(
      emitGoFor(`
        @service namespace Test;
        @alternateType(${external}, "go")
        model Feature { name: string; }
        @route("/feature") @get op getFeature(): Feature;
      `),
    ).rejects.toThrow(error);
  });

  it.each([
    {
      operation: '@route("/{id}") @get op get(@path id: ResourceId): void;',
      error: "path parameter id",
    },
    {
      operation: '@route("/ids") @get op get(@query ids: ResourceId[]): void;',
      error: "query parameter ids",
    },
    {
      operation: '@route("/id") @get op get(@header("x-ms-id") id: ResourceId): void;',
      error: "header parameter id",
    },
    {
      operation: '@route("/id") @get op get(): { @header("x-ms-id") id: ResourceId };',
      error: "response header x-ms-id",
    },
  ])("rejects external types used in $error", async ({ operation, error }) => {
    await expect(
      emitGoFor(`
        @service namespace Test;
        @alternateType({ identity: "github.com/contoso/ids.ResourceID" }, "go")
        scalar ResourceId extends string;
        ${operation}
      `),
    ).rejects.toThrow(
      `external type github.com/contoso/ids.ResourceID is not supported for ${error}`,
    );
  });

  it("rejects external types used as union variants", async () => {
    await expect(
      emitGoFor(`
        @service namespace Test;
        @alternateType({ identity: "github.com/contoso/geo.Feature" }, "go")
        model Feature { name: string; }
        model Widget { value: Feature | string; }
        @route("/widget") @get op getWidget(): Widget;
      `),
    ).rejects.toThrow(
      "external type github.com/contoso/geo.Feature is not supported as a union variant",
    );
  });
});
