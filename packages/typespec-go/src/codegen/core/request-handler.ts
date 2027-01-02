/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as go from "../../codemodel/index.js";
import * as naming from "../../naming/naming.js";
import { CodegenError } from "./errors.js";
import * as helpers from "./helpers.js";
import { ImportManager } from "./imports.js";
import { getPathExpansionStyle } from "./path-expansion.js";
import { isRawQueryExpansion, preservedQueryExpansions } from "./query-expansion.js";
import { Scope } from "./scope.js";

/** the locals shared by the code emitted within a request handler */
interface HandlerVars {
  /** the scope of the Go block currently being emitted */
  scope: Scope;
  /** the *policy.Request */
  req: string;
  /** the error */
  err: string;
  /** the url.Values for encoded query params */
  reqQP: string;
  /** the url.Values for query expansions that must not be encoded by reqQP.Encode() */
  rawQueryValues: string;
  /** the []string for unencoded query params */
  unencodedParams: string;
}

/** returns a copy of vars for emitting a nested Go block */
function nested(vars: HandlerVars): HandlerVars {
  return { ...vars, scope: vars.scope.child() };
}

/**
 * emits the request handler for the specified method.
 *
 * @param azureARM indicates whether the request is for an Azure ARM service.
 * @param method the method for which to create the request handler.
 * @param imports the import manager to track required imports.
 * @param indent the indentation helper for formatting the generated code.
 * @returns the generated request handler code as a string.
 */
