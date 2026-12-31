/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as go from "../../codemodel/index.js";
import * as naming from "../../naming/naming.js";
import { CodegenError } from "../core/errors.js";
import * as helpers from "../core/helpers.js";
import { ImportManager } from "../core/imports.js";
import { getPathExpansionStyle } from "../core/path-expansion.js";
import { isRawQueryExpansion } from "../core/query-expansion.js";
import { Scope } from "../core/scope.js";
import { generateServerInternal, RequiredHelpers } from "./internal.js";
import { parseURITemplateParameter, valueParser } from "./uri-template.js";

// contains the generated content for all servers and the required helpers
export class ServerContent {
  readonly servers: Array<OperationGroupContent>;
  readonly internals: string;

  constructor(servers: Array<OperationGroupContent>, internals: string) {
    this.servers = servers;
    this.internals = internals;
  }
}

// represents the generated content for an operation group
export class OperationGroupContent {
  readonly name: string;
  readonly content: string;

  constructor(name: string, content: string) {
    this.name = name;
    this.content = content;
  }
}

// used to track the helpers we need to emit. they're all false by default.
let requiredHelpers = new RequiredHelpers();

/** package-level declarations in the fake package that dispatch methods can reference */
const fakePackageNames = [
  "result",
  "nonRetriableError",
  "tracker",
  "getHeaderValue",
  "getOptional",
  "initServer",
  "newTracker",
  "parseOptional",
  "parseRawURIQuery",
  "parseURIArray",
  "parseURIMap",
  "parseURIQueryArray",
  "parseURIQueryMap",
  "parseURIQueryObject",
  "parseWithCast",
  "readRequestBody",
  "splitHelper",
  "splitURIPath",
  "splitURIQuery",
];

/** the locals shared by the code emitted within a fake dispatch method */
interface DispatchVars {
  /** the scope of the block containing the request parsing code */
  scope: Scope;
  /** returns the error local, declaring it in scope on first use */
  err: () => string;
  /** the compiled path regex */
  regex: string;
  /** the path regex's matches */
  matches: string;
  /** the request's query values */
  qp: string;
  /** the unmarshalled request body */
  body: string;
  /** the responder returned by the fake */
  respr: string;
  /** the error responder returned by the fake */
  errRespr: string;
}

/**
 * creates the scope for a fake dispatch method's body
 *
 * @param pkg the fake package
 * @param receiverName the dispatch method's receiver
 * @returns the scope for the method's body
 */
function getDispatchScope(pkg: go.FakePackage, receiverName: string): Scope {
  return Scope.forFunction(pkg.parent, [
    receiverName,
    "req",
    go.getPackageName(pkg.parent),
    ...fakePackageNames,
    // the SSE encoders are declared in the fake package
    ...pkg.parent.unions
      .filter((goUnion) => goUnion.usage & go.UnionStructFlags.SseType)
      .map((goUnion) => go.getSseEncoderName(goUnion)),
  ]);
}

/**
 * creates the dispatch vars for request parsing code emitted into scope
 *
 * @param scope the scope of the block containing the request parsing code
 * @returns the dispatch vars
 */
function newDispatchVars(scope: Scope): DispatchVars {
  let err: string | undefined;
  return {
    scope,
    err: () => (err ??= scope.declare("err")),
    regex: "regex",
    matches: "matches",
    qp: "qp",
    body: "body",
    respr: "respr",
    errRespr: "errRespr",
  };
}

export function getServerName(client: go.Client): string {
  // for the fake server, we use the suffix Server instead of Client
  return naming.capitalize(client.name.replace(/[C|c]lient$/, "Server"));
}

/**
 * Generates the contents for the *_server.go files.
 *
 * @param pkg contains the package content
 * @param target the codegen target for the module
 * @returns the contents to generate or an empty object
 */
export function generateServers(pkg: go.FakePackage, target: go.CodeModelType): ServerContent {
  requiredHelpers = new RequiredHelpers();
  const operations = new Array<OperationGroupContent>();
  for (const client of pkg.parent.clients) {
    if (client.clientAccessors.length === 0 && helpers.clientHasNoExportedMethods(client)) {
      // client has no client accessors and no exported methods, skip it
      continue;
    }

    // the list of packages to import
    const imports = new ImportManager(pkg);

    // add standard imports
    imports.add("errors");
    imports.add("fmt");
    imports.add("net/http");
    imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime");

    const serverName = getServerName(client);

    let content: string;
    content = `// ${serverName} is a fake server for instances of the ${go.getTypeDeclaration(client, pkg)} type.\n`;
    content += `type ${serverName} struct{\n`;

    const indent = new helpers.Indentation();

    // we might remove some operations from the list
    const finalMethods = new Array<go.MethodType>();
    let countLROs = 0;
    let countPagers = 0;

    // add server transports for client accessors
    // we might remove some clients from the list
    const finalSubClients = new Array<go.Client>();
    for (const clientAccessor of client.clientAccessors) {
      if (
        clientAccessor.returns.clientAccessors.length === 0 &&
        helpers.clientHasNoExportedMethods(clientAccessor.returns)
      ) {
        // client has no exported methods, skip it
        continue;
      }
      const serverName = getServerName(clientAccessor.returns);
      content += `${indent.get()}// ${serverName} contains the fakes for client ${clientAccessor.returns.name}\n`;
      content += `${indent.get()}${serverName} ${serverName}\n\n`;
      finalSubClients.push(clientAccessor.returns);
    }

    for (const method of client.methods) {
      if (helpers.isMethodInternal(method)) {
        // method isn't exported, don't create a fake for it
        continue;
      }

      // the named results yield to the method's params
      const apiParams = getAPIParametersSig(pkg, method, imports);
      const resultScope = Scope.forFunction(pkg.parent, apiParams.names);
      const resp = resultScope.declare("resp");
      let serverResponse: string;

      switch (method.kind) {
        case "lroMethod":
        case "lroPageableMethod":
          let respType = go.getTypeDeclaration(method.returns, pkg);
          if (method.kind === "lroPageableMethod") {
            respType = `azfake.PagerResponder[${respType}]`;
          }
          serverResponse = `${resp} azfake.PollerResponder[${respType}], ${resultScope.declare("errResp")} azfake.ErrorResponder`;
          break;
        case "method":
          serverResponse = `${resp} azfake.Responder[${go.getTypeDeclaration(method.returns, pkg)}], ${resultScope.declare("errResp")} azfake.ErrorResponder`;
          break;
        case "pageableMethod":
          serverResponse = `${resp} azfake.PagerResponder[${go.getTypeDeclaration(method.returns, pkg)}]`;
          break;
        case "sseMethod":
          if (!method.returns.result || method.returns.result.kind !== "sseResult") {
            throw new Error("todo");
          }
          serverResponse = `${resp} azfake.SSEResponder[${go.getTypeDeclaration(method.returns.result.type.eventType, pkg)}], ${resultScope.declare("errResp")} azfake.ErrorResponder`;
      }

      const operationName = method.name;
      content += `${indent.get()}// ${operationName} is the fake for method ${client.name}.${operationName}\n`;
      const successCodes = new Array<string>();
      if (method.returns.result?.kind === "anyResult") {
        for (const httpStatus of getMethodStatusCodes(method)) {
          const result = method.returns.result.httpStatusCodeType[httpStatus];
          if (!result) {
            // the operation contains a mix of schemas and non-schema responses
            successCodes.push(`${helpers.formatStatusCode(httpStatus)} (no return type)`);
            continue;
          }
          successCodes.push(
            `${helpers.formatStatusCode(httpStatus)} (returns ${go.getTypeDeclaration(result, pkg)})`,
          );
        }
        content += `${indent.get()}// HTTP status codes to indicate success:\n`;
        for (const successCode of successCodes) {
          content += `${indent.get()}//   - ${successCode}\n`;
        }
      } else {
        for (const statusCode of getMethodStatusCodes(method)) {
          successCodes.push(`${helpers.formatStatusCode(statusCode)}`);
        }
        content += `${indent.get()}// HTTP status codes to indicate success: ${successCodes.join(", ")}\n`;
      }
      content += `${indent.get()}${operationName} func(${apiParams.sig}) (${serverResponse})\n\n`;
      finalMethods.push(method);
      switch (method.kind) {
        case "lroMethod":
        case "lroPageableMethod":
          ++countLROs;
          break;
        case "pageableMethod":
          ++countPagers;
          break;
      }
    }

    content += "}\n\n";

    ///////////////////////////////////////////////////////////////////////////

    const serverTransport = `${serverName}Transport`;

    content += `// New${serverTransport} creates a new instance of ${serverTransport} with the provided implementation.\n`;
    content += `// The returned ${serverTransport} instance is connected to an instance of ${go.getTypeDeclaration(client, pkg)} via the\n`;
    content +=
      "// azcore.ClientOptions.Transporter field in the client's constructor parameters.\n";
    content += `func New${serverTransport}(srv *${serverName}) *${serverTransport} {\n`;
    if (countLROs === 0 && countPagers === 0) {
      content += `${indent.get()}return &${serverTransport}{srv: srv}\n}\n\n`;
    } else {
      content += `${indent.get()}return &${serverTransport}{\n`;
      indent.push();
      content += `${indent.get()}srv: srv,\n`;
      for (const method of finalMethods) {
        let respType = go.getTypeDeclaration(method.returns, pkg);
        switch (method.kind) {
          case "lroMethod":
          case "lroPageableMethod":
            if (method.kind === "lroPageableMethod") {
              respType = `azfake.PagerResponder[${go.getTypeDeclaration(method.returns, pkg)}]`;
            }
            requiredHelpers.tracker = true;
            content += `${indent.get()}${naming.uncapitalize(method.name)}: newTracker[azfake.PollerResponder[${respType}]](),\n`;
            break;
          case "pageableMethod":
            requiredHelpers.tracker = true;
            content += `${indent.get()}${naming.uncapitalize(method.name)}: newTracker[azfake.PagerResponder[${respType}]](),\n`;
            break;
        }
      }
      indent.pop();
      content += `${indent.get()}}\n}\n\n`;
    }

    content += `// ${serverTransport} connects instances of ${go.getTypeDeclaration(client, pkg)} to instances of ${serverName}.\n`;
    content += `// Don't use this type directly, use New${serverTransport} instead.\n`;
    content += `type ${serverTransport} struct {\n`;
    content += `${indent.get()}srv *${serverName}\n`;

    // add server transports for client accessors
    if (finalSubClients.length > 0) {
      requiredHelpers.initServer = true;
      imports.add("sync");
      content += `${indent.get()}trMu sync.Mutex\n`;
      for (const subClient of finalSubClients) {
        const serverName = getServerName(subClient);
        content += `${indent.get()}tr${serverName} *${serverName}Transport\n`;
      }
    }

    for (const method of finalMethods) {
      // create state machines for any pager/poller operations
      let respType = go.getTypeDeclaration(method.returns, pkg);
      switch (method.kind) {
        case "lroMethod":
        case "lroPageableMethod":
          if (method.kind === "lroPageableMethod") {
            respType = `azfake.PagerResponder[${go.getTypeDeclaration(method.returns, pkg)}]`;
          }
          requiredHelpers.tracker = true;
          content += `${indent.get()}${naming.uncapitalize(method.name)} *tracker[azfake.PollerResponder[${respType}]]\n`;
          break;
        case "pageableMethod":
          requiredHelpers.tracker = true;
          content += `${indent.get()}${naming.uncapitalize(method.name)} *tracker[azfake.PagerResponder[${go.getTypeDeclaration(method.returns, pkg)}]]\n`;
          break;
      }
    }
    content += "}\n\n";

    content += generateServerTransportDo(
      serverTransport,
      client,
      finalSubClients,
      finalMethods,
      indent,
    );
    content += generateServerTransportClientDispatch(
      serverTransport,
      finalSubClients,
      imports,
      indent,
    );
    content += generateServerTransportMethodDispatch(serverTransport, client, finalMethods, indent);
    content += generateServerTransportMethods(pkg, serverTransport, finalMethods, imports, indent);

    content += `// set this to conditionally intercept incoming requests to ${serverTransport}\n`;
    content += `var ${getTransportInterceptorVarName(client)} interface {\n`;
    content += `${indent.get()}// Do returns true if the server transport should use the returned response/error\n`;
    content += `${indent.get()}Do(*http.Request) (*http.Response, error, bool)\n}\n`;

    ///////////////////////////////////////////////////////////////////////////

    // stitch everything together
    let text = helpers.contentPreamble(pkg);
    text += imports.text();
    text += content;
    operations.push(new OperationGroupContent(serverName, text));
  }

  if (target === "azure-arm" && pkg.parent.clients.length > 0) {
    // ARM server factory uses the initServer func
    requiredHelpers.initServer = true;
  }

  return new ServerContent(operations, generateServerInternal(pkg, requiredHelpers));
}

