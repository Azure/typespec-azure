/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as go from "../../codemodel/index.js";
import * as naming from "../../naming/naming.js";
import { CodegenError } from "./errors.js";
import * as helpers from "./helpers.js";
import { ImportManager } from "./imports.js";
import { createRequestHandler } from "./request-handler.js";
import { createResponseHandler } from "./response-handler.js";
import { Scope } from "./scope.js";

// represents the generated content for an operation group
export class OperationGroupContent {
  readonly name: string;
  readonly content: string;

  constructor(name: string, content: string) {
    this.name = name;
    this.content = content;
  }
}

/**
 * Creates the content for all the *_client.go files.
 *
 * @param pkg contains the package content
 * @param target the codegen target for the module
 * @param options the emitter options
 * @returns the text for the files or the empty string
 */
export function generateOperations(
  pkg: go.PackageContent,
  target: go.CodeModelType,
  options: go.Options,
): Array<OperationGroupContent> {
  // generate protocol operations
  const operations = new Array<OperationGroupContent>();
  if (pkg.clients.length === 0) {
    return operations;
  }
  const azureARM = target === "azure-arm";
  for (const client of pkg.clients) {
    // the list of packages to import
    const imports = new ImportManager(pkg);
    if (client.methods.length > 0) {
      // add standard imports for clients with methods.
      // clients that are purely hierarchical (i.e. having no APIs) won't need them.
      imports.add("net/http");
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/policy");
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime");
    }

    imports.add(
      azureARM
        ? "github.com/Azure/azure-sdk-for-go/sdk/azcore/arm"
        : "github.com/Azure/azure-sdk-for-go/sdk/azcore",
    );

    // generate client type
    let clientText = helpers.formatDocComment(client.docs);
    clientText += "// Don't use this type directly, use ";
    if (client.instance?.kind === "constructable" && client.instance.constructors.length === 1) {
      clientText += `${client.instance.constructors[0].name}() instead.\n`;
    } else if (client.parent) {
      // find the accessor method
      let accessorMethod: string | undefined;
      for (const clientAccessor of client.parent.clientAccessors) {
        if (clientAccessor.returns === client) {
          accessorMethod = clientAccessor.name;
          break;
        }
      }
      if (!accessorMethod) {
        throw new CodegenError(
          "InternalError",
          `didn't find accessor method for client ${client.name} on parent client ${client.parent.name}`,
        );
      }
      clientText += `[${client.parent.name}.${accessorMethod}] instead.\n`;
    } else {
      clientText += "a constructor function instead.\n";
    }

    if (client.apiVersions.length > 0) {
      clientText += `//\n// Generated from API version`;
      if (client.apiVersions.length > 1) {
        clientText += `s ${client.apiVersions
          .map((v) => v.literal.literal)
          .sort()
          .join(", ")}\n`;
      } else {
        clientText += ` ${client.apiVersions[0].literal.literal}\n`;
      }
    }

    const indent = new helpers.Indentation();

    clientText += `type ${client.name} struct {\n`;
    clientText += `${indent.get()}internal *${azureARM ? "arm" : "azcore"}.Client\n`;

    // check for any optional host params
    const optionalParams = new Array<go.ClientParameter>();

    const isParamPointer = function (param: go.ClientParameter): boolean {
      // for client params, only optional and flag types are passed by pointer
      return param.style === "flag" || param.style === "optional";
    };

    // now emit any client params (non parameterized host params case)
    if (client.parameters.length > 0) {
      const addedGroups = new Set<string>();
      for (const clientParam of client.parameters) {
        if (go.isLiteralParameter(clientParam.style)) {
          continue;
        }
        if (clientParam.group) {
          if (!addedGroups.has(clientParam.group.groupName)) {
            clientText += `${indent.get()}${naming.uncapitalize(clientParam.group.groupName)} ${!isParamPointer(clientParam) ? "" : "*"}${clientParam.group.groupName}\n`;
            addedGroups.add(clientParam.group.groupName);
          }
          continue;
        }
        clientText += `${indent.get()}${clientParam.name} `;
        if (!isParamPointer(clientParam)) {
          clientText += `${go.getTypeDeclaration(clientParam.type, client.pkg)}\n`;
        } else {
          clientText += `${helpers.formatParameterTypeName(client.pkg, clientParam)}\n`;
        }
        if (!go.isRequiredParameter(clientParam.style)) {
          optionalParams.push(clientParam);
        }
      }
    }

    // end of client definition
    clientText += "}\n\n";

    clientText += generateConstructors(client, target, imports, indent);

    // generate client accessors and operations
    let opText = "";
    for (const clientAccessor of client.clientAccessors) {
      imports.addForType(clientAccessor.returns);
      const subClientDecl = go.getTypeDeclaration(clientAccessor.returns, pkg);
      // the params are named after the sub-client's fields but must not collide with the receiver
      const scope = Scope.forFunction(client.pkg, ["client"]);
      const accessorParams = new Array<string>();
      const initFields = new Array<string>("internal: client.internal");
      for (const param of clientAccessor.parameters) {
        imports.addForType(param.type);
        const local = scope.declare(param.name, `${param.name}Param`);
        accessorParams.push(`${local} ${go.getTypeDeclaration(param.type, client.pkg)}`);
        // by convention, the client accessor params have the
        // same name as their corresponding client fields.
        initFields.push(`${param.name}: ${local}`);
      }
      opText += helpers.formatDocComment(clientAccessor.docs);
      opText += `func (client *${client.name}) ${clientAccessor.name}(${accessorParams.join(", ")}) *${subClientDecl} {\n`;
      opText += `${indent.get()}return &${subClientDecl}{\n`;

      // accessor params and client fields are mutually exclusive
      // so we don't need to worry about potentials for duplication.
      for (const param of client.parameters) {
        if (go.isLiteralParameter(param.style)) {
          continue;
        } else if (clientAccessor.returns.parameters.some((p) => p.name === param.name)) {
          // only propagate ctor params that are common between parent/child
          initFields.push(`${param.name}: client.${param.name}`);
        }
      }

      initFields.sort();
      indent.push();
      for (const initField of initFields) {
        opText += `${indent.get()}${initField},\n`;
      }
      indent.pop();
      opText += `${indent.get()}}\n}\n\n`;
    }

    const nextPageMethods = new Array<go.NextPageMethod>();
    for (const method of client.methods) {
      // protocol creation can add imports to the list so
      // it must be done before the imports are written out
      if (go.isLROMethod(method)) {
        // generate Begin method
        opText += generateLROBeginMethod(method, options, imports, indent);
      }

      opText += generateOperation(method, options, imports, indent);

      if (method.kind === "sseMethod") {
        opText += generateSseOperation(method, imports, indent);
      }

      opText += createRequestHandler(azureARM, method, imports, indent);
      if (method.kind !== "lroMethod" && needsResponseHandler(method)) {
        opText += createResponseHandler(method, imports, indent);
      }
      if (
        go.isPageableMethod(method) &&
        method.strategy?.kind === "nextLink" &&
        method.strategy.method &&
        !nextPageMethods.includes(method.strategy.method)
      ) {
        // track the next page methods to generate as multiple operations can use the same next page operation
        nextPageMethods.push(method.strategy.method);
      }
    }

    for (const method of nextPageMethods) {
      opText += createRequestHandler(azureARM, method, imports, indent);
    }

    // stitch it all together
    let text = helpers.contentPreamble(pkg);
    text += imports.text();
    text += clientText;
    text += opText;
    operations.push(new OperationGroupContent(client.name, text));
  }
  return operations;
}

/**
 * generates all modeled client constructors and client options types.
 * if there are no client constructors, the empty string is returned.
 *
 * @param client the client for which to generate constructors and the client options type
 * @param imports the import manager currently in scope
 * @returns the client constructor code or the empty string
 */
