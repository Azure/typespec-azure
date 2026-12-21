// Copyright (c) Microsoft Corporation.
// Licensed under the MIT License.

import {
  getHttpOperationWithCache,
  type SdkClient,
} from "@azure-tools/typespec-client-generator-core";
import { getDoc, isVoidType } from "@typespec/compiler";
import type { HttpOperation, HttpOperationResponse } from "@typespec/http";

import {
  type Imports,
  type OperationResponse,
  type ResponseHeaderSchema,
  type ResponseMetadata,
  type Schema,
  SchemaContext,
} from "../interfaces.js";
import { listOperationsUnderClient } from "../utils/client-utils.js";
import type { SdkContext } from "../utils/interfaces.js";
import {
  getBinaryType,
  getImportedModelName,
  getSchemaForType,
  getTypeName,
} from "../utils/model-utils.js";
import { getLroLogicalResponseName } from "../utils/name-constructors.js";
import {
  getOperationGroupName,
  getOperationLroOverload,
  getOperationName,
  getOperationStatuscode,
  isBinaryPayload,
  sortedOperationResponses,
} from "../utils/operation-util.js";

export function transformToResponseTypes(
  client: SdkClient,
  dpgContext: SdkContext,
  importDetails: Imports,
): OperationResponse[] {
  const clientResponses: OperationResponse[] = [];
  const inputImportedSet = new Set<string>();
  for (const op of listOperationsUnderClient(client)) {
    const route = getHttpOperationWithCache(dpgContext, op);
    // ignore overload base operation
    if (route.overloads && route.overloads?.length > 0) {
      continue;
    }
    transformToResponseTypesForRoute(route);
  }
  if (inputImportedSet.size > 0) {
    importDetails.response.importsSet = inputImportedSet;
  }
  function transformToResponseTypesForRoute(route: HttpOperation) {
    const operationUnit: OperationResponse = {
      operationGroup: getOperationGroupName(dpgContext, route),
      operationName: getOperationName(dpgContext, route.operation),
      path: route.path,
      responses: [],
    };
    const defaultSchemas: Schema[] = [],
      nonDefaultSchemas: Schema[] = [];
    for (const resp of sortedOperationResponses(route.responses)) {
      const statusCode = getOperationStatuscode(resp);
      const responseUnit: ResponseMetadata = {
        statusCode,
        description: resp.description,
      };
      // transform header
      const headers = transformHeaders(dpgContext, resp, inputImportedSet);
      // transform body
      const [body, schemas] = transformBody(dpgContext, resp, inputImportedSet) ?? [undefined, []];
      operationUnit.responses.push({
        ...responseUnit,
        headers,
        body,
      });
      if (statusCode === "default") {
        defaultSchemas.push(...schemas);
      } else {
        nonDefaultSchemas.push(...schemas);
      }
    }
    const lroLogicalResponse = transformLroLogicalResponse(
      dpgContext,
      route,
      getOperationGroupName(dpgContext, route),
      operationUnit.responses,
    );
    if (lroLogicalResponse) {
      operationUnit.responses.push(lroLogicalResponse);
    }
    clientResponses.push(operationUnit);
  }
  return clientResponses;
}

/**
 * Return undefined if no valid header param
 * @param response response detail
 * @returns the response header schema
 */
function transformHeaders(
  dpgContext: SdkContext,
  response: HttpOperationResponse,
  importedModels: Set<string>,
): ResponseHeaderSchema[] | undefined {
  if (!response.responses.length) {
    return;
  }

  const responseHeaders: Map<string, ResponseHeaderSchema> = new Map();
  // The client can't represent different headers per content type.
  // So we merge headers here, and report any duplicates.
  // It may be possible in principle to not error for identically declared
  // headers.
  for (const data of response.responses) {
    const headers = data?.headers ?? {};
    if (data.body?.contentTypeProperty) {
      headers["content-type"] = data.body?.contentTypeProperty;
    }
    if (!headers || !Object.keys(headers).length) {
      continue;
    }

    for (const [key, value] of Object.entries(headers)) {
      if (!value) {
        continue;
      }
      const typeSchema = getSchemaForType(dpgContext, value!.type, {
        usage: [SchemaContext.Output],
        relevantProperty: value,
      }) as Schema;
      const type = getTypeName(typeSchema, [SchemaContext.Output]);
      getImportedModelName(typeSchema, [SchemaContext.Output])?.forEach(
        importedModels.add,
        importedModels,
      );
      const header: ResponseHeaderSchema = {
        name: `"${key.toLowerCase()}"`,
        type,
        required: !value?.optional,
        description: getDoc(dpgContext.program, value!),
      };
      responseHeaders.set(header.name, header);
    }
  }

  return responseHeaders.size ? Array.from(responseHeaders.values()) : undefined;
}

function transformBody(
  dpgContext: SdkContext,
  response: HttpOperationResponse,
  importedModels: Set<string>,
): [Schema, Schema[]] | undefined {
  if (!response.responses.length) {
    return;
  }
  // Currently a response only has one header and body defined
  // So we'll union all body shapes together with "|"
  const typeSet = new Set<string>();
  const descriptions = new Set<string>();
  let fromCore = false;
  const schemas = [];
  for (const data of response.responses) {
    const body = data?.body;
    if (!body || isVoidType(body.type)) {
      continue;
    }
    const hasBinaryContent = body.contentTypes.some((contentType) =>
      isBinaryPayload(dpgContext, body.type, contentType),
    );
    if (hasBinaryContent) {
      typeSet.add(getBinaryType([SchemaContext.Output]));
      descriptions.add("Value may contain any sequence of octets");
      continue;
    }
    const bodySchema = getSchemaForType(dpgContext, body!.type, {
      usage: [SchemaContext.Output],
    }) as Schema;
    fromCore = bodySchema.fromCore ?? false;
    const bodyType = getTypeName(bodySchema);
    const importedNames = getImportedModelName(bodySchema);
    if (importedNames && !fromCore) {
      importedNames
        .filter((name) => {
          return name !== "any";
        })
        .forEach(importedModels.add, importedModels);
    }
    typeSet.add(bodyType);
    schemas.push(bodySchema);
  }

  if (!typeSet.size) {
    return;
  }

  return [
    {
      name: "body",
      type: [...typeSet].join("|"),
      description: [...descriptions].join("\n\n"),
      fromCore,
    },
    schemas,
  ];
}

function transformLroLogicalResponse(
  dpgContext: SdkContext,
  route: HttpOperation,
  operationGroupName: string,
  existingResponses: ResponseMetadata[],
): ResponseMetadata | undefined {
  const operationLroOverload = getOperationLroOverload(
    dpgContext.program,
    route,
    undefined,
    existingResponses,
  );
  if (!operationLroOverload) {
    return;
  }
  const sortedResponses = existingResponses
    .filter((r) => r.statusCode.startsWith("20"))
    .sort((r1, r2) => (r1.statusCode > r2.statusCode ? 1 : -1));
  const successResp = sortedResponses[0];
  const logicalLROResponse: ResponseMetadata = {
    statusCode: "200",
    description: `The final response for long-running ${route.operation.name} operation`,
    predefinedName: getLroLogicalResponseName(
      operationGroupName,
      getOperationName(dpgContext, route.operation),
    ),
    body: successResp?.body,
  };
  return logicalLROResponse;
}