function getTransportInterceptorVarName(client: go.Client): string {
  return `${helpers.camelCase(getServerName(client))}TransportInterceptor`;
}

// method names for fakes dispatching
const dispatchMethodFake = "dispatchToMethodFake";
const dispatchToClientFake = "dispatchToClientFake";

function generateServerTransportDo(
  serverTransport: string,
  client: go.Client,
  finalSubClients: Array<go.Client>,
  finalMethods: Array<go.MethodType>,
  indent: helpers.Indentation,
): string {
  const receiverName = serverTransport[0].toLowerCase();
  let content = `// Do implements the policy.Transporter interface for ${serverTransport}.\n`;
  content += `func (${receiverName} *${serverTransport}) Do(req *http.Request) (*http.Response, error) {\n`;
  content += `${indent.get()}rawMethod := req.Context().Value(runtime.CtxAPINameKey{})\n`;
  content += `${indent.get()}method, ok := rawMethod.(string)\n`;
  content += `${indent.get()}if !ok {\n`;
  content += `${indent.push().get()}return nil, &nonRetriableError{errors.New("unable to dispatch request, missing value for CtxAPINameKey")}\n`;
  content += `${indent.pop().get()}}\n\n`;

  if (finalSubClients.length > 0 && finalMethods.length > 0) {
    // client contains client accessors and methods.
    // if the method isn't for this client, dispatch to the correct client
    content += `${indent.get()}if client := method[:strings.Index(method, ".")]; client != "${client.name}" {\n`;
    content += `${indent.push().get()}return ${receiverName}.${dispatchToClientFake}(req, client)\n`;
    content += `${indent.pop().get()}}\n`;
    // else dispatch to our method fakes
    content += `${indent.get()}return ${receiverName}.${dispatchMethodFake}(req, method)\n`;
  } else if (finalSubClients.length > 0) {
    content += `${indent.get()}return ${receiverName}.${dispatchToClientFake}(req, method[:strings.Index(method, ".")])\n`;
  } else {
    content += `${indent.get()}return ${receiverName}.${dispatchMethodFake}(req, method)\n`;
  }
  content += "}\n\n"; // end Do
  return content;
}

function generateServerTransportClientDispatch(
  serverTransport: string,
  subClients: Array<go.Client>,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  if (subClients.length === 0) {
    return "";
  }

  /** gathers all children, not just immediate children, in breadth first order */
  const getAllSubClientsForCase = function (client: go.Client): Array<go.Client> {
    const result = new Array<go.Client>();
    const visited = new Set<go.Client>();
    const queue = new Array<go.Client>();
    for (const clientAccessor of client.clientAccessors) {
      if (
        clientAccessor.returns.clientAccessors.length === 0 &&
        helpers.clientHasNoExportedMethods(clientAccessor.returns)
      ) {
        continue;
      }
      if (!visited.has(clientAccessor.returns)) {
        visited.add(clientAccessor.returns);
        queue.push(clientAccessor.returns);
        result.push(clientAccessor.returns);
      }
    }
    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const clientAccessor of current.clientAccessors) {
        if (
          clientAccessor.returns.clientAccessors.length === 0 &&
          helpers.clientHasNoExportedMethods(clientAccessor.returns)
        ) {
          continue;
        }
        if (!visited.has(clientAccessor.returns)) {
          visited.add(clientAccessor.returns);
          queue.push(clientAccessor.returns);
          result.push(clientAccessor.returns);
        }
      }
    }
    return result;
  };

  const receiverName = serverTransport[0].toLowerCase();
  imports.add("strings");
  let content = `func (${receiverName} *${serverTransport}) ${dispatchToClientFake}(req *http.Request, client string) (*http.Response, error) {\n`;
  content += `${indent.get()}var resp *http.Response\n${indent.get()}var err error\n\n`;
  content += `${indent.get()}switch client {\n`;
  for (const subClient of subClients) {
    // we must include all child clients, not just the immediate children
    const subClientsForCase = getAllSubClientsForCase(subClient);
    const allClientNamesForCase = new Array<string>(`"${subClient.name}"`);
    allClientNamesForCase.push(...subClientsForCase.map((each) => `"${each.name}"`));
    content += `${indent.get()}case ${allClientNamesForCase.join(", ")}:\n`;
    const serverName = getServerName(subClient);
    indent.push();
    content += `${indent.get()}initServer(&${receiverName}.trMu, &${receiverName}.tr${serverName}, func() *${serverName}Transport {\n`;
    content += `${indent.get()}return New${serverName}Transport(&${receiverName}.srv.${serverName}) })\n`;
    content += `${indent.get()}resp, err = ${receiverName}.tr${serverName}.Do(req)\n`;
    indent.pop();
  }
  content += `${indent.get()}default:\n`;
  content += `${indent.push().get()}err = fmt.Errorf("unhandled client %s", client)\n`;
  indent.pop();
  content += `${indent.get()}}\n\n`; // end switch
  content += `${indent.get()}return resp, err\n}\n\n`;
  return content;
}

function generateServerTransportMethodDispatch(
  serverTransport: string,
  client: go.Client,
  finalMethods: Array<go.MethodType>,
  indent: helpers.Indentation,
): string {
  if (finalMethods.length === 0) {
    return "";
  }

  const receiverName = serverTransport[0].toLowerCase();
  let content = `func (${receiverName} *${serverTransport}) ${dispatchMethodFake}(req *http.Request, method string) (*http.Response, error) {\n`;
  content += `${indent.get()}resultChan := make(chan result, 1)\n`;
  content += `${indent.get()}go func() {\n`;
  indent.push();
  content += `${indent.get()}var intercepted bool\n${indent.get()}var res result\n`;
  const interceptorVarName = getTransportInterceptorVarName(client);
  content += `${indent.get()} if ${interceptorVarName} != nil {\n`;
  content += `${indent.push().get()} res.resp, res.err, intercepted = ${interceptorVarName}.Do(req)\n`;
  content += `${indent.pop().get()}}\n`;
  content += `${indent.get()}if !intercepted {\n`;
  indent.push();
  content += `${indent.get()}switch method {\n`;

  for (const method of finalMethods) {
    content += `${indent.get()}case "${client.name}.${method.name}":\n`;
    content += `${indent.push().get()}res.resp, res.err = ${receiverName}.dispatch${method.name}(req)\n`;
    indent.pop();
  }

  content += `${indent.push().get()}default:\n`;
  content += `${indent.get()}res.err = fmt.Errorf("unhandled API %s", method)\n`;
  content += `${indent.pop().get()}}\n\n`; // end switch
  content += `${indent.pop().get()}}\n`; // end if !intercepted

  content += `${indent.get()}resultChan <- res\n`;
  content += `${indent.pop().get()}}()\n\n`; // end goroutine

  content += `${indent.get()}select {\n`;
  content += `${indent.get()}case <-req.Context().Done():\n`;
  content += `${indent.push().get()}return nil, req.Context().Err()\n`;
  content += `${indent.pop().get()}case res := <-resultChan:\n`;
  content += `${indent.push().get()}return res.resp, res.err\n`;
  content += `${indent.pop().get()}}\n}\n\n`;

  return content;
}

/**
 * generates the server transport methods for a fake server transport
 *
 * @param pkg contains the package content
 * @param serverTransport the name of the server transport type
 * @param finalMethods the array of methods for which to generate the fake transports
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the text for the server transport methods
 */
