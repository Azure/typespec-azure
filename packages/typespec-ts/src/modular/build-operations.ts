import { type InterfaceDeclarationStructure, SourceFile, StructureKind } from "ts-morph";
import {
  getDeserializeExceptionHeadersPrivateFunction,
  getDeserializeHeadersPrivateFunction,
  getDeserializePrivateFunction,
  getExpectedStatuses,
  getLroOperationMetadataDeclarations,
  getOperationFunction,
  getOperationOptionsName,
  getSendPrivateFunction,
  hasLroOperationMetadata,
  isLroAndPagingOperation,
  isLroOnlyOperation,
} from "./helpers/operation-helpers.js";
import type { ModularEmitterOptions } from "./interfaces.js";

import type {
  SdkClientType,
  SdkMethodParameter,
  SdkServiceOperation,
} from "@azure-tools/typespec-client-generator-core";
import { useContext } from "../context-manager.js";
import { addDeclaration } from "../framework/declaration.js";
import { useDependencies } from "../framework/hooks/use-dependencies.js";
import { resolveReference } from "../framework/reference.js";
import { refkey } from "../framework/refkey.js";
import { getClientModuleInfo } from "../utils/client-utils.js";
import type { SdkContext } from "../utils/interfaces.js";
import { NameType, normalizeName, normalizeSdkName } from "../utils/name-utils.js";
import {
  getMethodHierarchiesMap,
  getPublicMethodHierarchiesMap,
  hasDualFormatSupport,
  type ServiceOperation,
} from "../utils/operation-util.js";
import { getInputDocs } from "./helpers/docs-helpers.js";
import { getOperationName } from "./helpers/naming-helpers.js";
import type { OperationPathAndDeserDetails } from "./interfaces.js";
import { getTypeExpression } from "./type-expressions/get-type-expression.js";

/**
 * This function creates a file under /api for each operation group.
 * If there is no operation group in the TypeSpec program, we create a single
 * file called operations.ts where all operations are generated.
 */
export function buildOperationFiles(
  dpgContext: SdkContext,
  clientMap: [string[], SdkClientType<SdkServiceOperation>],
  emitterOptions: ModularEmitterOptions,
) {
  const project = useContext("outputProject");
  const [_, client] = clientMap;
  const operationFiles: Set<SourceFile> = new Set();
  const { subfolder, clientName } = getClientModuleInfo(clientMap);
  const clientType = "Client";
  const methodMap = getMethodHierarchiesMap(dpgContext, client);
  for (const [prefixKey, operations] of methodMap) {
    const prefixes = prefixKey.split("/");
    const operationFileName =
      prefixes.length > 0 && prefixKey !== ""
        ? `${prefixes
            .map((hierarchy) => {
              return normalizeName(hierarchy, NameType.File);
            })
            .join("/")}/operations`
        : // When the program has no operation groups defined all operations are put
          // into a nameless operation group. We'll call this operations.
          "operations";

    const srcPath = emitterOptions.modularOptions.sourceRoot;
    const filepath = `${srcPath}/${
      subfolder && subfolder !== "" ? subfolder + "/" : ""
    }api/${operationFileName}.ts`;

    const operationGroupFile = project.createSourceFile(filepath);
    operations.forEach((op) => {
      const operationDeclaration = getOperationFunction(dpgContext, [prefixes, op], clientType);
      const sendOperationDeclaration = getSendPrivateFunction(
        dpgContext,
        [prefixes, op],
        clientType,
        client,
      );
      const deserializeOperationDeclaration = getDeserializePrivateFunction(dpgContext, [
        prefixes,
        op,
      ]);
      const deserializeHeadersDeclaration = getDeserializeHeadersPrivateFunction(dpgContext, [
        prefixes,
        op,
      ]);
      const deserializeExceptionHeadersDeclaration = getDeserializeExceptionHeadersPrivateFunction(
        dpgContext,
        [prefixes, op],
      );
      const functionsToAdd = [sendOperationDeclaration, deserializeOperationDeclaration];
      if (deserializeHeadersDeclaration) {
        functionsToAdd.push(deserializeHeadersDeclaration);
      }
      if (deserializeExceptionHeadersDeclaration) {
        functionsToAdd.push(deserializeExceptionHeadersDeclaration);
      }
      const lroOperationMetadataDeclarations = getLroOperationMetadataDeclarations(dpgContext, [
        prefixes,
        op,
      ]);
      if (lroOperationMetadataDeclarations) {
        functionsToAdd.push(lroOperationMetadataDeclarations.extractor);
        addDeclaration(
          operationGroupFile,
          lroOperationMetadataDeclarations.state,
          refkey(op, "lroOperationState"),
        );
      }

      operationGroupFile.addFunctions(functionsToAdd);
      addDeclaration(operationGroupFile, operationDeclaration, refkey(op, "api"), {
        isInternal: op.access === "internal",
      });
    });

    const indexPathPrefix = "../".repeat(prefixKey === "" ? 0 : prefixes.length) || "./";
    operationGroupFile.addImportDeclaration({
      namedImports: [`${clientName} as Client`],
      moduleSpecifier: `${indexPathPrefix}index.js`,
    });
    operationGroupFile.fixUnusedIdentifiers();

    operationFiles.add(operationGroupFile);
  }
  return Array.from(operationFiles);
}