function generateConstructors(
  client: go.Client,
  type: go.CodeModelType,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  if (client.instance?.kind !== "constructable") {
    return "";
  }

  const clientOptions = client.instance.options;
  const clientManagedAPIVersion = client.instance.clientManagedAPIVersion;

  let ctorText = "";

  if (clientOptions.kind === "clientOptions") {
    // for non-ARM, the options type will always be a parameter group
    ctorText += `// ${clientOptions.name} contains the optional values for creating a [${client.name}].\n`;
    ctorText += `type ${clientOptions.name} struct {\n${indent.get()}azcore.ClientOptions\n`;
    for (const param of clientOptions.parameters) {
      if (go.isAPIVersionParameter(param)) {
        // we use azcore.ClientOptions.APIVersion
        continue;
      }
      imports.addForType(param.type);
      ctorText += helpers.formatDocCommentWithPrefix(naming.ensureNameCase(param.name), param.docs);
      if (go.isClientSideDefault(param.style)) {
        if (!param.docs.description && !param.docs.summary) {
          ctorText += "\n";
        }
        ctorText += `${indent.get()}${helpers.comment(`The default value is ${helpers.formatLiteralValue(helpers.getLiteralDefaultValue(param.style), false)}`, "// ")}.\n`;
      }
      ctorText += `${indent.get()}${naming.ensureNameCase(param.name)} ${param.type.kind === "ptr" ? "" : "*"}${go.getTypeDeclaration(param.type, client.pkg)}\n`;
    }
    ctorText += "}\n\n";
  }

  for (const constructor of client.instance.constructors) {
    const ctorParams = new Array<string>();
    const paramDocs = new Array<string>();

    // ctor params can also be present in the supplemental or cloud endpoint parameters
    const clientEndpoint =
      client.instance.endpoint?.kind === "clientEndpoint" ? client.instance.endpoint : undefined;
    const cloudEndpoint =
      client.instance.endpoint?.kind === "cloudEndpoint" ? client.instance.endpoint : undefined;
    const consolidatedCtorParams = helpers.getConsolidatedCtorParams(
      client.instance,
      constructor,
      type,
    );

    // the params keep their names, anything the constructor introduces yields to them.
    // a param's local can differ from its field's name so always use localFor().
    const scope = Scope.forFunction(client.pkg, []);
    const ctorLocals = new Map<string, string>();
    const requiredCtorParams = consolidatedCtorParams.filter((param) =>
      go.isRequiredParameter(param.style),
    );
    // the credential yields to the other params
    for (const ctorParam of [
      ...requiredCtorParams.filter((param) => param.kind !== "credentialParam"),
      ...requiredCtorParams.filter((param) => param.kind === "credentialParam"),
    ]) {
      const local = scope.declareFor(ctorParam, ctorParam.name, `${ctorParam.name}Param`);
      if (ctorParam.kind !== "credentialParam") {
        ctorLocals.set(ctorParam.name, local);
      }
    }
    const localFor = (param: go.ClientParameter): string =>
      scope.lookup(param) ?? ctorLocals.get(param.name) ?? param.name;
    for (const ctorParam of requiredCtorParams) {
      imports.addForType(ctorParam.type);
      ctorParams.push(
        `${localFor(ctorParam)} ${helpers.formatParameterTypeName(client.pkg, ctorParam)}`,
      );
      if (ctorParam.docs.summary || ctorParam.docs.description) {
        paramDocs.push(helpers.formatCommentAsBulletItem(localFor(ctorParam), ctorParam.docs));
      }
    }
    const options = scope.declare("options", "opts");
    const cl = scope.declare("cl");
    const err = scope.declare("err");
    const usesCloudConfig =
      !!cloudEndpoint ||
      (clientOptions.kind === "clientOptions" &&
        constructor.parameters.some(
          (param) => param.kind === "credentialParam" && param.type.kind === "tokenCredential",
        ));
    const cloudCfg = usesCloudConfig ? scope.declare("c") : "c";
    const ok = usesCloudConfig ? scope.declare("ok") : "ok";

    const emitProlog = function (
      optionsTypeName: string,
      tokenAuth: boolean,
      plOpts?: string,
    ): string {
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime");
      let bodyText = `${indent.get()}if ${options} == nil {\n`;
      bodyText += `${indent.push().get()}${options} = ${optionsTypeName}{}\n`;
      bodyText += `${indent.pop().get()}}\n`;
      let apiVersionConfig = "";
      // check if there's an api version parameter
      let apiVersionParam:
        | go.HeaderScalarParameter
        | go.PathScalarParameter
        | go.QueryScalarParameter
        | go.URIParameter
        | undefined;
      for (const param of consolidatedCtorParams) {
        // emit empty path param checks
        if (param.kind === "pathScalarParam") {
          if (!param.isApiVersion) {
            bodyText += helpers.emitEmptyPathParamCheck(
              param,
              "ctor",
              imports,
              indent,
              localFor(param),
            );
          }
        }

        switch (param.kind) {
          case "headerScalarParam":
          case "pathScalarParam":
          case "queryScalarParam":
          case "uriParam":
            if (param.isApiVersion) {
              apiVersionParam = param;
            }
        }
      }

      if (tokenAuth || cloudEndpoint) {
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/cloud");
        imports.add("fmt");
        imports.add("reflect");
        bodyText += `${indent.get()}if reflect.ValueOf(${options}.Cloud).IsZero() {\n`;
        bodyText += `${indent.push().get()}${options}.Cloud = cloud.AzurePublic\n`;
        bodyText += `${indent.pop().get()}}\n`;
        bodyText += `${indent.get()}${cloudCfg}, ${ok} := ${options}.Cloud.Services[ServiceName]\n`;
        bodyText += `${indent.get()}if !${ok} {\n`;
        bodyText += `${indent.push().get()}return nil, fmt.Errorf("provided Cloud field is missing configuration for %s", ServiceName)\n`;
        if (tokenAuth) {
          bodyText += `${indent.pop().get()}} else if ${cloudCfg}.Audience == "" {\n`;
          bodyText += `${indent.push().get()}return nil, fmt.Errorf("provided Cloud field is missing Audience for %s", ServiceName)\n`;
        }
        if (cloudEndpoint) {
          bodyText += `${indent.pop().get()}} else if ${cloudCfg}.Endpoint == "" {\n`;
          bodyText += `${indent.push().get()}return nil, fmt.Errorf("provided Cloud field is missing Endpoint for %s", ServiceName)\n`;
        }
        bodyText += `${indent.pop().get()}}\n`;
      }

      if (apiVersionParam) {
        let location: string;
        let name: string | undefined;
        if (clientManagedAPIVersion) {
          // the clients set the API version on each request. azcore's API version
          // policy is a no-op for APIVersionLocationPath regardless of where the
          // API version is actually sent, so we use it for all locations.
          location = "Path";
        } else {
          switch (apiVersionParam.kind) {
            case "headerScalarParam":
              location = "Header";
              name = apiVersionParam.headerName;
              break;
            case "pathScalarParam":
            case "uriParam":
              location = "Path";
              // name isn't used for the path case
              break;
            case "queryScalarParam":
              location = "QueryParam";
              name = apiVersionParam.queryParameter;
              break;
          }
        }

        indent.push(); // level 2 for PipelineOptions fields
        if (name) {
          indent.push(); // level 3 for APIVersionOptions fields
          name = `\n${indent.get()}Name: "${name}",`;
          indent.pop(); // back to level 2
        } else {
          name = "";
        }

        indent.push(); // level 3 for APIVersionOptions fields
        apiVersionConfig = `\n${indent.pop().get()}APIVersion: runtime.APIVersionOptions{${name}\n${indent.push().get()}Location: runtime.APIVersionLocation${location},\n${indent.pop().get()}},`;
        indent.pop(); // back to level 1
        if (!plOpts) {
          apiVersionConfig += "\n";
        }
      }
      bodyText += `${indent.get()}${cl}, ${err} := azcore.NewClient(moduleName, moduleVersion, runtime.PipelineOptions{${apiVersionConfig}${plOpts ?? ""}}, &${options}.ClientOptions)\n`;
      return bodyText;
    };

    // check if there's a credential parameter
    let credentialParam: go.ClientCredentialParameter | undefined;
    for (const param of constructor.parameters) {
      if (param.kind === "credentialParam") {
        credentialParam = param;
        break;
      }
    }

    let prolog: string;
    if (credentialParam) {
      const credential = localFor(credentialParam);
      switch (credentialParam.type.kind) {
        case "tokenCredential":
          imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore");
          paramDocs.push(
            helpers.formatCommentAsBulletItem(credential, {
              summary: "used to authorize requests. Usually a credential from azidentity.",
            }),
          );
          switch (clientOptions.kind) {
            case "clientOptions": {
              imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/policy");
              indent.push(); // level 2 for PipelineOptions fields
              indent.push(); // level 3 for BearerTokenOptions fields
              const tokenPolicyOpts = `&policy.BearerTokenOptions{\n${indent.get()}InsecureAllowCredentialWithHTTP: ${options}.InsecureAllowCredentialWithHTTP,\n${indent.pop().get()}}`;
              // we assume a single scope. this is enforced when adapting the data from tcgc
              const tokenPolicy = `\n${indent.get()}PerCall: []policy.Policy{\n${indent.get()}runtime.NewBearerTokenPolicy(${credential}, []string{${cloudCfg}.Audience + "${helpers.splitScope(credentialParam.type.scopes[0]).scope}"}, ${tokenPolicyOpts}),\n${indent.get()}},\n`;
              indent.pop(); // back to level 1
              prolog = emitProlog(
                go.getTypeDeclaration(clientOptions, client.pkg, true),
                true,
                tokenPolicy,
              );
              break;
            }
            case "armClientOptions":
              // this is the ARM case
              prolog = "";
              imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/arm");
              for (const param of consolidatedCtorParams) {
                // emit empty path param checks
                if (param.kind === "pathScalarParam") {
                  if (!param.isApiVersion) {
                    prolog += helpers.emitEmptyPathParamCheck(
                      param,
                      "ctor",
                      imports,
                      indent,
                      localFor(param),
                    );
                  }
                }
              }
              prolog += `${indent.get()}${cl}, ${err} := arm.NewClient(moduleName, moduleVersion, ${credential}, ${options})\n`;
              break;
          }
          break;
      }
    } else {
      prolog = emitProlog(go.getTypeDeclaration(clientOptions, client.pkg, true), false);
    }

    // add client options last
    ctorParams.push(`${options} ${helpers.formatParameterTypeName(client.pkg, clientOptions)}`);
    paramDocs.push(
      helpers.formatCommentAsBulletItem(options, {
        summary: "Contains optional client configuration. Pass nil to accept the default values.",
      }),
    );

    ctorText += `// ${constructor.name} creates a new instance of ${client.name} with the specified values.\n`;
    for (const doc of paramDocs) {
      ctorText += doc;
    }

    ctorText += `func ${constructor.name}(${ctorParams.join(", ")}) (*${client.name}, error) {\n`;
    ctorText += prolog;
    ctorText += `${indent.get()}if ${err} != nil {\n`;
    ctorText += `${indent.push().get()}return nil, ${err}\n`;
    ctorText += `${indent.pop().get()}}\n`;

    const emitClientSideDefaults = function (param: go.ClientParameter): void {
      if (go.isClientSideDefault(param.style)) {
        let name: string;
        if (go.isAPIVersionParameter(param)) {
          name = "APIVersion";
        } else {
          name = naming.ensureNameCase(param.name);
        }
        const local = scope.declareFor(param, param.name);
        ctorText += `${indent.get()}${local} := ${helpers.formatLiteralValue(helpers.getLiteralDefaultValue(param.style), true)}\n`;
        ctorText += `${indent.get()}if ${options}.${name} != ${helpers.zeroValue(param)} {\n`;
        ctorText += `${indent.push().get()}${local} = ${go.isAPIVersionParameter(param) ? "" : "*"}${options}.${name}\n`;
        ctorText += `${indent.pop().get()}}\n`;
      }
    };

    // handle any client-side defaults in the client options
    if (clientOptions.kind === "clientOptions") {
      for (const param of clientOptions.parameters) {
        emitClientSideDefaults(param);
      }
    }

    // construct any remaining client-side default param values
    for (const param of client.parameters) {
      emitClientSideDefaults(param);
    }

    const emitEndpointTemplateReplacement = function (
      targetVar: string,
      param: go.URIParameter,
      uriPathSegment: string = param.uriPathSegment,
    ): void {
      if (!go.isRequiredParameter(param.style) && !go.isClientSideDefault(param.style)) {
        const optionField = `${options}.${go.isAPIVersionParameter(param) ? "APIVersion" : naming.ensureNameCase(param.name)}`;
        const formattedOption = go.isAPIVersionParameter(param)
          ? optionField
          : helpers.formatValue(optionField, param.type, imports);
        ctorText += `${indent.get()}if ${optionField} != ${helpers.zeroValue(param)} {\n`;
        ctorText += `${indent.push().get()}${targetVar} = strings.ReplaceAll(${targetVar}, "{${uriPathSegment}}", ${formattedOption})\n`;
        ctorText += `${indent.pop().get()}} else {\n`;
        ctorText += `${indent.push().get()}${targetVar} = strings.ReplaceAll(${targetVar}, "{${uriPathSegment}}", "")\n`;
        ctorText += `${indent.pop().get()}}\n`;
        return;
      }
      ctorText += `${indent.get()}${targetVar} = strings.ReplaceAll(${targetVar}, "{${uriPathSegment}}", ${helpers.formatValue(localFor(param), param.type, imports)})\n`;
    };

    // construct the supplemental path and join it to the endpoint
    if (clientEndpoint?.supplemental) {
      const endpoint = localFor(clientEndpoint.parameter);
      if (clientEndpoint.supplemental.parameters.length > 0) {
        imports.add("strings");
        const host = scope.declare("host");
        ctorText += `${indent.get()}${host} := "${clientEndpoint.supplemental.path}"\n`;
        for (const param of clientEndpoint.supplemental.parameters) {
          emitEndpointTemplateReplacement(host, param);
        }
        ctorText += `${indent.get()}${endpoint} = runtime.JoinPaths(${endpoint}, ${host})\n`;
      } else {
        // there are no params for the supplemental host, so just append it
        ctorText += `${indent.get()}${endpoint} = runtime.JoinPaths(${endpoint}, "${clientEndpoint.supplemental.path}")\n`;
      }
    } else if (cloudEndpoint) {
      const targetVar = scope.declareFor(cloudEndpoint.parameter, cloudEndpoint.parameter.name);
      ctorText += `${indent.get()}${targetVar} := ${cloudCfg}.Endpoint\n`;
      if (cloudEndpoint.parameters.length > 0) {
        imports.add("strings");
        const bindings = cloudEndpoint.bindings;
        if (!bindings) {
          for (const param of cloudEndpoint.parameters) {
            emitEndpointTemplateReplacement(targetVar, param);
          }
        } else {
          const endpointSet = new Set(bindings.map((binding) => binding.configuration.endpoint));
          const uniqueEndpoints = endpointSet.size === bindings.length;
          ctorText += `${indent.get()}switch${uniqueEndpoints ? ` ${cloudCfg}.Endpoint` : ""} {\n`;
          for (const { configuration, parameters } of bindings) {
            const caseExpr = uniqueEndpoints
              ? JSON.stringify(configuration.endpoint)
              : `${cloudCfg}.Endpoint == ${JSON.stringify(configuration.endpoint)} && ${cloudCfg}.Audience == ${JSON.stringify(configuration.audience)}`;
            ctorText += `${indent.get()}case ${caseExpr}:\n`;
            if (parameters.length > 0) {
              indent.push();
              for (const binding of parameters) {
                const param = binding.parameter;
                if (go.isRequiredParameter(param.style) || go.isClientSideDefault(param.style)) {
                  ctorText += `${indent.get()}${targetVar} = strings.ReplaceAll(${targetVar}, "{${binding.uriPathSegment}}", ${helpers.formatValue(localFor(param), param.type, imports)})\n`;
                  continue;
                }
                const fieldName = go.isAPIVersionParameter(param)
                  ? "APIVersion"
                  : naming.ensureNameCase(param.name);
                const optionField = `${options}.${fieldName}`;
                const formattedOption = go.isAPIVersionParameter(param)
                  ? optionField
                  : helpers.formatValue(optionField, param.type, imports);
                if (binding.style === "required") {
                  imports.add("errors");
                  ctorText += `${indent.get()}if ${optionField} == ${helpers.zeroValue(param)} {\n`;
                  // the message names the public options field, not the local
                  ctorText += `${indent.push().get()}return nil, errors.New("options.${fieldName} is required for the selected cloud configuration")\n`;
                  ctorText += `${indent.pop().get()}}\n`;
                  ctorText += `${indent.get()}${targetVar} = strings.ReplaceAll(${targetVar}, "{${binding.uriPathSegment}}", ${formattedOption})\n`;
                } else {
                  const fallbackValue = go.isClientSideDefault(binding.style)
                    ? helpers.formatValue(
                        helpers.formatLiteralValue(
                          helpers.getLiteralDefaultValue(binding.style),
                          false,
                        ),
                        go.unwrapPtr(param.type),
                        imports,
                      )
                    : '""';
                  ctorText += `${indent.get()}if ${optionField} != ${helpers.zeroValue(param)} {\n`;
                  ctorText += `${indent.push().get()}${targetVar} = strings.ReplaceAll(${targetVar}, "{${binding.uriPathSegment}}", ${formattedOption})\n`;
                  ctorText += `${indent.pop().get()}} else {\n`;
                  ctorText += `${indent.push().get()}${targetVar} = strings.ReplaceAll(${targetVar}, "{${binding.uriPathSegment}}", ${fallbackValue})\n`;
                  ctorText += `${indent.pop().get()}}\n`;
                }
              }
              indent.pop();
            }
          }
          ctorText += `${indent.get()}default:\n`;
          indent.push();
          const emittedDefaultSegments = new Set<string>();
          for (const { parameters } of bindings) {
            for (const binding of parameters) {
              const key = `${binding.parameter.name}:${binding.uriPathSegment}`;
              if (emittedDefaultSegments.has(key)) {
                continue;
              }
              emittedDefaultSegments.add(key);
              emitEndpointTemplateReplacement(targetVar, binding.parameter, binding.uriPathSegment);
            }
          }
          indent.pop();
          ctorText += `${indent.get()}}\n`;
        }
      }
    }

    // construct client literal
    const clientVar = scope.declare("client", naming.ensureNameCase(client.name, true));
    ctorText += `${indent.get()}${clientVar} := &${client.name}{\n`;
    // NOTE: we don't enumerate consolidatedCtorParams here
    // as any supplemental endpoint params are ephemeral and
    // consumed during client construction.
    indent.push();
    for (const parameter of client.parameters) {
      if (go.isLiteralParameter(parameter.style)) {
        continue;
      }
      // each client field is populated from its ctor param or a local of the same name
      ctorText += `${indent.get()}${parameter.name}: ${localFor(parameter)},\n`;
    }
    ctorText += `${indent.get()}internal: ${cl},\n`;
    indent.pop();
    ctorText += `${indent.get()}}\n`;
    ctorText += `${indent.get()}return ${clientVar}, nil\n`;
    ctorText += "}\n\n";
  }

  return ctorText;
}