function generateServerTransportMethods(
  pkg: go.FakePackage,
  serverTransport: string,
  finalMethods: Array<go.MethodType>,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  if (finalMethods.length === 0) {
    return "";
  }

  imports.addForPkg(pkg.parent);
  imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/fake", "azfake");
  imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/fake/server");

  const receiverName = serverTransport[0].toLowerCase();

  let content = "";
  for (const method of finalMethods) {
    content += `func (${receiverName} *${serverTransport}) dispatch${method.name}(req *http.Request) (*http.Response, error) {\n`;
    content += `${indent.get()}if ${receiverName}.srv.${method.name} == nil {\n`;
    content += `${indent.push().get()}return nil, &nonRetriableError{errors.New("fake for method ${method.name} not implemented")}\n`;
    content += `${indent.pop().get()}}\n`;
    const scope = getDispatchScope(pkg, receiverName);

    switch (method.kind) {
      case "lroMethod":
      case "lroPageableMethod":
        // must check LRO before pager as you can have paged LROs
        content += dispatchForLROBody(pkg, receiverName, method, imports, indent, scope);
        break;
      case "method": {
        imports.add("slices");
        const vars = newDispatchVars(scope);
        content += dispatchForOperationBody(pkg, receiverName, method, imports, indent, vars);
        const respr = vars.respr;
        const respContent = scope.declare("respContent");
        const resp = scope.declare("resp");
        const err = vars.err();
        content += `${indent.get()}${respContent} := server.GetResponseContent(${respr})\n`;
        const formattedStatusCodes = helpers.formatStatusCodes(method.httpStatusCodes);
        content += `${indent.get()}if !slices.Contains([]int{${formattedStatusCodes}}, ${respContent}.HTTPStatus) {\n`;
        content += `${indent.push().get()}return nil, &nonRetriableError{fmt.Errorf("unexpected status code %d. acceptable values are ${formattedStatusCodes}", ${respContent}.HTTPStatus)}\n`;
        content += `${indent.pop().get()}}\n`;
        if (!method.returns.result || method.returns.result.kind === "headAsBooleanResult") {
          content += `${indent.get()}${resp}, ${err} := server.NewResponse(${respContent}, req, nil)\n`;
        } else if (method.returns.result.kind === "anyResult") {
          content += `${indent.get()}${resp}, ${err} := server.MarshalResponseAs${method.returns.result.format}(${respContent}, server.GetResponse(${respr}).${getResultFieldName(method.returns.result)}, req)\n`;
        } else if (method.returns.result.kind === "binaryResult") {
          content += `${indent.get()}${resp}, ${err} := server.NewResponse(${respContent}, req, &server.ResponseOptions{\n`;
          indent.push();
          content += `${indent.get()}Body: server.GetResponse(${respr}).${getResultFieldName(method.returns.result)},\n`;
          content += `${indent.get()}ContentType: req.Header.Get("Content-Type"),\n`;
          content += `${indent.pop().get()}})\n`;
        } else if (method.returns.result.kind === "monomorphicResult") {
          if (method.returns.result.type.kind === "encodedBytes") {
            const encoding = method.returns.result.type.encoding;
            content += `${indent.get()}${resp}, ${err} := server.MarshalResponseAsByteArray(${respContent}, server.GetResponse(${respr}).${getResultFieldName(method.returns.result)}, runtime.Base64${encoding}Format, req)\n`;
          } else if (method.returns.result.type.kind === "rawJSON") {
            imports.add("bytes");
            imports.add("io");
            content += `${indent.get()}${resp}, ${err} := server.NewResponse(${respContent}, req, &server.ResponseOptions{\n`;
            indent.push();
            content += `${indent.get()}Body: io.NopCloser(bytes.NewReader(server.GetResponse(${respr}).RawJSON)),\n`;
            content += `${indent.get()}ContentType: "application/json",\n`;
            content += `${indent.pop().get()}})\n`;
          } else if (method.returns.result.format === "Text") {
            let contentToMarshal: string;
            const respField = getResultFieldName(method.returns.result);
            const getResponseField = `server.GetResponse(${respr}).${respField}`;
            if (go.isPtr(method.returns.result.type, "scalar", "string")) {
              switch (method.returns.result.type.ptrType.kind) {
                case "scalar": {
                  imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/to");
                  // create a local var that will hold the string-formatted scalar
                  contentToMarshal = scope.declare(`formatted${respField}`);
                  content += `${indent.get()}var ${contentToMarshal} *string\n`;
                  const localVar = scope.child().declare(naming.uncapitalize(respField));
                  // we want the wrapped type so formatValue will deref it
                  const monomorphicType = method.returns.result.type;
                  // if value := server.GetResponse(respr).Value; value != nil {...format as string...}
                  content += `${indent.get()}${helpers.buildIfBlock(indent, {
                    condition: `${localVar} := ${getResponseField}; ${localVar} != nil`,
                    body: (indent) =>
                      `${indent.get()}${contentToMarshal} = to.Ptr(${helpers.formatValue(localVar, monomorphicType, imports)})\n`,
                  })}\n`;
                  break;
                }
                case "string":
                  contentToMarshal = getResponseField;
                  break;
              }
            } else {
              throw new CodegenError(
                "UnsupportedTsp",
                `unsupported text return kind ${method.returns.result.type.kind} for method ${method.receiver.type.name}.${method.name}`,
              );
            }
            content += `${indent.get()}${resp}, ${err} := server.MarshalResponseAsText(${respContent}, ${contentToMarshal}, req)\n`;
          } else {
            let respField = `.${getResultFieldName(method.returns.result)}`;
            if (
              method.returns.result.format === "XML" &&
              method.returns.result.type.kind === "slice"
            ) {
              respField = "";
            }
            let responseField = `server.GetResponse(${respr})${respField}`;
            if (go.isPtr(method.returns.result.type, "time")) {
              imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
              responseField = `(*datetime.${method.returns.result.type.ptrType.format})(${responseField})`;
            }
            content += `${indent.get()}${resp}, ${err} := server.MarshalResponseAs${method.returns.result.format}(${respContent}, ${responseField}, req)\n`;
          }
        } else if (
          method.returns.result.kind === "modelResult" ||
          method.returns.result.kind === "polymorphicResult"
        ) {
          const respField = `.${getResultFieldName(method.returns.result)}`;
          const responseField = `server.GetResponse(${respr})${respField}`;
          content += `${indent.get()}${resp}, ${err} := server.MarshalResponseAs${method.returns.result.format}(${respContent}, ${responseField}, req)\n`;
        }

        content += `${indent.get()}if ${err} != nil {\n`;
        content += `${indent.push().get()}return nil, ${err}\n`;
        content += `${indent.pop().get()}}\n`;

        // propagate any header response values into the *http.Response
        for (const header of method.returns.headers) {
          if (header.kind === "headerMapResponse") {
            const loopScope = scope.child();
            const k = loopScope.declare("k");
            const v = loopScope.declare("v");
            content += `${indent.get()}for ${k}, ${v} := range server.GetResponse(${respr}).${header.fieldName} {\n`;
            content += `${indent.push().get()}if ${v} != nil {\n`;
            content += `${indent.push().get()}${resp}.Header.Set("${header.headerName}"+${k}, *${v})\n`;
            content += `${indent.pop().get()}}\n`;
            content += `${indent.pop().get()}}\n`;
          } else {
            const val = scope.child().declare("val");
            content += `${indent.get()}if ${val} := server.GetResponse(${respr}).${header.fieldName}; ${val} != nil {\n`;
            content += `${indent.push().get()}${resp}.Header.Set("${helpers.canonicalizeHeaderName(header.headerName)}", ${helpers.formatValue(val, header.type, imports)})\n`;
            content += `${indent.pop().get()}}\n`;
          }
        }

        content += `${indent.get()}return ${resp}, nil\n`;
        break;
      }
      case "pageableMethod":
        content += dispatchForPagerBody(pkg, receiverName, method, imports, indent, scope);
        break;
      case "sseMethod":
        content += dispatchForSseBody(pkg, receiverName, method, imports, indent, scope);
        break;
      default:
        method satisfies never;
    }
    content += "}\n\n";
  }

  return content;
}

/**
 * generates the core dispatching logic for a server dispatch method.
 * this code is common to all method types.
 *
 * @param pkg contains the package content
 * @param receiverName the name of the receiver for the dispatch method
 * @param method the method for which to emit dispatching logic
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @param vars the locals for the block containing the dispatching logic
 * @returns the text for dispatching logic
 */
