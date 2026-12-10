import type {
  SdkClientType,
  SdkServiceOperation,
} from "@azure-tools/typespec-client-generator-core";
import { joinPaths, NoTarget } from "@typespec/compiler";
import { Project, SourceFile, StructureKind } from "ts-morph";
import { useContext } from "../context-manager.js";
import { resolveReference } from "../framework/reference.js";
import {
  beginSourceFileBatch,
  enqueueStatement,
  flushSourceFileBatch,
  getEffectiveExportedNames,
  getQueuedExportNames,
} from "../framework/source-file-batch.js";
import { reportDiagnostic } from "../lib.js";
import { getClientModuleInfo } from "../utils/client-utils.js";
import type { SdkContext } from "../utils/interfaces.js";
import { NameType, normalizeName } from "../utils/name-utils.js";
import { getPublicMethodHierarchiesMap } from "../utils/operation-util.js";
import { partitionAndEmitExports } from "./build-subpath-index.js";
import { AzureCoreDependencies } from "./external-dependencies.js";
import { getClassicalClientName } from "./helpers/naming-helpers.js";
import { isLroOnlyOperation } from "./helpers/operation-helpers.js";
import { getClientServiceConfigurations } from "./helpers/service-configuration-helpers.js";
import type { ModularEmitterOptions } from "./interfaces.js";
import { CloudSettingHelpers, MultipartHelpers, PagingHelpers } from "./static-helpers-metadata.js";

export function buildRootIndex(
  context: SdkContext,
  emitterOptions: ModularEmitterOptions,
  rootIndexFile: SourceFile,
  clientMap?: [string[], SdkClientType<SdkServiceOperation>],
) {
  beginSourceFileBatch();
  try {
    buildRootIndexImpl(context, emitterOptions, rootIndexFile, clientMap);
  } finally {
    flushSourceFileBatch();
  }
}

function buildRootIndexImpl(
  context: SdkContext,
  emitterOptions: ModularEmitterOptions,
  rootIndexFile: SourceFile,
  clientMap?: [string[], SdkClientType<SdkServiceOperation>],
) {
  if (!clientMap) {
    // we still need to export the models if no client is provided
    exportModels(emitterOptions, rootIndexFile);
    exportRestErrorTypes(rootIndexFile);
    return;
  }
  const project = useContext("outputProject");
  const [_, client] = clientMap;
  const srcPath = emitterOptions.modularOptions.sourceRoot;
  const { subfolder } = getClientModuleInfo(clientMap);
  const clientName = `${getClassicalClientName(client)}`;
  const clientFile = project.getSourceFile(
    `${srcPath}/${subfolder && subfolder !== "" ? subfolder + "/" : ""}${normalizeName(
      clientName,
      NameType.File,
    )}.ts`,
  );

  if (!clientFile) {
    reportDiagnostic(context.program, {
      code: "client-file-not-found",
      format: {
        filePath: `${srcPath}/${normalizeName(clientName, NameType.File)}.ts`,
      },
      target: NoTarget,
    });
    return; // Skip exporting this client but continue with others
  }

  exportClassicalClient(context, client, rootIndexFile, subfolder ?? "", false, emitterOptions);
  exportSimplePollerLike(context, clientMap, rootIndexFile, project, srcPath, subfolder);
  exportRestoreHelpers(rootIndexFile, project, srcPath, clientName, subfolder, true);
  exportModels(emitterOptions, rootIndexFile, clientName);
  exportModules(rootIndexFile, project, srcPath, clientName, "api", {
    subfolder,
    interfaceOnly: true,
    isTopLevel: true,
  });
  exportModules(rootIndexFile, project, srcPath, clientName, "classic", {
    subfolder,
    isTopLevel: true,
  });

  exportPagingTypes(context, rootIndexFile);
  exportFileContentsType(context, rootIndexFile);
  exportAzureCloudTypes(context, rootIndexFile);
  exportRestErrorTypes(rootIndexFile);
}

