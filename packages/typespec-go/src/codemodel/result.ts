/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/* eslint-disable @typescript-eslint/no-unsafe-declaration-merging -- codemodel intentionally merges interface and class declarations of the same name to define its public API shape. */

import * as client from "./client.js";
import * as param from "./param.js";
import * as type from "./type.js";

/** defines the possible method result types within a response envelope */
export type Result =
  | AnyResult
  | BinaryResult
  | HeadAsBooleanResult
  | ModelResult
  | MonomorphicResult
  | PolymorphicResult
  | SseResult;

/** for endpoints that return a different schema based on the HTTP status code */
export interface AnyResult {
  kind: "anyResult";

  /** the name of the field within the response envelope */
  fieldName: string;

  /** the result field type */
  type: type.Any;

  /** any docs for the result */
  docs: type.Docs;

  /**
   * maps an HTTP status code to a result type.
   * status codes that don't return a schema will be absent.
   */
  httpStatusCodeType: Record<number, type.WireType>;

  /** the format in which the result is returned */
  format: ResultFormat;
}

/** for endpoints that return a streaming response (i.e. the http.Response.Body) */
export interface BinaryResult {
  kind: "binaryResult";

  /** the name of the field within the response envelope */
  fieldName: string;

  /** the result field type */
  type: type.ReadCloser;

  /** any docs for the result */
  docs: type.Docs;
}

/** used for responses to HTTP HEAD requests that treat the HTTP status code as success/failure */
export interface HeadAsBooleanResult {
  kind: "headAsBooleanResult";

  /** the name of the field within the response envelope */
  fieldName: string;

  /** the result field type */
  type: type.Scalar<"bool">;

  /** any docs for the result */
  docs: type.Docs;
}

/**
 * a collection of header responses.
 * NOTE: this is a specialized type to support storage
 * x-ms-meta and x-ms-or headers and should _not_ be used
 * for any other cases.
 */
export interface HeaderMapResponse {
  kind: "headerMapResponse";

  /** the name of the field within the response envelope */
  fieldName: string;

  /** any docs for the header */
  docs: type.Docs;

  /** the type of the response header */
  type: type.Map;

  /** the header prefix for each header name in type */
  headerName: string;
}

/** a typed header returned in a HTTP response */
export interface HeaderScalarResponse {
  kind: "headerScalarResponse";

  /** the name of the field within the response envelope */
  fieldName: string;

  /** any docs for the header */
  docs: type.Docs;

  /** the type of the response header */
  type: HeaderScalarResponseType;

  /** the name of the header sent over the wire */
  headerName: string;
}

/** defines the possible types for a scalar response header */
export type HeaderScalarResponseType = type.EncodedBytes | type.Ptr<param.HeaderScalarPtrType>;

/**
 * used for methods that return a typed payload.
 * the type is anonymously embedded in the response envelope.
 */
export interface ModelResult {
  kind: "modelResult";

  /** any docs for the result type */
  docs: type.Docs;

  /**
   * the type returned in the response envelope.
   * will be a PolymorphicModel when the response envelope
   * is a concrete type from a polymorphic hierarchy
   */
  type: type.Model | type.PolymorphicModel;

  /** the format in which the result is returned */
  format: ModelResultFormat;
}

/** the wire format for model response bodies */
export type ModelResultFormat = "JSON" | "XML";

/**
 * includes scalar results (ints, bools) or maps/slices of scalars/InterfaceTypes/ModelTypes.
 * maps/slices can be recursive and/or combinatorial (e.g. map[string][]*sometype)
 */
export interface MonomorphicResult {
  kind: "monomorphicResult";

  /** the name of the field within the response envelope */
  fieldName: string;

  /** any docs for the result type */
  docs: type.Docs;

  /** the type returned in the response envelope */
  type: MonomorphicResultType;

  /** the format in which the result is returned */
  format: ResultFormat;

  /** optional XML schema metadata */
  xmlWrapper?: string;
}

/** the possible monomorphic result types */
export type MonomorphicResultType =
  | Exclude<MonomorphicResultWireType, MonomorphicResultPtrType>
  | type.Ptr<MonomorphicResultPtrType>;

/**
 * the set of monomorphic result types wrapped in a Ptr.
 * models are only monomorphic results when the response body is optional (e.g. a 200 with a model or a 204).
 * external types are always monomorphic results
 */
export type MonomorphicResultPtrType =
  | type.Constant
  | type.ExternalType
  | type.Model
  | type.PolymorphicModel
  | type.Scalar
  | type.String
  | type.Time;

/** the set of monomorphic result wire types */
export type MonomorphicResultWireType =
  | type.Any
  | type.EncodedBytes
  | type.Map
  | type.RawJSON
  | type.Slice
  | MonomorphicResultPtrType;