function dispatchForOperationBody(
  pkg: go.FakePackage,
  receiverName: string,
  method: go.MethodType,
  imports: ImportManager,
  indent: helpers.Indentation,
  vars: DispatchVars,
): string {
  const scope = vars.scope;
  const methodParamGroups = helpers.getMethodParamGroups(method);
  const numPathParams = methodParamGroups.pathParams.filter(
    (each: go.PathParameter) =>
      !go.isLiteralParameter(each.style) && !go.isAPIVersionParameter(each),
  ).length;
  let content = "";
  if (numPathParams > 0) {
    imports.add("regexp");
    const regexStr = scope.declare("regexStr");
    vars.regex = scope.declare("regex");
    vars.matches = scope.declare("matches");
    content += `${indent.get()}const ${regexStr} = \`${createPathParamsRegex(method, methodParamGroups.pathParams)}\`\n`;
    content += `${indent.get()}${vars.regex} := regexp.MustCompile(${regexStr})\n`;
    content += `${indent.get()}${vars.matches} := ${vars.regex}.FindStringSubmatch(req.URL.EscapedPath())\n`;
    // the total number of matches is the number of capture groups
    // plus the full match. so we add + 1 to include the full match.
    content += `${indent.get()}if len(${vars.matches}) < ${numPathParams + 1} {\n`;
    content += `${indent.push().get()}return nil, fmt.Errorf("failed to parse path %s", req.URL.Path)\n${indent.pop().get()}}\n`;
  }

  const allQueryParams = methodParamGroups.encodedQueryParams.concat(
    methodParamGroups.unencodedQueryParams,
  );
  if (
    allQueryParams.find(
      (each: go.QueryParameter) =>
        each.location === "method" &&
        !go.isLiteralParameter(each.style) &&
        !isRawQueryExpansion(each),
    )
  ) {
    vars.qp = scope.declare("qp");
    content += `${indent.get()}${vars.qp} := req.URL.Query()\n`;
  }

  // note that these are mutually exclusive
  const bodyParam = methodParamGroups.bodyParam;
  const formBodyParams = methodParamGroups.formBodyParams;
  const multipartBodyParams = methodParamGroups.multipartBodyParams;
  const partialBodyParams = methodParamGroups.partialBodyParams;

  if (bodyParam) {
    switch (bodyParam.bodyFormat) {
      case "JSON":
      case "XML":
        if (bodyParam && !go.isLiteralParameter(bodyParam.style)) {
          imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/fake", "azfake");
          const errCheck = () =>
            `${indent.get()}if ${vars.err()} != nil {\n${indent.push().get()}return nil, ${vars.err()}\n${indent.pop().get()}}\n`;
          if (
            bodyParam.type.kind === "interface" ||
            (bodyParam.bodyFormat === "JSON" &&
              helpers.recursiveUnwrapMapSlice(bodyParam.type).kind === "interface")
          ) {
            requiredHelpers.readRequestBody = true;
            const raw = scope.declare("raw");
            content += `${indent.get()}${raw}, ${vars.err()} := readRequestBody(req)\n`;
            content += errCheck();
            vars.body = scope.declare("body");
            content += `${indent.get()}${vars.body}, ${vars.err()} := ${helpers.getDiscriminatorUnmarshallerName(bodyParam.type)}(${raw})\n`;
            content += errCheck();
          } else {
            vars.body = scope.declare("body");
            switch (bodyParam.type.kind) {
              case "encodedBytes":
                content += `${indent.get()}${vars.body}, ${vars.err()} := server.UnmarshalRequestAsByteArray(req, runtime.Base64${bodyParam.type.encoding}Format)\n`;
                content += errCheck();
                break;
              case "rawJSON":
                imports.add("io");
                content += `${indent.get()}${vars.body}, ${vars.err()} := io.ReadAll(req.Body)\n`;
                content += errCheck();
                content += `${indent.get()}req.Body.Close()\n`;
                break;
              default: {
                const bodyParamType = go.unwrapPtr(bodyParam.type);
                imports.addForType(bodyParamType);
                let bodyTypeName = go.getTypeDeclaration(bodyParamType, pkg);
                if (bodyParamType.kind === "time") {
                  imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
                  bodyTypeName = `datetime.${bodyParamType.format}`;
                }
                content += `${indent.get()}${vars.body}, ${vars.err()} := server.UnmarshalRequestAs${bodyParam.bodyFormat}[${bodyTypeName}](req)\n`;
                content += errCheck();
              }
            }
          }
        }
        break;
      case "Text":
        if (bodyParam && !go.isLiteralParameter(bodyParam.style)) {
          imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/fake", "azfake");
          content += emitTextBodyUnmarshal(pkg, bodyParam, imports, indent, vars);
        }
        break;
    }
    // nothing to do for binary media type
  } else if (multipartBodyParams.length > 0) {
    imports.add("io");
    imports.add("mime");
    imports.add("mime/multipart");
    const params = scope.declare("params");
    const reader = scope.declare("reader");
    content += `${indent.get()}_, ${params}, ${vars.err()} := mime.ParseMediaType(req.Header.Get("Content-Type"))\n`;
    content += `${indent.get()}if ${vars.err()} != nil {\n${indent.push().get()}return nil, ${vars.err()}\n${indent.pop().get()}}\n`;
    content += `${indent.get()}${reader} := multipart.NewReader(req.Body, ${params}["boundary"])\n`;
    for (const param of multipartBodyParams) {
      // literal parts have no formal parameter
      if (go.isLiteralParameter(param.style)) {
        continue;
      }
      content += `${indent.get()}var ${scope.declareFor(param, param.name)} ${go.getTypeDeclaration(param.type, pkg)}\n`;
    }

    // the loop's locals yield to the part locals declared above
    const loopScope = scope.child();
    const part = loopScope.declare("part");
    const partContent = loopScope.declare("content");
    const fn = loopScope.declare("fn");
    const err = vars.err();
    content += `${indent.get()}for {\n`;
    indent.push();
    content += `${indent.get()}var ${part} *multipart.Part\n`;
    content += `${indent.get()}${part}, ${err} = ${reader}.NextPart()\n`;
    content += `${indent.get()}if errors.Is(${err}, io.EOF) {\n${indent.push().get()}break\n`;
    content += `${indent.pop().get()}} else if ${err} != nil {\n${indent.push().get()}return nil, ${err}\n${indent.pop().get()}}\n`;
    // literal parts are discarded unread so the buffer is only needed for the other parts
    if (multipartBodyParams.some((param) => !go.isLiteralParameter(param.style))) {
      content += `${indent.get()}var ${partContent} []byte\n`;
    }
    content += `${indent.get()}switch ${fn} := ${part}.FormName(); ${fn} {\n`;

    // specify boolTarget if parsing bools happens in place.
    // i.e. the result from the parsing doesn't require further conversion (e.g. casting)
    // otherwise the parsed value is in the returned local.
    const parsePrimitiveType = function (
      caseScope: Scope,
      typeName: go.ScalarType,
      boolTarget?: string,
    ): { text: string; parsed: string } {
      const parsed = caseScope.declare("parsed");
      let parseErr = caseScope.declare("parseErr");
      const parseResults = `${parsed}, ${parseErr}`;
      let parsingCode: string;
      imports.add("strconv");
      switch (typeName) {
        case "bool":
          if (boolTarget) {
            // we reuse the err var declared earlier when calling reader.NextPart()
            parsingCode = `${indent.get()}${boolTarget}, ${err} = strconv.ParseBool(string(${partContent}))\n`;
            parseErr = err;
          } else {
            parsingCode = `${indent.get()}${parseResults} := strconv.ParseBool(string(${partContent}))\n`;
          }
          break;
        case "float32":
        case "float64":
          parsingCode = `${indent.get()}${parseResults} := strconv.ParseFloat(string(${partContent}), ${helpers.getBitSizeForNumber(typeName)})\n`;
          break;
        case "int8":
        case "int16":
        case "int32":
        case "int64":
          parsingCode = `${indent.get()}${parseResults} := strconv.ParseInt(string(${partContent}), 10, ${helpers.getBitSizeForNumber(typeName)})\n`;
          break;
        default:
          throw new CodegenError(
            "InternalError",
            `unhandled multipart parameter primitive type ${typeName}`,
          );
      }
      parsingCode += `${indent.get()}if ${parseErr} != nil {\n${indent.push().get()}return nil, ${parseErr}\n${indent.pop().get()}}\n`;
      return { text: parsingCode, parsed };
    };

    const isModelType = function (type: go.WireType): type is go.Model | go.PolymorphicModel {
      return type.kind === "model" || type.kind === "polymorphicModel";
    };

    const emitCase = function (
      caseValue: string,
      paramVar: string,
      type: go.WireType,
      destIsByValue: boolean,
    ): string {
      // each case clause is its own block
      const caseScope = loopScope.child();
      let caseContent = `${indent.get()}case ${helpers.formatGoStringLiteral(caseValue)}:\n`;
      indent.push();
      caseContent += `${indent.get()}${partContent}, ${err} = io.ReadAll(${part})\n`;
      caseContent += `${indent.get()}if ${err} != nil {\n${indent.push().get()}return nil, ${err}\n${indent.pop().get()}}\n`;
      let assignedValue: string | undefined;
      const elementType = helpers.recursiveUnwrapMapSlice(type);
      if (
        isModelType(elementType) ||
        // an interface can't be the target of json.Unmarshal
        (helpers.isMultipartJSONPart(type) && elementType.kind !== "interface")
      ) {
        imports.add("encoding/json");
        caseContent += `${indent.get()}if ${err} = json.Unmarshal(${partContent}, &${paramVar}); ${err} != nil {\n${indent.push().get()}return nil, ${err}\n${indent.pop().get()}}\n`;
      } else if (type.kind === "readSeekCloser") {
        imports.add("bytes");
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/streaming");
        assignedValue = `streaming.NopCloser(bytes.NewReader(${partContent}))`;
      } else if (type.kind === "constant") {
        let from: string;
        switch (type.type) {
          case "bool":
          case "float32":
          case "float64":
          case "int32":
          case "int64": {
            const parsed = parsePrimitiveType(caseScope, type.type);
            caseContent += parsed.text;
            from = parsed.parsed;
            break;
          }
          case "string":
            from = partContent;
            break;
        }
        assignedValue = `${go.getTypeDeclaration(type, pkg)}(${from})`;
      } else if (type.kind === "scalar") {
        switch (type.type) {
          case "bool":
            if (destIsByValue) {
              // ParseBool happens in place, so no need to set assignedValue
              caseContent += parsePrimitiveType(caseScope, type.type, paramVar).text;
            } else {
              const parsed = parsePrimitiveType(caseScope, type.type);
              caseContent += parsed.text;
              assignedValue = parsed.parsed;
            }
            break;
          case "float32":
          case "float64":
          case "int8":
          case "int16":
          case "int32":
          case "int64": {
            const parsed = parsePrimitiveType(caseScope, type.type);
            caseContent += parsed.text;
            assignedValue = `${type.type}(${parsed.parsed})`;
            break;
          }
          default:
            throw new CodegenError(
              "InternalError",
              `unhandled multipart parameter primitive type ${type.type}`,
            );
        }
      } else if (type.kind === "string") {
        assignedValue = `string(${partContent})`;
      } else if (helpers.recursiveUnwrapMapSlice(type).kind === "multipartContent") {
        imports.add("bytes");
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/streaming");
        const bodyContent = `streaming.NopCloser(bytes.NewReader(${partContent}))`;
        const contentType = `${part}.Header.Get("Content-Type")`;
        const filename = `${part}.FileName()`;
        if (type.kind === "slice") {
          caseContent += `${indent.get()}${paramVar} = append(${paramVar}, streaming.MultipartContent{\n`;
          indent.push();
          caseContent += `${indent.get()}Body: ${bodyContent},\n`;
          caseContent += `${indent.get()}ContentType: ${contentType},\n`;
          caseContent += `${indent.get()}Filename: ${filename},\n`;
          caseContent += `${indent.pop().get()}})\n`;
        } else if (!destIsByValue) {
          caseContent += `${indent.get()}${paramVar} = &streaming.MultipartContent{\n`;
          indent.push();
          caseContent += `${indent.get()}Body: ${bodyContent},\n`;
          caseContent += `${indent.get()}ContentType: ${contentType},\n`;
          caseContent += `${indent.get()}Filename: ${filename},\n`;
          caseContent += `${indent.pop().get()}}\n`;
        } else {
          caseContent += `${indent.get()}${paramVar}.Body = ${bodyContent}\n`;
          caseContent += `${indent.get()}${paramVar}.ContentType = ${contentType}\n`;
          caseContent += `${indent.get()}${paramVar}.Filename = ${filename}\n`;
        }
      } else if (type.kind === "slice") {
        if (type.itemType.kind === "readSeekCloser") {
          imports.add("bytes");
          imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/streaming");
          assignedValue = `append(${paramVar}, streaming.NopCloser(bytes.NewReader(${partContent})))`;
        } else {
          throw new CodegenError(
            "InternalError",
            `unhandled multipart parameter array element kind ${type.itemType.kind}`,
          );
        }
      } else if (type.kind === "encodedBytes") {
        imports.add("encoding/base64");
        caseContent += `${indent.get()}${paramVar}, ${err} = base64.${type.encoding}Encoding.DecodeString(string(${partContent}))\n`;
        caseContent += `${indent.get()}if ${err} != nil {\n${indent.push().get()}return nil, ${err}\n${indent.pop().get()}}\n`;
      } else {
        throw new CodegenError("InternalError", `unhandled multipart parameter kind ${type.kind}`);
      }

      if (assignedValue) {
        if (!destIsByValue) {
          imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/to");
          assignedValue = `to.Ptr(${assignedValue})`;
        }
        caseContent += `${indent.get()}${paramVar} = ${assignedValue}\n`;
      }

      indent.pop();
      return caseContent;
    };

    for (const param of multipartBodyParams) {
      if (go.isLiteralParameter(param.style)) {
        // the part's value is fixed so it's accepted but not passed to the fake
        content += `${indent.get()}case ${helpers.formatGoStringLiteral(param.partName)}:\n`;
        continue;
      }
      const paramVar = scope.lookup(param)!;
      // a form data model is sent as a part per field, other models are sent as a JSON part
      if (isModelType(param.type) && param.type.annotations.multipartFormData) {
        for (const field of param.type.fields) {
          content += emitCase(
            field.serializedName,
            `${paramVar}.${field.name}`,
            go.unwrapPtr(field.type),
            field.type.kind !== "ptr",
          );
        }
      } else {
        // optional params are wrapped in a pointer; the local var is declared
        // as the pointer type, so dispatch on the unwrapped type and let
        // emitCase wrap the value in to.Ptr when the destination is by-ref.
        content += emitCase(
          param.partName,
          paramVar,
          go.unwrapPtr(param.type),
          !go.isPtr(param.type),
        );
      }
    }

    content += `${indent.get()}default:\n`;
    content += `${indent.push().get()}return nil, fmt.Errorf("unexpected part %s", ${fn})\n`;
    content += `${indent.pop().get()}}\n`; // end switch
    content += `${indent.pop().get()}}\n`; // end for
  } else if (formBodyParams.length > 0) {
    for (const param of formBodyParams) {
      content += `${indent.get()}var ${scope.declareFor(param, param.name)} ${go.getTypeDeclaration(param.type, pkg)}\n`;
    }
    const parseErr = scope.child().declare("err");
    content += `${indent.get()}if ${parseErr} := req.ParseForm(); ${parseErr} != nil {\n${indent.push().get()}return nil, &nonRetriableError{fmt.Errorf("failed parsing form data: %v", ${parseErr})}\n${indent.pop().get()}}\n`;
    const key = scope.child().declare("key");
    content += `${indent.get()}for ${key} := range req.Form {\n`;
    content += `${indent.push().get()}switch ${key} {\n`;
    for (const param of formBodyParams) {
      content += `${indent.get()}case "${param.formDataName}":\n`;
      let assignedValue: string;
      switch (param.type.kind) {
        case "constant":
          assignedValue = `${go.getTypeDeclaration(param.type, pkg)}(req.FormValue(${key}))`;
          break;
        case "string":
          assignedValue = `req.FormValue(${key})`;
          break;
        default:
          throw new CodegenError(
            "InternalError",
            `unhandled form parameter kind ${param.type.kind}`,
          );
      }
      content += `${indent.push().get()}${scope.lookup(param)} = ${assignedValue}\n`;
      indent.pop();
    }
    content += `${indent.pop().get()}}\n`; // end switch
    content += `${indent.get()}}\n`; // end for
  } else if (partialBodyParams.length > 0) {
    // construct the partial body params type and unmarshal it
    const partialBodyType = scope.declare("partialBodyParams");
    content += `${indent.get()}type ${partialBodyType} struct {\n`;
    indent.push();
    for (const partialBodyParam of partialBodyParams) {
      imports.addForType(partialBodyParam.type);
      content += `${indent.get()}${naming.capitalize(partialBodyParam.name)} ${go.getTypeDeclaration(partialBodyParam.type, pkg)} \`json:"${partialBodyParam.serializedName}"\`\n`;
    }
    content += `${indent.pop().get()}}\n`;
    vars.body = scope.declare("body");
    content += `${indent.get()}${vars.body}, ${vars.err()} := server.UnmarshalRequestAs${partialBodyParams[0].format}[${partialBodyType}](req)\n`;
    content += `${indent.get()}if ${vars.err()} != nil {\n${indent.push().get()}return nil, ${vars.err()}\n${indent.pop().get()}}\n`;
  }

  const result = parseHeaderPathQueryParams(pkg, method, imports, indent, vars);
  content += result.content;

  // translate each partial body param to its field within the unmarshalled body
  for (const partialBodyParam of partialBodyParams) {
    result.params.set(
      partialBodyParam,
      `${helpers.deref(partialBodyParam.type)}${vars.body}.${naming.capitalize(partialBodyParam.name)}`,
    );
  }

  const apiCall = `:= ${receiverName}.srv.${method.name}(${populateApiParams(pkg, method, result.params, imports, vars)})`;
  if (method.kind === "pageableMethod") {
    vars.respr = scope.declare("resp");
    content += `${vars.respr} ${apiCall}\n`;
    return content;
  }
  vars.respr = scope.declare("respr");
  vars.errRespr = scope.declare("errRespr");
  const respErr = scope.child().declare("respErr");
  content += `${indent.get()}${vars.respr}, ${vars.errRespr} ${apiCall}\n`;
  content += `${indent.get()}if ${respErr} := server.GetError(${vars.errRespr}, req); ${respErr} != nil {\n`;
  content += `${indent.push().get()}return nil, ${respErr}\n${indent.pop().get()}}\n`;
  return content;
}