/**
 * returns the zero value for the specified method.
 * note that the zero value will be different depending
 * on which API for the method is being called.
 *
 * @param method the method to determine the zero value
 * @returns the zero value
 */
function getZeroReturnValue(method: go.MethodType, forFetcher: boolean): string {
  // NOTE: we need more context when attempting to determine the zero value for pageable LROs:
  //  - in the fetcher, return the response envelope type
  //  - outside the fetcher return nil
  let returnType = `${method.returns.name}{}`;
  if (go.isLROMethod(method) && !forFetcher) {
    // the api returns a *Poller[T]
    // the operation returns an *http.Response
    returnType = "nil";
  }
  return returnType;
}

/**
 * Helper function to generate nil checks for a segmented path
 * e.g. page.Foo != nil && page.Foo.Bar != nil
 *
 * @param segments the field segments
 * @param varName the variable name containing the fields
 * @param omitLastSegment when true, omits the last item in segments.
 *   note that this can cause the function to return the empty string when segments.length === 1
 * @returns the sequence of nil checks
 */
function generateNilChecks(
  segments: Array<go.ModelField>,
  varName: string,
  omitLastSegment = false,
): string {
  const checks: string[] = [];

  let segmentCount = segments.length;
  if (omitLastSegment) {
    segmentCount -= 1;
  }

  for (let i = 0; i < segmentCount; i++) {
    const currentPath = [varName, ...segments.map((segment) => segment.name).slice(0, i + 1)].join(
      ".",
    );
    checks.push(`${currentPath} != nil`);
  }

  return checks.join(" && ");
}

