import type {
  SdkClientType,
  SdkServiceOperation,
} from "@azure-tools/typespec-client-generator-core";
import {
  type FunctionDeclarationStructure,
  type InterfaceDeclarationStructure,
  type OptionalKind,
  type PropertySignatureStructure,
  SourceFile,
  StructureKind,
} from "ts-morph";
import { addDeclaration } from "../../framework/declaration.js";
import { resolveReference } from "../../framework/reference.js";
import { refkey } from "../../framework/refkey.js";
import { getClientModuleInfo } from "../../utils/client-utils.js";
import type { SdkContext } from "../../utils/interfaces.js";
import { NameType, normalizeName, normalizeSdkName, type SdkName } from "../../utils/name-utils.js";
import type { ServiceOperation } from "../../utils/operation-util.js";
import { AzurePollingDependencies } from "../external-dependencies.js";
import { PagingHelpers, SimplePollerHelpers } from "../static-helpers-metadata.js";
import { getClassicalLayerPrefix } from "./naming-helpers.js";
import { getOperationFunction } from "./operation-helpers.js";

interface OperationDeclarationInfo {
  // the operation function
  declaration: OptionalKind<FunctionDeclarationStructure>;
  operation: ServiceOperation;
  // the refkey of the operation declaration
  declarationRefKey: string | undefined;
  // the default is false
  isLro?: boolean;
  // only set when isLro is true
  lroFinalReturnType?: string;
  lroOperationStateType?: string;
  // set to true for LRO+Paging operations
  isLroPaging?: boolean;
  // only set when isLroPaging is true
  lropagingFinalReturnType?: string;
}
export function getPagingLROMethodName(operationName: string) {
  let initialOperationName = normalizeName(operationName, NameType.Operation);
  if (initialOperationName.indexOf("list") === 0) {
    initialOperationName = initialOperationName.replace("list", "");
  } else if (initialOperationName.indexOf("get") === 0) {
    initialOperationName = initialOperationName.replace("get", "");
  } else {
    initialOperationName = normalizeName(initialOperationName, NameType.Class);
  }
  return `beginList_${initialOperationName}_andWait`;
}
export function getClassicalOperation(
  dpgContext: SdkContext,
  clientMap: [string[], SdkClientType<SdkServiceOperation>],
  classicFile: SourceFile,
  operationGroup: [SdkName[], ServiceOperation[]],
  layer: number = operationGroup[0].length - 1,
) {
  const prefixes = operationGroup[0];
  const operations = operationGroup[1];
  const client = clientMap[1];
  const { clientName } = getClientModuleInfo(clientMap);
  const hasClientContextImport = classicFile.getImportDeclarations().filter((i) => {
    return (
      i.getModuleSpecifierValue() ===
      `${"../".repeat(layer + 2)}api/${normalizeName(clientName, NameType.File)}.js`
    );
  });
  if (!hasClientContextImport || hasClientContextImport.length === 0) {
    classicFile.addImportDeclaration({
      namedImports: [clientName],
      moduleSpecifier: `${"../".repeat(layer + 2)}api/${normalizeName(
        clientName,
        NameType.File,
      )}.js`,
    });
  }

  const operationDeclarationMap = new Map<
    OptionalKind<FunctionDeclarationStructure>,
    OperationDeclarationInfo | undefined
  >();
  const operationDeclarations: OptionalKind<FunctionDeclarationStructure>[] = operations.map(
    (operation) => {
      const declaration = getOperationFunction(dpgContext, [prefixes, operation], clientName);
      operationDeclarationMap.set(declaration, {
        declaration,
        operation,
        declarationRefKey: resolveReference(refkey(operation, "api")),
        isLro: declaration.isLro,
        lroFinalReturnType: declaration.lroFinalReturnType,
        lroOperationStateType: declaration.lroOperationStateType,
        isLroPaging: declaration.isLroPaging,
        lropagingFinalReturnType: declaration.lropagingFinalReturnType,
      });
      return declaration;
    },
  );

  const interfaceNamePrefix = getClassicalLayerPrefix(prefixes, NameType.Interface, "", layer);
  const interfaceName = `${interfaceNamePrefix}Operations`;
  const nextLayerInterfaceName = `${getClassicalLayerPrefix(
    prefixes,
    NameType.Interface,
    "",
    layer + 1,
  )}Operations`;
  const existInterface = classicFile
    .getInterfaces()
    .filter((i) => i.getName() === interfaceName)[0];
  const properties: OptionalKind<PropertySignatureStructure>[] = [];
  if (layer !== prefixes.length - 1) {
    const name = normalizeSdkName(
      (layer === prefixes.length - 1 ? prefixes[layer] : prefixes[layer + 1]) ?? { name: "" },
      NameType.Property,
    );
    if (
      !properties.some((x) => x.name === name) &&
      !(existInterface && existInterface.getProperty(name))
    ) {
      properties.push({
        kind: StructureKind.PropertySignature,
        name,
        docs: [`The ${name} operation group.`],
        type: resolveReference(
          refkey(client, nextLayerInterfaceName, layer + 1, "classicOperations"),
        ),
      });
    }
  } else {
    operationDeclarations.forEach((d) => {
      const operationInfo = operationDeclarationMap.get(d);
      const paramStr = d.parameters
        ?.filter((p) => p.name !== "context")
        .map(
          (p) =>
            p.name +
            (p.type?.toString().endsWith("operationOptions__") || p.hasQuestionToken ? "?" : "") +
            ": " +
            p.type,
        )
        .join(",");
      // add the operation method signature
      properties.push({
        kind: StructureKind.PropertySignature,
        name: getClassicalMethodName(d),
        type: `(${paramStr}) => ${d.returnType}`,
        docs: d.docs,
      });
      // add LRO helper methods if applicable
      if (
        dpgContext.emitterOptions?.compatibilityLro &&
        (operationInfo?.isLro || operationInfo?.isLroPaging)
      ) {
        const operationStateReference = resolveReference(AzurePollingDependencies.OperationState);
        const simplePollerLikeReference = resolveReference(SimplePollerHelpers.SimplePollerLike);
        const beginName = `begin_${getClassicalMethodName(d)}`;
        const beginAndWaitName = `${beginName}_andWait`;

        if (operationInfo?.isLroPaging) {
          // LRO+Paging operation
          const returnType = operationInfo?.lropagingFinalReturnType ?? "void";
          const pagedAsyncIterableIteratorReference = resolveReference(
            PagingHelpers.PagedAsyncIterableIterator,
          );
          const beginListAndWaitName = getPagingLROMethodName(getClassicalMethodName(d));
          properties.push({
            kind: StructureKind.PropertySignature,
            name: `${normalizeName(beginListAndWaitName, NameType.Method)}`,
            type: `(${paramStr}) => ${pagedAsyncIterableIteratorReference}<${returnType}>`,
            docs: [`@deprecated use ${getClassicalMethodName(d)} instead`],
          });
        } else {
          // Regular LRO operation
          const returnType = operationInfo?.lroFinalReturnType ?? "void";
          properties.push({
            kind: StructureKind.PropertySignature,
            name: `${normalizeName(beginName, NameType.Method)}`,
            type: `(${paramStr}) => Promise<${simplePollerLikeReference}<${operationInfo?.lroOperationStateType ?? `${operationStateReference}<${returnType}>`}, ${returnType}>>`,
            docs: [`@deprecated use ${getClassicalMethodName(d)} instead`],
          });
          properties.push({
            kind: StructureKind.PropertySignature,
            name: `${normalizeName(beginAndWaitName, NameType.Method)}`,
            type: `(${paramStr}) => Promise<${returnType}>`,
            docs: [`@deprecated use ${getClassicalMethodName(d)} instead`],
          });
        }
      }
    });
  }
  if (existInterface) {
    existInterface.addProperties([...properties]);
  } else {
    const interfaceDeclaration: InterfaceDeclarationStructure = {
      kind: StructureKind.Interface,
      name: interfaceName,
      isExported: true,
      properties,
      docs: [`Interface representing a ${interfaceNamePrefix} operations.`],
    };
    addDeclaration(
      classicFile,
      interfaceDeclaration,
      refkey(client, interfaceName, layer, "classicOperations"),
    );
  }

  const functionName = `_get${getClassicalLayerPrefix(prefixes, NameType.Interface, "", layer)}`;
  if (layer === prefixes.length - 1) {
    const functionDeclaration: FunctionDeclarationStructure = {
      kind: StructureKind.Function,
      name: functionName,
      isExported: false,
      parameters: [
        {
          name: "context",
          type: clientName,
        },
      ],
      statements: `return {
        ${operationDeclarations
          .map((d) => {
            const operationInfo = operationDeclarationMap.get(d);
            const classicalParamStr = d.parameters
              ?.filter((p) => p.name !== "context")
              .map(
                (p) =>
                  p.name +
                  (p.type?.toString().endsWith("operationOptions__") || p.hasQuestionToken
                    ? "?"
                    : "") +
                  ": " +
                  p.type,
              )
              .join(",");
            const apiParamStr = [
              "context",
              ...[d.parameters?.map((p) => p.name).filter((p) => p !== "context")],
            ].join(",");
            const ret = [
              `${getClassicalMethodName(d)}: (${classicalParamStr}) => ${operationInfo?.declarationRefKey}(${
                apiParamStr
              })`,
            ];
            // add LRO helper methods if applicable
            if (
              dpgContext.emitterOptions?.compatibilityLro &&
              (operationInfo?.isLro || operationInfo?.isLroPaging)
            ) {
              const getSimplePollerReference = resolveReference(
                SimplePollerHelpers.getSimplePoller,
              );
              const beginName = `begin_${getClassicalMethodName(d)}`;
              const beginAndWaitName = `${beginName}_andWait`;
              const beginListAndWaitName = getPagingLROMethodName(getClassicalMethodName(d));

              if (operationInfo?.isLroPaging) {
                ret.push(
                  `${normalizeName(
                    beginListAndWaitName,
                    NameType.Method,
                  )}: (${classicalParamStr}) => {
                    return ${operationInfo?.declarationRefKey}(${apiParamStr});
                  }`,
                );
              } else {
                // Regular LRO operation
                ret.push(
                  `${normalizeName(beginName, NameType.Method)}: async (${classicalParamStr}) => {
                    const poller = ${operationInfo?.declarationRefKey}(${apiParamStr});
                    await poller.submitted();
                    return ${getSimplePollerReference}(poller);
                  }`,
                );
                ret.push(
                  `${normalizeName(
                    beginAndWaitName,
                    NameType.Method,
                  )}: async (${classicalParamStr}) => {
                    return await ${operationInfo?.declarationRefKey}(${apiParamStr});
                  }`,
                );
              }
            }
            return ret.join(",");
          })
          .join(",")}
      }`,
    };
    addDeclaration(
      classicFile,
      functionDeclaration,
      refkey(client, functionName, layer, "getClassicOperation"),
    );
  }

  const operationFunctionName = `_get${getClassicalLayerPrefix(
    prefixes,
    NameType.Interface,
    "",
    layer,
  )}Operations`;
  const nextLayerOperationFunctionName = `_get${getClassicalLayerPrefix(
    prefixes,
    NameType.Interface,
    "",
    layer + 1,
  )}Operations`;
  const existFunction = classicFile
    .getFunctions()
    .filter((f) => f.getName() === operationFunctionName)[0];
  if (existFunction) {
    const returnStatement = existFunction.getBodyText();
    if (returnStatement) {
      let statement: string | undefined = undefined;
      if (layer !== prefixes.length - 1) {
        const name = normalizeSdkName(prefixes[layer + 1] ?? { name: "FIXME" }, NameType.Property);

        // HACK: check if the statement includes a group of this name already to prevent an operation group appearing multiple times
        // TODO: would be good to refactor so that we have an intermediate data structure before generating the return statement
        if (!returnStatement.includes(`${name}:`)) {
          statement = `,
          ${normalizeSdkName(
            prefixes[layer + 1] ?? { name: "FIXME" },
            NameType.Property,
          )}: ${resolveReference(refkey(client, nextLayerOperationFunctionName, layer + 1, "getClassicOperations"))}(context)}`;
        }
      } else {
        statement = `,
      ...${resolveReference(refkey(client, nextLayerOperationFunctionName, layer + 1, "getClassicOperations"))}(context)}`;
      }

      if (statement) {
        const newReturnStatement = returnStatement.replace(/}$/, statement);
        existFunction.setBodyText(newReturnStatement);
      }
    }
  } else {
    const functions: FunctionDeclarationStructure = {
      kind: StructureKind.Function,
      name: operationFunctionName,
      isExported: true,
      parameters: [
        {
          name: "context",
          type: clientName,
        },
      ],
      returnType: resolveReference(refkey(client, interfaceName, layer, "classicOperations")),
      statements:
        layer !== prefixes.length - 1
          ? `return {
            ${normalizeSdkName(
              prefixes[layer + 1] ?? { name: "FIXME" },
              NameType.Property,
            )}: ${resolveReference(refkey(client, nextLayerOperationFunctionName, layer + 1, "getClassicOperations"))}(context)
      }`
          : `return {
        ...${resolveReference(refkey(client, functionName, layer, "getClassicOperation"))}(context)
      }`,
    };
    addDeclaration(
      classicFile,
      functions,
      refkey(client, operationFunctionName, layer, "getClassicOperations"),
    );
  }

  function getClassicalMethodName(
    declaration: OptionalKind<FunctionDeclarationStructure> & {
      propertyName?: string;
    },
  ) {
    const operationInfo = operationDeclarationMap.get(declaration);
    const name =
      operationInfo?.operation.oriName ?? declaration.propertyName ?? declaration.name ?? "FIXME";
    return normalizeSdkName(operationInfo?.operation ?? { name }, NameType.Method, {
      nameOverride: name,
    });
  }
}
