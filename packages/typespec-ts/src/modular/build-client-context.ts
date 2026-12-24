import {
  buildGetClientCredentialParam,
  buildGetClientEndpointParam,
  buildGetClientOptionsParam,
  getClientParameterName,
  getClientParameters,
  getClientParametersDeclaration,
} from "./helpers/client-helpers.js";
import type { ModularEmitterOptions } from "./interfaces.js";

import type {
  SdkClientType,
  SdkCredentialParameter,
  SdkEndpointParameter,
  SdkHttpParameter,
  SdkMethodParameter,
  SdkServiceOperation,
} from "@azure-tools/typespec-client-generator-core";
import { NoTarget } from "@typespec/compiler";
import { SourceFile } from "ts-morph";
import { useContext } from "../context-manager.js";
import { useDependencies } from "../framework/hooks/use-dependencies.js";
import { resolveReference } from "../framework/reference.js";
import { refkey } from "../framework/refkey.js";
import { reportDiagnostic } from "../lib.js";
import { getClientModuleInfo } from "../utils/client-utils.js";
import type { SdkContext } from "../utils/interfaces.js";
import { NameType, normalizeName } from "../utils/name-utils.js";
import { buildEnumTypes, getApiVersionEnum } from "./emit-models.js";
import { getDocsFromDescription, getInputDocs } from "./helpers/docs-helpers.js";
import { getClassicalClientName, getClientName } from "./helpers/naming-helpers.js";
import {
  emitOrReuseServiceAudienceEnum,
  getClientServiceConfigurations,
} from "./helpers/service-configuration-helpers.js";
import { CloudSettingHelpers } from "./static-helpers-metadata.js";
import { getTypeExpression } from "./type-expressions/get-type-expression.js";

/**
 * This function gets the path of the file containing the modular client context
 */
export function getClientContextPath(
  clientMap: [string[], SdkClientType<SdkServiceOperation>],
  emitterOptions: ModularEmitterOptions,
): string {
  const [_, client] = clientMap;
  const { subfolder } = getClientModuleInfo(clientMap);
  const name = getClientName(client);
  const srcPath = emitterOptions.modularOptions.sourceRoot;
  const contentPath = `${srcPath}/${
    subfolder && subfolder !== "" ? subfolder + "/" : ""
  }api/${normalizeName(name, NameType.File)}Context.ts`;
  return contentPath;
}

/**
 * This function creates the file containing the modular client context
 */