/**
 * emits code that calls runtime.NewPager
 *
 * @param method the pageable method
 * @param options emitter options
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @param scope the scope of the function that creates the pager
 * @returns the complete call to runtime.NewPager(...)
 */
function emitPagerDefinition(
  method: go.LROPageableMethod | go.PageableMethod,
  options: go.Options,
  imports: ImportManager,
  indent: helpers.Indentation,
  scope: Scope,
): string {
  imports.add("context");
  // BEGIN runtime.NewPager
  let text = `runtime.NewPager(runtime.PagingHandler[${method.returns.name}]{\n`;

  // BEGIN More func
  const morePage = scope.child().declare("page");
  text += `${indent.push().get()}More: func(${morePage} ${method.returns.name}) bool {\n`;
  indent.push();
  if (method.strategy) {
    const moreForNextLinkPath = function (strategy: go.PageableStrategyNextLink): void {
      const nilChecks = generateNilChecks(strategy.nextLinkPath, morePage);
      const nextLinkPath = helpers.buildNextLinkPath(strategy);
      text += `${indent.get()}return ${nilChecks} && len(*${morePage}.${nextLinkPath}) > 0\n`;
    };

    switch (method.strategy.kind) {
      case "continuationToken": {
        switch (method.strategy.responseToken.kind) {
          case "headerScalarResponse":
            const tokenRespField = method.strategy.responseToken.fieldName;
            text += `${indent.get()}return ${morePage}.${tokenRespField} != nil && len(*${morePage}.${tokenRespField}) > 0\n`;
            break;
          case "nextLink":
            moreForNextLinkPath(method.strategy.responseToken);
            break;
          default:
            method.strategy.responseToken satisfies never;
        }
        break;
      }
      case "nextLink": {
        moreForNextLinkPath(method.strategy);
        break;
      }
      default:
        method.strategy satisfies never;
    }
  } else {
    // there is no advancer for single-page pagers
    text += `${indent.get()}return false\n`;
  }
  text += `${indent.pop().get()}},\n`;
  // END More func

  // BEGIN Fetcher func
  const fetcher = scope.child();
  const page = fetcher.declare("page");
  // NOTE: ctx intentionally replaces any enclosing ctx (e.g. an LRO's) as it's the same logical
  // value. the method's params can't be named ctx (they're renamed during adaptation).
  text += `${indent.get()}Fetcher: func(ctx context.Context, ${page} *${method.returns.name}) (${method.returns.name}, error) {\n`;
  indent.push();
  if (options["generate-fakes"]) {
    text += `${indent.get()}ctx = context.WithValue(ctx, runtime.CtxAPINameKey{}, "${method.receiver.type.name}.${method.name}")\n`;
  }

  let nextLinkParam: string | undefined;
  let optionsParam: string | undefined;
  if (method.strategy) {
    switch (method.strategy.kind) {
      case "continuationToken": {
        const ms = method.strategy;
        const optionsCopy = fetcher.declare("nextOpts");
        text += `${indent.get()}${optionsCopy} := ${method.optionalParamsGroup.groupName}{}\n`;
        text += `${indent.get()}${helpers.buildIfBlock(indent, {
          condition: `${method.optionalParamsGroup.name} != nil`,
          body: (indent) => `${indent.get()}${optionsCopy} = *${method.optionalParamsGroup.name}\n`,
        })}\n`;

        let respToken: string;
        let nestedNilChecks = "";
        switch (ms.responseToken.kind) {
          case "headerScalarResponse":
            respToken = ms.responseToken.fieldName;
            break;
          case "nextLink":
            respToken = helpers.buildNextLinkPath(ms.responseToken);
            if (ms.responseToken.nextLinkPath.length > 1) {
              // we don't need to check the last field for nil as we'll just
              // assign it to the corresponding field in the options param
              nestedNilChecks = ` && ${generateNilChecks(ms.responseToken.nextLinkPath, page, true)}`;
            }
            break;
        }

        text += `${indent.get()}${helpers.buildIfBlock(indent, {
          condition: `${page} != nil${nestedNilChecks}`,
          body: (indent) =>
            `${indent.get()}${optionsCopy}.${ms.requestToken.name} = ${page}.${respToken}\n`,
        })}\n`;

        optionsParam = `&${optionsCopy}`;
        break;
      }
      case "nextLink": {
        const nextLinkPath = helpers.buildNextLinkPath(method.strategy);
        if (method.kind === "pageableMethod") {
          const nextLink = fetcher.declare("nextLink");
          text += `${indent.get()}${nextLink} := ""\n`;
          nextLinkParam = nextLink;
          text += `${indent.get()}if ${page} != nil {\n`;
          text += `${indent.push().get()}${nextLink} = *${page}.${nextLinkPath}\n`;
          text += `${indent.pop().get()}}\n`;
        } else {
          nextLinkParam = `*${page}.${nextLinkPath}`;
        }
      }
    }
  }

  const req = fetcher.declare("req");
  const err = fetcher.declare("err");
  const resp = fetcher.declare("resp");
  const reqParams = helpers.getCreateRequestParameters(method, nextLinkParam, optionsParam);
  text += `${indent.get()}${req}, ${err} := client.${method.naming.requestMethod}(${reqParams})\n`;
  text += `${indent.get()}${helpers.buildErrCheck(indent, err, getZeroReturnValue(method, true))}\n`;

  text += `${indent.get()}${resp}, ${fetcher.reuse(err)} := client.internal.Pipeline().Do(${req})\n`;
  text += `${indent.get()}${helpers.buildErrCheck(indent, err, getZeroReturnValue(method, true))}\n`;
  text += `${indent.get()}return client.${method.naming.responseMethod}(${resp}, ${helpers.formatStatusCodes(method.httpStatusCodes)})\n`;
  text += `${indent.pop().get()}},\n`;
  // END Fetcher func

  if (options["inject-spans"]) {
    text += `${indent.get()}Tracer: client.internal.Tracer(),\n`;
  }
  text += `${indent.pop().get()}})\n`;
  // END runtime.NewPager

  return text;
}

function genRespErrorDoc(method: go.MethodType): string {
  if (!(method.returns.result?.kind === "headAsBooleanResult") && !go.isPageableMethod(method)) {
    // when head-as-boolean is enabled, no error is returned for 4xx status codes.
    // pager constructors don't return an error
    return "// If the operation fails it returns an *azcore.ResponseError type.\n";
  }
  return "";
}