export function createRequestHandler(
  azureARM: boolean,
  method: go.MethodType | go.NextPageMethod,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  let name = method.name;
  if (method.kind !== "nextPageMethod") {
    name = method.naming.requestMethod;
  }

  for (const param of method.parameters) {
    if (param.location !== "method" || param.group || !go.isRequiredParameter(param.style)) {
      continue;
    }
    imports.addForType(param.type);
  }

  // pageable methods that use nextLink require special handling (e.g. reinjectable query params)
  const forNextLinkPager =
    (method.kind === "pageableMethod" || method.kind === "lroPageableMethod") &&
    method.strategy?.kind === "nextLink";

  const scope = Scope.forFunction(method.receiver.type.pkg, [
    method.receiver.name,
    "ctx",
    ...helpers.getMethodParameters(method).map((param) => param.name),
  ]);
  // the injected nextLink param yields to the method's params
  const nextLink = forNextLinkPager ? scope.declare("nextLink") : "nextLink";

  const returns = ["*policy.Request", "error"];
  let text = `${helpers.comment(name, "// ")} creates the ${method.kind !== "nextPageMethod" && (go.isLROMethod(method) || go.isPageableMethod(method)) ? method.naming.operationMethod : method.name} request.\n`;
  text += `func ${helpers.getClientReceiverDefinition(method.receiver)} ${name}(${helpers.getCreateRequestParametersSig(method, nextLink)}) (${returns.join(", ")}) {\n`;

  // BEGIN create request
  const firstPage = scope.declare("firstPage");
  const vars: HandlerVars = {
    scope,
    req: scope.declare("req"),
    err: scope.declare("err"),
    reqQP: scope.declare("reqQP"),
    rawQueryValues: scope.declare("rawQueryValues", "uriQueryValues"),
    unencodedParams: scope.declare("unencodedParams"),
  };
  const { req, err } = vars;

  if (forNextLinkPager) {
    text += `${indent.get()}${firstPage} := ${nextLink} == ""\n`;
    text += `${indent.get()}var ${req} *policy.Request\n`;
    text += `${indent.get()}var ${err} error\n`;
    text += `${indent.get()}if ${firstPage} {\n`;
    indent.push();
  }

  const hostParams = new Array<go.URIParameter>();
  for (const parameter of method.receiver.type.parameters) {
    if (parameter.kind === "uriParam") {
      hostParams.push(parameter);
    }
  }

  let hostParam: string;
  if (azureARM) {
    hostParam = "client.internal.Endpoint()";
  } else if (method.receiver.type.instance?.kind === "templatedHost") {
    imports.add("strings");
    // we have a templated host
    const host = scope.declare("host");
    text += `${indent.get()}${host} := "${method.receiver.type.instance.path}"\n`;
    // get all the host params on the client
    for (const hostParam of hostParams) {
      text += `${indent.get()}${host} = strings.ReplaceAll(${host}, "{${hostParam.uriPathSegment}}", ${helpers.formatValue(`client.${hostParam.name}`, hostParam.type, imports)})\n`;
    }
    // check for any method local host params
    for (const param of method.parameters) {
      if (param.location === "method" && param.kind === "uriParam") {
        text += `${indent.get()}${host} = strings.ReplaceAll(${host}, "{${param.uriPathSegment}}", ${helpers.formatValue(helpers.getParamName(param), param.type, imports)})\n`;
      }
    }
    hostParam = host;
  } else if (hostParams.length === 1) {
    // simple parameterized host case
    hostParam = "client." + hostParams[0].name;
  } else {
    throw new CodegenError(
      "InternalError",
      `no host or endpoint defined for method ${method.receiver.type.name}.${method.name}`,
    );
  }

  const methodParamGroups = helpers.getMethodParamGroups(method);
  const hasPathParams = methodParamGroups.pathParams.length > 0;

  // storage needs the client.u to be the source-of-truth for the full path.
  // however, swagger requires that all operations specify a path, which is at odds with storage.
  // to work around this, storage specifies x-ms-path paths with path params but doesn't
  // actually reference the path params (i.e. no params with which to replace the tokens).
  // so, if a path contains tokens but there are no path params, skip emitting the path.
  const pathStr = method.httpPath;
  const pathContainsParms = pathStr.includes("{");
  // Collection and styled expansions must retain empty and dot segments.
  // Ordinary scalar paths still need normalization after inserting ARM scopes.
  const joinBeforeExpansion = methodParamGroups.pathParams.some(
    (param) => param.kind !== "pathScalarParam" || param.pathStyle !== "simple",
  );
  const normalizeScalarsFirst =
    joinBeforeExpansion &&
    methodParamGroups.pathParams.some(
      (param) => param.kind === "pathScalarParam" && param.pathStyle === "simple",
    );
  let opEndpoint = hostParam;
  // only declared when the path is emitted
  let urlPath = "";
  if (hasPathParams || (!pathContainsParms && pathStr.length > 1)) {
    urlPath = scope.declare("urlPath");
    // there are path params, or the path doesn't contain tokens and is not "/" so emit it
    text +=
      joinBeforeExpansion && !normalizeScalarsFirst
        ? `${indent.get()}${urlPath} := runtime.JoinPaths(${hostParam}, "${method.httpPath}")\n`
        : `${indent.get()}${urlPath} := "${method.httpPath}"\n`;
    opEndpoint = joinBeforeExpansion ? urlPath : `runtime.JoinPaths(${hostParam}, ${urlPath})`;
  }

  if (hasPathParams) {
    // swagger defines path params, emit path and replace tokens
    imports.add("strings");
    // Normalize scalar paths before inserting expansions whose segments must be preserved.
    const pathParams = [...methodParamGroups.pathParams].sort(
      (a, b) =>
        Number(a.kind !== "pathScalarParam" || a.pathStyle !== "simple") -
        Number(b.kind !== "pathScalarParam" || b.pathStyle !== "simple"),
    );
    let pathJoined = !normalizeScalarsFirst;
    for (const pp of pathParams) {
      if (
        joinBeforeExpansion &&
        !pathJoined &&
        (pp.kind !== "pathScalarParam" || pp.pathStyle !== "simple")
      ) {
        text += `${indent.get()}${urlPath} = runtime.JoinPaths(${hostParam}, ${urlPath})\n`;
        pathJoined = true;
      }
      let paramValue: string;
      let optionalPathSep = false;
      if (pp.style === "literal") {
        // literals are always scalar types and require no empty checks
        paramValue = helpers.formatParamValue(pp, imports, indent, scope);
      } else if (pp.location === "client" && pp.kind === "pathScalarParam" && pp.isApiVersion) {
        // path API version params have already been resolved in the constructor
        // and will never be a factory method param so we can just use the value
        paramValue = helpers.getParamName(pp);
        // the constructor doesn't check a path API version taken from the options
        if (helpers.canBeDotSegment(pp)) {
          text += helpers.emitDotSegmentPathParamCheck(pp, paramValue, imports, indent);
        }
      } else if (pp.style === "required" || pp.location === "client") {
        // NOTE: we include client params here since they behave
        // like required params (i.e. not grouped).

        // emit check to ensure path param isn't an empty string
        // NOTE: we _must_ include the empty path param check for client
        // path params even though they were already validated in the
        // ctor. this is to handle the case of client accessor methods
        // that take a path param since we can't validate it there as those
        // methods don't return an error
        if (pp.kind === "pathScalarParam") {
          // we only need to do this for params that have an underlying type of string
          if (
            (pp.type.kind === "string" || go.isConstant(pp.type, "string")) &&
            !pp.omitEmptyStringCheck
          ) {
            text += helpers.emitEmptyPathParamCheck(pp, "method", imports, indent);
          } else if (pp.type.kind === "ptr" && helpers.canBeDotSegment(pp)) {
            // an optional client parameter is a pointer and gets no empty check
            const value = helpers.getParamName(pp);
            text += helpers.emitDotSegmentPathParamCheck(pp, value, imports, indent);
          }
        }

        paramValue = formatPathParamValue(pp, method.receiver.type.pkg, imports, indent, scope);

        // for collection-based path params, we emit the empty check
        // after calling helpers.formatParamValue as that will have the
        // var name that contains the slice.
        if (pp.kind === "pathCollectionParam" || pp.kind === "pathMapParam") {
          const paramName = helpers.getParamName(pp);
          const joinedParamName = scope.declare(`${pp.name}Param`);
          text += `${indent.get()}${joinedParamName} := ${paramValue}\n`;
          imports.add("errors");
          text += `${indent.get()}if len(${joinedParamName}) == 0 {\n`;
          text += `${indent.push().get()}return nil, errors.New("parameter ${paramName} cannot be empty")\n`;
          text += `${indent.pop().get()}}\n`;
          paramValue = joinedParamName;
        }
      } else if (go.isClientSideDefault(pp.style)) {
        const defaultValue = scope.declare(naming.uncapitalize(pp.name) + "Default");
        text += `${indent.get()}${defaultValue} := ${helpers.formatLiteralValue(helpers.getLiteralDefaultValue(pp.style), true)}\n`;
        text += emitParamGroupCheck(pp, indent);
        indent.push();
        if (helpers.canBeDotSegment(pp)) {
          const value = helpers.getParamName(pp);
          text += helpers.emitDotSegmentPathParamCheck(pp, value, imports, indent);
        }
        text += `${indent.get()}${defaultValue} = ${helpers.getParamName(pp)}\n`;
        text += `${indent.pop().get()}}\n`;
        // we've created a local var with the underlying type of the
        // optional param, so we must unwrap before assigning the value
        // to prevent attempting to dereference it.
        paramValue = helpers.formatValue(defaultValue, go.unwrapPtr(pp.type), imports);
      } else {
        // param isn't required, so emit a local var with
        // the correct default value, then populate it with
        // the optional value when set.
        paramValue = scope.declare(`optional${naming.capitalize(pp.name)}`);
        text += `${indent.get()}${paramValue} := ""\n`;
        text += emitParamGroupCheck(pp, indent);
        let optionalValue = formatPathParamValue(
          pp,
          method.receiver.type.pkg,
          imports,
          indent,
          scope,
        );
        if (pp.kind === "pathScalarParam" && pp.pathStyle !== "simple") {
          const { prefix } = getPathExpansionStyle(pp);
          const escaped = emitPathEscape(pp, optionalValue, imports);
          optionalValue =
            pp.pathStyle === "matrix"
              ? `expandPathMatrix(${JSON.stringify(prefix)}, ${escaped})`
              : `${JSON.stringify(prefix)} + ${escaped}`;
        }
        indent.push();
        if (helpers.canBeDotSegment(pp)) {
          // plain parameters have no style prefix, so this is the unescaped value
          text += helpers.emitDotSegmentPathParamCheck(pp, optionalValue, imports, indent);
        }
        text += `${indent.get()}${paramValue} = ${optionalValue}\n`;
        text += `${indent.pop().get()}}\n`;

        // there are two cases for optional path params.
        //  - /foo/bar/{optional}
        //  - /foo/bar{/optional}
        // for the second case, we need to include a forward slash
        if (
          pp.kind === "pathScalarParam" &&
          pp.pathStyle === "simple" &&
          method.httpPath[method.httpPath.indexOf(`{${pp.pathSegment}}`) - 1] !== "/"
        ) {
          optionalPathSep = true;
        }
      }

      const { prefix } = getPathExpansionStyle(pp);
      const optionalStyledScalar =
        pp.kind === "pathScalarParam" &&
        pp.pathStyle !== "simple" &&
        (pp.style === "optional" || pp.style === "flag") &&
        pp.location === "method";
      if (optionalPathSep) {
        text += `${indent.get()}if len(${paramValue}) > 0 {\n`;
        text += `${indent.push().get()}${paramValue} = "/"+${emitPathEscape(pp, paramValue, imports)}\n`;
        text += `${indent.pop().get()}}\n`;
      } else if (!optionalStyledScalar) {
        paramValue = emitPathEscape(pp, paramValue, imports);
      }

      if (pp.kind === "pathScalarParam" && pp.pathStyle !== "simple" && !optionalStyledScalar) {
        paramValue =
          pp.pathStyle === "matrix"
            ? `expandPathMatrix(${JSON.stringify(prefix)}, ${paramValue})`
            : `${JSON.stringify(prefix)} + ${paramValue}`;
      }

      text += `${indent.get()}${urlPath} = strings.ReplaceAll(${urlPath}, "{${pp.pathSegment}}", ${paramValue})\n`;
    }
  }

  text += `${indent.get()}${req}, ${err} ${forNextLinkPager ? "=" : ":="} runtime.NewRequest(ctx, http.Method${naming.capitalize(method.httpMethod)}, ${opEndpoint})\n`;
  if (forNextLinkPager) {
    text += `${indent.pop().get()}} else {\n`;
    text += `${indent.push().get()}${req}, ${err} = runtime.NewRequestForNextLink(ctx, http.Method${naming.capitalize(method.nextLinkVerb)}, ${hostParam}, ${nextLink})\n`;
    text += `${indent.pop().get()}}\n`;
  }
  text += `${indent.get()}if ${err} != nil {\n`;
  text += `${indent.push().get()}return nil, ${err}\n`;
  text += `${indent.pop().get()}}\n`;
  // END create request

  // BEGIN add query parameters
  const encodedParams = uniqueQueryExpansions(methodParamGroups.encodedQueryParams);
  const unencodedParams = uniqueQueryExpansions(methodParamGroups.unencodedQueryParams);
  const rawQueryParams = encodedParams.filter(isRawQueryExpansion);
  const preservedParams = preservedQueryExpansions(method, rawQueryParams);
  const { reqQP, rawQueryValues } = vars;
  const queryErr = scope.declare("queryErr", "uriQueryErr");
  const queryURL = scope.declare("queryURL", "uriQueryURL");

  // check for any params that require reinjection
  const reinjectedParams = new Array<go.QueryParameter>();
  if (forNextLinkPager && method.strategy?.kind === "nextLink") {
    reinjectedParams.push(...method.strategy.reinjectedParams);
  }
  const reinjectedExpansions = encodedParams.filter((param) =>
    queryExpansionMembers(param, methodParamGroups.encodedQueryParams).some((member) =>
      reinjectedParams.includes(member),
    ),
  );
  if (forNextLinkPager && rawQueryParams.length > 0 && reinjectedExpansions.length === 0) {
    imports.add("net/url");
    const keys = rawQueryParams.map((param) =>
      JSON.stringify(param.queryExpansion?.queryParameter ?? param.queryParameter),
    );
    text += `${indent.get()}if !${firstPage} {\n`;
    text += `${indent.push().get()}${queryURL}, ${queryErr} := url.Parse(${nextLink})\n`;
    text += `${indent.get()}if ${queryErr} != nil { return nil, ${queryErr} }\n`;
    text += `${indent.get()}if ${queryURL}.RawQuery != "" {\n`;
    text += `${indent.push().get()}var ${rawQueryValues} url.Values\n`;
    text += `${indent.get()}${rawQueryValues}, ${queryErr} = preserveQueryExpansions(${queryURL}.RawQuery, ${keys.join(", ")})\n`;
    text += `${indent.get()}if ${queryErr} != nil { return nil, ${queryErr} }\n`;
    text += `${indent.get()}${req}.Raw().URL.RawQuery = encodeQuery(${req}.Raw().URL.Query(), ${rawQueryValues})\n`;
    text += `${indent.pop().get()}}\n${indent.pop().get()}}\n`;
  }

  // tracks if we're inside an "if firstPage {}" block so we can close it at the end
  let inIfFirstPage = false;

  // emit encoded params first
  if (encodedParams.length > 0) {
    // determine the query params for reinjection.
    // default to "all" to cover the non-pager case.
    let forReinjection: "all" | "none" | "some" = "all";
    if (forNextLinkPager) {
      if (reinjectedExpansions.length === 0) {
        forReinjection = "none";
      } else if (reinjectedExpansions.length < encodedParams.length) {
        forReinjection = "some";
      }
    }

    if (forReinjection === "none") {
      // no params to be reinjected, shove everything into "if firstPage {}" block
      text += `${indent.get()}if ${firstPage} {\n`;
      indent.push();
      inIfFirstPage = true;
    }

    text += `${indent.get()}${reqQP} := ${req}.Raw().URL.Query()\n`;
    if (rawQueryParams.length > 0) {
      imports.add("net/url");
      text += `${indent.get()}${rawQueryValues} := url.Values{}\n`;
      if (preservedParams.length > 0) {
        const keys = preservedParams.map((param) =>
          JSON.stringify(param.queryExpansion?.queryParameter ?? param.queryParameter),
        );
        let source = `${req}.Raw().URL.RawQuery`;
        if (forNextLinkPager && forReinjection !== "none") {
          text += `${indent.get()}${queryURL} := ${req}.Raw().URL\n`;
          text += `${indent.get()}if !${firstPage} {\n`;
          text += `${indent.push().get()}var ${queryErr} error\n`;
          text += `${indent.get()}${queryURL}, ${queryErr} = url.Parse(${nextLink})\n`;
          text += `${indent.get()}if ${queryErr} != nil { return nil, ${queryErr} }\n`;
          text += `${indent.pop().get()}}\n`;
          source = `${queryURL}.RawQuery`;
        }
        text += `${indent.get()}if ${source} != "" {\n`;
        text += `${indent.push().get()}var ${queryErr} error\n`;
        text += `${indent.get()}${rawQueryValues}, ${queryErr} = preserveQueryExpansions(${source}, ${keys.join(", ")})\n`;
        text += `${indent.get()}if ${queryErr} != nil { return nil, ${queryErr} }\n`;
        text += `${indent.pop().get()}}\n`;
      }
    }

    // this will accumulate any non-reinjected params code
    let nonReinjectedParamsText = "";

    // we emit all reinjected params in the loop, and collect the code for non-reinjected params
    for (const qp of encodedParams.sort(sortQueryParams)) {
      let setter: string;
      if (qp.queryExpansion && !qp.queryExpansion.explode) {
        setter = emitQueryExpansion(
          qp.queryExpansion,
          queryExpansionMembers(qp, methodParamGroups.encodedQueryParams),
          imports,
          indent,
          vars,
          false,
        );
      } else if (qp.kind === "queryCollectionParam" && qp.collectionFormat === "csv") {
        const itemType = qp.type.itemType;
        imports.addForType(itemType);
        const value = scope.child().declare("value");
        setter = `${rawQueryValues}.Set(${JSON.stringify(qp.queryParameter)}, expandQueryArray(${helpers.getParamName(qp)}, func(${value} ${go.getTypeDeclaration(itemType, method.receiver.type.pkg)}) string {\n`;
        setter += `${indent.push().get()}return ${helpers.formatValue(value, itemType, imports)}\n`;
        setter += `${indent.pop().get()}}))`;
      } else if (qp.kind === "queryCollectionParam" && qp.collectionFormat === "multi") {
        const qv = scope.child().declare("qv");
        setter = `for _, ${qv} := range ${helpers.getParamName(qp)} {\n`;
        indent.push();
        if (qp.type.itemType.kind === "ptr") {
          setter += `${indent.get()}if ${qv} == nil {\n`;
          setter += `${indent.push().get()}continue\n`;
          setter += `${indent.pop().get()}}\n`;
        }
        setter += `${indent.get()}${reqQP}.Add("${qp.queryParameter}", ${helpers.formatValue(qv, qp.type.itemType, imports)})\n`;
        setter += `${indent.pop().get()}}`;
      } else if (qp.kind === "queryMapParam") {
        setter = emitQueryObject(method.receiver.type.pkg, qp, imports, indent, vars, false);
      } else {
        // cannot initialize setter to this value as helpers.formatParamValue() can change imports
        setter = `${reqQP}.Set("${qp.queryParameter}", ${helpers.formatParamValue(qp, imports, indent, scope)})`;
      }

      const qpText =
        qp.queryExpansion && !qp.queryExpansion.explode
          ? setter
          : emitQueryParam(qp, imports, indent, vars, setter);

      // if we're not reinjecting any params, or this param is for reinjection
      // then emit it now, else collect it for the non-reinjected case.
      if (forReinjection !== "some" || reinjectedExpansions.includes(qp)) {
        text += qpText;
      } else {
        nonReinjectedParamsText += qpText;
      }
    }

    if (forReinjection === "some") {
      if (nonReinjectedParamsText.length === 0) {
        throw new CodegenError("InternalError", "missing query parameters for reinjection");
      }
      // the indentation for nonReinjectedParamsText won't line up but gofmt fixes it
      text += `${indent.get()}if ${firstPage} {\n`;
      text += nonReinjectedParamsText;
      text += `${indent.get()}}\n`;
    }

    // reqQP.Encode() encodes space chars as '+' which is application/x-www-form-urlencoded
    // thus not applicable for URIs. the correct URI encoding for SP is %20. note that literal '+'
    // characters are encoded by reqQP.Encode() as %2B so there's no risk of replacing them.
    // see https://www.rfc-editor.org/rfc/rfc3986 sections 2.1, 2.2, and 3.4
    if (rawQueryParams.length > 0) {
      text += `${indent.get()}${req}.Raw().URL.RawQuery = encodeQuery(${reqQP}, ${rawQueryValues})\n`;
    } else {
      imports.add("strings");
      text += `${indent.get()}${req}.Raw().URL.RawQuery = strings.ReplaceAll(${reqQP}.Encode(), "+", "%20")\n`;
    }

    // don't close it yet if there are header/body params as those don't get reinjected
    const bodyParam = methodParamGroups.bodyParam;
    const formBodyParams = methodParamGroups.formBodyParams;
    const multipartBodyParams = methodParamGroups.multipartBodyParams;
    const partialBodyParams = methodParamGroups.partialBodyParams;
    const hasBodyParam =
      bodyParam ||
      formBodyParams.length > 0 ||
      multipartBodyParams.length > 0 ||
      partialBodyParams.length > 0;
    if (forReinjection === "none" && methodParamGroups.headerParams.length === 0 && !hasBodyParam) {
      // closing brace for the "if firstPage {}" block
      text += `${indent.pop().get()}}\n`;
      inIfFirstPage = false;
    }
  }

  // tack on any unencoded params to the end
  // TODO: this was from OpenAPI support as tsp can't describe this at present. remove?
  if (unencodedParams.length > 0) {
    const unencoded = vars.unencodedParams;
    if (encodedParams.length > 0) {
      text += `${indent.get()}${unencoded} := []string{${req}.Raw().URL.RawQuery}\n`;
    } else {
      text += `${indent.get()}${unencoded} := []string{}\n`;
    }
    for (const qp of unencodedParams.sort(sortQueryParams)) {
      let setter: string;
      if (qp.queryExpansion && !qp.queryExpansion.explode) {
        text += emitQueryExpansion(
          qp.queryExpansion,
          queryExpansionMembers(qp, methodParamGroups.unencodedQueryParams),
          imports,
          indent,
          vars,
          true,
        );
        continue;
      } else if (qp.kind === "queryCollectionParam" && qp.collectionFormat === "multi") {
        const qv = scope.child().declare("qv");
        setter = `for _, ${qv} := range ${helpers.getParamName(qp)} {\n`;
        setter += `${indent.push().get()}${unencoded} = append(${unencoded}, "${qp.queryParameter}="+${qv})\n`;
        setter += `${indent.pop().get()}}`;
      } else if (qp.kind === "queryMapParam") {
        setter = emitQueryObject(method.receiver.type.pkg, qp, imports, indent, vars, true);
      } else {
        setter = `${unencoded} = append(${unencoded}, "${qp.queryParameter}="+${helpers.formatParamValue(qp, imports, indent, scope)})`;
      }
      text += emitQueryParam(qp, imports, indent, vars, setter);
    }
    imports.add("strings");
    text += `${indent.get()}${req}.Raw().URL.RawQuery = strings.Join(${unencoded}, "&")\n`;
  }
  // END add query parameters

  if (
    method.kind === "sseMethod" ||
    (method.kind !== "nextPageMethod" && method.returns.result?.kind === "binaryResult")
  ) {
    // skip auto-body downloading for streaming responses
    text += `${indent.get()}runtime.SkipBodyDownload(${req})\n`;
  }

  // BEGIN specific request headers
  if (forNextLinkPager && methodParamGroups.headerParams.length > 0 && !inIfFirstPage) {
    // header params are never reinjected
    text += `${indent.get()}if ${firstPage} {\n`;
    indent.push();
    inIfFirstPage = true;
  }

  let contentType: string | undefined;
  for (const param of methodParamGroups.headerParams.sort(
    (a: go.HeaderParameter, b: go.HeaderParameter) => {
      return helpers.sortAscending(a.headerName, b.headerName);
    },
  )) {
    if (param.headerName.match(/^content-type$/i)) {
      // canonicalize content-type as req.SetBody checks for it via its canonicalized name :(
      param.headerName = "Content-Type";

      // there's a corner case where we have a content-type param with no body
      // param. for this case we still need to set the header inline.
      const bodyParam = methodParamGroups.bodyParam;
      if (bodyParam?.bodyFormat === "binary" || bodyParam?.bodyFormat === "Text") {
        // if the content-type is from a param, then the param will be passed
        // explicitly to runtime.SetBody() so don't emit code to set it inline.
        // NOTE: only binary/text payloads call runtime.SetBody().
        if (go.isClientSideDefault(param.style)) {
          text += emitClientSideDefault(
            param as go.HeaderScalarParameter,
            param.style,
            imports,
            indent,
            vars,
            () => "",
          );
          continue;
        } else if (param.style === "required") {
          continue;
        }
      }
    }

    if (param.headerName === "Content-Type" && param.style === "literal") {
      // the content-type header will be set as part of emitSetBodyWithErrCheck
      // to handle cases where the body param is optional. we don't want to set
      // the content-type if the body is nil.
      // we do it like this as tsp specifies content-type while swagger does not.
      contentType = helpers.formatParamValue(param, imports, indent, scope);
    } else if (
      go.isRequiredParameter(param.style) ||
      go.isLiteralParameter(param.style) ||
      go.isClientSideDefault(param.style)
    ) {
      text += emitHeaderSet(param, imports, indent, vars);
    } else if (param.location === "client" && !param.group) {
      // global optional param
      text += `${indent.get()}if client.${param.name} != nil {\n`;
      indent.push();
      text += emitHeaderSet(param, imports, indent, vars);
      indent.pop();
      text += `${indent.get()}}\n`;
    } else {
      text += emitParamGroupCheck(param, indent);
      indent.push();
      text += emitHeaderSet(param, imports, indent, vars);
      indent.pop();
      text += `${indent.get()}}\n`;
    }
  }
  // END specific request headers

  // BEGIN set body
  const body = emitBody(method, methodParamGroups, imports, indent, vars, contentType);
  if (body) {
    if (forNextLinkPager && !inIfFirstPage) {
      // body params are never reinjected
      text += `${indent.get()}if ${firstPage} {\n`;
      indent.push();
      inIfFirstPage = true;
    }
    text += `${indent.get()}${body}`;
  }
  // END set body

  if (inIfFirstPage) {
    text += `${indent.pop().get()}}\n`;
  }

  text += `${indent.get()}return ${req}, nil\n`;
  text += "}\n\n";
  return text;
}

