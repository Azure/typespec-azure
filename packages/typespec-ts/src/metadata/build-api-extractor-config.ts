// Copyright (c) Microsoft Corporation.
// Licensed under the MIT License.

import { Project } from "ts-morph";

import type { ClientModel } from "../interfaces.js";

export function buildApiExtractorConfig(_model: ClientModel) {
  const project = new Project({ useInMemoryFileSystem: true });

  const config = {
    extends: "../../../api-extractor-base.json",
  };

  const filePath = "api-extractor.json";
  const configFile = project.createSourceFile(filePath, JSON.stringify(config), {
    overwrite: true,
  });
  return {
    path: filePath,
    content: configFile.getFullText(),
  };
}
