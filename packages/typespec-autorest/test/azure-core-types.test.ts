import { deepStrictEqual, ok } from "assert";

import { describe, it } from "vitest";

import { compileOpenAPI } from "./test-host.js";

const base = `
@service
namespace MyService;
`;

describe("EmbeddingVector", () => {
  it("defines embedding vector models", async () => {
    const result = await compileOpenAPI(
      `
    ${base}
    model Foo is Azure.Core.EmbeddingVector<int32>;
    `,
      { preset: "azure" },
    );
    const model = result.definitions!["Foo"];
    deepStrictEqual(model, {
      type: "array",
      description: "A vector embedding frequently used in similarity search.",
      "x-ms-embedding-vector": true,
      items: {
        type: "integer",
        format: "int32",
      },
    });
  });
});

describe("armResourceIdentifier", () => {
  it("without config", async () => {
    const result = await compileOpenAPI(
      `
      ${base}
      scalar Foo extends Azure.Core.armResourceIdentifier;
    `,
      { preset: "azure" },
    );
    const model = result.definitions!["Foo"];
    deepStrictEqual(model, {
      type: "string",
      format: "arm-id",
      description: "A type definition that refers the id to an Azure Resource Manager resource.",
    });
  });

  it("with config", async () => {
    const result = await compileOpenAPI(
      `
      ${base}
      scalar Foo extends Azure.Core.armResourceIdentifier<[{type:"Microsoft.RP/type", scopes:["Tenant", "ResourceGroup"]}]>;
    `,
      { preset: "azure" },
    );
    const model = result.definitions!["Foo"];
    deepStrictEqual(model, {
      type: "string",
      format: "arm-id",
      description: "A type definition that refers the id to an Azure Resource Manager resource.",
      "x-ms-arm-id-details": {
        allowedResources: [
          {
            scopes: ["Tenant", "ResourceGroup"],
            type: "Microsoft.RP/type",
          },
        ],
      },
    });
  });
});

describe("@uniqueItems", () => {
  it("defines array with uniqueItems inline", async () => {
    const res = await compileOpenAPI(
      `
     ${base}
      model Pet { @uniqueItems names: string[] };
      `,
      { preset: "azure" },
    );

    ok(res.definitions);
    ok(res.definitions.Pet);
    ok(res.definitions.Pet.properties);
    ok(res.definitions.Pet.properties.names, "expected definition named names");
    deepStrictEqual(res.definitions.Pet.properties.names, {
      type: "array",
      uniqueItems: true,
      items: { type: "string" },
    });
    deepStrictEqual(res.definitions.Pet.properties.names.uniqueItems, true);
  });

  it("defines a nullable array with uniqueItems inline", async () => {
    const res = await compileOpenAPI(
      `
     ${base}
      model Pet { @uniqueItems names: string[] | null };
      `,
      { preset: "azure" },
    );

    ok(res.definitions);
    ok(res.definitions.Pet);
    ok(res.definitions.Pet.properties);
    ok(res.definitions.Pet.properties.names, "expected definition named names");
    deepStrictEqual(res.definitions.Pet.properties.names, {
      type: "array",
      uniqueItems: true,
      items: { type: "string" },
      "x-nullable": true,
    });
    deepStrictEqual(res.definitions.Pet.properties.names.uniqueItems, true);
  });
  it("defines a named array with uniqueItems using model is", async () => {
    const res = await compileOpenAPI(
      `
     ${base}
      @uniqueItems
      model PetNames is string[] {}
      model Pet { names: PetNames };
      `,
      { preset: "azure" },
    );
    ok(res.definitions);
    ok(res.definitions.Pet);
    ok(res.definitions.Pet.properties);
    ok(res.definitions.Pet.properties.names, "expected definition named names");
    deepStrictEqual(res.definitions.Pet.properties.names, {
      $ref: "#/definitions/PetNames",
      uniqueItems: true,
    });
    deepStrictEqual(res.definitions.PetNames, {
      items: { type: "string" },
      type: "array",
      uniqueItems: true,
    });
  });
});

describe("azureLocation", () => {
  it("defines property with azureLocation type inline", async () => {
    const res = await compileOpenAPI(
      `
     ${base}
      model Pet { @Azure.ResourceManager.CommonTypes.Private.inlineAzureType location: Azure.Core.azureLocation };
      `,
      { preset: "azure" },
    );

    ok(res.definitions);
    ok(res.definitions.Pet);
    ok(res.definitions.Pet.properties);
    ok(res.definitions.Pet.properties.location, "expected definition named location");
    deepStrictEqual(res.definitions.Pet.properties.location, {
      type: "string",
      description: "Represents an Azure geography region where supported resource providers live.",
    });
  });
  it("defines property with azureLocation type inline but does not override description", async () => {
    const res = await compileOpenAPI(
      `
     ${base}
      model Pet { /** The azure location */ @Azure.ResourceManager.CommonTypes.Private.inlineAzureType location: Azure.Core.azureLocation };
      `,
      { preset: "azure" },
    );

    ok(res.definitions);
    ok(res.definitions.Pet);
    ok(res.definitions.Pet.properties);
    ok(res.definitions.Pet.properties.location, "expected definition named location");
    deepStrictEqual(res.definitions.Pet.properties.location, {
      type: "string",
      description: "The azure location",
    });
  });
  it("defines property with azureLocation type as ref without decorator", async () => {
    const res = await compileOpenAPI(
      `
     ${base}
      model Pet { /** The azure location */ location: Azure.Core.azureLocation };
      `,
      { preset: "azure" },
    );

    ok(res.definitions);
    ok(res.definitions.Pet);
    ok(res.definitions.Pet.properties);
    ok(res.definitions.Pet.properties.location, "expected definition named location");
    deepStrictEqual(res.definitions.Pet.properties.location, {
      $ref: "#/definitions/Azure.Core.azureLocation",
      description: "The azure location",
    });
  });
});