function emitBody(
  method: go.MethodType | go.NextPageMethod,
  methodParamGroups: helpers.MethodParamGroups,
  imports: ImportManager,
  indent: helpers.Indentation,
  vars: HandlerVars,
  contentType?: string,
): string | undefined {
  // note that these are mutually exclusive
  const bodyParam = methodParamGroups.bodyParam;
  const formBodyParams = methodParamGroups.formBodyParams;
  const multipartBodyParams = methodParamGroups.multipartBodyParams;
  const partialBodyParams = methodParamGroups.partialBodyParams;

  const { scope, req } = vars;
  let text = "";
  if (bodyParam) {
    if (bodyParam.bodyFormat === "JSON" || bodyParam.bodyFormat === "XML") {
      // default to the body param name
      let body = helpers.getParamName(bodyParam);
      if (bodyParam.type.kind === "literal") {
        // if the value is constant, embed it directly
        body = helpers.formatLiteralValue(bodyParam.type, true);
      } else if (bodyParam.bodyFormat === "XML" && bodyParam.type.kind === "slice") {
        // for XML payloads, create a wrapper type if the payload is an array
        imports.add("encoding/xml");
        const wrapper = scope.declare("wrapper");
        text += `${indent.get()}type ${wrapper} struct {\n`;
        indent.push();
        let tagName: string;
        if (bodyParam.xmlWrapper) {
          tagName = bodyParam.xmlWrapper;
        } else {
          tagName = go.getTypeDeclaration(bodyParam.type, method.receiver.type.pkg);
        }
        text += `${indent.get()}XMLName xml.Name ${helpers.formatXMLStructTag(tagName)}\n`;
        const fieldName = naming.capitalize(bodyParam.name);
        let tag = go.getTypeDeclaration(
          go.unwrapPtr(bodyParam.type.itemType),
          method.receiver.type.pkg,
        );
        if (bodyParam.type.itemType.kind === "model" && bodyParam.type.itemType.xmlName) {
          tag = bodyParam.type.itemType.xmlName;
        }
        text += `${indent.get()}${fieldName} *${go.getTypeDeclaration(bodyParam.type, method.receiver.type.pkg)} ${helpers.formatXMLStructTag(tag)}\n`;
        text += `${indent.pop().get()}}\n`;
        body = `${wrapper}{${fieldName}: &${body}}`;
      } else if (bodyParam.type.kind === "time") {
        // utc datetimes are normalized to UTC before serialization. non-RFC3339
        // formats are wrapped in the internal time type; RFC3339 relies on the
        // default time.Time JSON marshaler so it only needs the UTC conversion.
        const bodyVal = bodyParam.type.utc ? `${body}.UTC()` : body;
        if (bodyParam.type.format !== "RFC3339") {
          imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
          body = `datetime.${bodyParam.type.format}(${bodyVal})`;
        } else {
          body = bodyVal;
        }
      } else if (
        go.isSlice(bodyParam.type, "time") &&
        isSliceOfTimeForMarshalling(bodyParam.type)
      ) {
        const timeType = go.unwrapPtr(bodyParam.type.itemType);
        const elementPtr = bodyParam.type.itemType.kind === "ptr" ? "*" : "";
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
        const aux = scope.declare("aux");
        const loopScope = scope.child();
        const i = loopScope.declare("i");
        text += `${indent.get()}${aux} := make([]${elementPtr}datetime.${timeType.format}, len(${body}))\n`;
        text += `${indent.get()}for ${i} := 0; ${i} < len(${body}); ${i}++ {\n`;
        if (timeType.utc && elementPtr === "*") {
          const utcTime = loopScope.declare("utcTime");
          text += `${indent.push().get()}if ${body}[${i}] != nil {\n`;
          text += `${indent.push().get()}${utcTime} := ${body}[${i}].UTC()\n`;
          text += `${indent.get()}${aux}[${i}] = (*datetime.${timeType.format})(&${utcTime})\n`;
          text += `${indent.pop().get()}}\n`;
          indent.pop();
        } else {
          const utcCall = timeType.utc ? ".UTC()" : "";
          text += `${indent.push().get()}${aux}[${i}] = (${elementPtr}datetime.${timeType.format})(${body}[${i}]${utcCall})\n`;
          indent.pop();
        }
        text += `${indent.get()}}\n`;
        body = aux;
      } else if (go.isMap(bodyParam.type, "time")) {
        const timeType = go.unwrapPtr(bodyParam.type.itemType);
        const elementPtr = bodyParam.type.itemType.kind === "ptr" ? "*" : "";
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
        const aux = scope.declare("aux");
        const loopScope = scope.child();
        const k = loopScope.declare("k");
        const v = loopScope.declare("v");
        text += `${indent.get()}${aux} := map[string]${elementPtr}datetime.${timeType.format}{}\n`;
        text += `${indent.get()}for ${k}, ${v} := range ${body} {\n`;
        if (timeType.utc && elementPtr === "*") {
          const utcTime = loopScope.declare("utcTime");
          text += `${indent.push().get()}if ${v} != nil {\n`;
          text += `${indent.push().get()}${utcTime} := ${v}.UTC()\n`;
          text += `${indent.get()}${aux}[${k}] = (*datetime.${timeType.format})(&${utcTime})\n`;
          text += `${indent.pop().get()}} else {\n`;
          text += `${indent.push().get()}${aux}[${k}] = nil\n`;
          text += `${indent.pop().get()}}\n`;
          indent.pop();
        } else {
          const utcCall = timeType.utc ? ".UTC()" : "";
          text += `${indent.push().get()}${aux}[${k}] = (${elementPtr}datetime.${timeType.format})(${v}${utcCall})\n`;
          indent.pop();
        }
        text += `${indent.get()}}\n`;
        body = aux;
      }

      let setBody = `runtime.MarshalAs${helpers.getMediaFormat(bodyParam.type, bodyParam.bodyFormat, `${req}, ${body}`)}`;
      if (bodyParam.type.kind === "rawJSON") {
        imports.add("bytes");
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/streaming");
        setBody = `${req}.SetBody(streaming.NopCloser(bytes.NewReader(${body})), "application/${bodyParam.bodyFormat.toLowerCase()}")`;
      } else if (bodyParam.type.kind === "readSeekCloser") {
        setBody = `${req}.SetBody(${body}, "application/${bodyParam.bodyFormat.toLowerCase()}")`;
      }

      if (go.isRequiredParameter(bodyParam.style) || go.isLiteralParameter(bodyParam.style)) {
        text += emitSetBodyWithErrCheck(setBody, indent, vars, contentType);
      } else {
        text += emitParamGroupCheck(bodyParam, indent);
        indent.push();
        text += emitSetBodyWithErrCheck(setBody, indent, vars, contentType);
        text += `${indent.get()}return ${req}, nil\n`;
        indent.pop();
        text += `${indent.get()}}\n`;
      }
    } else if (bodyParam.bodyFormat === "binary") {
      if (go.isRequiredParameter(bodyParam.style)) {
        text += emitSetBodyWithErrCheck(
          `${req}.SetBody(${bodyParam.name}, ${getContentTypeValue(method, bodyParam.contentType, scope)})`,
          indent,
          vars,
          contentType,
        );
      } else {
        text += emitParamGroupCheck(bodyParam, indent);
        indent.push();
        text += emitSetBodyWithErrCheck(
          `${req}.SetBody(${helpers.getParamName(bodyParam)}, ${getContentTypeValue(method, bodyParam.contentType, scope)})`,
          indent,
          vars,
          contentType,
        );
        text += `${indent.get()}return ${req}, nil\n`;
        indent.pop();
        text += `${indent.get()}}\n`;
      }
    } else if (bodyParam.bodyFormat === "Text") {
      imports.add("strings");
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/streaming");
      const bodyValue = helpers.formatParamValue(bodyParam, imports, indent, scope);
      const body = scope.declare("body");
      if (go.isRequiredParameter(bodyParam.style)) {
        text += `${indent.get()}${body} := streaming.NopCloser(strings.NewReader(${bodyValue}))\n`;
        text += emitSetBodyWithErrCheck(
          `${req}.SetBody(${body}, ${getContentTypeValue(method, bodyParam.contentType, scope)})`,
          indent,
          vars,
          contentType,
        );
      } else {
        text += emitParamGroupCheck(bodyParam, indent);
        indent.push();
        text += `${indent.get()}${body} := streaming.NopCloser(strings.NewReader(${bodyValue}))\n`;
        text += emitSetBodyWithErrCheck(
          `${req}.SetBody(${body}, ${getContentTypeValue(method, bodyParam.contentType, scope)})`,
          indent,
          vars,
          contentType,
        );
        text += `${indent.get()}return ${req}, nil\n`;
        indent.pop();
        text += `${indent.get()}}\n`;
      }
    }
    return text;
  } else if (partialBodyParams.length > 0) {
    // partial body params are discrete params that are all fields within an internal struct.
    // define and instantiate an instance of the wire type, using the values from each param.
    const fieldNames = getPartialBodyFieldNames(partialBodyParams);
    const body = scope.declare("body");
    text += `${indent.get()}${body} := struct {\n`;
    indent.push();
    for (const partialBodyParam of partialBodyParams) {
      imports.addForType(partialBodyParam.type);
      text += `${indent.get()}${fieldNames.get(partialBodyParam)} ${go.getTypeDeclaration(partialBodyParam.type, method.receiver.type.pkg)} \`${partialBodyParam.format.toLowerCase()}:"${partialBodyParam.serializedName}"\`\n`;
    }
    indent.pop();
    text += `${indent.get()}}{\n`;
    indent.push();
    // required params are emitted as initializers in the struct literal
    for (const partialBodyParam of partialBodyParams) {
      if (go.isRequiredParameter(partialBodyParam.style)) {
        text += `${indent.get()}${fieldNames.get(partialBodyParam)}: ${naming.uncapitalize(partialBodyParam.name)},\n`;
      }
    }
    indent.pop();
    text += `${indent.get()}}\n`;
    // now populate any optional params from the options type
    for (const partialBodyParam of partialBodyParams) {
      if (!go.isRequiredParameter(partialBodyParam.style)) {
        text += emitParamGroupCheck(partialBodyParam, indent);
        text += `${indent.push().get()}${body}.${fieldNames.get(partialBodyParam)} = ${getGroupedParamField(partialBodyParam)}\n`;
        text += `${indent.pop().get()}}\n`;
      }
    }
    // TODO: spread params are JSON only https://github.com/Azure/typespec-azure/issues/4949
    text += emitSetBodyWithErrCheck(
      `runtime.MarshalAsJSON(${req}, ${body})`,
      indent,
      vars,
      '"application/json"',
    );
    return text;
  } else if (multipartBodyParams.length > 0) {
    // emit content type setters for direct MultipartContent params with a fixed content type.
    // this handles the case where the param itself is a MultipartContent or a slice of them
    // (i.e. not wrapped in a model struct with toMultipartFormData()).
    // optional params are handled when they're added to the form data.
    for (const param of multipartBodyParams) {
      if (go.isRequiredParameter(param.style)) {
        text += emitMultipartContentTypeSetter(param.name, param.type, indent, scope);
      }
    }
    const formData = scope.declare("formData");
    if (
      multipartBodyParams.length === 1 &&
      multipartBodyParams[0].type.kind === "model" &&
      multipartBodyParams[0].type.annotations.multipartFormData
    ) {
      // emit content type setters for model fields that have a fixed content type.
      // toMultipartFormData() converts the model to map[string]any but doesn't set ContentType,
      // so we must set it on each MultipartContent field before the conversion.
      for (const field of multipartBodyParams[0].type.fields) {
        text += emitMultipartContentTypeSetter(
          `${multipartBodyParams[0].name}.${field.name}`,
          field.type,
          indent,
          scope,
        );
      }
      text += `${indent.get()}${formData}, ${vars.err} := ${multipartBodyParams[0].name}.toMultipartFormData()\n`;
      text += `${indent.get()}if ${vars.err} != nil {\n`;
      text += `${indent.push().get()}return nil, ${vars.err}\n`;
      text += `${indent.pop().get()}}\n`;
    } else {
      text += `${indent.get()}${formData} := map[string]any{}\n`;
      for (const param of multipartBodyParams) {
        const partName = helpers.formatGoStringLiteral(param.partName);
        if (go.isLiteralParameter(param.style)) {
          if (param.type.kind !== "literal") {
            throw new CodegenError(
              "InternalError",
              `unexpected type ${param.type.kind} for literal multipart parameter ${param.name}`,
            );
          }
          // raw string literals must be escaped to preserve their exact value
          const literalValue =
            param.type.type.kind === "string"
              ? helpers.formatGoStringLiteral(String(param.type.literal))
              : helpers.formatLiteralValue(param.type, true);
          text += `${indent.get()}${formData}[${partName}] = ${literalValue}\n`;
          continue;
        }
        const emitPart = (indent: helpers.Indentation): string => {
          let partText = "";
          let value = helpers.getParamName(param);
          const valueType = go.unwrapPtr(param.type);
          if (!go.isRequiredParameter(param.style)) {
            // set any fixed content type on a copy so the caller's value isn't modified
            const setter = emitMultipartContentTypeSetter(value, valueType, indent, scope);
            if (setter && param.type.kind === "ptr") {
              const local = scope.declare(naming.uncapitalize(param.name));
              partText += `${indent.get()}${local} := ${value}\n`;
              value = local;
            }
            partText += emitMultipartContentTypeSetter(value, valueType, indent, scope);
          }
          if (helpers.isMultipartJSONPart(valueType)) {
            // JSON parts are sent as a []byte which is written with an application/json content type
            imports.add("encoding/json");
            const data = scope.declare(`${naming.uncapitalize(param.name)}JSON`);
            partText += `${indent.get()}${data}, ${vars.err} := json.Marshal(${value})\n`;
            partText += `${indent.get()}if ${vars.err} != nil {\n`;
            partText += `${indent.push().get()}return nil, ${vars.err}\n`;
            partText += `${indent.pop().get()}}\n`;
            value = data;
          }
          return `${partText}${indent.get()}${formData}[${partName}] = ${value}\n`;
        };
        if (go.isRequiredParameter(param.style)) {
          text += emitPart(indent);
        } else {
          text += emitParamGroupCheck(param, indent);
          text += emitPart(indent.push());
          text += `${indent.pop().get()}}\n`;
        }
      }
    }
    text += emitSetBodyWithErrCheck(
      `runtime.SetMultipartFormData(${req}, ${formData})`,
      indent,
      vars,
    );
    return text;
  } else if (formBodyParams.length > 0) {
    imports.add("net/url");
    imports.add("strings");
    imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/streaming");
    const formData = scope.declare("formData");
    text += `${indent.get()}${formData} := url.Values{}\n`;
    // find all the form body params
    for (const param of formBodyParams) {
      const setter = `${formData}.Set("${param.formDataName}", ${helpers.formatParamValue(param, imports, indent, scope)})`;
      if (go.isRequiredParameter(param.style)) {
        text += `${indent.get()}${setter}\n`;
      } else {
        text += emitParamGroupCheck(param, indent);
        text += `${indent.push().get()}${setter}\n`;
        text += `${indent.pop().get()}}\n`;
      }
    }
    const body = scope.declare("body");
    text += `${indent.get()}${body} := streaming.NopCloser(strings.NewReader(${formData}.Encode()))\n`;
    text += emitSetBodyWithErrCheck(
      `${req}.SetBody(${body}, "application/x-www-form-urlencoded")`,
      indent,
      vars,
    );
    return text;
  } else {
    // no body
    return undefined;
  }
}