function generateOperation(
  method: go.MethodType,
  options: go.Options,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  const params = getAPIParametersSig(method, imports);
  const returns = generateReturnsInfo(method, "op");
  const methodName = go.isLROMethod(method)
    ? naming.getEscapedReservedName(method.naming.operationMethod, "Operation")
    : method.name;
  let text = "";
  const respErrDoc = genRespErrorDoc(method);
  if (method.docs.summary || method.docs.description) {
    text += helpers.formatDocCommentWithPrefix(methodName, method.docs);
  } else if (respErrDoc.length > 0) {
    // if the method has no doc comment but we're adding other
    // doc comments, add an empty method name comment. this preserves
    // existing behavior and makes the docs look better overall.
    text += `// ${methodName} -\n`;
  }

  text += respErrDoc;
  if (!go.isLROMethod(method)) {
    for (const param of helpers.getMethodParameters(method)) {
      text += helpers.formatCommentAsBulletItem(param.name, param.docs);
    }
  }

  text += `func ${helpers.getClientReceiverDefinition(method.receiver)} ${methodName}(${params}) (${returns.join(", ")}) {\n`;
  const scope = getMethodScope(method);
  if (method.kind === "pageableMethod") {
    text += `${indent.get()}return `;
    text += emitPagerDefinition(method, options, imports, indent, scope);
    text += "}\n\n";
    return text;
  }

  // the deferred call to endSpan observes this error so it must never be shadowed.
  // any := that assigns it must use scope.reuse() which ensures it's in this scope.
  const err = scope.declare("err");
  text += `${indent.get()}var ${err} error\n`;
  text += emitFakeAndSpanSupport(method, options, indent, scope, err);

  if (method.kind === "sseMethod") {
    text += emitSseBody(method, imports, indent, scope, err);
    text += "}\n\n";
    return text;
  }

  const req = scope.declare("req");
  const httpResp = scope.declare("httpResp");
  const reqParams = helpers.getCreateRequestParameters(
    method,
    method.kind === "lroPageableMethod" ? `""` : undefined,
  );
  text += `${indent.get()}${req}, ${scope.reuse(err)} := client.${method.naming.requestMethod}(${reqParams})\n`;
  text += `${indent.get()}${helpers.buildErrCheck(indent, err, getZeroReturnValue(method, false))}\n`;

  text += `${indent.get()}${httpResp}, ${scope.reuse(err)} := client.internal.Pipeline().Do(${req})\n`;
  text += `${indent.get()}${helpers.buildErrCheck(indent, err, getZeroReturnValue(method, false))}\n`;

  // NOTE: for an LRO's op method we never invoke the response handler.
  // for vanilla LRO's we don't emit one, only for pageable LROs and in
  // that case the response handler is invoked by the fetcher.
  if (needsResponseHandler(method) && !go.isLROMethod(method)) {
    // methods that return a modeled type, headers, or both call the method's response handler
    const responseCall = `client.${method.naming.responseMethod}(${httpResp}, ${helpers.formatStatusCodes(method.httpStatusCodes)})`;
    if (options["inject-spans"]) {
      const responseVar = scope.declare("resp", "response");
      text += `${indent.get()}${responseVar}, ${scope.reuse(err)} := ${responseCall}\n`;
      text += `${indent.get()}return ${responseVar}, ${err}\n`;
    } else {
      text += `${indent.get()}return ${responseCall}\n`;
    }
  } else {
    // no response handler so we emit the status code check here
    const zeroResp = getZeroReturnValue(method, false);
    text += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: `!runtime.HasStatusCode(${httpResp}, ${helpers.formatStatusCodes(method.httpStatusCodes)})`,
      body: (indent) =>
        options["inject-spans"]
          ? `${indent.get()}${err} = runtime.NewResponseError(${httpResp})\n${indent.get()}return ${zeroResp}, ${err}\n`
          : `${indent.get()}return ${zeroResp}, runtime.NewResponseError(${httpResp})\n`,
    })}\n`;

    if (go.isLROMethod(method)) {
      text += `${indent.get()}return ${httpResp}, nil\n`;
    } else if (method.returns.result) {
      switch (method.returns.result.kind) {
        case "binaryResult":
          text += `${indent.get()}return ${method.returns.name}{${method.returns.result.fieldName}: ${httpResp}.Body}, nil\n`;
          break;
        case "headAsBooleanResult":
          text += `${indent.get()}return ${method.returns.name}{${method.returns.result.fieldName}: ${httpResp}.StatusCode >= 200 && ${httpResp}.StatusCode < 300}, nil\n`;
          break;
        default:
          // we should never get here as the remaining kinds are all modeled results
          // thus should have been handled by the needsResponseHandler check earlier
          throw new CodegenError(
            "InternalError",
            `unexpected method result kind ${method.returns.result.kind}`,
          );
      }
    } else {
      // no result type, just response envelope
      text += `${indent.get()}return ${zeroResp}, nil\n`;
    }
  }

  text += "}\n\n";
  return text;
}

/**
 * creates the context setup for fake server dispatch and tracing when enabled
 *
 * @param method the method for which to emit the setup
 * @param options the emitter options
 * @param indent the indentation helper currently in scope
 * @param scope the scope of the method's body
 * @param err the name of the method's error variable
 * @returns the text for the context setup
 */
function emitFakeAndSpanSupport(
  method: go.MethodType,
  options: go.Options,
  indent: helpers.Indentation,
  scope: Scope,
  err: string,
): string {
  let text = "";
  let operationName = `"${method.receiver.type.name}.${method.name}"`;
  if (options["generate-fakes"] && options["inject-spans"]) {
    const operationNameConst = scope.declare("operationName");
    text += `${indent.get()}const ${operationNameConst} = ${operationName}\n`;
    operationName = operationNameConst;
  }
  if (options["generate-fakes"]) {
    text += `${indent.get()}ctx = context.WithValue(ctx, runtime.CtxAPINameKey{}, ${operationName})\n`;
  }
  if (options["inject-spans"]) {
    const endSpan = scope.declare("endSpan");
    text += `${indent.get()}${scope.reuse("ctx")}, ${endSpan} := runtime.StartSpan(ctx, ${operationName}, client.internal.Tracer(), nil)\n`;
    text += `${indent.get()}defer func() { ${endSpan}(${err}) }()\n`;
  }
  return text;
}

/**
 * creates the scope for the body of a method's public API
 *
 * @param method the method for which to create the scope
 * @returns the scope containing the receiver and the method's params
 */
function getMethodScope(method: go.MethodType): Scope {
  const names = [method.receiver.name];
  if (method.kind !== "pageableMethod") {
    names.push("ctx");
  }
  names.push(...helpers.getMethodParameters(method).map((param) => param.name));
  return Scope.forFunction(method.receiver.type.pkg, names);
}

/**
 * narrows method to an applicable method kind that requires a response handler
 * within the control block. note that some method kinds never require one.
 *
 * @param method the method to inspect
 * @returns true if the method requires a response handler
 */
function needsResponseHandler(method: go.MethodType): boolean {
  if (method.kind === "lroMethod") {
    return false;
  }

  switch (method.returns.result?.kind) {
    case "anyResult":
    case "modelResult":
    case "monomorphicResult":
    case "polymorphicResult":
      return true;
    default:
      return method.returns.headers.length > 0;
  }
}

/**
 * returns the parameters for the public API
 * e.g. "ctx context.Context, i int, s string"
 *
 * @param method the method for which to emit the parameters
 * @param imports the import manager currently in scope
 * @returns the text for the method parameters
 */
function getAPIParametersSig(method: go.MethodType, imports: ImportManager): string {
  return getAPIParameters(method, imports).join(", ");
}

/**
 * creates the public method parameter declarations, including context when applicable
 *
 * @param method the method for which to create the declarations
 * @param imports the import manager currently in scope
 * @returns the ordered parameter declarations
 */
function getAPIParameters(method: go.MethodType, imports: ImportManager): Array<string> {
  const params = new Array<string>();
  const methodParams = helpers.getMethodParameters(method);
  if (method.kind !== "pageableMethod") {
    imports.add("context");
    params.push("ctx context.Context");
  }
  for (const methodParam of methodParams) {
    if (methodParam.kind !== "paramGroup") {
      imports.addForType(methodParam.type);
    }
    params.push(
      `${methodParam.name} ${helpers.formatParameterTypeName(method.receiver.type.pkg, methodParam)}`,
    );
  }
  return params;
}

// returns the return signature where each entry is the type name
// e.g. [ '*string', 'error' ]
// apiType describes where the return sig is used.
//   api - for the API definition
//    op - for the operation
function generateReturnsInfo(method: go.MethodType, apiType: "api" | "op"): Array<string> {
  let returnType = method.returns.name;
  switch (method.kind) {
    case "lroMethod":
    case "lroPageableMethod":
      switch (apiType) {
        case "api":
          if (method.poller) {
            returnType = `*${method.poller.name}`;
          } else if (method.kind === "lroPageableMethod") {
            returnType = `*runtime.Poller[*runtime.Pager[${returnType}]]`;
          } else {
            returnType = `*runtime.Poller[${returnType}]`;
          }
          break;
        case "op":
          returnType = "*http.Response";
          break;
      }
      break;
    case "pageableMethod":
      // pager operations don't return an error
      return [`*runtime.Pager[${returnType}]`];
  }
  return [returnType, "error"];
}

function generateLROBeginMethod(
  method: go.LROMethod | go.LROPageableMethod,
  options: go.Options,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  const params = getAPIParametersSig(method, imports);
  const returns = generateReturnsInfo(method, "api");
  imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime");
  let text = "";
  if (method.docs.summary || method.docs.description) {
    text += helpers.formatDocCommentWithPrefix(method.name, method.docs);
    text += genRespErrorDoc(method);
  }
  const zeroResp = getZeroReturnValue(method, false);
  const methodParams = helpers.getMethodParameters(method);
  for (const param of methodParams) {
    text += helpers.formatCommentAsBulletItem(param.name, param.docs);
  }
  text += `func ${helpers.getClientReceiverDefinition(method.receiver)} ${method.name}(${params}) (${returns.join(", ")}) {\n`;
  const scope = getMethodScope(method);
  let pollerType = "nil";
  let pollerTypeParam = `[${method.returns.name}]`;
  if (method.kind === "lroPageableMethod") {
    // for paged LROs, we construct a pager and pass it to the LRO ctor.
    const pager = scope.declare("pager");
    pollerTypeParam = `[*runtime.Pager${pollerTypeParam}]`;
    pollerType = `&${pager}`;
    text += `${indent.get()}${pager} := `;
    text += emitPagerDefinition(method, options, imports, indent, scope);
  }

  const optionsName = method.optionalParamsGroup.name;
  text += `${indent.get()}if ${optionsName} == nil || ${optionsName}.ResumeToken == "" {\n`;
  indent.push();

  // creating the poller from response branch
  const newPollerScope = scope.child();
  const resp = newPollerScope.declare("resp");
  const err = newPollerScope.declare("err");
  const poller = newPollerScope.declare("poller");

  const opName = naming.getEscapedReservedName(method.naming.operationMethod, "Operation");
  text += `${indent.get()}${resp}, ${err} := client.${opName}(${helpers.getCreateRequestParameters(method)})\n`;
  text += `${indent.get()}if ${err} != nil {\n`;
  text += `${indent.push().get()}return ${zeroResp}, ${err}\n`;
  text += `${indent.pop().get()}}\n`;

  let finalStateVia = "";
  // LRO operation might have a special configuration set in x-ms-long-running-operation-options
  // which indicates a specific url to perform the final Get operation on
  if (method.finalStateVia) {
    switch (method.finalStateVia) {
      case "azure-async-operation":
        finalStateVia = "runtime.FinalStateViaAzureAsyncOp";
        break;
      case "location":
        finalStateVia = "runtime.FinalStateViaLocation";
        break;
      case "original-uri":
        finalStateVia = "runtime.FinalStateViaOriginalURI";
        break;
      case "operation-location":
        finalStateVia = "runtime.FinalStateViaOpLocation";
        break;
      default:
        throw new CodegenError("InternalError", `unhandled final-state-via value ${finalStateVia}`);
    }
  }

  const lroPoller = method.poller;
  const injectSpans = options["inject-spans"] && !lroPoller;
  let handlerVar: string | undefined;
  if (lroPoller) {
    handlerVar = newPollerScope.declare("handler");
    text += generateObserveInitialResponse(lroPoller, indent, handlerVar, resp, newPollerScope);
  }
  text += `${indent.get()}${poller}, ${newPollerScope.reuse(err)} := runtime.NewPoller`;
  if (finalStateVia === "" && pollerType === "nil" && !injectSpans) {
    // the generic type param is redundant when it's also specified in the
    // options struct so we only include it when there's no options.
    text += pollerTypeParam;
  }
  text += `(${resp}, client.internal.Pipeline(), `;
  if (
    finalStateVia === "" &&
    pollerType === "nil" &&
    !injectSpans &&
    !method.operationLocationResultPath
  ) {
    // no options
    text += "nil)\n";
  } else {
    // at least one option
    indent.push();
    text += `&runtime.NewPollerOptions${pollerTypeParam}{\n`;
    if (finalStateVia !== "") {
      text += `${indent.get()}FinalStateVia: ${finalStateVia},\n`;
    }
    if (method.operationLocationResultPath) {
      text += `${indent.get()}OperationLocationResultPath: "${method.operationLocationResultPath}",\n`;
    }
    if (pollerType !== "nil") {
      text += `${indent.get()}Response: ${pollerType},\n`;
    }
    if (injectSpans) {
      text += `${indent.get()}Tracer: client.internal.Tracer(),\n`;
    }
    indent.pop();
    text += `${indent.get()}})\n`;
  }
  if (lroPoller) {
    text += generateCustomPollerCreation(
      method,
      lroPoller,
      options,
      pollerType,
      "inner",
      indent,
      newPollerScope,
      handlerVar!,
      poller,
      err,
      resp,
    );
  } else {
    text += `${indent.get()}return ${poller}, ${err}\n`;
  }
  indent.pop();
  text += `${indent.get()}} else {\n`;
  indent.push();

  // creating the poller from resume token branch

  if (lroPoller) {
    const resumeScope = scope.child();
    text += generateCustomPollerCreation(
      method,
      lroPoller,
      options,
      pollerType,
      "resume",
      indent,
      resumeScope,
      resumeScope.declare("handler"),
      resumeScope.declare("poller"),
      resumeScope.declare("err"),
    );
    indent.pop();
    text += `${indent.get()}}\n`;
    text += "}\n\n";
    return text;
  }
  text += `${indent.get()}return runtime.NewPollerFromResumeToken`;
  if (pollerType === "nil" && !options["inject-spans"]) {
    text += pollerTypeParam;
  }
  text += `(${optionsName}.ResumeToken, client.internal.Pipeline(), `;
  if (pollerType === "nil" && !options["inject-spans"]) {
    text += "nil)\n";
  } else {
    indent.push();
    text += `&runtime.NewPollerFromResumeTokenOptions${pollerTypeParam}{\n`;
    if (pollerType !== "nil") {
      text += `${indent.get()}Response: ${pollerType},\n`;
    }
    if (options["inject-spans"]) {
      text += `${indent.get()}Tracer: client.internal.Tracer(),\n`;
    }
    indent.pop();
    text += `${indent.get()}})\n`;
  }
  indent.pop();
  text += `${indent.get()}}\n`;

  text += "}\n\n";
  return text;
}

/**
 * creates the SSE method body that opens a reconnectable reader and returns initial headers
 *
 * @param method the SSE method for which to emit the body
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the text for the method body
 */
function emitSseBody(
  method: go.SseMethod,
  imports: ImportManager,
  indent: helpers.Indentation,
  scope: Scope,
  err: string,
): string {
  const lastEventID = getSseLastEventID(method);
  const optionsCopy = scope.declare("connectionOptions");
  const connect = scope.declare("connect");
  const reader = scope.declare("reader");
  const initialResponse = scope.declare("initialResponse");
  const result = scope.declare("result");
  const connectScope = scope.child();
  const cursor = connectScope.declare("lastEventID");
  const httpResp = connectScope.declare("httpResp");
  const respErr = connectScope.declare("respErr");
  const hasHeaders = method.returns.headers.length > 0;
  const optionsName = method.optionalParamsGroup.name;
  let body = `${indent.get()}${optionsCopy} := ${method.optionalParamsGroup.groupName}{}\n`;
  body += `${indent.get()}${helpers.buildIfBlock(indent, {
    condition: `${optionsName} != nil`,
    body: (indent) => `${indent.get()}${optionsCopy} = *${optionsName}\n`,
  })}\n`;
  if (hasHeaders) {
    body += `${indent.get()}var ${initialResponse} *http.Response\n`;
  }
  imports.add("io");
  // NOTE: ctx intentionally replaces the method's ctx as it's the same logical value
  body += `${indent.get()}${connect} := func(ctx context.Context, ${cursor} string) (io.ReadCloser, error) {\n`;
  body += `${indent.push().get()}${optionsCopy}.${lastEventID.name} = ${cursor}\n`;
  body += `${indent.get()}${httpResp}, ${respErr} := client.${method.naming.operationMethod}(${helpers.getCreateRequestParameters(method, undefined, `&${optionsCopy}`)})\n`;
  if (hasHeaders) {
    body += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: `${initialResponse} == nil`,
      body: (indent) => `${indent.get()}${initialResponse} = ${httpResp}\n`,
    })}\n`;
  }
  body += `${indent.get()}return runtime.SSEResponse(${httpResp}, ${respErr}, ${helpers.formatStatusCodes(method.httpStatusCodes)})\n`;
  body += `${indent.pop().get()}}\n`;
  imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/streaming");
  if (!method.returns.result || method.returns.result.kind !== "sseResult") {
    throw new Error("missing result");
  }
  body += `${indent.get()}${reader}, ${scope.reuse(err)} := streaming.NewSSEReader(ctx, ${connect}, streaming.SSEHandler[${go.getTypeDeclaration(method.returns.result.type.eventType, method.receiver.type.pkg)}]{\n`;
  body += `${indent.push().get()}Decode: ${go.getSseDecoderName(method.returns.result.type.eventType)},\n`;
  body += `${indent.pop().get()}}, &streaming.SSEReaderOptions{LastEventID: ${optionsCopy}.${lastEventID.name}})\n`;
  body += `${indent.get()}${helpers.buildErrCheck(indent, err, getZeroReturnValue(method, false))}\n`;
  if (hasHeaders) {
    body += `${indent.get()}${result}, ${scope.reuse(err)} := client.${method.naming.responseMethod}(${initialResponse})\n`;
    body += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: `${err} != nil`,
      body: (indent) =>
        `${indent.get()}_ = ${reader}.Close()\n${indent.get()}return ${getZeroReturnValue(method, false)}, ${err}\n`,
    })}\n`;
    body += `${indent.get()}${result}.Stream = ${reader}\n`;
    body += `${indent.get()}return ${result}, nil\n`;
  } else {
    body += `${indent.get()}return ${method.returns.name}{Stream: ${reader}}, nil\n`;
  }
  return body;
}

/**
 * returns the last event ID option used to resume an SSE stream
 *
 * @param method the SSE method to inspect
 * @returns the last event ID parameter
 * @throws CodegenError if the method is missing the required option
 */
function getSseLastEventID(method: go.SseMethod): go.SseLastEventIDParameter {
  const lastEventID = method.optionalParamsGroup.params.find(
    (param) => param.kind === "sseLastEventIDParam",
  );
  if (!lastEventID) {
    throw new CodegenError("InternalError", "missing SSE last event ID option");
  }
  return lastEventID;
}

/**
 * creates the internal method that sends a single SSE connection request
 *
 * @param method the SSE method for which to emit the operation
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the text for the connection method
 */
function generateSseOperation(
  method: go.SseMethod,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  const params = getAPIParameters(method, imports);

  let text = `// ${method.naming.operationMethod} opens a connection for the ${method.name} stream.\n`;
  text += `func ${helpers.getClientReceiverDefinition(method.receiver)} ${method.naming.operationMethod}(${params.join(", ")}) (*http.Response, error) {\n`;

  const scope = getMethodScope(method);
  const req = scope.declare("req");
  const err = scope.declare("err");
  text += `${indent.get()}${req}, ${err} := client.${method.naming.requestMethod}(${helpers.getCreateRequestParameters(method)})\n`;
  text += `${indent.get()}${helpers.buildErrCheck(indent, err, "nil")}\n`;

  const lastEventID = getSseLastEventID(method);
  const optionsName = method.optionalParamsGroup.name;
  text += `${indent.get()}${helpers.buildIfBlock(indent, {
    condition: `${optionsName} != nil && ${optionsName}.${lastEventID.name} != ""`,
    body: (indent) =>
      `${indent.get()}${req}.Raw().Header.Set("Last-Event-ID", ${optionsName}.${lastEventID.name})\n`,
  })}\n`;

  text += `${indent.get()}return client.internal.Pipeline().Do(${req})\n`;
  text += "}\n\n"; // end func
  return text;
}

