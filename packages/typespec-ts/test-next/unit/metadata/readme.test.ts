// Copyright (c) Microsoft Corporation.
// Licensed under the MIT License.

import { describe, expect, it } from "vitest";

import { buildReadmeFile } from "../../../src/metadata/build-readme-file.js";
import { createMockModel } from "./mock-helper.js";

describe("README file generation", () => {
  it.each([
    {
      packageType: "management-plane",
      azureArm: true,
      libraryName: "@azure/arm-digitalassets",
      version: "1.0.0-beta.1",
      encodedName: "%40azure%2Farm-digitalassets",
    },
    {
      packageType: "data-plane",
      azureArm: false,
      libraryName: "@azure/storage-blob",
      version: "1.0.0",
      encodedName: "%40azure%2Fstorage-blob",
    },
  ])(
    "should use search links for npm and API reference in $packageType README",
    ({ azureArm, libraryName, version, encodedName }) => {
      const model = createMockModel({
        libraryName,
        version,
        azureArm,
        scopeName: "azure",
        monorepoPackageDirectory: "sdk/digitalassets/arm-digitalassets",
      });

      const readme = buildReadmeFile(model);

      expect(readme.path).toBe("README.md");
      expect(readme.content).toContain(
        `- [Package (NPM)](https://www.npmjs.com/search?q=${encodedName})`,
      );
      expect(readme.content).toContain(
        `- [API reference documentation](https://learn.microsoft.com/javascript/api/?term=${encodedName})`,
      );
      expect(readme.content).not.toContain(`https://www.npmjs.com/package/${libraryName}`);
      expect(readme.content).not.toContain(
        `https://learn.microsoft.com/javascript/api/${libraryName}`,
      );
    },
  );
});