function exportModels(
  emitterOptions: ModularEmitterOptions,
  rootIndexFile: SourceFile,
  clientName: string = "",
) {
  // export models index file if not exists
  const project = useContext("outputProject");
  const srcPath = emitterOptions.modularOptions.sourceRoot;
  const modelsExportsIndex = rootIndexFile.getExportDeclarations()?.find((i) => {
    return i.getModuleSpecifierValue()?.startsWith(`./models/`);
  });
  if (!modelsExportsIndex) {
    exportModules(rootIndexFile, project, srcPath, clientName, "models", {
      isTopLevel: true,
      recursive: true,
    });
  }
}

function exportAzureCloudTypes(context: SdkContext, rootIndexFile: SourceFile) {
  if (context.arm) {
    // AzureClouds is an enum (runtime value), AzureSupportedClouds is a type alias
    addExportsToRootIndexFile(rootIndexFile, [resolveReference(CloudSettingHelpers.AzureClouds)]);
    addExportsToRootIndexFile(
      rootIndexFile,
      [resolveReference(CloudSettingHelpers.AzureSupportedClouds)],
      true,
    );
  }
}

function exportRestErrorTypes(rootIndexFile: SourceFile) {
  const existingExports = getExistingExports(rootIndexFile);
  const namedExports = ["RestError", "isRestError"].filter((name) => !existingExports.has(name));
  if (namedExports.length > 0) {
    enqueueStatement(rootIndexFile, {
      kind: StructureKind.ExportDeclaration,
      moduleSpecifier: "@azure/core-rest-pipeline",
      namedExports,
    });
  }
}

/**
 * This is a temporary solution for adding paging exports. Eventually we will have the binder generate the exports automatically.
 */
function exportPagingTypes(context: SdkContext, rootIndexFile: SourceFile) {
  if (!hasPaging(context)) {
    return;
  }

  addExportsToRootIndexFile(
    rootIndexFile,
    [
      resolveReference(PagingHelpers.PageSettings),
      resolveReference(PagingHelpers.ContinuablePage),
      resolveReference(PagingHelpers.PagedAsyncIterableIterator),
    ],
    true,
  );
}

function hasPaging(context: SdkContext): boolean {
  return context.sdkPackage.clients.some((client) => {
    const methodMap = getPublicMethodHierarchiesMap(context, client);
    for (const [_, operations] of methodMap) {
      if (operations.some((op) => op.kind === "paging" || op.kind === "lropaging")) {
        return true;
      }
    }
    return false;
  });
}

function exportFileContentsType(context: SdkContext, rootIndexFile: SourceFile) {
  const hasMultipartFileParts = context.sdkPackage.models.some(
    (x) =>
      x.access !== "internal" &&
      x.properties.some(
        (y) => y.kind === "property" && y.serializationOptions.multipart?.isFilePart,
      ),
  );

  if (hasMultipartFileParts) {
    addExportsToRootIndexFile(
      rootIndexFile,
      [
        resolveReference(MultipartHelpers.FileContents),
        resolveReference(AzureCoreDependencies["NodeReadableStream"]),
      ],
      true,
    );
  }
}

function getExistingExports(rootIndexFile: SourceFile): Set<string> {
  return getEffectiveExportedNames(rootIndexFile);
}

function getNewNamedExports(namedExports: string[], existingExports: Set<string>): string[] {
  return namedExports.filter((namedExport) => !existingExports.has(namedExport));
}

function addExportsToRootIndexFile(
  rootIndexFile: SourceFile,
  namedExports: string[],
  isTypeOnly: boolean = false,
) {
  const existingExports = getExistingExports(rootIndexFile);
  const newNamedExports = getNewNamedExports(namedExports, existingExports);
  if (newNamedExports.length > 0) {
    enqueueStatement(rootIndexFile, {
      kind: StructureKind.ExportDeclaration,
      isTypeOnly,
      namedExports: newNamedExports,
    });
  }
}