export function buildClientContext(
  dpgContext: SdkContext,
  clientMap: [string[], SdkClientType<SdkServiceOperation>],
  emitterOptions: ModularEmitterOptions,
): SourceFile {
  const project = useContext("outputProject");
  const dependencies = useDependencies();
  const [hierarchy, client] = clientMap;
  const name = getClientName(client);
  const { clientName } = getClientModuleInfo(clientMap);
  const requiredParams = getClientParametersDeclaration(client, dpgContext, {
    onClientOnly: false,
    requiredOnly: true,
    apiVersionAsRequired: true,
  });
  const clientContextFile = project.createSourceFile(
    getClientContextPath(clientMap, emitterOptions),
  );

  const classicalClientName = getClassicalClientName(client);
  const serviceConfigs = getClientServiceConfigurations(client, dpgContext);

  // Get all client parameters (both required and optional) for the interface
  const requiredInterfaceProperties = getClientParameters(client, dpgContext, {
    onClientOnly: false,
    requiredOnly: true,
  })
    .filter((p) => {
      const clientParamName = getClientParameterName(p);
      return clientParamName !== "endpointParam" && clientParamName !== "credential";
    })
    .map((p) => {
      return {
        name: getClientParameterName(p),
        type: getTypeExpression(dpgContext, p.type),
        hasQuestionToken: false,
        docs: getDocsWithKnownVersion(dpgContext, p),
      };
    });

  // Collect names of required properties to avoid duplicates
  const requiredPropertyNames = new Set(requiredInterfaceProperties.map((p) => p.name));

  const optionalInterfaceProperties = getClientParameters(client, dpgContext, {
    onClientOnly: false,
    optionalOnly: true,
  })
    .filter((p) => {
      const clientParamName = getClientParameterName(p);
      return (
        clientParamName !== "endpointParam" &&
        clientParamName !== "credential" &&
        clientParamName !== "endpoint" &&
        !requiredPropertyNames.has(clientParamName) // Avoid duplicating required properties
      );
    })
    .map((p) => {
      return {
        name: getClientParameterName(p),
        type: getTypeExpression(dpgContext, p.type),
        hasQuestionToken: true,
        docs: getDocsWithKnownVersion(dpgContext, p),
      };
    });

  clientContextFile.addInterface({
    isExported: true,
    name: `${clientName}`,
    extends: [resolveReference(dependencies.Client)],
    docs: getDocsFromDescription(client.doc?.trim() || `The client context for ${name}.`),
    properties: [...requiredInterfaceProperties, ...optionalInterfaceProperties],
  });

  const credentialsEnabled = emitterOptions.options.addCredentials !== false;
  if (serviceConfigs?.knownAudienceEnumName && credentialsEnabled) {
    emitOrReuseServiceAudienceEnum(project, clientContextFile, serviceConfigs, classicalClientName);
  }

  const propertiesInOptions = getClientParameters(client, dpgContext, {
    optionalOnly: true,
  })
    .filter(
      (p) =>
        getClientParameterName(p) !== "endpoint" &&
        !(
          serviceConfigs?.defaultEndpointUrl !== undefined &&
          getClientParameterName(p) === "endpointParam"
        ),
    )
    .map((p) => {
      return {
        name: getClientParameterName(p),
        type:
          p.name.toLowerCase() === "apiversion" ? "string" : getTypeExpression(dpgContext, p.type),
        hasQuestionToken: true,
        docs: getDocsWithKnownVersion(dpgContext, p),
      };
    });
  if (dpgContext.arm) {
    propertiesInOptions.push({
      name: "cloudSetting",
      type: `${resolveReference(CloudSettingHelpers.AzureSupportedClouds)}`,
      hasQuestionToken: true,
      docs: [`Specifies the Azure cloud environment for the client.`],
    });
  }
  // check if we have duplication options
  const existingOptionNames = new Set<string>();
  for (const property of propertiesInOptions) {
    if (existingOptionNames.has(property.name)) {
      reportDiagnostic(dpgContext.program, {
        code: "parameter-name-conflict",
        format: { parameterName: property.name },
        target: NoTarget,
      });
    }
    existingOptionNames.add(property.name);
  }
  let hasAudienceOption = false;
  if (
    serviceConfigs?.knownAudienceEnumName &&
    credentialsEnabled &&
    !existingOptionNames.has("audience") &&
    !requiredParams.some((rp) => rp.name === "audience")
  ) {
    propertiesInOptions.push({
      name: "audience",
      type: "string",
      hasQuestionToken: true,
      docs: [
        `The Microsoft Entra audience to use for authentication. {@link ${serviceConfigs.knownAudienceEnumName}} can be used interchangeably with audience.`,
      ],
    });
    existingOptionNames.add("audience");
    hasAudienceOption = true;
  }
  clientContextFile.addInterface({
    name: `${classicalClientName}OptionalParams`,
    isExported: true,
    extends: [resolveReference(dependencies.ClientOptions)],
    properties: propertiesInOptions,
    docs: ["Optional parameters for the client."],
  });

  // TODO use binder here
  clientContextFile.addImportDeclaration({
    moduleSpecifier: "../".repeat(hierarchy.length + 1) + "logger.js",
    namedImports: ["logger"],
  });

  if (hasAudienceOption) {
    clientContextFile.addFunction({
      name: "resolveAudienceScope",
      parameters: [{ name: "audience", type: "string" }],
      returnType: "string",
      statements: [
        `if (audience.endsWith("/.default")) {
          return audience;
        }`,
        `let end = audience.length;`,
        `while (end > 0 && audience.charCodeAt(end - 1) === 47) {
          end--;
        }`,
        `return \`\${audience.slice(0, end)}/.default\`;`,
      ],
    });
  }

  const factoryFunction = clientContextFile.addFunction({
    docs: getDocsFromDescription(client.doc?.trim() || `Creates a ${name} client context.`),
    name: `create${name}`,
    returnType: `${clientName}`,
    parameters: getClientParametersDeclaration(client, dpgContext, {
      onClientOnly: false,
      requiredOnly: true,
    }),
    isExported: true,
  });

  const { endpointParamName: endpointParam, assignedOptionalParams } = buildGetClientEndpointParam(
    factoryFunction,
    dpgContext,
    client,
    serviceConfigs,
  );
  const hasCustomHttpAuth = Boolean(
    serviceConfigs?.defaultCustomHttpAuthHeaderName &&
    serviceConfigs?.defaultCustomHttpAuthSharedKeyPrefix,
  );
  const isKeyCredentialExpr =
    hasCustomHttpAuth && credentialsEnabled
      ? resolveReference(dependencies.isKeyCredential)
      : undefined;
  const credentialParam = buildGetClientCredentialParam(
    client,
    emitterOptions,
    serviceConfigs,
    isKeyCredentialExpr,
  );

  // Get api version param early so we can use its name when building options
  const apiVersionParam = getClientParameters(client, dpgContext).find((x) => x.isApiVersionParam);
  const apiVersionParamName = apiVersionParam ? getClientParameterName(apiVersionParam) : undefined;

  const optionsParam = buildGetClientOptionsParam(
    factoryFunction,
    emitterOptions,
    endpointParam,
    apiVersionParamName,
    serviceConfigs
      ? {
          serviceConfigs,
          hasAudienceOption,
        }
      : undefined,
  );

  factoryFunction.addStatements(
    `const clientContext = ${resolveReference(
      dependencies.getClient,
    )}(${endpointParam}, ${credentialParam}, ${optionsParam});`,
  );

  const { customHttpAuthHeaderName, customHttpAuthSharedKeyPrefix } = emitterOptions.options;

  if (serviceConfigs && hasCustomHttpAuth && credentialsEnabled) {
    const credParam = client.clientInitialization.parameters.find(
      (x): x is SdkCredentialParameter => x.kind === "credential",
    );
    const credVarName = credParam ? getClientParameterName(credParam) : "credential";
    factoryFunction.addStatements(`
      if (${resolveReference(dependencies.isKeyCredential)}(${credVarName})) {
        clientContext.pipeline.addPolicy({
          name: "customKeyCredentialPolicy",
          sendRequest(request, next) {
            request.headers.set(${JSON.stringify(serviceConfigs.defaultCustomHttpAuthHeaderName)}, ${JSON.stringify(`${serviceConfigs.defaultCustomHttpAuthSharedKeyPrefix} `)} + ${credVarName}.key);
            return next(request);
          }
        });
      }
      `);
  } else if (!serviceConfigs && customHttpAuthHeaderName && customHttpAuthSharedKeyPrefix) {
    factoryFunction.addStatements(`
      if(${resolveReference(dependencies.isKeyCredential)}(credential)) {
        clientContext.pipeline.addPolicy({ 
          name: "customKeyCredentialPolicy",
          sendRequest(request, next) {
            request.headers.set("${customHttpAuthHeaderName}", "${customHttpAuthSharedKeyPrefix} " + credential.key);
            return next(request);
          }
        });
      }
      `);
  }

  let apiVersionStatement = ``;
  const endpointParameter = getClientParameters(client, dpgContext, {
    onClientOnly: false,
    requiredOnly: true,
    skipEndpointTemplate: true,
  }).find((x) => x.kind === "endpoint");
  if (apiVersionParam) {
    const templateArguments =
      endpointParameter && endpointParameter.type.kind === "endpoint"
        ? endpointParameter.type.templateArguments
        : endpointParameter && endpointParameter.type.kind === "union"
          ? endpointParameter.type.variantTypes[0]?.templateArguments
          : [];
    const apiVersionInEndpoint =
      templateArguments && templateArguments.find((p) => p.isApiVersionParam);
    if (
      !apiVersionInEndpoint &&
      !(apiVersionParamName && assignedOptionalParams?.has(apiVersionParamName)) &&
      apiVersionParam.clientDefaultValue
    ) {
      apiVersionStatement += `const ${apiVersionParamName} = options.${apiVersionParamName};`;
    }
  } else {
    apiVersionStatement += `
        if (options.apiVersion) {
          logger.warning("This client does not support client api-version, please change it at the operation level");
        }`;
  }
  factoryFunction.addStatements(apiVersionStatement);

  const contextRequiredParam = requiredParams.filter(
    (p) => p.name !== "endpointParam" && p.name !== "credential" && p.name !== "options",
  );

  // Collect names of required parameters to avoid duplicates
  const requiredParamNames = new Set(contextRequiredParam.map((p) => p.name));

  // Also include optional parameters from clientInitialization that should be passed through
  const contextOptionalParams = getClientParameters(client, dpgContext, {
    optionalOnly: true,
    onClientOnly: false,
  }).filter((p) => {
    const clientParamName = getClientParameterName(p);
    return (
      clientParamName !== "endpointParam" &&
      clientParamName !== "credential" &&
      clientParamName !== "endpoint" &&
      !requiredParamNames.has(clientParamName) // Avoid duplicating required parameters
    );
  });

  // Build context params, checking if param was already assigned as a required param
  const allContextParams = [
    ...contextRequiredParam.map((p) => p.name),
    ...contextOptionalParams.map((p) => {
      const clientParamName = getClientParameterName(p);
      // If this param was already assigned (e.g., as a required param or in endpoint building), use the value directly
      // Otherwise, get it from options
      if (
        requiredParamNames.has(clientParamName) ||
        (assignedOptionalParams && assignedOptionalParams.has(clientParamName))
      ) {
        return clientParamName;
      }
      return `${clientParamName}: options.${clientParamName}`;
    }),
  ];

  if (allContextParams.length) {
    factoryFunction.addStatements(
      `return { ...clientContext, ${allContextParams.join(", ")}} as ${clientName};`,
    );
  } else {
    factoryFunction.addStatements(`return clientContext;`);
  }

  clientContextFile.fixMissingImports({}, { importModuleSpecifierEnding: "js" });

  clientContextFile.fixUnusedIdentifiers();
  return clientContextFile;
}

function getDocsWithKnownVersion(
  dpgContext: SdkContext,
  param: SdkMethodParameter | SdkEndpointParameter | SdkCredentialParameter | SdkHttpParameter,
) {
  const docs = getInputDocs(param.type, param.doc);
  if (param.name.toLowerCase() !== "apiversion") {
    return docs;
  }
  const apiVersionEnum = getApiVersionEnum(dpgContext);
  if (apiVersionEnum) {
    const [_, knownValuesEnum] = buildEnumTypes(dpgContext, apiVersionEnum, true);
    docs.push(
      `Known values of {@link ${resolveReference(refkey(knownValuesEnum.name, "knownValues"))}} that the service accepts.`,
    );
  }
  return docs;
}
