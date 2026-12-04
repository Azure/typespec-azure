/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as go from "../../codemodel/index.js";
import { CodegenError } from "./errors.js";
import * as helpers from "./helpers.js";
import { ImportManager } from "./imports.js";
import { generateLROPollerTypes } from "./operations.js";

export interface ResponsesSerDe {
  responses: string;
  serDe: string;
}

/**
 * Creates the content for the responses.go file.
 *
 * @param pkg contains the package content
 * @param options the emitter options
 * @returns the text for the file or the empty string
 */
export function generateResponses(pkg: go.PackageContent, options: go.Options): ResponsesSerDe {
  if (pkg.responseEnvelopes.length === 0) {
    return {
      responses: "",
      serDe: "",
    };
  }

  const indent = new helpers.Indentation();
  const imports = new ImportManager(pkg);
  const serdeImports = new ImportManager(pkg);
  let responses = helpers.contentPreamble(pkg);
  let serDe = "";
  let respContent = "";
  let serdeContent = "";

  for (const respEnv of pkg.responseEnvelopes) {
    respContent += emit(respEnv, imports, indent);
    if (options["generate-fakes"]) {
      serdeContent += generateMarshaller(respEnv, serdeImports, indent);
    }
    serdeContent += generateUnmarshaller(respEnv, serdeImports, indent);
  }
  for (const client of pkg.clients) {
    for (const method of client.methods) {
      if (go.isLROMethod(method) && method.poller) {
        const typeParam = method.kind === "lroPageableMethod"
          ? `[*runtime.Pager[${method.returns.name}]]`
          : `[${method.returns.name}]`;
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime");
        respContent += generateLROPollerTypes(method, method.poller, typeParam, imports);
      }
    }
  }

  responses += imports.text();
  responses += respContent;

  if (serdeContent.length > 0) {
    serDe = helpers.contentPreamble(pkg);
    serDe += serdeImports.text();
    serDe += serdeContent;
  }

  return {
    responses: responses,
    serDe: serDe,
  };
}

/**
 * generates a marshaler for the provided response envelope.
 * note that this is only required for fakes.
 *
 * @param respEnv the response envelope for which to create a marshaler
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the text for the response envelope's marshaler
 */
function generateMarshaller(
  respEnv: go.ResponseEnvelope,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  const finalResponseResultPath =
    go.isLROMethod(respEnv.method) && respEnv.method.finalResponseResultPath.length > 0
      ? respEnv.method.finalResponseResultPath
      : undefined;
  let targetField: string | undefined;
  if (go.isLROMethod(respEnv.method) && respEnv.result?.kind === "polymorphicResult") {
    // fakes require a custom marshaller for polymorphics results so that the data is in the correct shape.
    // without it, the response envelope type name is the outer type which is incorrect.
    targetField = go.getTypeDeclaration(respEnv.result.type, respEnv.method.receiver.type.pkg);
  } else if (finalResponseResultPath && respEnv.result?.kind === "monomorphicResult") {
    targetField = respEnv.result.fieldName;
  } else if (finalResponseResultPath && respEnv.result?.kind === "modelResult") {
    targetField = respEnv.result.type.name;
  }

  if (!targetField) {
    return "";
  }

  imports.add("encoding/json");
  const receiver = respEnv.name[0].toLowerCase();
  let text = `${helpers.comment(`MarshalJSON implements the json.Marshaller interface for type ${respEnv.name}.`, "// ", undefined, helpers.commentLength)}\n`;
  text += `func (${receiver} ${respEnv.name}) MarshalJSON() ([]byte, error) {\n`;
  // TODO: this doesn't include any headers. however, LROs with header responses are currently broken :(
  if (finalResponseResultPath) {
    // fakes marshal the response envelope directly, so wrap the payload to match UnmarshalJSON
    text += `${indent.get()}var body any = ${receiver}.${targetField}\n`;
    for (const segment of [...finalResponseResultPath].reverse()) {
      text += `${indent.get()}body = map[string]any{${JSON.stringify(segment)}: body}\n`;
    }
    text += `${indent.get()}return json.Marshal(body)\n`;
  } else {
    text += `${indent.get()}return json.Marshal(${receiver}.${targetField})\n`;
  }
  text += "}\n\n";
  return text;
}

/**
 * generates an unmarshaler for the provided response envelope.
 * note that not all response envelopes require one.
 *
 * @param respEnv the response envelope for which to create an unmarshaler
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the text for the response envelope's unmarshaler or the empty string
 */
