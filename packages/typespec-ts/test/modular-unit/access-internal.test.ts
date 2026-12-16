// Copyright (c) Microsoft Corporation.
// Licensed under the MIT License.

import { afterEach, describe, expect, it } from "vitest";
import { clearContexts, useContext } from "../../src/context-manager.js";
import { buildClassicalClient } from "../../src/modular/build-classical-client.js";
import { buildClassicOperationFiles } from "../../src/modular/build-classical-operation-groups.js";
import { buildClientContext } from "../../src/modular/build-client-context.js";
import { transformModularEmitterOptions } from "../../src/modular/build-modular-options.js";
import { buildOperationFiles } from "../../src/modular/build-operations.js";
import { getModuleExports } from "../../src/modular/build-project-files.js";
import { buildRootIndex } from "../../src/modular/build-root-index.js";
import { buildSubpathIndexFile } from "../../src/modular/build-subpath-index.js";
import { buildApiOptions } from "../../src/modular/emit-models-options.js";
import { emitNonModelResponseTypes, emitTypes } from "../../src/modular/emit-models.js";
import { transformClientOptions } from "../../src/transform/transform-client-options.js";
import { getClientHierarchyMap } from "../../src/utils/client-utils.js";
import {
  clearCompileCache,
  compileTypeSpecFor,
  createDpgContextTestHelper,
} from "../util/test-util.js";

const imports = `
  import "@typespec/http";
  import "@azure-tools/typespec-client-generator-core";
  using TypeSpec.Http;
  using Azure.ClientGenerator.Core;
`;

async function emitFullModularProject(code: string, hierarchyClient = false) {
  const { program } = await compileTypeSpecFor(imports + code);
  expect(program.diagnostics).toEqual([]);
  const context = await createDpgContextTestHelper(program);
  expect(context.diagnostics.filter((d) => d.severity === "error")).toEqual([]);

  const sourceRoot = "/package/src";
  context.generationPathDetail = {
    rootDir: "/package",
    metadataDir: "/package",
    sourcesDir: sourceRoot,
  };
  context.emitterOptions = transformClientOptions({ "hierarchy-client": hierarchyClient }, context);
  const options = transformModularEmitterOptions(context, sourceRoot);
  const project = useContext("outputProject");
  const rootIndexFile = project.createSourceFile(`${sourceRoot}/index.ts`, "", { overwrite: true });

  emitTypes(context, { sourceRoot });
  emitNonModelResponseTypes(context, { sourceRoot });
  buildSubpathIndexFile(options, "models", undefined, { recursive: true });

  for (const client of getClientHierarchyMap(context)) {
    buildApiOptions(context, client, options);
    buildOperationFiles(context, client, options);
    buildClientContext(context, client, options);
    buildSubpathIndexFile(options, "api", client, {
      recursive: true,
      exportIndex: !hierarchyClient,
    });
    buildClassicalClient(context, client, options);
    buildClassicOperationFiles(context, client, options);
    buildSubpathIndexFile(options, "classic", client, {
      exportIndex: true,
      interfaceOnly: true,
    });
    buildRootIndex(context, options, rootIndexFile, client);
  }

  return {
    project,
    sourceRoot,
    exports: getModuleExports(context, options),
  };
}