/**
 * emits code for handling parameters with a client-side default
 *
 * @param param the param with a client-side default
 * @param csd the client-side default value
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @param vars the locals currently in scope
 * @param setterFormat any custom formatting for the value
 * @returns the code for handling the client-side default
 */
function emitClientSideDefault(
  param: go.HeaderCollectionParameter | go.HeaderScalarParameter | go.QueryParameter,
  csd: go.ClientSideDefault,
  imports: ImportManager,
  indent: helpers.Indentation,
  vars: HandlerVars,
  setterFormat: (name: string, val: string) => string,
): string {
  const defaultVar = vars.scope.declareFor(param, `${naming.uncapitalize(param.name)}Default`);
  let text = `${indent.get()}${defaultVar} := ${helpers.formatLiteralValue(helpers.getLiteralDefaultValue(csd), true)}\n`;
  text += emitParamGroupCheck(param, indent);
  text += `${indent.push().get()}${defaultVar} = *${getGroupedParamField(param)}\n`;
  text += `${indent.pop().get()}}\n`;

  let serializedName: string;
  switch (param.kind) {
    case "headerCollectionParam":
    case "headerScalarParam":
      serializedName = getRequestHeaderName(param.headerName);
      break;
    case "queryCollectionParam":
    case "queryMapParam":
    case "queryScalarParam":
      serializedName = param.queryParameter;
      break;
  }

  // we've created a local var with the underlying type of the
  // optional param, so we must unwrap before assigning the value
  // to prevent attempting to dereference it.
  const setterFormatText = setterFormat(
    `"${serializedName}"`,
    helpers.formatValue(defaultVar, go.unwrapPtr(param.type), imports),
  );
  text += setterFormatText;
  // setterFormat can return the empty string in some cases.
  // if it does, there's no need for an extra new-line char.
  if (setterFormatText.length > 0) {
    text += "\n";
  }
  return text;
}