function generateUnmarshaller(
  respEnv: go.ResponseEnvelope,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  const finalResponseResultPath =
    go.isLROMethod(respEnv.method) && respEnv.method.finalResponseResultPath.length > 0
      ? respEnv.method.finalResponseResultPath
      : undefined;
  // if the response envelope contains a discriminated type we need an unmarshaller
  let polymorphicRes: go.PolymorphicResult | undefined;
  // in addition, if it's an LRO operation that returns a scalar, we will also need one
  let monomorphicRes: go.MonomorphicResult | undefined;
  // model results need a custom unmarshaller when extracted from a final response
  let finalResponseModelRes: go.ModelResult | undefined;
  if (respEnv.result?.kind === "polymorphicResult") {
    polymorphicRes = respEnv.result;
  } else if (go.isLROMethod(respEnv.method) && respEnv.result?.kind === "monomorphicResult") {
    monomorphicRes = respEnv.result;
  } else if (finalResponseResultPath && respEnv.result?.kind === "modelResult") {
    finalResponseModelRes = respEnv.result;
  }

  if (!polymorphicRes && !monomorphicRes && !finalResponseModelRes) {
    // no unmarshaller required
    return "";
  }

  const receiver = respEnv.name[0].toLowerCase();
  let unmarshaller = `${helpers.comment(`UnmarshalJSON implements the json.Unmarshaller interface for type ${respEnv.name}.`, "// ", undefined, helpers.commentLength)}\n`;
  unmarshaller += `func (${receiver} *${respEnv.name}) UnmarshalJSON(data []byte) error {\n`;

  if (finalResponseResultPath) {
    imports.add("encoding/json");
    imports.add("fmt");
    for (const [index, segment] of finalResponseResultPath.entries()) {
      const envelope = `envelope${index}`;
      const value = `value${index}`;
      unmarshaller += `${indent.get()}var ${envelope} map[string]json.RawMessage\n`;
      unmarshaller += `${indent.get()}if err := json.Unmarshal(data, &${envelope}); err != nil {\n`;
      unmarshaller += `${indent.push().get()}return err\n`;
      unmarshaller += `${indent.pop().get()}}\n`;
      unmarshaller += `${indent.get()}${value}, ok := ${envelope}[${JSON.stringify(segment)}]\n`;
      unmarshaller += `${indent.get()}if !ok {\n`;
      unmarshaller += `${indent.push().get()}return fmt.Errorf("response is missing result path %q", ${JSON.stringify(finalResponseResultPath.slice(0, index + 1).join("."))})\n`;
      unmarshaller += `${indent.pop().get()}}\n`;
      unmarshaller += `${indent.get()}data = ${value}\n`;
    }
  }

  // add a custom unmarshaller to the response envelope
  if (polymorphicRes) {
    const type = polymorphicRes.type.name;
    unmarshaller += `${indent.get()}res, err := unmarshal${type}(data)\n`;
    unmarshaller += `${indent.get()}if err != nil {\n`;
    indent.push();
    unmarshaller += `${indent.get()}return err\n`;
    indent.pop();
    unmarshaller += `${indent.get()}}\n`;
    unmarshaller += `${indent.get()}${receiver}.${type} = res\n`;
    unmarshaller += `${indent.get()}return nil\n`;
  } else if (monomorphicRes) {
    imports.add("encoding/json");
    unmarshaller += `${indent.get()}return json.Unmarshal(data, &${receiver}.${monomorphicRes.fieldName})\n`;
  } else if (finalResponseModelRes) {
    imports.add("encoding/json");
    unmarshaller += `${indent.get()}return json.Unmarshal(data, &${receiver}.${finalResponseModelRes.type.name})\n`;
  } else {
    throw new CodegenError("InternalError", `unhandled case for response envelope ${respEnv.name}`);
  }
  unmarshaller += "}\n\n";
  return unmarshaller;
}

/**
 * emits the type definition for the provided response envelope.
 *
 * @param pkg the package to contain the response envelope
 * @param respEnv the response envelope for which to emit the definition
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the text for the response envelope type definition
 */
function emit(
  respEnv: go.ResponseEnvelope,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  let text = helpers.formatDocComment(respEnv.docs);

  text += `type ${respEnv.name} struct {\n`;
  if (!respEnv.result && respEnv.headers.length === 0) {
    // this is an empty response envelope
    text += `${indent.get()}// placeholder for future response values\n`;
  } else {
    // fields will contain the merged headers and response field so they can be sorted together
    const fields = new Array<{ docs: go.Docs; field: string }>();

    // used to track when to add an extra \n between fields that have comments
    let first = true;

    if (respEnv.result) {
      imports.addForType(respEnv.result.type);
      if (respEnv.result.kind === "modelResult" || respEnv.result.kind === "polymorphicResult") {
        // anonymously embedded type always goes first
        text += helpers.formatDocComment(respEnv.result.docs);
        text += `${indent.get()}${go.getTypeDeclaration(respEnv.result.type, respEnv.method.receiver.type.pkg)}\n`;
        first = false;
      } else {
        let tag = "";
        if (respEnv.result.kind === "monomorphicResult" && respEnv.result.format === "XML" && respEnv.result.xmlWrapper) {
          // only emit tags for XML; JSON uses custom marshallers/unmarshallers
          tag = ` ${helpers.formatXMLStructTag(respEnv.result.xmlWrapper)}`;
        }

        fields.push({
          docs: respEnv.result.docs,
          field: `${indent.get()}${respEnv.result.fieldName} ${go.getTypeDeclaration(respEnv.result.type, respEnv.method.receiver.type.pkg)}${tag}\n`,
        });
      }
    }

    for (const header of respEnv.headers) {
      imports.addForType(header.type);
      fields.push({
        docs: header.docs,
        field: `${indent.get()}${header.fieldName} ${go.getTypeDeclaration(header.type, respEnv.method.receiver.type.pkg)}\n`,
      });
    }

    fields.sort((a: { desc?: string; field: string }, b: { desc?: string; field: string }) => {
      return helpers.sortAscending(a.field, b.field);
    });

    for (const field of fields) {
      if (field.docs.summary || field.docs.description) {
        if (!first) {
          // add an extra new-line between fields IFF the field
          // has a comment and it's not the very first one.
          text += "\n";
        }
        text += helpers.formatDocComment(field.docs);
      }
      text += field.field;
      first = false;
    }
  }

  text += "}\n\n";
  return text;
}