function emitTextBodyUnmarshal(
  pkg: go.FakePackage,
  bodyParam: go.BodyParameter,
  imports: ImportManager,
  indent: helpers.Indentation,
  vars: DispatchVars,
): string {
  const bodyParamType = go.unwrapPtr(bodyParam.type);

  // we pass the unwrapped param type since we'll be declaring
  // a local of the underlying type and we don't want it to be
  // pointer-to-type
  const typeName = go.getTypeDeclaration(bodyParamType, pkg);
  const optional = !go.isRequiredParameter(bodyParam.style);

  const body = (vars.body = vars.scope.declare("body"));
  // when optional, the parsing happens within an if block
  const parseScope = optional ? vars.scope.child() : vars.scope;
  const bodyRaw = parseScope.declare("bodyRaw");
  const err = optional ? parseScope.declare("err") : vars.err();
  let content = "";
  if (optional) {
    imports.addForType(bodyParam.type);
    content += `${indent.get()}var ${body} ${typeName}\n`;
    content += `${indent.get()}if req.Body != nil {\n`;
    indent.push();
  }

  content += `${indent.get()}${bodyRaw}, ${err} := server.UnmarshalRequestAsText(req)\n`;
  content += `${indent.get()}${helpers.buildErrCheck(indent, err, "nil")}\n`;

  const assignOrDecl = optional ? "=" : ":=";

  switch (bodyParamType.kind) {
    case "string":
      content += `${indent.get()}${body} ${assignOrDecl} ${bodyRaw}\n`;
      break;
    case "constant":
      imports.addForType(bodyParam.type);
      if (bodyParamType.type === "string") {
        content += `${indent.get()}${body} ${assignOrDecl} ${typeName}(${bodyRaw})\n`;
      } else {
        const bodyParsed = parseScope.declare("bodyParsed");
        content += helpers.emitScalarParsing(
          bodyParamType,
          bodyRaw,
          bodyParsed,
          parseScope.reuse(err),
          imports,
          indent,
          parseScope,
        );
        content += `${indent.get()}${helpers.buildErrCheck(indent, err, "nil")}\n`;
        content += `${indent.get()}${body} ${assignOrDecl} ${typeName}(${bodyParsed})\n`;
      }
      break;
    case "scalar": {
      const bodyParsed = optional ? parseScope.declare("bodyParsed") : body;
      content += helpers.emitScalarParsing(
        bodyParamType,
        bodyRaw,
        bodyParsed,
        parseScope.reuse(err),
        imports,
        indent,
        parseScope,
      );
      content += `${indent.get()}${helpers.buildErrCheck(indent, err, "nil")}\n`;
      if (optional) {
        content += `${indent.get()}${body} = ${bodyParsed}\n`;
      }
      break;
    }
    case "time": {
      const bodyParsed = parseScope.declare("bodyParsed");
      content += helpers.emitTimeParsing(
        bodyRaw,
        bodyParamType,
        bodyParsed,
        parseScope.reuse(err),
        imports,
        indent,
      );
      content += `${indent.get()}${helpers.buildErrCheck(indent, err, "nil")}\n`;
      content += `${indent.get()}${body} ${assignOrDecl} ${bodyParsed}\n`;
      break;
    }
    default:
      throw new CodegenError("InternalError", `unhandled text body type ${bodyParam.type.kind}`);
  }

  if (optional) {
    content += `${indent.pop().get()}}\n`;
  }
  return content;
}

function getMethodStatusCodes(method: go.MethodType): Array<number> {
  // NOTE: don't modify the original array!
  const statusCodes = Array.from(method.httpStatusCodes);
  switch (method.kind) {
    case "lroMethod":
    case "lroPageableMethod":
      if (!statusCodes.includes(200)) {
        // pollers always include 200 as an acceptable status code so we emulate that here
        statusCodes.unshift(200);
      }
      if (!method.returns.result && !statusCodes.includes(204)) {
        // also include 204 if the LRO doesn't return a body
        statusCodes.push(204);
      }
      break;
  }
  return statusCodes;
}

/**
 * generates the dispatching logic for an LRO server dispatch method
 *
 * @param pkg contains the package contents
 * @param receiverName the name of the receiver for the dispatch method
 * @param method the LRO method for which to emit the dispatch logic
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @param scope the scope of the dispatch method's body
 * @returns the text for the LRO dispatch logic
 */
function dispatchForLROBody(
  pkg: go.FakePackage,
  receiverName: string,
  method: go.LROMethod | go.LROPageableMethod,
  imports: ImportManager,
  indent: helpers.Indentation,
  scope: Scope,
): string {
  const localVarName = scope.declare(naming.uncapitalize(method.name));
  const operationStateMachine = `${receiverName}.${naming.uncapitalize(method.name)}`;
  let content = `${indent.get()}${localVarName} := ${operationStateMachine}.get(req)\n`;
  content += `${indent.get()}if ${localVarName} == nil {\n`;
  // the request parsing code is within the if block
  const vars = newDispatchVars(scope.child());
  content += dispatchForOperationBody(pkg, receiverName, method, imports, indent, vars);
  indent.push();
  content += `${indent.get()}${localVarName} = &${vars.respr}\n`;
  content += `${indent.get()}${operationStateMachine}.add(req, ${localVarName})\n`;
  content += `${indent.pop().get()}}\n\n`;

  const resp = scope.declare("resp");
  const err = scope.declare("err");
  content += `${indent.get()}${resp}, ${err} := server.PollerResponderNext(${localVarName}, req)\n`;
  // remove exhausted responders before returning errors (e.g. SetTerminalError),
  // while keeping queued responses for non-terminal polling errors
  content += `${indent.get()}if !server.PollerResponderMore(${localVarName}) {\n`;
  content += `${indent.push().get()}${operationStateMachine}.remove(req)\n`;
  content += `${indent.pop().get()}}\n`;
  content += `${indent.get()}if ${err} != nil {\n`;
  content += `${indent.push().get()}return nil, ${err}\n`;
  content += `${indent.pop().get()}}\n\n`;

  imports.add("slices");
  const formattedStatusCodes = helpers.formatStatusCodes(getMethodStatusCodes(method));
  content += `${indent.get()}if !slices.Contains([]int{${formattedStatusCodes}}, ${resp}.StatusCode) {\n`;
  indent.push();
  content += `${indent.get()}${operationStateMachine}.remove(req)\n`;
  content += `${indent.get()}return nil, &nonRetriableError{fmt.Errorf("unexpected status code %d. acceptable values are ${formattedStatusCodes}", ${resp}.StatusCode)}\n`;
  content += `${indent.pop().get()}}\n\n`;
  content += `${indent.get()}return ${resp}, nil\n`;
  return content;
}

/**
 * generates the dispatching logic for a paged server dispatch method
 *
 * @param pkg contains the package contents
 * @param receiverName the name of the receiver for the dispatch method
 * @param method the pageable method for which to emit the dispatch logic
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @param scope the scope of the dispatch method's body
 * @returns the text for the pageable dispatch logic
 */
function dispatchForPagerBody(
  pkg: go.FakePackage,
  receiverName: string,
  method: go.PageableMethod,
  imports: ImportManager,
  indent: helpers.Indentation,
  scope: Scope,
): string {
  const localVarName = scope.declare(naming.uncapitalize(method.name));
  const operationStateMachine = `${receiverName}.${naming.uncapitalize(method.name)}`;
  let content = `${indent.get()}${localVarName} := ${operationStateMachine}.get(req)\n`;
  content += `${indent.get()}if ${localVarName} == nil {\n`;
  // the request parsing code is within the if block
  const vars = newDispatchVars(scope.child());
  content += dispatchForOperationBody(pkg, receiverName, method, imports, indent, vars);
  indent.push();
  content += `${indent.get()}${localVarName} = &${vars.respr}\n`;
  content += `${indent.get()}${operationStateMachine}.add(req, ${localVarName})\n`;
  if (method.strategy?.kind === "nextLink") {
    imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/to");
    // the callback only references its own params
    const callbackScope = vars.scope.child();
    const page = callbackScope.declare("page");
    const createLink = callbackScope.declare("createLink");
    content += `${indent.get()}server.PagerResponderInjectNextLinks(${localVarName}, req, func(${page} *${go.getTypeDeclaration(method.returns, pkg)}, ${createLink} func() string) {\n`;
    content += `${indent.push().get()}${page}.${helpers.buildNextLinkPath(method.strategy)} = to.Ptr(${createLink}())\n`;
    content += `${indent.pop().get()}})\n`;
  }
  indent.pop();
  content += `${indent.get()}}\n`; // end if
  const resp = scope.declare("resp");
  const err = scope.declare("err");
  content += `${indent.get()}${resp}, ${err} := server.PagerResponderNext(${localVarName}, req)\n`;
  content += `${indent.get()}if ${err} != nil {\n`;
  indent.push();
  // runtime.Pager enters a terminal state on any page error, so discard the responder
  content += `${indent.get()}${operationStateMachine}.remove(req)\n`;
  content += `${indent.get()}return nil, ${err}\n`;
  content += `${indent.pop().get()}}\n`;

  imports.add("slices");
  const formattedStatusCodes = helpers.formatStatusCodes(method.httpStatusCodes);
  content += `${indent.get()}if !slices.Contains([]int{${formattedStatusCodes}}, ${resp}.StatusCode) {\n`;
  indent.push();
  content += `${indent.get()}${operationStateMachine}.remove(req)\n`;
  content += `${indent.get()}return nil, &nonRetriableError{fmt.Errorf("unexpected status code %d. acceptable values are ${formattedStatusCodes}", ${resp}.StatusCode)}\n`;
  content += `${indent.pop().get()}}\n`;

  content += `${indent.get()}if !server.PagerResponderMore(${localVarName}) {\n`;
  content += `${indent.push().get()}${operationStateMachine}.remove(req)\n`;
  content += `${indent.pop().get()}}\n`;
  content += `${indent.get()}return ${resp}, nil\n`;
  return content;
}

/**
 * generates the dispatching logic that serializes an SSE responder as an event stream
 *
 * @param pkg contains the package contents
 * @param receiverName the name of the receiver for the dispatch method
 * @param method the SSE method for which to emit the dispatch logic
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @param scope the scope of the dispatch method's body
 * @returns the text for the SSE dispatch logic
 */