/**
 * returns the name of the polling handler type for the specified poller
 *
 * @param poller the generated poller type
 * @returns the name of the polling handler type
 */
function getPollingHandlerName(poller: go.LROPoller): string {
  return `${poller.name[0].toLowerCase()}${poller.name.substring(1)}Handler`;
}

/**
 * creates the polling handler and populates it from the initial LRO response
 *
 * @param poller the generated poller type
 * @param indent the indentation helper currently in scope
 * @returns the text for the polling handler creation
 */
function generateObserveInitialResponse(
  poller: go.LROPoller,
  indent: helpers.Indentation,
  handlerVar: string,
  respVar: string,
  varScope: Scope,
): string {
  let text = `${indent.get()}${handlerVar} := &${getPollingHandlerName(poller)}{}\n`;
  if (poller.statusModel && poller.initialResponseIsStatus) {
    const observeErr = varScope.declare("observeErr");
    text += `${indent.get()}if ${observeErr} := ${handlerVar}.observe(${respVar}); ${observeErr} != nil {\n`;
    text += `${indent.push().get()}return nil, ${observeErr}\n`;
    text += `${indent.pop().get()}}\n`;
  }
  const source = poller.operationIDPath?.source;
  switch (source?.kind) {
    case "header": {
      const pollingURL = varScope.declare("pollingURL");
      text += `${indent.get()}${pollingURL} := ${respVar}.Header.Get(${JSON.stringify(source.name)})\n`;
      text += `${indent.get()}${handlerVar}.pollingURL.Store(&${pollingURL})\n`;
      break;
    }
  }
  return text;
}