/**
 * emits code for setting a header from a parameter.
 * it includes handling for client-side defaults.
 *
 * @param headerParam the header param to be set
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @param vars the locals currently in scope
 * @returns the code for setting a header
 */
function emitHeaderSet(
  headerParam: go.HeaderParameter,
  imports: ImportManager,
  indent: helpers.Indentation,
  vars: HandlerVars,
): string {
  const { req } = vars;
  if (headerParam.kind === "headerMapParam") {
    const loopScope = vars.scope.child();
    const k = loopScope.declare("k");
    const v = loopScope.declare("v");
    let headerText = `${indent.get()}for ${k}, ${v} := range ${helpers.getParamName(headerParam)} {\n`;
    headerText += `${indent.push().get()}if ${v} != nil {\n`;
    headerText += `${indent.push().get()}${req}.Raw().Header["${headerParam.headerName}"+${k}] = []string{*${v}}\n`;
    headerText += `${indent.pop().get()}}\n`;
    headerText += `${indent.pop().get()}}\n`;
    return headerText;
  } else if (go.isRuntimeValue(headerParam.style)) {
    // there's no formal parameter, the value is always computed
    return emitRuntimeValueHeaderSet(headerParam, headerParam.style, imports, indent, vars);
  } else if (
    headerParam.location === "method" &&
    go.isClientSideDefault(headerParam.style) &&
    headerParam.style.defaultValue.kind === "runtimeValue"
  ) {
    // use the caller's value if specified, else compute the value
    let headerText = emitParamGroupCheck(headerParam, indent);
    indent.push();
    headerText += `${indent.get()}${req}.Raw().Header["${getRequestHeaderName(headerParam.headerName)}"] = []string{${helpers.formatParamValue(headerParam, imports, indent, vars.scope)}}\n`;
    headerText += `${indent.pop().get()}} else {\n`;
    indent.push();
    headerText += emitRuntimeValueHeaderSet(
      headerParam,
      headerParam.style.defaultValue,
      imports,
      indent,
      vars,
    );
    headerText += `${indent.pop().get()}}\n`;
    return headerText;
  } else if (headerParam.location === "method" && go.isClientSideDefault(headerParam.style)) {
    return emitClientSideDefault(
      headerParam,
      headerParam.style,
      imports,
      indent,
      vars,
      (name, val) => {
        return `${indent.get()}${req}.Raw().Header[${name}] = []string{${val}}`;
      },
    );
  } else {
    return `${indent.get()}${req}.Raw().Header["${getRequestHeaderName(headerParam.headerName)}"] = []string{${helpers.formatParamValue(headerParam, imports, indent, vars.scope)}}\n`;
  }
}

