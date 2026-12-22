import { describe, expect, it } from "vitest";

import { camelCase } from "../../src/codegen/core/helpers.js";
import * as go from "../../src/codemodel/index.js";

describe("camelCase", () => {
  it.each([
    ["Creates a DocumentDB cluster", "createsADocumentDBCluster"],
    ["Updates a CosmosDB cluster", "updatesACosmosDBCluster"],
    ["Creates with PremiumSSDv2 storage", "createsWithPremiumSSDv2Storage"],
    ["Creates with PremiumSSD storage", "createsWithPremiumSSDStorage"],
    ["Enables DataAPI and Entra ID", "enablesDataAPIAndEntraID"],
    ["HTTP API request", "httpAPIRequest"],
    ["HTTP", "http"],
    ["Creates a cluster", "createsACluster"],
    ["2 DocumentDB clusters", "twoDocumentDBClusters"],
    ["creates_a-cluster", "createsACluster"],
    [" Creates a DocumentDB cluster. ", "createsADocumentDBCluster"],
    ["", ""],
  ])("converts %j to %j", (input, expected) => {
    expect(camelCase(input)).toBe(expected);
  });
});

describe("getQualifiedTypePackageName", () => {
  it.each([
    ["github.com/paulmach/go.geojson", "geojson"],
    ["github.com/contoso/geo-go", "geo"],
    ["github.com/contoso/geo/v2", "geo"],
    ["github.com/contoso/geo", "geo"],
  ])("derives the package name for %j", (importPath, expected) => {
    expect(go.getQualifiedTypePackageName(new go.ExternalType("Feature", importPath))).toBe(
      expected,
    );
  });
});