/**
 * creates the generated poller from a new LRO or a resume token
 *
 * @param method the LRO method
 * @param poller the generated poller type
 * @param options the emitter options
 * @param pollerType the preconstructed response for the poller or "nil"
 * @param from inner when wrapping the poller created from the initial response, resume when rehydrating
 * @param indent the indentation helper currently in scope
 * @returns the text for the poller creation
 */
function generateCustomPollerCreation(
  method: go.LROMethod | go.LROPageableMethod,
  poller: go.LROPoller,
  options: go.Options,
  pollerType: string,
  from: "inner" | "resume",
  indent: helpers.Indentation,
  varScope: Scope,
  handlerVar: string,
  pollerVarName: string,
  errVar: string,
  respVar?: string,
): string {
  const pollerTypeParam =
    method.kind === "lroPageableMethod"
      ? `[*runtime.Pager[${method.returns.name}]]`
      : `[${method.returns.name}]`;
  let text = "";
  const outerVar = varScope.declare("outer");
  if (from === "inner") {
    text += `${indent.get()}if ${errVar} != nil {\n`;
    text += `${indent.push().get()}return nil, ${errVar}\n`;
    text += `${indent.pop().get()}}\n`;
    text += `${indent.get()}${handlerVar}.inner = ${pollerVarName}\n`;
    text += `${indent.get()}${outerVar}, ${varScope.reuse(errVar)} := runtime.NewPoller(${respVar}, client.internal.Pipeline(), &runtime.NewPollerOptions${pollerTypeParam}{\n`;
  } else {
    text += `${indent.get()}${pollerVarName}, ${errVar} := runtime.NewPollerFromResumeToken${pollerTypeParam}(${method.optionalParamsGroup.name}.ResumeToken, client.internal.Pipeline(), &runtime.NewPollerFromResumeTokenOptions${pollerTypeParam}{\n`;
    if (pollerType !== "nil") {
      text += `${indent.push().get()}Response: ${pollerType},\n`;
      indent.pop();
    }
    text += `${indent.get()}})\n`;
    text += `${indent.get()}if ${errVar} != nil {\n`;
    text += `${indent.push().get()}return nil, ${errVar}\n`;
    text += `${indent.pop().get()}}\n`;
    text += `${indent.get()}${handlerVar} := &${getPollingHandlerName(poller)}{inner: ${pollerVarName}}\n`;
    text += `${indent.get()}${outerVar}, ${varScope.reuse(errVar)} := runtime.NewPoller(nil, client.internal.Pipeline(), &runtime.NewPollerOptions${pollerTypeParam}{\n`;
  }
  indent.push();
  text += `${indent.get()}Handler: ${handlerVar},\n`;
  if (pollerType !== "nil") {
    text += `${indent.get()}Response: ${pollerType},\n`;
  }
  if (options["inject-spans"]) {
    text += `${indent.get()}Tracer: client.internal.Tracer(),\n`;
  }
  indent.pop();
  text += `${indent.get()}})\n`;
  text += `${indent.get()}if ${errVar} != nil {\n`;
  text += `${indent.push().get()}return nil, ${errVar}\n`;
  text += `${indent.pop().get()}}\n`;
  text += `${indent.get()}return &${poller.name}{Poller: ${outerVar}, handler: ${handlerVar}}, nil\n`;
  return text;
}

/**
 * generates the poller, status metadata, and polling handler types for an LRO
 * that exposes status metadata and/or an operation ID.
 *
 * @param method the LRO method
 * @param poller the generated poller type
 * @param pollerTypeParam the generic type parameter for the poller including square brackets
 * @param imports the import manager currently in scope
 * @returns the text for the types
 */