/**
 * emits code to set a header to a value computed at runtime.
 *
 * @param headerParam the header param to be set
 * @param runtimeValue the value to compute
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @param vars the locals currently in scope
 * @returns the code for setting the header
 */
function emitRuntimeValueHeaderSet(
  headerParam: go.HeaderParameter,
  runtimeValue: go.RuntimeValue,
  imports: ImportManager,
  indent: helpers.Indentation,
  vars: HandlerVars,
): string {
  const paramType = go.unwrapPtr(headerParam.type);
  const setHeader = (value: string): string =>
    `${vars.req}.Raw().Header["${getRequestHeaderName(headerParam.headerName)}"] = []string{${helpers.formatValue(value, paramType, imports)}}\n`;
  switch (runtimeValue.value) {
    case "now":
      if (paramType.kind !== "time") {
        throw new CodegenError(
          "InternalError",
          `runtime value now requires a time type for header ${headerParam.headerName}`,
        );
      }
      imports.add("time");
      return `${indent.get()}${setHeader("time.Now()")}`;
    case "uuid": {
      if (paramType.kind !== "string") {
        throw new CodegenError(
          "InternalError",
          `runtime value uuid requires a string type for header ${headerParam.headerName}`,
        );
      }
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime");
      // the locals are scoped to the if/else
      const ifScope = vars.scope.child();
      const uuidV = ifScope.declare("uuidV");
      const uuidErr = ifScope.declare("uuidErr");
      let text = `${indent.get()}if ${uuidV}, ${uuidErr} := runtime.NewUUID(); ${uuidErr} != nil {\n`;
      text += `${indent.push().get()}return nil, ${uuidErr}\n`;
      text += `${indent.pop().get()}} else {\n`;
      text += `${indent.push().get()}${setHeader(uuidV)}`;
      text += `${indent.pop().get()}}\n`;
      return text;
    }
  }
}

/**
 * returns the header name used when setting a request header.
 * x-ms-client-request-id is canonicalized so that it's visible to
 * http.Header.Get (e.g. if azcore's request ID policy is in the pipeline).
 *
 * @param headerName the header name from the code model
 * @returns the header name to emit
 */
function getRequestHeaderName(headerName: string): string {
  if (headerName.match(/^x-ms-client-request-id$/i)) {
    return helpers.canonicalizeHeaderName(headerName);
  }
  return headerName;
}

/**
 * emits code to URL escape a path parameter as required.
 * the param name is a discrete param instead of param.name
 * to handle cases where the param value was stored in a
 * local variable.
 *
 * @param pp the path parameter
 * @param paramName the path parameter var name
 * @param imports the import manager currently in scope
 * @returns the code that escaped the param or the param
 */
function emitPathEscape(pp: go.PathParameter, paramName: string, imports: ImportManager): string {
  // Collection components have already been escaped before adding URI-template delimiters.
  if (pp.isEncoded && pp.kind === "pathScalarParam") {
    imports.add("net/url");
    return `url.PathEscape(${paramName})`;
  }
  return paramName;
}

/**
 * Returns a Go expression that formats a path parameter for URI-template substitution.
 * Collections use expansion helpers that escape components before inserting delimiters;
 * scalar formatting leaves escaping to the caller.
 */