describe("Operation-level @access(Access.internal)", () => {
  afterEach(() => {
    clearCompileCache();
    clearContexts();
  });

  it("hides internal operations and internal-only types from public exports while keeping internal generation", async () => {
    const { project, sourceRoot } = await emitFullModularProject(`
      @service namespace TestService;

      model SharedModel {
        name: string;
      }

      model InternalOnlyModel {
        secret: string;
        kind: InternalOnlyEnum;
        payload: InternalOnlyUnion;
      }

      enum InternalOnlyEnum {
        A: "a",
        B: "b",
      }

      union InternalOnlyUnion {
        string,
        int32,
      }

      @access(Access.public)
      model PublicOverrideModel {
        value: string;
      }

      @route("/public")
      @get
      op publicOp(@query name: string): SharedModel;

      @route("/internal")
      @get
      @access(Access.internal)
      op internalOp(@query name: string): InternalOnlyModel;

      @route("/internal-shared")
      @get
      @access(Access.internal)
      op internalSharedOp(@query name: string): SharedModel;

      @route("/internal-public-override")
      @get
      @access(Access.internal)
      op internalPublicOverrideOp(@query name: string): PublicOverrideModel;
    `);

    const clientText = project.getSourceFile(`${sourceRoot}/testServiceClient.ts`)!.getFullText();
    expect(clientText).toContain("publicOp(");
    expect(clientText).not.toContain("internalOp(");
    expect(clientText).not.toContain("internalSharedOp(");
    expect(clientText).not.toContain("internalPublicOverrideOp(");

    // Internal operations and options are still generated in implementation files
    const operationsText = project.getSourceFile(`${sourceRoot}/api/operations.ts`)!.getFullText();
    expect(operationsText).toContain("export async function publicOp(");
    expect(operationsText).toContain("export async function internalOp(");
    expect(operationsText).toContain("export async function internalSharedOp(");
    expect(operationsText).toContain("export async function internalPublicOverrideOp(");

    const optionsText = project.getSourceFile(`${sourceRoot}/api/options.ts`)!.getFullText();
    expect(optionsText).toContain("export interface PublicOpOptionalParams");
    expect(optionsText).toContain("export interface InternalOpOptionalParams");

    // Barrel api/index.ts excludes internal operations and their options
    const apiIndexText = project.getSourceFile(`${sourceRoot}/api/index.ts`)!.getFullText();
    expect(apiIndexText).toContain("publicOp");
    expect(apiIndexText).toContain("PublicOpOptionalParams");
    expect(apiIndexText).not.toContain("internalOp");
    expect(apiIndexText).not.toContain("InternalOpOptionalParams");
    expect(apiIndexText).not.toContain("internalSharedOp");
    expect(apiIndexText).not.toContain("internalPublicOverrideOp");

    // Internal-only models/enums/unions are still generated in models/models.ts
    const modelsText = project.getSourceFile(`${sourceRoot}/models/models.ts`)!.getFullText();
    expect(modelsText).toContain("export interface InternalOnlyModel");
    expect(modelsText).toContain("export type InternalOnlyEnum");
    expect(modelsText).toContain("export type InternalOnlyUnion");
    expect(modelsText).toContain("export interface SharedModel");
    expect(modelsText).toContain("export interface PublicOverrideModel");

    // models/index.ts and root index.ts export only public/shared/overridden types
    const modelsIndexText = project.getSourceFile(`${sourceRoot}/models/index.ts`)!.getFullText();
    expect(modelsIndexText).toContain("SharedModel");
    expect(modelsIndexText).toContain("PublicOverrideModel");
    expect(modelsIndexText).not.toContain("InternalOnlyModel");
    expect(modelsIndexText).not.toContain("InternalOnlyEnum");
    expect(modelsIndexText).not.toContain("InternalOnlyUnion");

    const rootIndexText = project.getSourceFile(`${sourceRoot}/index.ts`)!.getFullText();
    expect(rootIndexText).toContain("SharedModel");
    expect(rootIndexText).toContain("PublicOverrideModel");
    expect(rootIndexText).toContain("PublicOpOptionalParams");
    expect(rootIndexText).not.toContain("InternalOnlyModel");
    expect(rootIndexText).not.toContain("InternalOnlyEnum");
    expect(rootIndexText).not.toContain("InternalOnlyUnion");
    expect(rootIndexText).not.toContain("InternalOpOptionalParams");
  });

  it("omits all-internal operation groups and filters internal ops from mixed groups", async () => {
    const { project, sourceRoot, exports } = await emitFullModularProject(
      `
      @service namespace TestService;

      interface MixedGroup {
        @get @route("/mixed/public") publicItem(): void;
        @get @route("/mixed/internal") @access(Access.internal) internalItem(): void;
      }

      interface AllInternalGroup {
        @get @route("/internal/only") @access(Access.internal) secretOp(): void;
      }

      namespace ParentGroup {
        interface PublicSubGroup {
          @get @route("/parent/public") list(): void;
        }

        interface InternalSubGroup {
          @get @route("/parent/internal") @access(Access.internal) hidden(): void;
        }
      }
    `,
      true,
    );

    const clientText = project.getSourceFile(`${sourceRoot}/testServiceClient.ts`)!.getFullText();
    expect(clientText).toContain("readonly mixedGroup:");
    expect(clientText).toContain("readonly parentGroup:");
    expect(clientText).not.toContain("allInternalGroup");

    // Mixed group exposes only publicItem in classic and api/mixedGroup/index.ts
    const mixedClassicText = project
      .getSourceFile(`${sourceRoot}/classic/mixedGroup/index.ts`)!
      .getFullText();
    expect(mixedClassicText).toContain("publicItem:");
    expect(mixedClassicText).not.toContain("internalItem");

    const mixedApiIndexText = project
      .getSourceFile(`${sourceRoot}/api/mixedGroup/index.ts`)!
      .getFullText();
    expect(mixedApiIndexText).toContain("publicItem");
    expect(mixedApiIndexText).not.toContain("internalItem");

    // All-internal group still generates api implementation files, but no classic or api barrel index
    expect(project.getSourceFile(`${sourceRoot}/api/allInternalGroup/operations.ts`)).toBeDefined();
    expect(project.getSourceFile(`${sourceRoot}/api/allInternalGroup/index.ts`)).toBeUndefined();
    expect(
      project.getSourceFile(`${sourceRoot}/classic/allInternalGroup/index.ts`),
    ).toBeUndefined();

    // Nested parent group only exposes publicSubGroup, not internalSubGroup
    const parentClassicText = project
      .getSourceFile(`${sourceRoot}/classic/parentGroup/index.ts`)!
      .getFullText();
    expect(parentClassicText).toContain("publicSubGroup:");
    expect(parentClassicText).not.toContain("internalSubGroup");
    expect(
      project.getSourceFile(`${sourceRoot}/classic/parentGroup/internalSubGroup/index.ts`),
    ).toBeUndefined();
    expect(
      project.getSourceFile(`${sourceRoot}/api/parentGroup/internalSubGroup/index.ts`),
    ).toBeUndefined();

    // Package exports omit all-internal subpaths
    expect(exports).toHaveProperty("./api/mixedGroup");
    expect(exports).toHaveProperty("./api/parentGroup/publicSubGroup");
    expect(exports).not.toHaveProperty("./api/allInternalGroup");
    expect(exports).not.toHaveProperty("./api/parentGroup/internalSubGroup");
  });
});