export function generateLROPollerTypes(
  method: go.LROMethod | go.LROPageableMethod,
  poller: go.LROPoller,
  pollerTypeParam: string,
  imports: ImportManager,
): string {
  imports.add("context");
  if (poller.statusModel) {
    imports.add("encoding/json");
    imports.add("fmt");
  }
  imports.add("net/http");
  imports.add("sync/atomic");
  const handlerName = getPollingHandlerName(poller);
  const resultType = pollerTypeParam.substring(1, pollerTypeParam.length - 1);
  const methodName = `${method.receiver.type.name}.${method.name}`;
  const indent = new helpers.Indentation();
  let text = `// ${poller.name} is a [runtime.Poller] for the ${methodName} long-running operation.\n`;
  text += `// It also provides LRO metadata from the service's status monitor.\n`;
  text += `type ${poller.name} struct {\n`;
  text += `${indent.get()}*runtime.Poller${pollerTypeParam}\n`;
  text += `${indent.get()}handler *${handlerName}\n`;
  text += "}\n\n";
  text += `// ResumeToken returns an azcore-compatible token for resuming the operation.\n`;
  text += `func (p *${poller.name}) ResumeToken() (string, error) {\n`;
  text += `${indent.get()}return p.handler.inner.ResumeToken()\n`;
  text += "}\n\n";

  if (poller.statusMetadataName) {
    text += `// StatusMetadata returns the status metadata from the most recently received status monitor response,\n`;
    text +=
      "// including the initial, failed, and canceled responses. Fields are nil until a response containing\n";
    text +=
      "// them is received. The values are refreshed after each poll and aren't persisted in resume tokens,\n";
    text += "// so they're empty after resuming until the next poll.\n";
    text += "// StatusMetadata is safe to call concurrently with polling.\n";
    text += `func (p *${poller.name}) StatusMetadata() ${poller.statusMetadataName} {\n`;
    text += `${indent.get()}if p == nil || p.handler == nil {\n`;
    text += `${indent.push().get()}return ${poller.statusMetadataName}{}\n`;
    text += `${indent.pop().get()}}\n`;
    text += `${indent.get()}status := p.handler.status.Load()\n`;
    text += `${indent.get()}if status == nil {\n`;
    text += `${indent.push().get()}return ${poller.statusMetadataName}{}\n`;
    text += `${indent.pop().get()}}\n`;
    text += `${indent.get()}return ${poller.statusMetadataName}{\n`;
    indent.push();
    for (const field of poller.statusMetadata) {
      text += `${indent.get()}${field.name}: status.${field.name},\n`;
    }
    indent.pop();
    text += `${indent.get()}}\n`;
    text += "}\n\n";

    text += `// ${poller.statusMetadataName} contains the status metadata for the ${methodName} long-running operation.\n`;
    text += `type ${poller.statusMetadataName} struct {\n`;
    let first = true;
    for (const field of poller.statusMetadata) {
      if (field.docs.summary || field.docs.description) {
        if (!first) {
          text += "\n";
        }
        text += helpers.formatDocComment(field.docs);
      }
      imports.addForType(field.type);
      text += `${indent.get()}${field.name} ${go.getTypeDeclaration(field.type, method.receiver.type.pkg)}\n`;
      first = false;
    }
    text += "}\n\n";
  }

  if (poller.operationIDPath || poller.operationIDField) {
    text +=
      "// OperationID returns the service-issued identifier for the long-running operation.\n";
    text += "// The second return value is false when the identifier isn't available yet.\n";
    text += "// A status-body ID takes precedence over a polling-URL ID. After resuming, the\n";
    text += "// polling URL becomes available after the next poll. OperationID is safe to call concurrently with polling.\n";
    text += `func (p *${poller.name}) OperationID() (string, bool) {\n`;
    text += `${indent.get()}if p == nil || p.handler == nil {\n`;
    text += `${indent.push().get()}return "", false\n`;
    text += `${indent.pop().get()}}\n`;
    if (poller.operationIDField) {
      const field = poller.operationIDField;
      if (go.getTypeDeclaration(field.type, method.receiver.type.pkg) !== "*string") {
        throw new CodegenError(
          "UnsupportedTsp",
          `LRO operation ID field ${field.name} for ${methodName} must be a string`,
        );
      }
      text += `${indent.get()}if status := p.handler.status.Load(); status != nil && status.${field.name} != nil {\n`;
      text += `${indent.push().get()}return *status.${field.name}, true\n`;
      text += `${indent.pop().get()}}\n`;
    }
    if (poller.operationIDPath) {
      text += `${indent.get()}if id, ok := p.handler.pathOperationID(); ok {\n`;
      text += `${indent.push().get()}return id, true\n`;
      text += `${indent.pop().get()}}\n`;
    }
    text += `${indent.get()}return "", false\n`;
    text += "}\n\n";
  }

  text += `// ${handlerName} wraps the standard polling handler to observe status monitor responses.\n`;
  text += `type ${handlerName} struct {\n`;
  text += `${indent.get()}inner *runtime.Poller${pollerTypeParam}\n`;
  text += `${indent.get()}pollingURL atomic.Pointer[string]\n`;
  if (poller.statusModel) {
    text += `${indent.get()}status atomic.Pointer[${poller.statusModel.name}]\n`;
  }
  text += "}\n\n";

  text += `func (h *${handlerName}) Done() bool {\n`;
  text += `${indent.get()}return h.inner.Done()\n`;
  text += "}\n\n";

  text += `func (h *${handlerName}) Poll(ctx context.Context) (*http.Response, error) {\n`;
  text += `${indent.get()}resp, err := h.inner.Poll(ctx)\n`;
  text += `${indent.get()}if resp != nil {\n`;
  indent.push();
  text += `${indent.get()}if current := h.pollingURL.Load(); (current == nil || *current == "") && resp.Request != nil && resp.Request.URL != nil {\n`;
  text += `${indent.push().get()}pollingURL := resp.Request.URL.String()\n`;
  text += `${indent.get()}h.pollingURL.Store(&pollingURL)\n`;
  text += `${indent.pop().get()}}\n`;
  if (poller.statusModel) {
    text += `${indent.get()}if observeErr := h.observe(resp); observeErr != nil && err == nil {\n`;
    text += `${indent.push().get()}err = observeErr\n`;
    text += `${indent.pop().get()}}\n`;
  }
  indent.pop();
  text += `${indent.get()}}\n`;
  text += `${indent.get()}return resp, err\n`;
  text += "}\n\n";

  text += `func (h *${handlerName}) Result(ctx context.Context, out *${resultType}) error {\n`;
  text += `${indent.get()}res, err := h.inner.Result(ctx)\n`;
  text += `${indent.get()}if err != nil {\n`;
  text += `${indent.push().get()}return err\n`;
  text += `${indent.pop().get()}}\n`;
  text += `${indent.get()}*out = res\n`;
  text += `${indent.get()}return nil\n`;
  text += "}\n\n";

  if (poller.statusModel) {
    text += `func (h *${handlerName}) observe(resp *http.Response) error {\n`;
    text += `${indent.get()}payload, err := runtime.Payload(resp)\n`;
    text += `${indent.get()}if err != nil {\n`;
    text += `${indent.push().get()}return fmt.Errorf("failed to read status metadata: %w", err)\n`;
    text += `${indent.pop().get()}}\n`;
    text += `${indent.get()}if len(payload) == 0 {\n`;
    text += `${indent.push().get()}return nil\n`;
    text += `${indent.pop().get()}}\n`;
    text += `${indent.get()}var status ${poller.statusModel.name}\n`;
    text += `${indent.get()}if err := json.Unmarshal(payload, &status); err != nil {\n`;
    text += `${indent.push().get()}return fmt.Errorf("failed to decode status metadata: %w", err)\n`;
    text += `${indent.pop().get()}}\n`;
    text += `${indent.get()}h.status.Store(&status)\n`;
    text += `${indent.get()}return nil\n`;
    text += "}\n\n";
  }

  if (poller.operationIDPath) {
    text += generatePathOperationID(handlerName, poller.operationIDPath, imports);
  }
  return text;
}

/**
 * generates the method that reads the operation ID from the polling URL path
 *
 * @param handlerName the name of the polling handler type
 * @param operationIDPath describes where the operation ID is in the polling URL path
 * @param imports the import manager currently in scope
 * @returns the text for the method
 */
function generatePathOperationID(
  handlerName: string,
  operationIDPath: go.LROOperationIDPath,
  imports: ImportManager,
): string {
  imports.add("net/url");
  imports.add("strings");
  const template = operationIDPath.httpPath.replace(/\{[?&][^{}]+\}.*$/, "").replace(/^\/+|\/+$/g, "");
  if (template.includes("?") || template.includes("#")) {
    throw new CodegenError("UnsupportedTsp", `unsupported LRO operation ID URI template ${operationIDPath.httpPath}`);
  }
  const templateSegments = template.split("/");
  const matches = templateSegments.map((segment) => {
    const expressions = [...segment.matchAll(/\{([^{}]+)\}/g)];
    if (
      expressions.length > 1 ||
      /[{}]/.test(segment.replace(/\{[^{}]+\}/g, "")) ||
      expressions.some((match) => !/^[A-Za-z0-9_%.-]+$/.test(match[1]))
    ) {
      throw new CodegenError(
        "UnsupportedTsp",
        `unsupported LRO operation ID URI template ${operationIDPath.httpPath}`,
      );
    }
    return expressions[0];
  });
  const indices = matches.flatMap((match, index) => {
    if (!match) return [];
    try {
      return decodeURIComponent(match[1]) === operationIDPath.pathVariable ? [index] : [];
    } catch {
      throw new CodegenError("UnsupportedTsp", `invalid URI template variable in ${operationIDPath.httpPath}`);
    }
  });
  if (indices.length !== 1) {
    throw new CodegenError(
      "UnsupportedTsp",
      `expected exactly one LRO operation ID path variable ${operationIDPath.pathVariable} in ${operationIDPath.httpPath}`,
    );
  }
  const index = indices[0];
  const decodeLiteral = (literal: string): string => {
    try {
      return decodeURIComponent(literal);
    } catch {
      throw new CodegenError("UnsupportedTsp", `invalid URI template literal in ${operationIDPath.httpPath}`);
    }
  };

  const indent = new helpers.Indentation();
  let text = `func (h *${handlerName}) pathOperationID() (string, bool) {\n`;
  text += `${indent.get()}pollingURL := h.pollingURL.Load()\n`;
  text += `${indent.get()}if pollingURL == nil || *pollingURL == "" {\n`;
  text += `${indent.push().get()}return "", false\n`;
  text += `${indent.pop().get()}}\n`;
  text += `${indent.get()}u, err := url.Parse(*pollingURL)\n`;
  text += `${indent.get()}if err != nil {\n`;
  text += `${indent.push().get()}return "", false\n`;
  text += `${indent.pop().get()}}\n`;
  text += `${indent.get()}// the endpoint can contain a base path so match the template against the end of the path\n`;
  text += `${indent.get()}segments := strings.Split(strings.Trim(u.EscapedPath(), "/"), "/")\n`;
  text += `${indent.get()}if len(segments) < ${templateSegments.length} {\n`;
  text += `${indent.push().get()}return "", false\n`;
  text += `${indent.pop().get()}}\n`;
  text += `${indent.get()}segments = segments[len(segments)-${templateSegments.length}:]\n`;
  text += `${indent.get()}for i := range segments {\n`;
  text += `${indent.push().get()}segments[i], err = url.PathUnescape(segments[i])\n`;
  text += `${indent.get()}if err != nil {\n`;
  text += `${indent.push().get()}return "", false\n`;
  text += `${indent.pop().get()}}\n`;
  text += `${indent.pop().get()}}\n`;
  const checks = new Array<string>();
  for (let i = 0; i < templateSegments.length; ++i) {
    const match = matches[i];
    if (!match) {
      checks.push(`segments[${i}] != ${JSON.stringify(decodeLiteral(templateSegments[i]))}`);
    } else {
      const prefix = decodeLiteral(templateSegments[i].slice(0, match.index));
      const suffix = decodeLiteral(templateSegments[i].slice(match.index! + match[0].length));
      if (prefix) checks.push(`!strings.HasPrefix(segments[${i}], ${JSON.stringify(prefix)})`);
      if (suffix) checks.push(`!strings.HasSuffix(segments[${i}], ${JSON.stringify(suffix)})`);
      checks.push(`len(segments[${i}]) <= len(${JSON.stringify(prefix)}) + len(${JSON.stringify(suffix)})`);
    }
  }
  if (checks.length > 0) {
    text += `${indent.get()}if ${checks.join(" || ")} {\n`;
    text += `${indent.push().get()}return "", false\n`;
    text += `${indent.pop().get()}}\n`;
  }
  const match = matches[index]!;
  const prefix = decodeLiteral(templateSegments[index].slice(0, match.index));
  const suffix = decodeLiteral(templateSegments[index].slice(match.index! + match[0].length));
  text += `${indent.get()}id := segments[${index}][len(${JSON.stringify(prefix)}):len(segments[${index}])-len(${JSON.stringify(suffix)})]\n`;
  text += `${indent.get()}return id, true\n`;
  text += "}\n\n";
  return text;
}
