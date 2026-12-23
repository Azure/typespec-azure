/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as go from "../../codemodel/index.js";
import * as naming from "../../naming/naming.js";
import { CodegenError } from "./errors.js";
import * as helpers from "./helpers.js";
import { ImportManager } from "./imports.js";
import { Scope } from "./scope.js";

/**
 * emits the response handler for the specified method.
 * @param method the method for which to create the response handler.
 * @param imports the import manager to track required imports.
 * @param indent the indentation helper for formatting the generated code.
 * @returns the generated response handler code as a string.
 */
export function createResponseHandler(
  method: go.SyncMethod | go.LROPageableMethod | go.PageableMethod | go.SseMethod,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  const name = method.naming.responseMethod;
  let text = `${helpers.comment(name, "// ")} handles the ${go.isLROMethod(method) || go.isPageableMethod(method) ? method.naming.operationMethod : method.name} response.\n`;
  text += `func ${helpers.getClientReceiverDefinition(method.receiver)} ${name}(resp *http.Response, successCodes ...int) (${method.returns.name}, error) {\n`;

  const scope = Scope.forFunction(method.receiver.type.pkg, [
    method.receiver.name,
    "resp",
    "successCodes",
  ]);
  const resultVarName = scope.declare("result");
  text += `${indent.get()}${resultVarName} := ${method.returns.name}{}\n`;
  if (method.kind !== "sseMethod") {
    text += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: "!runtime.HasStatusCode(resp, successCodes...)",
      body: (indent) => `${indent.get()}return ${resultVarName}, runtime.NewResponseError(resp)\n`,
    })}\n`;
  }

  for (const header of method.returns.headers) {
    text += formatHeaderResponseValue(
      method,
      header,
      resultVarName,
      `${method.returns.name}{}`,
      imports,
      indent,
      scope,
    );
  }

  const result = method.returns.result;
  if (result) {
    switch (result.kind) {
      case "anyResult":
        imports.add("fmt");
        text += `${indent.get()}switch resp.StatusCode {\n`;
        for (const statusCode of method.httpStatusCodes) {
          text += `${indent.get()}case ${helpers.formatStatusCodes([statusCode])}:\n`;
          const resultType = result.httpStatusCodeType[statusCode];
          if (!resultType) {
            // the operation contains a mix of schemas and non-schema responses
            continue;
          }
          imports.addForType(resultType);
          // each case clause is its own block
          const caseScope = scope.child();
          const val = caseScope.declare("val");
          text += `${indent.get()}var ${val} ${go.getTypeDeclaration(resultType, method.receiver.type.pkg)}\n`;
          text += generateResponseUnmarshaller(
            method,
            resultType,
            result.format,
            val,
            imports,
            indent,
            caseScope,
          );
          text += `${indent.get()}${resultVarName}.${result.fieldName} = ${val}\n`;
        }
        text += `${indent.get()}default:\n`;
        text += `${indent.push().get()}return ${resultVarName}, fmt.Errorf("unhandled HTTP status code %d", resp.StatusCode)\n`;
        text += `${indent.pop().get()}}\n`;
        break;
      case "binaryResult":
        text += `${indent.get()}${resultVarName}.${result.fieldName} = resp.Body\n`;
        break;
      case "headAsBooleanResult":
        text += `${indent.get()}${resultVarName}.${result.fieldName} = resp.StatusCode >= 200 && resp.StatusCode < 300\n`;
        break;
      case "modelResult":
        text += generateResponseUnmarshaller(
          method,
          result.type,
          result.format,
          `${resultVarName}.${helpers.getResultFieldName(method)}`,
          imports,
          indent,
          scope,
        );
        break;
      case "monomorphicResult":
        let target = `${resultVarName}.${helpers.getResultFieldName(method)}`;
        // when unmarshalling a wrapped XML array, unmarshal into the response envelope
        if (result.format === "XML" && result.type.kind === "slice") {
          target = resultVarName;
        }
        text += generateResponseUnmarshaller(
          method,
          result.type,
          result.format,
          target,
          imports,
          indent,
          scope,
        );
        break;
      case "polymorphicResult":
        text += generateResponseUnmarshaller(
          method,
          result.type,
          result.format,
          resultVarName,
          imports,
          indent,
          scope,
        );
        break;
      case "sseResult":
        // The connector validates the response and transfers the body to the event reader.
        break;
      default:
        result satisfies never;
    }
  }

  text += `${indent.get()}return ${resultVarName}, nil\n`;
  text += "}\n\n";
  return text;
}

function generateResponseUnmarshaller(
  method: go.MethodType,
  type: go.WireType,
  format: go.ResultFormat,
  unmarshalTarget: string,
  imports: ImportManager,
  indent: helpers.Indentation,
  scope: Scope,
): string {
  let unmarshallerText = "";
  const zeroValue = `${method.returns.name}{}`;

  // emits the unmarshal call with its error scoped to the if statement
  const emitUnmarshalAs = function (unmarshalCall: string): string {
    const err = scope.child().declare("err");
    let text = `${indent.get()}if ${err} := ${unmarshalCall}; ${err} != nil {\n`;
    text += `${indent.push().get()}return ${zeroValue}, ${err}\n`;
    text += `${indent.pop().get()}}\n`;
    return text;
  };

  // emits a read of the response body into the returned local
  const emitPayload = function (): { text: string; body: string; err: string } {
    const body = scope.declare("body");
    const err = scope.declare("err");
    let text = `${indent.get()}${body}, ${err} := runtime.Payload(resp)\n`;
    text += `${indent.get()}if ${err} != nil {\n`;
    text += `${indent.push().get()}return ${zeroValue}, ${err}\n`;
    text += `${indent.pop().get()}}\n`;
    return { text, body, err };
  };

  if (type.kind === "time") {
    // use the designated time type for unmarshalling
    imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
    const aux = scope.declare("aux");
    unmarshallerText += `${indent.get()}var ${aux} *datetime.${type.format}\n`;
    unmarshallerText += emitUnmarshalAs(`runtime.UnmarshalAs${format}(resp, &${aux})`);
    unmarshallerText += `${indent.get()}${unmarshalTarget} = (*time.Time)(${aux})\n`;
    return unmarshallerText;
  } else if (go.isSlice(type, "time")) {
    // unmarshalling arrays of date/time is a little more involved
    const timeType = go.unwrapPtr(type.itemType);
    const elementPtr = type.itemType.kind === "ptr" ? "*" : "";
    imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
    const aux = scope.declare("aux");
    const cp = scope.declare("cp");
    const i = scope.child().declare("i");
    unmarshallerText += `${indent.get()}var ${aux} []${elementPtr}datetime.${timeType.format}\n`;
    unmarshallerText += emitUnmarshalAs(`runtime.UnmarshalAs${format}(resp, &${aux})`);
    unmarshallerText += `${indent.get()}${cp} := make([]${elementPtr}time.Time, len(${aux}))\n`;
    unmarshallerText += `${indent.get()}for ${i} := 0; ${i} < len(${aux}); ${i}++ {\n`;
    unmarshallerText += `${indent.push().get()}${cp}[${i}] = (${elementPtr}time.Time)(${aux}[${i}])\n`;
    unmarshallerText += `${indent.pop().get()}}\n`;
    unmarshallerText += `${indent.get()}${unmarshalTarget} = ${cp}\n`;
    return unmarshallerText;
  } else if (go.isMap(type, "time")) {
    const timeType = go.unwrapPtr(type.itemType);
    const elementPtr = type.itemType.kind === "ptr" ? "*" : "";
    imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
    const aux = scope.declare("aux");
    const cp = scope.declare("cp");
    const loopScope = scope.child();
    const k = loopScope.declare("k");
    const v = loopScope.declare("v");
    unmarshallerText += `${indent.get()}${aux} := map[string]${elementPtr}datetime.${timeType.format}{}\n`;
    unmarshallerText += emitUnmarshalAs(`runtime.UnmarshalAs${format}(resp, &${aux})`);
    unmarshallerText += `${indent.get()}${cp} := map[string]${elementPtr}time.Time{}\n`;
    unmarshallerText += `${indent.get()}for ${k}, ${v} := range ${aux} {\n`;
    unmarshallerText += `${indent.push().get()}${cp}[${k}] = (${elementPtr}time.Time)(${v})\n`;
    unmarshallerText += `${indent.pop().get()}}\n`;
    unmarshallerText += `${indent.get()}${unmarshalTarget} = ${cp}\n`;
    return unmarshallerText;
  }
  if (
    format === "JSON" &&
    (type.kind === "slice" || type.kind === "map") &&
    helpers.recursiveUnwrapMapSlice(type).kind === "interface"
  ) {
    const payload = emitPayload();
    unmarshallerText += payload.text;
    unmarshallerText += `${indent.get()}${unmarshalTarget}, ${payload.err} = ${helpers.getDiscriminatorUnmarshallerName(type)}(${payload.body})\n`;
    unmarshallerText += `${indent.get()}if ${payload.err} != nil {\n`;
    unmarshallerText += `${indent.push().get()}return ${zeroValue}, ${payload.err}\n`;
    unmarshallerText += `${indent.pop().get()}}\n`;
  } else if (format === "JSON" || format === "XML") {
    if (type.kind === "rawJSON") {
      const payload = emitPayload();
      unmarshallerText += payload.text;
      unmarshallerText += `${indent.get()}${unmarshalTarget} = ${payload.body}\n`;
    } else {
      unmarshallerText += emitUnmarshalAs(
        `runtime.UnmarshalAs${helpers.getMediaFormat(type, format, `resp, &${unmarshalTarget}`)}`,
      );
    }
  } else if (format === "Text") {
    const payload = emitPayload();
    unmarshallerText += payload.text;
    let resultVar: string;
    type = go.unwrapPtr(type);
    switch (type.kind) {
      case "scalar":
        resultVar = scope.declare("parsedBody");
        unmarshallerText += helpers.emitScalarParsing(
          type,
          `string(${payload.body})`,
          resultVar,
          scope.reuse(payload.err),
          imports,
          indent,
          scope,
        );
        unmarshallerText += `${indent.get()}${helpers.buildErrCheck(indent, payload.err, zeroValue)}\n`;
        break;
      case "string":
        resultVar = scope.declare("txt");
        unmarshallerText += `${indent.get()}${resultVar} := string(${payload.body})\n`;
        break;
      default:
        throw new CodegenError(
          "UnsupportedTsp",
          `unsupported text return kind ${type.kind} for method ${method.receiver.type.name}.${method.name}`,
        );
    }
    unmarshallerText += `${indent.get()}${unmarshalTarget} = &${resultVar}\n`;
  } else {
    // the remaining formats should have been handled elsewhere
    throw new CodegenError(
      "InternalError",
      `unhandled format ${format} for operation ${method.receiver.type.name}.${method.name}`,
    );
  }
  return unmarshallerText;
}

// use this to generate the code that will help process values returned in response headers
function formatHeaderResponseValue(
  method: go.SyncMethod | go.LROPageableMethod | go.PageableMethod | go.SseMethod,
  headerResp: go.HeaderScalarResponse | go.HeaderMapResponse,
  respObj: string,
  zeroResp: string,
  imports: ImportManager,
  indent: helpers.Indentation,
  scope: Scope,
): string {
  // dictionaries are handled slightly different so we do that first
  if (headerResp.kind === "headerMapResponse") {
    imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/to");
    imports.add("strings");
    const headerPrefix = headerResp.headerName;
    const hh = scope.child().declare("hh");
    let text = `${indent.get()}for ${hh} := range resp.Header {\n`;
    text += `${indent.push().get()}if len(${hh}) > len("${headerPrefix}") && strings.EqualFold(${hh}[:len("${headerPrefix}")], "${headerPrefix}") {\n`;
    text += `${indent.push().get()}if ${respObj}.${headerResp.fieldName} == nil {\n`;
    text += `${indent.push().get()}${respObj}.${headerResp.fieldName} = map[string]*string{}\n`;
    text += `${indent.pop().get()}}\n`;
    text += `${indent.get()}${respObj}.${headerResp.fieldName}[${hh}[len("${headerPrefix}"):]] = to.Ptr(resp.Header.Get(${hh}))\n`;
    text += `${indent.pop().get()}}\n`;
    text += `${indent.pop().get()}}\n`;
    return text;
  }

  // val is scoped to the if statement and the parsed values to its block
  const ifScope = scope.child();
  const val = ifScope.declare("val");
  const blockScope = ifScope.child();
  let text = `${indent.get()}if ${val} := resp.Header.Get("${helpers.canonicalizeHeaderName(headerResp.headerName)}"); ${val} != "" {\n`;
  indent.push();
  const headerRespType = go.unwrapPtr(headerResp.type);
  switch (headerRespType.kind) {
    case "constant":
    case "etag":
      text += `${indent.get()}${respObj}.${headerResp.fieldName} = (${go.getTypeDeclaration(headerResp.type, method.receiver.type.pkg)})(&${val})\n`;
      indent.pop();
      text += `${indent.get()}}\n`;
      return text;
    case "literal":
    case "string":
      text += `${indent.get()}${respObj}.${headerResp.fieldName} = &${val}\n`;
      indent.pop();
      text += `${indent.get()}}\n`;
      return text;
  }

  // the remaining cases require parsing
  const err = blockScope.declare("err");
  const fieldLocal = (): string => blockScope.declare(naming.uncapitalize(headerResp.fieldName));
  let name: string;
  let byRef = "&";
  switch (headerRespType.kind) {
    case "encodedBytes":
      // a base-64 encoded value in string format
      imports.add("encoding/base64");
      name = fieldLocal();
      text += `${indent.get()}${name}, ${err} := base64.${helpers.formatBytesEncoding(headerRespType.encoding)}Encoding.DecodeString(${val})\n`;
      byRef = "";
      break;
    case "scalar":
      name = fieldLocal();
      text += helpers.emitScalarParsing(
        headerRespType,
        val,
        name,
        err,
        imports,
        indent,
        blockScope,
      );
      break;
    case "time":
      if (headerRespType.format === "Unix") {
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/to");
        const sec = blockScope.declare("sec");
        text += helpers.emitTimeParsing(val, headerRespType, sec, err, imports, indent);
        name = `to.Ptr(time.Unix(${sec}, 0))`;
        byRef = "";
      } else {
        name = fieldLocal();
        text += helpers.emitTimeParsing(val, headerRespType, name, err, imports, indent);
      }
      break;
    default:
      headerRespType satisfies never;
      throw new CodegenError("InternalError", "unhandled header response kind");
  }

  text += `${indent.get()}if ${err} != nil {\n`;
  text += `${indent.push().get()}return ${zeroResp}, ${err}\n`;
  text += `${indent.pop().get()}}\n`;
  text += `${indent.get()}${respObj}.${headerResp.fieldName} = ${byRef}${name}\n`;
  text += `${indent.pop().get()}}\n`;
  return text;
}