function exportSimplePollerLike(
  context: SdkContext,
  clientMap: [string[], SdkClientType<SdkServiceOperation>],
  indexFile: SourceFile,
  project: Project,
  srcPath: string,
  subfolder: string = "",
  isTopLevel: boolean = false,
) {
  const [_, client] = clientMap;

  const methodMap = getPublicMethodHierarchiesMap(context, client);
  const hasLro = Array.from(methodMap.values()).some((operations) => {
    return operations.some(isLroOnlyOperation);
  });
  if (!hasLro || context.emitterOptions?.compatibilityLro !== true) {
    return;
  }
  const helperFile = project.getSourceFile(
    `${srcPath}/${
      subfolder && subfolder !== "" ? subfolder + "/" : ""
    }static-helpers/simplePollerHelpers.ts`,
  );
  if (!helperFile) {
    return;
  }
  const moduleSpecifier = `./${
    isTopLevel && subfolder && subfolder !== "" ? subfolder + "/" : ""
  }static-helpers/simplePollerHelpers.js`;
  enqueueStatement(indexFile, {
    kind: StructureKind.ExportDeclaration,
    isTypeOnly: true,
    moduleSpecifier,
    namedExports: ["SimplePollerLike"],
  });
}

function exportRestoreHelpers(
  indexFile: SourceFile,
  project: Project,
  srcPath: string,
  clientName: string,
  subfolder: string = "",
  isTopLevel: boolean = false,
) {
  const helperFile = project.getSourceFile(
    `${srcPath}/${subfolder && subfolder !== "" ? subfolder + "/" : ""}restorePollerHelpers.ts`,
  );
  if (!helperFile) {
    return;
  }
  const exported = new Set([
    ...indexFile.getExportedDeclarations().keys(),
    ...getQueuedExportNames(indexFile),
  ]);
  const allEntries = [...helperFile.getExportedDeclarations().entries()];
  const moduleSpecifier = `./${
    isTopLevel && subfolder && subfolder !== "" ? subfolder + "/" : ""
  }restorePollerHelpers.js`;
  const renamer = (name: string) => (exported.has(name) ? `${name} as ${clientName}${name}` : name);
  partitionAndEmitExports(indexFile, moduleSpecifier, allEntries, renamer);
}

function exportClassicalClient(
  context: SdkContext,
  client: SdkClientType<SdkServiceOperation>,
  indexFile: SourceFile,
  subfolder: string,
  isSubClient: boolean = false,
  emitterOptions?: ModularEmitterOptions,
) {
  const clientName = getClassicalClientName(client);
  const moduleSpecifier = `./${
    subfolder && subfolder !== "" && !isSubClient ? subfolder + "/" : ""
  }${normalizeName(clientName, NameType.File)}.js`;
  const existingExports = getExistingExports(indexFile);
  const serviceConfigs = getClientServiceConfigurations(client, context);
  const valueExports = [clientName];
  if (
    serviceConfigs?.knownAudienceEnumName &&
    emitterOptions?.options.addCredentials !== false &&
    !existingExports.has(serviceConfigs.knownAudienceEnumName)
  ) {
    valueExports.push(serviceConfigs.knownAudienceEnumName);
  }
  enqueueStatement(indexFile, {
    kind: StructureKind.ExportDeclaration,
    namedExports: valueExports.filter((name) => !existingExports.has(name)),
    moduleSpecifier,
  });
  if (serviceConfigs && !existingExports.has(serviceConfigs.serviceConfigTypeName)) {
    enqueueStatement(indexFile, {
      kind: StructureKind.ExportDeclaration,
      isTypeOnly: true,
      namedExports: [serviceConfigs.serviceConfigTypeName],
      moduleSpecifier,
    });
  }
}

export interface ExportModulesOptions {
  interfaceOnly?: boolean;
  isTopLevel?: boolean;
  subfolder?: string;
  recursive?: boolean;
}