function dispatchForSseBody(
  pkg: go.FakePackage,
  receiverName: string,
  method: go.SseMethod,
  imports: ImportManager,
  indent: helpers.Indentation,
  scope: Scope,
): string {
  const vars = newDispatchVars(scope);
  let content = dispatchForOperationBody(pkg, receiverName, method, imports, indent, vars);
  if (!method.returns.result || method.returns.result.kind !== "sseResult") {
    throw new Error("missing result");
  }

  // when the method has a request body, dispatchForOperationBody
  // already declared body for it so we use a distinct name
  const paramGroups = helpers.getMethodParamGroups(method);
  const hasRequestBody =
    paramGroups.bodyParam !== undefined ||
    paramGroups.formBodyParams.length > 0 ||
    paramGroups.multipartBodyParams.length > 0 ||
    paramGroups.partialBodyParams.length > 0;
  const bodyVar = hasRequestBody
    ? scope.declare("streamBody")
    : scope.declare("body", "streamBody");
  const resp = scope.declare("resp");
  const err = vars.err();

  content += `${indent.get()}${bodyVar}, ${err} := server.MarshalSSEResponder(&${vars.respr}, ${go.getSseEncoderName(method.returns.result.type.eventType)})\n`;
  content += `${indent.get()}${helpers.buildErrCheck(indent, err, "nil")}\n`;
  content += `${indent.get()}${resp}, ${err} := server.NewResponse(server.ResponseContent{HTTPStatus: ${helpers.formatStatusCode(method.httpStatusCodes[0])}}, req, &server.ResponseOptions{\n`;
  content += `${indent.push().get()}Body: ${bodyVar},\n`;
  content += `${indent.get()}ContentType: "text/event-stream",\n`;
  content += `${indent.pop().get()}})\n`;
  content += `${indent.get()}${helpers.buildErrCheck(indent, err, "nil")}\n`;
  content += `${indent.get()}return ${resp}, nil\n`;
  return content;
}

function sanitizeRegexpCaptureGroupName(name: string): string {
  // dash '-' characters are not allowed so replace them with '_'
  return name.replace("-", "_");
}

function createPathParamsRegex(method: go.MethodType, pathParams: Array<go.PathParameter>): string {
  // "/subscriptions/{subscriptionId}/resourcegroups/{resourceGroupName}/providers/{resourceProviderNamespace}/{parentResourcePath}/{resourceType}/{resourceName}"
  // each path param will replaced with a regex capture.
  // note that some path params are optional.
  let urlPath = method.httpPath.split("?")[0];
  // escape any characters in the path that could be interpreted as regex tokens
  // per RFC3986, these are the pchars that also double as regex tokens
  // . $ * + ()
  urlPath = urlPath.replace(/([.$*+()])/g, "\\$1");
  for (const param of pathParams) {
    const toReplace = `{${param.pathSegment}}`;
    // most path params are URL encoded by the client, so their values never
    // contain a path delimiter and the capture must exclude '/' to avoid
    // consuming subsequent path segments. however, skip-encoding params
    // (allowReserved, e.g. ARM scopes/resource IDs such as {+scope}) are
    // inserted unescaped and can span multiple path segments, so their
    // captures must also admit '/'.
    // NOTE: Use "$$" because "$&" and "$'" are special replacement patterns.
    const pathDelimiter = !param.isEncoded || param.pathStyle === "path" ? "/" : "";
    let replaceWith = `(?P<${sanitizeRegexpCaptureGroupName(param.pathSegment)}>[a-zA-Z0-9._~%!$$&'()*+,;=:@${pathDelimiter}-]+)`;
    if (param.pathStyle === "path") {
      replaceWith = `(?P<${sanitizeRegexpCaptureGroupName(param.pathSegment)}>/${param.isEncoded && (param.kind === "pathScalarParam" || !param.explode) ? "[^/]*" : ".*?"})`;
    } else if (param.pathStyle !== "simple") {
      const { prefix } = getPathExpansionStyle(param);
      const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const suffix = `[a-zA-Z0-9._~%!$$&'()*+,;=:@${pathDelimiter}-]*`;
      let expansion = escapedPrefix + suffix;
      if (param.pathStyle === "matrix" && prefix !== ";") {
        const entry = `${escapedPrefix}(?:=${suffix.replace(";", "")})?`;
        expansion = param.kind === "pathCollectionParam" && param.explode ? `(?:${entry})+` : entry;
      }
      replaceWith = `(?P<${sanitizeRegexpCaptureGroupName(param.pathSegment)}>${expansion})`;
    }
    if (param.style === "optional" || param.style === "flag") {
      replaceWith += "?";
    }
    urlPath = urlPath.replace(toReplace, replaceWith);
  }
  return urlPath + (pathParams.some((param) => param.pathStyle === "path") ? "$" : "");
}

interface parseResult {
  // contains the param parsing code
  content: string;

  // maps a param name to the var containing the "final" value.
  // only params that required parsing/casting will have an entry.
  params: Map<go.MethodParameter, string>;
}

/**
 * parses header/path/query params as required
 *
 * @param pkg contains the package contents
 * @param method the method for which to emit parameter parsing logic
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @param vars the locals for the block containing the parsing code
 * @returns the parsing code and the params that contain the parsed values
 */