/**
 * used for methods that return a discriminated type.
 * the type is anonymously embedded in the response envelope.
 */
export interface PolymorphicResult {
  kind: "polymorphicResult";

  /** any docs for the result type */
  docs: type.Docs;

  /** the interface type used for the discriminated union of possible types */
  type: type.Interface;

  /**
   * the format in which the result is returned.
   * only JSON is supported for polymorphic types.
   */
  format: "JSON";
}

/**
 * the type returned from a client method.
 * this combines response headers with any response body.
 */
export interface ResponseEnvelope {
  kind: "responseEnvelope";

  /** the name of the type */
  name: string;

  /** any docs for the type */
  docs: type.Docs;

  /**
   * contains the body result type.
   * for operations that return no body (e.g. a 204) this will be undefined.
   */
  result?: Result;

  /** any modeled response headers. can be empty */
  headers: Array<HeaderScalarResponse | HeaderMapResponse>;

  /** the method that returns this type */
  method: client.MethodType;
}

/** used for methods that return server-side events */
export interface SseResult {
  kind: "sseResult";

  /** the name of the field within the response envelope */
  fieldName: string;

  /** the result field type */
  type: type.SSEReader;

  /** any docs for the result */
  docs: type.Docs;
}

/** indicates the wire format for response bodies */
export type ResultFormat = "JSON" | "XML" | "Text";

/** narrows type to a MonomorphicResultType within the conditional block */
export function isMonomorphicResultType(
  type: Exclude<type.WireType, type.Ptr>,
): type is MonomorphicResultWireType {
  switch (type.kind) {
    case "any":
    case "constant":
    case "encodedBytes":
    case "externalType":
    case "map":
    case "rawJSON":
    case "scalar":
    case "slice":
    case "string":
    case "time":
      return true;
    default:
      return false;
  }
}

///////////////////////////////////////////////////////////////////////////////////////////////////
///////////////////////////////////////////////////////////////////////////////////////////////////

export class AnyResult implements AnyResult {
  constructor(fieldName: string, format: ResultFormat, resultTypes: Record<number, type.WireType>) {
    this.kind = "anyResult";
    this.fieldName = fieldName;
    this.type = new type.Any();
    this.format = format;
    this.httpStatusCodeType = resultTypes;
    this.docs = {};
  }
}

export class BinaryResult implements BinaryResult {
  constructor(fieldName: string) {
    this.kind = "binaryResult";
    this.fieldName = fieldName;
    this.type = new type.ReadCloser();
    this.docs = {};
  }
}

export class HeadAsBooleanResult implements HeadAsBooleanResult {
  constructor(fieldName: string) {
    this.kind = "headAsBooleanResult";
    this.fieldName = fieldName;
    this.type = new type.Scalar("bool", false);
    this.docs = {};
  }
}

export class HeaderMapResponse implements HeaderMapResponse {
  constructor(fieldName: string, type: type.Map, headerName: string) {
    this.kind = "headerMapResponse";
    this.fieldName = fieldName;
    this.type = type;
    this.headerName = headerName;
    this.docs = {};
  }
}

export class HeaderScalarResponse implements HeaderScalarResponse {
  constructor(fieldName: string, type: HeaderScalarResponseType, headerName: string) {
    this.kind = "headerScalarResponse";
    this.fieldName = fieldName;
    this.type = type;
    this.headerName = headerName;
    this.docs = {};
  }
}

export class ModelResult implements ModelResult {
  constructor(type: type.Model | type.PolymorphicModel, format: ModelResultFormat) {
    this.kind = "modelResult";
    this.type = type;
    this.format = format;
    this.docs = {};
  }
}

export class MonomorphicResult implements MonomorphicResult {
  constructor(fieldName: string, format: ResultFormat, type: MonomorphicResultType) {
    this.kind = "monomorphicResult";
    this.fieldName = fieldName;
    this.format = format;
    this.type = type;
    this.docs = {};
  }
}

export class PolymorphicResult implements PolymorphicResult {
  constructor(type: type.Interface) {
    this.kind = "polymorphicResult";
    this.type = type;
    this.format = "JSON";
    this.docs = {};
  }
}

export class ResponseEnvelope implements ResponseEnvelope {
  constructor(name: string, docs: type.Docs, forMethod: client.MethodType) {
    this.kind = "responseEnvelope";
    this.docs = docs;
    this.headers = new Array<HeaderScalarResponse | HeaderMapResponse>();
    this.method = forMethod;
    this.name = name;
  }
}

export class SseResult implements SseResult {
  constructor(fieldName: string, type: type.SSEReader) {
    this.kind = "sseResult";
    this.fieldName = fieldName;
    this.type = type;
    this.docs = {};
  }
}