/**
 * This function generates the interfaces for each operation options
 */
export function buildOperationOptions(
  context: SdkContext,
  method: [string[], ServiceOperation],
  sourceFile: SourceFile,
) {
  const dependencies = useDependencies();
  const operation = method[1];
  const optionalParameters = operation.parameters
    .filter(
      (p) =>
        p.onClient === false &&
        !(p.isGeneratedName && (p.name === "contentType" || p.name !== "accept")),
    )
    .filter((p) => p.optional || p.clientDefaultValue);
  const options: SdkMethodParameter[] = [...optionalParameters];

  const name = getOperationOptionsName(method, true);
  const lroOptions = {
    name: "updateIntervalInMs",
    type: "number",
    hasQuestionToken: true,
    docs: ["Delay to wait until next poll, in milliseconds."],
  };

  // Check if this operation supports both JSON and XML content types
  const bodyContentTypes = operation.operation.bodyParam?.contentTypes ?? [];
  const isDualFormat = hasDualFormatSupport(bodyContentTypes);

  // Content type option for dual-format operations
  const contentTypeOption = {
    name: "contentType",
    type: "string",
    hasQuestionToken: true,
    docs: [
      'The content type for the request body. Defaults to "application/json". Use "application/xml" for XML serialization.',
    ],
  };

  // handle optional body parameter
  // if (operation.operation.bodyParam?.optional === true) {
  //   options.push(operation.operation.bodyParam);
  // }
  const operationOptionsReference = resolveReference(dependencies.OperationOptions);

  // Build the additional options array
  const additionalOptions: {
    name: string;
    type: string;
    hasQuestionToken: boolean;
    docs: string[];
  }[] = [];
  if (isLroOnlyOperation(operation) || isLroAndPagingOperation(operation)) {
    additionalOptions.push(lroOptions);
  }
  if (isDualFormat) {
    additionalOptions.push(contentTypeOption);
  }

  const operationOptionsInterface: InterfaceDeclarationStructure = {
    kind: StructureKind.Interface,
    name,
    isExported: true,
    extends: [operationOptionsReference],
    properties: additionalOptions.concat(
      options.map((p) => {
        return {
          docs: getInputDocs(p.type, p.doc),
          hasQuestionToken: true,
          type: getTypeExpression(context, p.type, { isOptional: true }),
          name: normalizeSdkName(p, NameType.Parameter),
        };
      }),
    ),
    docs: [`Optional parameters.`],
  };
  addDeclaration(sourceFile, operationOptionsInterface, refkey(method[1], "operationOptions"), {
    isInternal: operation.access === "internal",
  });
}

/**
 * This function creates a map of operation file path to operation names.
 */
export function buildLroDeserDetailMap(
  context: SdkContext,
  client: SdkClientType<SdkServiceOperation>,
) {
  const map = new Map<string, OperationPathAndDeserDetails[]>();
  const existingNames = new Set<string>();
  const methodMap = getPublicMethodHierarchiesMap(context, client);
  for (const [prefixKey, operations] of methodMap) {
    const prefixes = prefixKey.split("/");
    const lroOperations = operations.filter((o) => isLroOnlyOperation(o));
    // skip this operation group if it has no LRO operations
    if (lroOperations.length === 0) {
      continue;
    }

    const operationFileName =
      prefixes.length > 0 && prefixKey !== ""
        ? `${prefixes
            .map((hierarchy) => {
              return normalizeName(hierarchy, NameType.File);
            })
            .join("/")}/operations`
        : // When the program has no operation groups defined all operations are put
          // into a nameless operation group. We'll call this operations.
          "operations";
    map.set(
      `./api/${operationFileName}.js`,
      lroOperations.map((o) => {
        const { name } = getOperationName(o, context, prefixes);
        const deserName = `_${name}Deserialize`;
        let renamedDeserName = undefined;
        if (existingNames.has(deserName)) {
          const newName = `${name}Deserialize${normalizeName(
            operationFileName.split("/").slice(0, -1).join("_"),
            NameType.Interface,
          )}`;
          renamedDeserName = `_${newName}`;
        }
        existingNames.add(deserName);
        const operationMetadataName = hasLroOperationMetadata(o)
          ? `_${name}GetOperationMetadata`
          : undefined;
        return {
          path: `${o.operation.verb.toUpperCase()} ${o.operation.path}`,
          expectedStatusesExpression: getExpectedStatuses(o),
          deserName,
          renamedDeserName,
          operationMetadataName,
          renamedOperationMetadataName:
            operationMetadataName && renamedDeserName
              ? `_${name}GetOperationMetadata${normalizeName(
                  operationFileName.split("/").slice(0, -1).join("_"),
                  NameType.Interface,
                )}`
              : undefined,
        };
      }),
    );
  }
  return map;
}