function formatPathParamValue(
  param: go.PathParameter,
  pkg: go.PackageContent,
  imports: ImportManager,
  indent: helpers.Indentation,
  scope: Scope,
): string {
  if (param.kind === "pathScalarParam") {
    return helpers.formatParamValue(param, imports, indent, scope);
  }

  const { prefix, separator } = getPathExpansionStyle(param);

  const helper = param.kind === "pathMapParam" ? "expandPathMap" : "expandPathArray";
  const explode = param.kind === "pathMapParam" ? `, ${param.explode}` : "";
  const itemType = param.type.itemType;
  imports.addForType(itemType);
  const value = scope.child().declare("value");
  let text = `${helper}(${helpers.getParamName(param)}, ${JSON.stringify(prefix)}, ${JSON.stringify(separator)}, ${param.isEncoded}${explode}, func(${value} ${go.getTypeDeclaration(itemType, pkg)}) string {\n`;
  indent.push();
  text += `${indent.get()}return ${helpers.formatValue(value, itemType, imports)}\n`;
  text += `${indent.pop().get()}})`;
  return text;
}

/**
 * Emits Go code that collects and sorts map keys for deterministic expansion order.
 * Returns the code and the name of the local that contains the sorted keys.
 */
function emitSortedMapKeys(
  paramName: string,
  imports: ImportManager,
  indent: helpers.Indentation,
  scope: Scope,
): { text: string; keys: string } {
  imports.add("sort");
  const keys = scope.declare("keys");
  const key = scope.child().declare("key");
  let text = `${indent.get()}${keys} := make([]string, 0, len(${paramName}))\n`;
  text += `${indent.get()}for ${key} := range ${paramName} {\n`;
  text += `${indent.push().get()}${keys} = append(${keys}, ${key})\n`;
  text += `${indent.pop().get()}}\n`;
  text += `${indent.get()}sort.Strings(${keys})\n`;
  return { text, keys };
}

/**
 * Emits Go code that serializes a query map as exploded entries or a comma-delimited expansion.
 * Escapes components before inserting delimiters unless unencoded output is requested.
 */
function emitQueryObject(
  pkg: go.PackageContent,
  param: go.QueryMapParameter,
  imports: ImportManager,
  indent: helpers.Indentation,
  vars: HandlerVars,
  unencoded: boolean,
): string {
  const { rawQueryValues, reqQP, unencodedParams } = vars;
  if (!unencoded && !param.explode && param.type.itemType.kind !== "ptr") {
    const itemType = param.type.itemType;
    imports.addForType(itemType);
    const value = vars.scope.child().declare("value");
    let text = `${rawQueryValues}.Set(${JSON.stringify(param.queryParameter)}, expandQueryMap(${helpers.getParamName(param)}, func(${value} ${go.getTypeDeclaration(itemType, pkg)}) string {\n`;
    text += `${indent.push().get()}return ${helpers.formatValue(value, itemType, imports)}\n`;
    text += `${indent.pop().get()}}))`;
    return text;
  }
  const set = (key: string, value: string): string =>
    unencoded
      ? `${unencodedParams} = append(${unencodedParams}, ${key} + "=" + ${value})`
      : `${reqQP}.Set(${key}, ${value})`;
  const blockScope = vars.scope.child();
  let text = "{\n";
  indent.push();
  const values = blockScope.declare("values");
  text += `${indent.get()}${values} := ${helpers.getParamName(param)}\n`;
  // only declared when the expansion isn't exploded
  let parts = "";
  if (!param.explode) {
    parts = blockScope.declare("parts");
    text += `${indent.get()}${parts} := []string{}\n`;
    imports.add("strings");
  }
  const append = (key: string, value: string): string =>
    param.explode
      ? set(key, value)
      : `${parts} = append(${parts}, ${unencoded ? key : `escapeQueryComponent(${key})`}, ${unencoded ? value : `escapeQueryComponent(${value})`})`;
  const sortedKeys = emitSortedMapKeys(values, imports, indent, blockScope);
  text += sortedKeys.text;
  const loopScope = blockScope.child();
  const key = loopScope.declare("key");
  const value = loopScope.declare("value");
  text += `${indent.get()}for _, ${key} := range ${sortedKeys.keys} {\n`;
  text += `${indent.push().get()}${value} := ${values}[${key}]\n`;
  if (param.type.itemType.kind === "ptr") {
    text += `${indent.get()}if ${value} == nil {\n`;
    text += `${indent.push().get()}continue\n`;
    text += `${indent.pop().get()}}\n`;
  }
  text += `${indent.get()}${append(key, helpers.formatValue(value, param.type.itemType, imports))}\n`;
  text += `${indent.pop().get()}}\n`;
  if (!param.explode) {
    text += `${indent.get()}${
      unencoded
        ? set(JSON.stringify(param.queryParameter), `strings.Join(${parts}, ",")`)
        : `${rawQueryValues}.Set(${JSON.stringify(param.queryParameter)}, strings.Join(${parts}, ","))`
    }\n`;
  }
  text += `${indent.pop().get()}}`;
  return text;
}

/**
 * emits Go code to set ContentType on a MultipartContent variable if it has a fixed content type.
 * handles both direct MultipartContent and slices of MultipartContent.
 * returns the empty string if there's nothing to set.
 *
 * @param paramName the name of the multipart param
 * @param wireType the underlying type of the multipart param
 * @param indent the indentation helper currently in scope
 * @param scope the scope currently in effect
 * @returns setter code or the empty string
 */
function emitMultipartContentTypeSetter(
  paramName: string,
  wireType: go.WireType,
  indent: helpers.Indentation,
  scope: Scope,
): string {
  let text = "";
  const unwrapped = helpers.recursiveUnwrapMapSlice(wireType);
  if (unwrapped.kind !== "multipartContent" || !unwrapped.contentType) {
    return text;
  }
  switch (wireType.kind) {
    case "multipartContent":
      text += `${indent.get()}${paramName}.ContentType = ${unwrapped.contentType.literal}\n`;
      break;
    case "slice": {
      const i = scope.child().declare("i");
      text += `${indent.get()}for ${i} := range ${paramName} {\n`;
      text += `${indent.push().get()}${paramName}[${i}].ContentType = ${unwrapped.contentType.literal}\n`;
      text += `${indent.pop().get()}}\n`;
      break;
    }
  }
  return text;
}

/**
 * returns the expression for a grouped parameter's field (e.g. options.Foo).
 *
 * @param param the grouped method parameter
 * @returns the field expression
 */
function getGroupedParamField(param: go.MethodParameter): string {
  if (!param.group) {
    throw new CodegenError("InternalError", `parameter ${param.name} isn't grouped`);
  }
  return `${naming.uncapitalize(param.group.name)}.${naming.capitalize(param.name)}`;
}

/**
 * returns the field names for the anonymous struct used to marshal partial body params.
 * the wire name is in the struct tag, so the fields are named after the params. the names must
 * be exported or the JSON marshaler ignores the fields (e.g. a param with an exact name of _foo).
 * formal params and options fields are named independently (e.g. a required type param escaped
 * to typeParam and an optional typeParam field), so a numeric suffix is added as required to
 * make them unique.
 *
 * @param params the partial body params
 * @returns the struct field name for each param
 */
function getPartialBodyFieldNames(
  params: Array<go.PartialBodyParameter>,
): Map<go.PartialBodyParameter, string> {
  const fieldNames = new Map<go.PartialBodyParameter, string>();
  const used = new Set<string>();
  for (const param of params) {
    let baseName = naming.capitalize(param.name.replace(/^[^\p{L}]+/u, ""));
    if (!/^\p{Lu}/u.test(baseName)) {
      baseName = `Field${baseName}`;
    }
    let fieldName = baseName;
    for (let suffix = 1; used.has(fieldName); ++suffix) {
      fieldName = `${baseName}${suffix}`;
    }
    fieldNames.set(param, fieldName);
    used.add(fieldName);
  }
  return fieldNames;
}

/**
 * helper to build nil checks for param groups.
 * this requires that param.group contains a ParameterGroup.
 * it assumes that the provided param is optional.
 *
 * @param param the parameter for which to build the nil check
 * @param indent the indentation helper currently in scope
 * @returns the code for checking the param group for nil
 */
function emitParamGroupCheck(param: go.MethodParameter, indent: helpers.Indentation): string {
  if (!param.group) {
    throw new CodegenError(
      "InternalError",
      `emitParamGroupCheck called for ungrouped parameter ${param.name}`,
    );
  }
  let client = "";
  if (param.location === "client") {
    client = "client.";
  }
  const paramGroupName = naming.uncapitalize(param.group.name);
  let optionalParamGroupCheck = `${client}${paramGroupName} != nil && `;
  if (param.group.required) {
    optionalParamGroupCheck = "";
  }
  return `${indent.get()}if ${optionalParamGroupCheck}${client}${paramGroupName}.${naming.capitalize(param.name)} != nil {\n`;
}