function exportModules(
  indexFile: SourceFile,
  project: Project,
  srcPath: string,
  clientName: string,
  moduleName: string,
  options: ExportModulesOptions = {
    interfaceOnly: false,
    isTopLevel: false,
    subfolder: "",
    recursive: false,
  },
) {
  const subfolder = options.subfolder ?? "";
  let folders: string[];
  if (options.recursive) {
    folders = project
      .getDirectories()
      .filter((dir) => {
        const formattedDir = dir.getPath().replace(/\\/g, "/");
        const targetPath = joinPaths(srcPath, subfolder, moduleName).replace(/\\/g, "/");
        return formattedDir.startsWith(targetPath);
      })
      .map((dir) => {
        return dir.getPath().replace(/\\/g, "/");
      });
  } else if (options.isTopLevel && moduleName === "api") {
    folders = project
      .getDirectories()
      .filter((dir) => {
        const formattedDir = dir.getPath().replace(/\\/g, "/");
        const targetPath = joinPaths(srcPath, subfolder, moduleName).replace(/\\/g, "/");
        return formattedDir.startsWith(targetPath);
      })
      .map((dir) => {
        return dir.getPath().replace(/\\/g, "/");
      });
  } else {
    folders = [joinPaths(srcPath, subfolder, moduleName).replace(/\\/g, "/")];
  }
  for (const folder of folders) {
    const apiFilePattern = joinPaths(folder, "index.ts").replace(/\\/g, "/");
    const modelsFile = project.getSourceFile(apiFilePattern);
    if (!modelsFile) {
      continue;
    }

    const exported = new Set([
      ...indexFile.getExportedDeclarations().keys(),
      ...getQueuedExportNames(indexFile),
    ]);
    const serializerOrDeserializerRegex = /.*(Serializer|Deserializer)(_\d+)?$/;
    const filteredEntries = [...modelsFile.getExportedDeclarations().entries()].filter(
      (exDeclaration) => {
        if (exDeclaration[0].startsWith("_")) {
          return false;
        }
        return exDeclaration[1].some((ex) => {
          if (options.interfaceOnly && ex.getKindName() !== "InterfaceDeclaration") {
            return false;
          }
          if (
            moduleName === "models" &&
            ex.getKindName() === "FunctionDeclaration" &&
            serializerOrDeserializerRegex.test(exDeclaration[0])
          ) {
            return false;
          }
          if (options.interfaceOnly && options.isTopLevel && exDeclaration[0].endsWith("Context")) {
            return false;
          }

          return true;
        });
      },
    );
    const moduleSpecifier = `.${modelsFile
      .getFilePath()
      .replace(indexFile.getDirectoryPath(), "")
      .replace(/\\/g, "/")
      .replace(".ts", "")}.js`;
    const renamer = (name: string) =>
      exported.has(name) ? `${name} as ${clientName}${name}` : name;
    partitionAndEmitExports(indexFile, moduleSpecifier, filteredEntries, renamer);
  }
}

export function buildSubClientIndexFile(
  context: SdkContext,
  clientMap: [string[], SdkClientType<SdkServiceOperation>],
  emitterOptions: ModularEmitterOptions,
) {
  beginSourceFileBatch();
  try {
    buildSubClientIndexFileImpl(context, clientMap, emitterOptions);
  } finally {
    flushSourceFileBatch();
  }
}

function buildSubClientIndexFileImpl(
  context: SdkContext,
  clientMap: [string[], SdkClientType<SdkServiceOperation>],
  emitterOptions: ModularEmitterOptions,
) {
  const project = useContext("outputProject");
  const [_, client] = clientMap;
  const { subfolder } = getClientModuleInfo(clientMap);
  const srcPath = emitterOptions.modularOptions.sourceRoot;
  const subClientIndexFile = project.createSourceFile(
    `${srcPath}/${subfolder && subfolder !== "" ? subfolder + "/" : ""}index.ts`,
    undefined,
    { overwrite: true },
  );
  const clientName = `${getClassicalClientName(client)}`;
  const clientFilePath = `${srcPath}/${
    subfolder && subfolder !== "" ? subfolder + "/" : ""
  }${normalizeName(clientName, NameType.File)}.ts`;
  const clientFile = project.getSourceFile(clientFilePath);

  if (!clientFile) {
    reportDiagnostic(context.program, {
      code: "client-file-not-found",
      format: {
        filePath: clientFilePath,
      },
      target: NoTarget,
    });
    return; // Skip exporting this client but continue with others
  }

  exportClassicalClient(context, client, subClientIndexFile, subfolder ?? "", true, emitterOptions);
  exportSimplePollerLike(context, clientMap, subClientIndexFile, project, srcPath, subfolder);
  exportRestoreHelpers(subClientIndexFile, project, srcPath, clientName, subfolder);
  exportModules(subClientIndexFile, project, srcPath, clientName, "api", {
    subfolder,
    interfaceOnly: true,
    recursive: true,
  });
  exportModules(subClientIndexFile, project, srcPath, clientName, "classic", {
    subfolder,
  });
}