function parseHeaderPathQueryParams(
  pkg: go.FakePackage,
  method: go.MethodType,
  imports: ImportManager,
  indent: helpers.Indentation,
  vars: DispatchVars,
): parseResult {
  let content = "";
  const scope = vars.scope;
  const paramValues = new Map<go.MethodParameter, string>();

  // the param group locals are passed to the fake so they take priority over the other locals
  for (const param of method.parameters) {
    if (param.group && !scope.lookup(param.group)) {
      scope.declareFor(param.group, naming.uncapitalize(param.group.name));
    }
  }

  const allocateLocalName = function (candidate: string): string {
    return scope.declare(candidate);
  };

  const createLocalVariableName = function (param: go.MethodParameter, suffix: string): string {
    const paramName = allocateLocalName(`${naming.uncapitalize(param.name)}${suffix}`);
    paramValues.set(param, paramName);
    return paramName;
  };

  const emitNumericConversion = function (
    src: string,
    type: "float32" | "float64" | "int32" | "int64",
  ): string {
    imports.add("strconv");
    let precision: "32" | "64" = "32";
    if (type === "float64" || type === "int64") {
      precision = "64";
    }
    let parseType: "Int" | "Float" = "Int";
    let base = "10, ";
    if (type === "float32" || type === "float64") {
      parseType = "Float";
      base = "";
    }
    return `strconv.Parse${parseType}(${src}, ${base}${precision})`;
  };

  // track the param groups that need to be instantiated/populated.
  // we track the params separately as it might be a subset of ParameterGroup.params
  const paramGroups = new Map<go.ParameterGroup, Array<go.MethodParameter>>();
  const queryExpansions = new Map<go.QueryExpansion, string>();
  const rawQuery = method.parameters.some(
    (param) =>
      param.location === "method" &&
      !go.isLiteralParameter(param.style) &&
      go.isQueryParameter(param) &&
      isRawQueryExpansion(param),
  );
  const rawQueryVariable = rawQuery ? allocateLocalName("rawQP") : "";
  if (rawQuery) {
    requiredHelpers.parseRawURIQuery = true;
    content += `${indent.get()}${rawQueryVariable}, ${vars.err()} := parseRawURIQuery(req.URL.RawQuery)\n`;
    content += `${indent.get()}if ${vars.err()} != nil { return nil, ${vars.err()} }\n`;
  }
  for (const param of method.parameters) {
    if (
      go.isQueryParameter(param) &&
      param.location === "method" &&
      !go.isLiteralParameter(param.style) &&
      param.queryExpansion &&
      !param.queryExpansion.explode &&
      !queryExpansions.has(param.queryExpansion)
    ) {
      requiredHelpers.parseURIQueryObject = true;
      const name = allocateLocalName(`queryExpansion${queryExpansions.size}`);
      queryExpansions.set(param.queryExpansion, name);
      const keys = method.parameters
        .filter(
          (member) => go.isQueryParameter(member) && member.queryExpansion === param.queryExpansion,
        )
        .map((member) =>
          go.isQueryParameter(member) ? JSON.stringify(member.queryParameter) : "",
        );
      content += `${indent.get()}${name}, ${vars.err()} := parseURIQueryObject(${rawQueryVariable}.Get(${JSON.stringify(param.queryExpansion.queryParameter)}), []string{${keys.join(", ")}})\n`;
      content += `${indent.get()}if ${vars.err()} != nil { return nil, ${vars.err()} }\n`;
    }
  }

  for (const param of consolidateHostParams(method.parameters)) {
    if (param.location === "client" || go.isLiteralParameter(param.style)) {
      // client params and parameter literals aren't passed to APIs
      continue;
    }
    if (param.kind === "resumeTokenParam") {
      // skip the ResumeToken param as we don't send that back to the caller
      continue;
    }

    // NOTE: param group check must happen before skipping body params.
    // this is to handle the case where the body param is grouped/optional
    if (param.group) {
      let params = paramGroups.get(param.group);
      if (!params) {
        params = new Array<go.MethodParameter>();
        paramGroups.set(param.group, params);
      }
      params.push(param);
    }

    switch (param.kind) {
      case "bodyParam":
      case "formBodyCollectionParam":
      case "formBodyScalarParam":
      case "multipartFormBodyParam":
      case "partialBodyParam":
        // body params will be unmarshalled, no need for parsing.
        continue;
    }

    // paramValue is initialized with the "raw" source value.
    // e.g. getHeaderValue(...), qp.Get("foo") etc
    // since path/query params need to be unescaped, the value
    // of paramValue will be updated with the var name that
    // contains the unescaped value.
    let paramValue = getRawParamValue(param, vars);
    let querySource = vars.qp;
    if (go.isQueryParameter(param) && isRawQueryExpansion(param)) {
      querySource = rawQueryVariable;
      paramValue = `${rawQueryVariable}.Get(${JSON.stringify(param.queryParameter)})`;
    }
    if (go.isQueryParameter(param) && param.queryExpansion && !param.queryExpansion.explode) {
      const source = queryExpansions.get(param.queryExpansion);
      if (!source) {
        throw new CodegenError("InternalError", "missing URI query-object expansion");
      }
      querySource = source;
      paramValue = `${querySource}.Get(${JSON.stringify(param.queryParameter)})`;
    }
    if (
      param.kind === "pathCollectionParam" ||
      param.kind === "pathMapParam" ||
      (param.kind === "pathScalarParam" &&
        (param.pathStyle === "matrix" ||
          (param.pathStyle !== "simple" && param.style === "optional"))) ||
      param.kind === "queryMapParam" ||
      (param.kind === "queryCollectionParam" &&
        (param.collectionFormat === "csv" ||
          (param.collectionFormat === "multi" && param.type.itemType.kind !== "string"))) ||
      (go.isQueryParameter(param) && param.queryExpansion)
    ) {
      content += parseURITemplateParameter(
        param,
        paramValue,
        createLocalVariableName(param, "Param"),
        querySource,
        method,
        pkg,
        imports,
        indent,
        requiredHelpers,
        scope,
        vars.err,
      );
      continue;
    }

    if (param.kind === "sseLastEventIDParam") {
      paramValues.set(param, paramValue);
      continue;
    }

    // optional params are pointer-wrapped; dispatch on the unwrapped type.
    const paramType = go.unwrapPtr(param.type);

    // encoded path params are escaped, so we need to unescape them first.
    // non-encoded path params are already in their final form (the client
    // skips url.PathEscape for them), so they're passed through verbatim.
    if (go.isPathParameter(param)) {
      const { prefix } = getPathExpansionStyle(param);
      if (prefix) {
        imports.add("strings");
        paramValue = `strings.TrimPrefix(${paramValue}, ${JSON.stringify(prefix)})`;
      }
      let paramVar = createLocalVariableName(param, "Unescaped");
      if (go.isRequiredParameter(param.style) && go.isConstant(param.type, "string")) {
        // for string-based enums, we perform the conversion as part of unescaping
        paramVar = createLocalVariableName(param, "Param");
        if (param.isEncoded) {
          imports.add("net/url");
          requiredHelpers.parseWithCast = true;
          content += `${indent.get()}${paramVar}, ${vars.err()} := parseWithCast(${paramValue}, func (v string) (${go.getTypeDeclaration(param.type, pkg)}, error) {\n`;
          content += `${indent.push().get()}p, unescapeErr := url.PathUnescape(v)\n`;
          content += `${indent.get()}if unescapeErr != nil {\n${indent.push().get()}return "", unescapeErr\n${indent.pop().get()}}\n`;
          content += `${indent.get()}return ${go.getTypeDeclaration(param.type, pkg)}(p), nil\n${indent.pop().get()}})\n`;
          content += `${indent.get()}if ${vars.err()} != nil {\n${indent.push().get()}return nil, ${vars.err()}\n${indent.pop().get()}}\n`;
        } else {
          content += `${indent.get()}${paramVar} := ${go.getTypeDeclaration(param.type, pkg)}(${paramValue})\n`;
        }
        paramValue = paramVar;
      } else {
        const isStringParam =
          go.isRequiredParameter(param.style) &&
          (param.type.kind === "string" || go.isSlice(param.type, "string"));
        if (isStringParam) {
          // by convention, if the value is in its "final form" (i.e. no parsing required)
          // then its var is to have the "Param" suffix. the only case is string, everything
          // else requires some amount of parsing/conversion.
          paramVar = createLocalVariableName(param, "Param");
        }
        if (param.isEncoded) {
          imports.add("net/url");
          content += `${indent.get()}${paramVar}, ${vars.err()} := url.PathUnescape(${paramValue})\n`;
          content += `${indent.get()}if ${vars.err()} != nil {\n${indent.push().get()}return nil, ${vars.err()}\n${indent.pop().get()}}\n`;
          paramValue = paramVar;
        } else if (isStringParam) {
          content += `${indent.get()}${paramVar} := ${paramValue}\n`;
          paramValue = paramVar;
        }
        // otherwise (non-encoded, non-string) the raw matched value is passed
        // directly to the parsing code below.
      }
    }

    // parse params as required
    if (param.kind === "headerCollectionParam" || param.kind === "queryCollectionParam") {
      const elementType = go.unwrapPtr(param.type.itemType);
      // any element type other than string will require some form of conversion/parsing
      if (elementType.kind !== "string") {
        if (param.collectionFormat !== "multi") {
          requiredHelpers.splitHelper = true;
          const elementsParam = createLocalVariableName(param, "Elements");
          content += `${indent.get()}${elementsParam} := splitHelper(${paramValue}, "${helpers.getDelimiterForCollectionFormat(param.collectionFormat)}")\n`;
          paramValue = elementsParam;
        }

        const paramVar = createLocalVariableName(param, "Param");
        let elementFormat: go.ScalarType | go.TimeFormat | go.BytesEncoding | "string";
        switch (elementType.kind) {
          case "constant":
          case "scalar":
            elementFormat = elementType.type;
            break;
          case "encodedBytes":
            elementFormat = elementType.encoding;
            break;
          case "time":
            elementFormat = elementType.format;
            break;
          default:
            throw new CodegenError("InternalError", `unhandled element kind ${elementType.kind}`);
        }

        const toType = go.getTypeDeclaration(param.type.itemType, pkg);
        content += `${indent.get()}${paramVar} := make([]${toType}, len(${paramValue}))\n`;
        content += `${indent.get()}for i := 0; i < len(${paramValue}); i++ {\n`;
        indent.push();
        let fromVar: string;

        // TODO: consolidate with non-collection parsing code
        if (elementFormat === "bool") {
          imports.add("strconv");
          fromVar = "parsedBool";
          content += `${indent.get()}${fromVar}, parseErr := strconv.ParseBool(${paramValue}[i])\n`;
          content += `${indent.get()}if parseErr != nil {\n${indent.push().get()}return nil, parseErr\n${indent.pop().get()}}\n`;
        } else if (
          elementFormat === "float32" ||
          elementFormat === "float64" ||
          elementFormat === "int32" ||
          elementFormat === "int64"
        ) {
          fromVar = `parsed${naming.capitalize(elementFormat)}`;
          content += `${indent.get()}${fromVar}, parseErr := ${emitNumericConversion(`${paramValue}[i]`, elementFormat)}\n`;
          content += `${indent.get()}if parseErr != nil {\n${indent.push().get()}return nil, parseErr\n${indent.pop().get()}}\n`;
        } else if (elementFormat === "string") {
          // we're casting an enum string value to its const type
          // TODO: what about enums that aren't strings?
          fromVar = `${paramValue}[i]`;
        } else if (elementFormat === "Std" || elementFormat === "URL") {
          imports.add("encoding/base64");
          fromVar = `parsed${naming.capitalize(elementFormat)}`;
          content += `${indent.get()}${fromVar}, parseErr := base64.${helpers.formatBytesEncoding(elementFormat)}Encoding.DecodeString(${paramValue}[i])\n`;
          content += `${indent.get()}if parseErr != nil {\n${indent.push().get()}return nil, parseErr\n${indent.pop().get()}}\n`;
        } else if (
          elementFormat === "RFC1123" ||
          elementFormat === "RFC3339" ||
          elementFormat === "RFC7231" ||
          elementFormat === "Unix"
        ) {
          imports.add("time");
          fromVar = `parsed${naming.capitalize(elementFormat)}`;
          if (elementFormat === "Unix") {
            imports.add("strconv");
            content += `${indent.get()}p, parseErr := strconv.ParseInt(${paramValue}[i], 10, 64)\n`;
            content += `${indent.get()}if parseErr != nil {\n${indent.push().get()}return nil, parseErr\n${indent.pop().get()}}\n`;
            // Unix times are absolute epoch seconds; no .UTC() needed (time.Unix's Local zone is irrelevant).
            content += `${indent.get()}${fromVar} := time.Unix(p, 0)\n`;
          } else {
            let format = "time.RFC3339Nano";
            if (elementFormat === "RFC1123" || elementFormat === "RFC7231") {
              format = "time.RFC1123";
            }
            content += `${indent.get()}${fromVar}, parseErr := time.Parse(${format}, ${paramValue}[i])\n`;
            content += `${indent.get()}if parseErr != nil {\n${indent.push().get()}return nil, parseErr\n${indent.pop().get()}}\n`;
          }
        } else {
          throw new CodegenError("InternalError", `unhandled element format ${elementFormat}`);
        }
        // TODO: remove cast in some cases
        content += `${indent.get()}${paramVar}[i] = ${toType}(${fromVar})\n${indent.pop().get()}}\n`;
      } else if (!go.isRequiredParameter(param.style) && param.collectionFormat !== "multi") {
        // for slices of strings that are required, the call to splitHelper(...) is inlined into
        // the invocation of the fake e.g. srv.FakeFunc(splitHelper...). but if it's optional, we
        // need to create a local first which will later be copied into the optional param group.
        requiredHelpers.splitHelper = true;
        content += `${indent.get()}${createLocalVariableName(param, "Param")} := splitHelper(${paramValue}, "${helpers.getDelimiterForCollectionFormat(param.collectionFormat)}")\n`;
      }
    } else if (go.isScalar(paramType, "bool")) {
      imports.add("strconv");
      let from = `strconv.ParseBool(${paramValue})`;
      if (!go.isRequiredParameter(param.style)) {
        requiredHelpers.parseOptional = true;
        from = `parseOptional(${paramValue}, strconv.ParseBool)`;
      }
      content += `${indent.get()}${createLocalVariableName(param, "Param")}, ${vars.err()} := ${from}\n`;
      content += `${indent.get()}if ${vars.err()} != nil {\n${indent.push().get()}return nil, ${vars.err()}\n${indent.pop().get()}}\n`;
    } else if (paramType.kind === "encodedBytes") {
      imports.add("encoding/base64");
      content += `${indent.get()}${createLocalVariableName(param, "Param")}, ${vars.err()} := base64.${helpers.formatBytesEncoding(paramType.encoding)}Encoding.DecodeString(${paramValue})\n`;
      content += `${indent.get()}if ${vars.err()} != nil {\n${indent.push().get()}return nil, ${vars.err()}\n${indent.pop().get()}}\n`;
    } else if (paramType.kind === "time") {
      const formatMap: Record<string, string> = {
        PlainDate: helpers.plainDateFormat,
        PlainTime: helpers.plainTimeFormat,
        RFC1123: helpers.RFC1123Format,
        RFC3339: helpers.RFC3339Format,
        RFC7231: helpers.RFC1123Format,
      };
      imports.add("time");
      if (paramType.format in formatMap) {
        const format = formatMap[paramType.format];
        let from = `time.Parse(${format}, ${paramValue})`;
        if (!go.isRequiredParameter(param.style)) {
          requiredHelpers.parseOptional = true;
          from = `parseOptional(${paramValue}, func(v string) (time.Time, error) { return time.Parse(${format}, v) })`;
        }
        content += `${indent.get()}${createLocalVariableName(param, "Param")}, ${vars.err()} := ${from}\n`;
        content += `${indent.get()}if ${vars.err()} != nil {\n${indent.push().get()}return nil, ${vars.err()}\n${indent.pop().get()}}\n`;
      } else {
        imports.add("strconv");
        let parser: string;
        if (!go.isRequiredParameter(param.style)) {
          requiredHelpers.parseOptional = true;
          parser = "parseOptional";
        } else {
          requiredHelpers.parseWithCast = true;
          parser = "parseWithCast";
        }
        content += `${indent.get()}${createLocalVariableName(param, "Param")}, ${vars.err()} := ${parser}(${paramValue}, func (v string) (time.Time, error) {\n`;
        content += `${indent.push().get()}p, parseErr := strconv.ParseInt(v, 10, 64)\n`;
        content += `${indent.get()}if parseErr != nil {\n${indent.push().get()}return time.Time{}, parseErr\n${indent.pop().get()}}\n`;
        // Unix times are absolute epoch seconds; no .UTC() needed (time.Unix's Local zone is irrelevant).
        content += `${indent.get()}return time.Unix(p, 0), nil\n${indent.pop().get()}})\n`;
        content += `${indent.get()}if ${vars.err()} != nil {\n${indent.push().get()}return nil, ${vars.err()}\n${indent.pop().get()}}\n`;
      }
    } else if (
      go.isScalar(
        paramType,
        "float32",
        "float64",
        "int8",
        "int16",
        "int32",
        "int64",
        "uint8",
        "uint16",
        "uint32",
        "uint64",
        "byte",
        "rune",
      ) ||
      (paramType.kind === "constant" && paramType.type !== "string")
    ) {
      const parse = valueParser(paramType, pkg, imports);
      const optional = !go.isRequiredParameter(param.style);
      if (optional) {
        requiredHelpers.parseOptional = true;
      }
      content += `${indent.get()}${createLocalVariableName(param, "Param")}, ${vars.err()} := ${optional ? `parseOptional(${paramValue}, ${parse})` : `(${parse})(${paramValue})`}\n`;
      content += `${indent.get()}if ${vars.err()} != nil {\n${indent.push().get()}return nil, ${vars.err()}\n${indent.pop().get()}}\n`;
    } else if (param.kind === "headerMapParam") {
      imports.add("strings");
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/to");
      const localVar = createLocalVariableName(param, "Param");
      content += `${indent.get()}var ${localVar} map[string]*string\n`;
      content += `${indent.get()}for hh := range ${paramValue} {\n`;
      const headerPrefix = param.headerName;
      requiredHelpers.getHeaderValue = true;
      content += `${indent.push().get()}if len(hh) > len("${headerPrefix}") && strings.EqualFold(hh[:len("x-ms-meta-")], "${headerPrefix}") {\n`;
      content += `${indent.push().get()}if ${localVar} == nil {\n${indent.push().get()}${localVar} = map[string]*string{}\n${indent.pop().get()}}\n`;
      content += `${indent.get()}${localVar}[hh[len("${headerPrefix}"):]] = to.Ptr(getHeaderValue(req.Header, hh))\n`;
      content += `${indent.pop().get()}}\n${indent.pop().get()}}\n`;
    } else if (!go.isRequiredParameter(param.style)) {
      // we check this last as it's a superset of the previous conditions
      requiredHelpers.getOptional = true;
      if (paramType.kind === "constant" || paramType.kind === "etag") {
        imports.addForType(paramType);
        paramValue = `${go.getTypeDeclaration(paramType, pkg)}(${paramValue})`;
      }
      content += `${indent.get()}${createLocalVariableName(param, "Param")} := getOptional(${paramValue})\n`;
    }
  }

  // create the param groups and populate their values
  for (const paramGroup of paramGroups.keys()) {
    if (paramGroup.required) {
      content += `${indent.get()}${scope.lookup(paramGroup)} := ${go.getTypeDeclaration(paramGroup, pkg)}{\n`;
      const params = paramGroups.get(paramGroup);
      if (params) {
        indent.push();
        for (const param of params) {
          content += `${indent.get()}${naming.capitalize(param.name)}: ${getFinalParamValue(pkg, param, paramValues, vars)},\n`;
        }
        indent.pop();
      }
      content += `${indent.get()}}\n`;
    } else {
      content += `${indent.get()}var ${scope.lookup(paramGroup)} ${go.getTypeDeclaration(paramGroup, pkg)}\n`;
      const params = paramGroups.get(paramGroup);
      const paramNilCheck = new Array<string>();
      if (params) {
        for (const param of params) {
          // check array before body in case the body is just an array
          if (param.type.kind === "slice") {
            paramNilCheck.push(
              go.isQueryParameter(param) &&
                (param.queryExpansion ||
                  (param.kind === "queryCollectionParam" && param.collectionFormat === "csv"))
                ? `${getFinalParamValue(pkg, param, paramValues, vars)} != nil`
                : `len(${getFinalParamValue(pkg, param, paramValues, vars)}) > 0`,
            );
          } else if (param.kind === "sseLastEventIDParam") {
            paramNilCheck.push(`${getFinalParamValue(pkg, param, paramValues, vars)} != ""`);
          } else if (param.kind === "bodyParam") {
            if (param.bodyFormat === "binary") {
              imports.add("io");
              paramNilCheck.push("req.Body != nil");
            } else if (param.bodyFormat === "Text") {
              paramNilCheck.push("req.Body != nil");
            } else {
              imports.add("reflect");
              paramNilCheck.push(`!reflect.ValueOf(${vars.body}).IsZero()`);
            }
          } else if (go.isFormBodyParameter(param) || param.kind === "multipartFormBodyParam") {
            imports.add("reflect");
            paramNilCheck.push(`!reflect.ValueOf(${scope.lookup(param)}).IsZero()`);
          } else {
            paramNilCheck.push(`${getFinalParamValue(pkg, param, paramValues, vars)} != nil`);
          }
        }
      }
      content += `${indent.get()}if ${paramNilCheck.join(" || ")} {\n`;
      content += `${indent.push().get()}${scope.lookup(paramGroup)} = ${go.getTypeDeclaration(paramGroup, pkg, true)}{\n`;
      if (params) {
        indent.push();
        for (const param of params) {
          let byRef = "&";
          // optional multipart params are declared as their pointer type thus are already by ref
          if (
            param.type.kind !== "ptr" ||
            (!go.isRequiredParameter(param.style) &&
              param.kind !== "bodyParam" &&
              !go.isFormBodyParameter(param))
          ) {
            byRef = "";
          }
          content += `${indent.get()}${naming.capitalize(param.name)}: ${byRef}${getFinalParamValue(pkg, param, paramValues, vars)},\n`;
        }
        indent.pop();
      }
      content += `${indent.get()}}\n`;
      content += `${indent.pop().get()}}\n`;
    }
  }

  return {
    content: content,
    params: paramValues,
  };
}

