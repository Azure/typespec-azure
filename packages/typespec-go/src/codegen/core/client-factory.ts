/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as go from "../../codemodel/index.js";
import * as helpers from "./helpers.js";
import { ImportManager } from "./imports.js";
import { Scope } from "./scope.js";

/**
 * Creates the content for client_factory.go file.
 * For non-ARM targets, the empty string is returned.
 *
 * @param pkg contains the package content
 * @param target the codegen target for the package
 * @param options the emitter options
 * @returns the text for the file or the empty string
 */
export function generateClientFactory(
  pkg: go.PackageContent,
  target: go.CodeModelType,
  options: go.Options,
): string {
  // generate client factory only for ARM
  if (target !== "azure-arm" || pkg.clients.length === 0) {
    return "";
  }

  let result = "";
  // the list of packages to import
  const imports = new ImportManager(pkg);

  let clientFactoryParams: Array<go.ClientParameter>;
  if (options["factory-gather-all-params"]) {
    clientFactoryParams = helpers.getAllClientParameters(pkg, target);
  } else {
    clientFactoryParams = helpers.getCommonClientParameters(pkg, target);
  }

  const clientFactoryParamsMap = new Map<string, go.ClientParameter>();
  for (const param of clientFactoryParams) {
    clientFactoryParamsMap.set(helpers.getClientParameterKey(param), param);
  }

  // add factory type
  imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore");
  const indent = new helpers.Indentation();

  result += "// ClientFactory is a client factory used to create any client in this module.\n";
  result += "// Don't use this type directly, use NewClientFactory instead.\n";
  result += "type ClientFactory struct {\n";
  for (const clientParam of clientFactoryParams) {
    if (clientParam.kind === "credentialParam") {
      // credentials aren't persisted on the client
      continue;
    }
    result += `${indent.get()}${clientParam.name} ${helpers.formatParameterTypeName(pkg, clientParam)}\n`;
  }
  result += `${indent.get()}internal *arm.Client\n`;
  result += "}\n\n";

  // add factory CTOR
  imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/arm");
  const scope = Scope.forFunction(pkg, []);
  const factoryLocals = new Map<go.ClientParameter, string>();
  // the credential yields to the other params
  for (const clientParam of [
    ...clientFactoryParams.filter((param) => param.kind !== "credentialParam"),
    ...clientFactoryParams.filter((param) => param.kind === "credentialParam"),
  ]) {
    factoryLocals.set(
      clientParam,
      scope.declare(clientParam.name, `${clientParam.name}Param`),
    );
  }
  const optionsVar = scope.declare("options", "opts");
  const internal = scope.declare("internal");
  const err = scope.declare("err");
  const credentialParam = clientFactoryParams.find((param) => param.kind === "credentialParam");
  const credential = credentialParam ? factoryLocals.get(credentialParam)! : "credential";

  result +=
    "// NewClientFactory creates a new instance of ClientFactory with the specified values.\n";
  result += "// The parameter values will be propagated to any client created from this factory.\n";
  for (const clientParam of clientFactoryParams) {
    result += helpers.formatCommentAsBulletItem(factoryLocals.get(clientParam)!, clientParam.docs);
  }
  result += helpers.formatCommentAsBulletItem(credential, {
    summary: "used to authorize requests. Usually a credential from azidentity.",
  });
  result += helpers.formatCommentAsBulletItem(optionsVar, {
    summary: "pass nil to accept the default values.",
  });

  result += `func NewClientFactory(${clientFactoryParams
    .map((param) => {
      return `${factoryLocals.get(param)} ${helpers.formatParameterTypeName(pkg, param)}`;
    })
    .join(
      ", ",
    )}${clientFactoryParams.length > 0 ? "," : ""} ${optionsVar} *arm.ClientOptions) (*ClientFactory, error) {\n`;
  result += `${indent.get()}${internal}, ${err} := arm.NewClient(moduleName, moduleVersion, ${credential}, ${optionsVar})\n`;
  result += `${indent.get()}if ${err} != nil {\n`;
  result += `${indent.push().get()}return nil, ${err}\n`;
  result += `${indent.pop().get()}}\n`;
  result += `${indent.get()}return &ClientFactory{\n`;

  indent.push();
  for (const clientParam of clientFactoryParams) {
    if (clientParam.kind === "credentialParam") {
      // credentials aren't persisted on the client
      continue;
    }
    result += `${indent.get()}${clientParam.name}: ${factoryLocals.get(clientParam)},\n`;
  }
  result += `${indent.get()}internal: ${internal},\n`;
  result += `${indent.pop().get()}}, nil\n`;
  result += "}\n\n";

  // add new sub client method for all operation groups
  for (const client of pkg.clients) {
    const clientPrivateParams = new Array<go.ClientParameter>();
    const clientCommonParams = new Array<go.ClientParameter>();
    if (client.instance?.kind === "constructable") {
      for (const ctor of client.instance.constructors) {
        for (const param of ctor.parameters) {
          if (go.isAPIVersionParameter(param)) {
            continue;
          } else if (clientFactoryParamsMap.has(helpers.getClientParameterKey(param))) {
            clientCommonParams.push(param);
          } else {
            clientPrivateParams.push(param);
          }
        }
      }
    }

    // the params yield to the receiver
    const methodScope = Scope.forFunction(pkg, ["c"]);
    const privateLocals = clientPrivateParams.map((param) =>
      methodScope.declare(param.name, `${param.name}Param`),
    );

    const ctorName = `New${client.name}`;
    result += `// ${ctorName} creates a new instance of ${client.name}.\n`;
    result += `func (c *ClientFactory) ${ctorName}(`;
    if (clientPrivateParams.length > 0) {
      result += `${clientPrivateParams
        .map((param, i) => {
          return `${privateLocals[i]} ${helpers.formatParameterTypeName(pkg, param)}`;
        })
        .join(", ")}`;
    }
    result += `) *${client.name} {\n`;
    result += `${indent.get()}return &${client.name}{\n`;

    // some clients (e.g. operations client) don't utilize the client params
    indent.push();
    for (let i = 0; i < clientPrivateParams.length; ++i) {
      result += `${indent.get()}${clientPrivateParams[i].name}: ${privateLocals[i]},\n`;
    }

    for (const clientParam of clientCommonParams) {
      if (clientParam.kind === "credentialParam") {
        // credentials aren't persisted on the client
        continue;
      }
      result += `${indent.get()}${clientParam.name}: c.${clientParam.name},\n`;
    }

    result += `${indent.pop().get()}internal: c.internal,\n`;
    result += `${indent.get()}}\n`;
    result += "}\n\n";
  }

  result = helpers.contentPreamble(pkg) + imports.text() + result;
  return result;
}