/**
 * emits code for setting a query parameter.
 * it handles nil checks and client-side defaults.
 *
 * @param qp the query param to be set
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @param vars the locals currently in scope
 * @param setter the adjacent code for setting the query param
 * @returns the code for setting the query param
 */
function emitQueryParam(
  qp: go.QueryParameter,
  imports: ImportManager,
  indent: helpers.Indentation,
  vars: HandlerVars,
  setter: string,
): string {
  let qpText: string;
  if (qp.location === "method" && go.isClientSideDefault(qp.style)) {
    qpText = emitClientSideDefault(qp, qp.style, imports, indent, vars, (name, val) => {
      return `${indent.get()}${vars.reqQP}.Set(${name}, ${val})`;
    });
  } else if (
    go.isRequiredParameter(qp.style) ||
    go.isLiteralParameter(qp.style) ||
    (qp.location === "client" && go.isClientSideDefault(qp.style))
  ) {
    qpText = `${indent.get()}${setter}\n`;
  } else if (qp.location === "client" && !qp.group) {
    // global optional param
    qpText = `${indent.get()}if client.${qp.name} != nil {\n`;
    qpText += `${indent.push().get()}${setter}\n`;
    qpText += `${indent.pop().get()}}\n`;
  } else {
    qpText = emitParamGroupCheck(qp, indent);
    qpText += `${indent.push().get()}${setter}\n`;
    qpText += `${indent.pop().get()}}\n`;
  }
  return qpText;
}

/**
 * emits code for setting the request body and checking the resultant error.
 * it's assumed that setBodyExpr is a function call that returns an error.
 * also sets the Content-Type header as required.
 *
 * @param setBodyExpr the expression for setting the body
 * @param indent the indentation helper currently in scope
 * @param vars the locals currently in scope
 * @param contentType optional value for setting the Content-Type header
 * @returns the code for setting the body
 */
function emitSetBodyWithErrCheck(
  setBodyExpr: string,
  indent: helpers.Indentation,
  vars: HandlerVars,
  contentType?: string,
): string {
  const { req, err } = vars;
  let content = "";
  if (contentType) {
    content += `${indent.get()}${req}.Raw().Header["Content-Type"] = []string{${contentType}}\n`;
  }
  // the error is scoped to the if statement. reusing the name of the outer
  // error is safe as setBodyExpr can't reference the outer error.
  content += `${indent.get()}if ${err} := ${setBodyExpr}; ${err} != nil {\n`;
  content += `${indent.push().get()}return nil, ${err}\n`;
  content += `${indent.pop().get()}}\n`;
  return content;
}

/**
 * returns the source value for the Content-Type header
 *
 * @param method the method for which to find the value depending on src
 * @param src the source containing the value
 * @param scope the scope currently in effect
 * @returns the code containing the Content-Type value
 */
function getContentTypeValue(
  method: go.MethodType | go.NextPageMethod,
  src: go.BodyParameterContentTypeKind,
  scope: Scope,
): string {
  switch (src.kind) {
    case "literal":
      return helpers.formatLiteralValue(src, false);
    case "parameterRef": {
      // find the param
      for (const param of method.parameters) {
        if (param.kind === "headerScalarParam" && param.name === src.name) {
          if (go.isClientSideDefault(param.style)) {
            const defaultVar = scope.lookup(param);
            if (!defaultVar) {
              throw new CodegenError(
                "InternalError",
                `missing client-side default for parameter ${param.name}`,
              );
            }
            return defaultVar;
          }
          let paramName = helpers.getParamName(param);
          if (param.type.kind === "constant") {
            paramName = `string(${paramName})`;
          }
          return paramName;
        }
      }
      throw new CodegenError("InternalError", `didn't find parameter reference ${src.name}`);
    }
  }
}

/**
 * returns true if the given slice of time.Time requires custom marshalling.
 *
 * the caller narrows to go.Slice<go.Time> (via go.isSlice) before calling this; this only
 * decides marshalling based on the element's TimeFormat/utc. keep it a plain boolean rather
 * than widening the param back to go.WireType and returning a `type is go.Slice<go.Time>`
 * predicate: a false result (e.g. RFC3339 non-utc, which uses the default marshaller) does
 * not mean the value isn't a slice of time.Time, so a predicate would unsoundly narrow those
 * out of any later slice-of-time checks.
 *
 * @param type the slice of time.Time to inspect
 * @returns true if the slice needs custom marshalling
 */
function isSliceOfTimeForMarshalling(type: go.Slice<go.Ptr<go.Time> | go.Time>): boolean {
  const elementType = go.unwrapPtr(type.itemType);
  switch (elementType.format) {
    case "PlainDate":
    case "RFC1123":
    case "RFC7231":
    case "PlainTime":
    case "Unix":
      return true;
    case "RFC3339":
      // RFC3339 normally uses the default time.Time marshaller, but utc slices
      // must be normalized to UTC, which requires building the wrapper slice.
      return elementType.utc;
    default:
      return false;
  }
  return false;
}

/** Compares query parameters by wire name, using the outer name for non-exploded bundles. */
function sortQueryParams(a: go.QueryParameter, b: go.QueryParameter): number {
  return helpers.sortAscending(
    a.queryExpansion?.explode === false ? a.queryExpansion.queryParameter : a.queryParameter,
    b.queryExpansion?.explode === false ? b.queryExpansion.queryParameter : b.queryParameter,
  );
}

/**
 * Selects one representative per non-exploded query bundle so each bundle is serialized once.
 * Retains individual parameters and exploded bundle members.
 */
function uniqueQueryExpansions(params: Array<go.QueryParameter>): Array<go.QueryParameter> {
  const seen = new Set<go.QueryExpansion>();
  return params.filter((param) => {
    if (!param.queryExpansion || param.queryExpansion.explode) {
      return true;
    }
    if (seen.has(param.queryExpansion)) {
      return false;
    }
    seen.add(param.queryExpansion);
    return true;
  });
}

/** Returns all members of a parameter's non-exploded query bundle, or just the parameter itself. */
function queryExpansionMembers(
  param: go.QueryParameter,
  params: Array<go.QueryParameter>,
): Array<go.QueryParameter> {
  return param.queryExpansion && !param.queryExpansion.explode
    ? params.filter((member) => member.queryExpansion === param.queryExpansion)
    : [param];
}

/**
 * Emits Go code that serializes a non-exploded query bundle as alternating field names and values.
 * Respects member presence and client-side defaults, leaving existing values unchanged when no members are included.
 */
function emitQueryExpansion(
  expansion: go.QueryExpansion,
  params: Array<go.QueryParameter>,
  imports: ImportManager,
  indent: helpers.Indentation,
  vars: HandlerVars,
  unencoded: boolean,
): string {
  const { rawQueryValues, unencodedParams } = vars;
  if (
    !unencoded &&
    params.every(
      (param) => go.isRequiredParameter(param.style) || go.isLiteralParameter(param.style),
    )
  ) {
    const args = params.flatMap((param) => [
      JSON.stringify(param.queryParameter),
      helpers.formatParamValue(param, imports, indent, vars.scope),
    ]);
    return `${indent.get()}setQueryExpansion(${rawQueryValues}, ${JSON.stringify(expansion.queryParameter)}${args.length > 0 ? `, ${args.join(", ")}` : ""})\n`;
  }
  if (unencoded) {
    imports.add("strings");
  }
  const block = nested(vars);
  const parts = block.scope.declare("parts", "queryParts");
  let text = `${indent.get()}{\n`;
  text += `${indent.push().get()}${parts} := []string{}\n`;
  for (const param of params) {
    const append = (value: string): string =>
      `${parts} = append(${parts}, ${JSON.stringify(param.queryParameter)}, ${value})`;
    if (go.isClientSideDefault(param.style)) {
      text += emitClientSideDefault(
        param,
        param.style,
        imports,
        indent,
        block,
        (_, value) => `${indent.get()}${append(value)}\n`,
      );
    } else {
      text += emitQueryParam(
        param,
        imports,
        indent,
        block,
        append(helpers.formatParamValue(param, imports, indent, block.scope)),
      );
    }
  }
  if (unencoded) {
    text += `${indent.get()}if len(${parts}) > 0 {\n`;
    text += `${indent.push().get()}${unencodedParams} = append(${unencodedParams}, ${JSON.stringify(expansion.queryParameter)}+"="+strings.Join(${parts}, ","))\n`;
    text += `${indent.pop().get()}}\n`;
  } else {
    text += `${indent.get()}setQueryExpansion(${rawQueryValues}, ${JSON.stringify(expansion.queryParameter)}, ${parts}...)\n`;
  }
  text += `${indent.pop().get()}}\n`;
  return text;
}