/**
 * generates the code to populate the method parameters that get passed to the fake
 *
 * @param pkg contains the package contents
 * @param method the method to be called with the parsed parameters
 * @param paramValues maps a parameter to the value to be passed to the fake
 * @param imports the import manager currently in scope
 * @param vars the locals for the block containing the call to the fake
 * @returns the text for the parameters to be passed to the fake
 */
function populateApiParams(
  pkg: go.FakePackage,
  method: go.MethodType,
  paramValues: Map<go.MethodParameter, string>,
  imports: ImportManager,
  vars: DispatchVars,
): string {
  // FooOperation(req.Context(), matches[regex.SubexpIndex("resourceGroupName")], qp.Get("api-version"), nil)
  // this assumes that our caller has created matches and qp as required
  const params = new Array<string>();

  // for non-paged APIs, first param is always the context. use the one
  // from the HTTP request. be careful to properly handle paged LROs
  if (method.kind !== "pageableMethod") {
    params.push("req.Context()");
  }

  // now create the API call sig
  for (const param of helpers.getMethodParameters(method, consolidateHostParams)) {
    if (param.kind === "paramGroup") {
      if (param.groupName === method.optionalParamsGroup.groupName) {
        // this is the optional params type. in some cases we just pass nil
        const countParams = param.params.filter(
          (each: go.MethodParameter) => each.kind !== "resumeTokenParam",
        ).length;
        if (countParams === 0) {
          // if the options param only contains client-side options just pass nil
          params.push("nil");
          continue;
        }
      }
      // the param parsing code creates a local var for each param group
      params.push(vars.scope.lookup(param)!);
      continue;
    }
    imports.addForType(param.type);
    params.push(getFinalParamValue(pkg, param, paramValues, vars));
  }

  return params.join(", ");
}

// getRawParamValue returns the "raw" value for the specified parameter.
// depending on the type, the value might require parsing before it can be passed to the fake.
function getRawParamValue(param: go.MethodParameter, vars: DispatchVars): string {
  switch (param.kind) {
    case "bodyParam":
      if (param.bodyFormat === "binary") {
        return "req.Body.(io.ReadSeekCloser)";
      }
      // JSON/XML/text bodies have been deserialized into a local
      return vars.body;
    case "formBodyCollectionParam":
    case "formBodyScalarParam":
    case "multipartFormBodyParam":
    case "partialBodyParam":
      // multipart form data values have been read and assigned to locals
      return vars.scope.lookup(param) ?? param.name;
    case "headerCollectionParam":
    case "headerScalarParam":
      // use req
      requiredHelpers.getHeaderValue = true;
      return `getHeaderValue(req.Header, "${param.headerName}")`;
    case "headerMapParam":
      return "req.Header";
    case "pathCollectionParam":
    case "pathMapParam":
    case "pathScalarParam":
      // path params are in the matches slice
      return `${vars.matches}[${vars.regex}.SubexpIndex("${sanitizeRegexpCaptureGroupName(param.pathSegment)}")]`;
    case "queryCollectionParam":
    case "queryMapParam":
    case "queryScalarParam":
      // use qp
      if (param.kind === "queryCollectionParam" && param.collectionFormat === "multi") {
        return `${vars.qp}["${param.queryParameter}"]`;
      }
      return `${vars.qp}.Get("${param.queryParameter}")`;
    case "uriParam":
      return "req.URL.Host";
    case "sseLastEventIDParam":
      return 'req.Header.Get("Last-Event-ID")';
    default:
      throw new CodegenError("InternalError", `unhandled parameter kind ${param.kind}`);
  }
}

/**
 * returns the final value of param to be passed to the fake.
 * this is usually the value in paramValues but can be slightly
 * different for some cases.
 *
 * @param pkg the contents of the package
 * @param param the parameter being evaluated
 * @param paramValues maps a parameter to the value to be passed to the fake
 * @returns the value to pass for the provided parameter
 */
function getFinalParamValue(
  pkg: go.FakePackage,
  param: go.MethodParameter,
  paramValues: Map<go.MethodParameter, string>,
  vars: DispatchVars,
): string {
  let paramValue = paramValues.get(param);
  if (!paramValue) {
    // the param didn't require parsing so the "raw" value can be used
    paramValue = getRawParamValue(param, vars);
  }

  // there are a few corner-cases that require some fix-ups

  if (
    (param.kind === "bodyParam" ||
      go.isFormBodyParameter(param) ||
      param.kind === "multipartFormBodyParam") &&
    go.unwrapPtr(param.type).kind === "time" &&
    (param.kind !== "bodyParam" || param.bodyFormat !== "Text")
  ) {
    // time types in the body have been unmarshalled into our time helpers thus require a cast to time.Time
    return `time.Time(${paramValue})`;
  } else if (go.isRequiredParameter(param.style)) {
    // optional params are always in their "final" form
    if (
      param.kind === "headerCollectionParam" ||
      (param.kind === "queryCollectionParam" &&
        !param.queryExpansion &&
        param.collectionFormat !== "csv")
    ) {
      // for required params that are collections of strings, we split them inline.
      // not necessary for optional params as they're already in slice format.
      if (param.collectionFormat !== "multi" && param.type.itemType.kind === "string") {
        requiredHelpers.splitHelper = true;
        return `splitHelper(${paramValue}, "${helpers.getDelimiterForCollectionFormat(param.collectionFormat)}")`;
      }
    } else if (
      (go.isHeaderParameter(param) || go.isQueryParameter(param)) &&
      go.isConstant(param.type, "string")
    ) {
      // query params from req.URL.Query() are already decoded, so like headers we cast required, string-based enums inline
      return `${go.getTypeDeclaration(param.type, pkg)}(${paramValue})`;
    }
  } else if (param.kind === "partialBodyParam") {
    // use the value from the unmarshaled, intermediate struct type
    return `${vars.body}.${naming.capitalize(param.name)}`;
  }

  return paramValue;
}

// takes multiple host parameters and consolidates them into a single "host" parameter.
// this is necessary as there's no way to rehydrate multiple host parameters.
// e.g. host := "{vault}{secret}{dnsSuffix}" becomes http://contososecret.com
// there's no way to reliably split the host back up into its constituent parameters.
// so we just pass the full value as a single host parameter.
function consolidateHostParams(params: Array<go.MethodParameter>): Array<go.MethodParameter> {
  if (!params.find((each: go.MethodParameter) => each.kind === "uriParam")) {
    // no host params
    return params;
  }

  // consolidate multiple host params into a single "host" param
  const consolidatedParams = new Array<go.MethodParameter>();
  let hostParamAdded = false;
  for (const param of params) {
    if (param.kind !== "uriParam") {
      consolidatedParams.push(param);
    } else if (!hostParamAdded) {
      consolidatedParams.push(param);
      hostParamAdded = true;
    }
  }

  return consolidatedParams;
}

/**
 * copied from generator/operations.ts but with a slight tweak to consolidate host parameters
 *
 * @param pkg the contents of the package
 * @param method the method for which to generate the parameter signature
 * @param imports the import manager currently in scope
 * @returns the text for the method's parameter signature
 */
function getAPIParametersSig(
  pkg: go.FakePackage,
  method: go.MethodType,
  imports: ImportManager,
): { sig: string; names: Array<string> } {
  const methodParams = helpers.getMethodParameters(method, consolidateHostParams);
  const params = new Array<string>();
  const names = new Array<string>();
  if (method.kind !== "pageableMethod") {
    imports.add("context");
    params.push("ctx context.Context");
    names.push("ctx");
  }
  for (const methodParam of methodParams) {
    let paramName = naming.uncapitalize(methodParam.name);
    if (methodParam.kind === "uriParam") {
      paramName = "host";
    }
    params.push(`${paramName} ${helpers.formatParameterTypeName(pkg, methodParam)}`);
    names.push(paramName);
  }
  return { sig: params.join(", "), names };
}

// copied from generator/helpers.ts but without the XML-specific stuff
function getResultFieldName(
  result:
    go.AnyResult | go.BinaryResult | go.MonomorphicResult | go.PolymorphicResult | go.ModelResult,
): string {
  switch (result.kind) {
    case "modelResult":
    case "polymorphicResult":
      return result.type.name;
    default:
      return result.fieldName;
  }
}
