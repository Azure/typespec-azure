/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/* eslint-disable @typescript-eslint/no-deprecated -- uses TCGC APIs marked deprecated (serializedName) as a documented fallback when serializationOptions is empty. */

import * as tcgc from "@azure-tools/typespec-client-generator-core";
import * as tsp from "@typespec/compiler";
import { isEventData } from "@typespec/events";
import * as http from "@typespec/http";

import * as go from "../codemodel/index.js";
import * as naming from "../naming/naming.js";
import { AdapterError } from "../tcgcadapter/errors.js";
import * as helpers from "./helpers.js";

/** used to convert tcgc types to Go code model types */
export class TypeAdapter {
  /** the SdkContext for this adapter */
  readonly ctx: tcgc.SdkContext;

  /** the code model for this adapter */
  readonly codeModel: go.CodeModel;

  // maps a tcgc model field to the adapted struct field
  readonly fieldsMap: Map<tcgc.SdkModelPropertyType, go.ModelField>;

  // cache of previously created types/constant values
  private readonly types: Map<string, go.WireType>;
  private readonly constValues: Map<string, go.ConstantValue>;

  // lazily built index of how each tcgc union type is used across the tcgc code model
  private unionUsage?: Map<tcgc.SdkUnionType | tcgc.SdkEnumType, UnionUsage>;

  private readonly unionInterfaces = new Map<tcgc.SdkUnionType, go.Interface>();
  // ids shared by model fields adapted from the same base-most property
  private readonly propertyIds = new Map<tcgc.SdkModelPropertyType, number>();

  // maps a Go type name to the tcgc type it was created from
  private readonly typeNameSources = new Map<
    string,
    tcgc.SdkModelType | tcgc.SdkEnumType | tcgc.SdkUnionType
  >();

  constructor(ctx: tcgc.SdkContext, codeModel: go.CodeModel) {
    this.ctx = ctx;
    this.codeModel = codeModel;
    this.types = new Map<string, go.WireType>();
    this.constValues = new Map<string, go.ConstantValue>();
    this.fieldsMap = new Map<tcgc.SdkModelPropertyType, go.ModelField>();
  }

  /**
   * returns the stream metadata for the specified union type.
   *
   * tcgc only exposes SdkStreamMetadata on HTTP bodies/responses, so the tcgc code
   * model is indexed once and the metadata looked up by union type.
   * @param sdkUnion the union type to look up
   * @returns the stream metadata, or undefined if the union isn't the payload of a stream
   */
  getStreamMetadata(sdkUnion: tcgc.SdkUnionType): tcgc.SdkStreamMetadata | undefined {
    return this.getUnionUsage().get(sdkUnion)?.streamMetadata;
  }

  /**
   * returns the SSE metadata for the specified union type.
   *
   * tcgc only exposes SdkSseMetadata on HTTP bodies/responses, so the tcgc code
   * model is indexed once and the metadata looked up by union type.
   * @param sdkUnion the union type to look up
   * @returns the SSE metadata, or undefined if the union isn't the event type of an SSE stream
   */
  getSseMetadata(sdkUnion: tcgc.SdkUnionType | tcgc.SdkEnumType): tcgc.SdkSseMetadata | undefined {
    return this.getUnionUsage().get(sdkUnion)?.sseMetadata;
  }

  /** returns the event union, including unions folded into enums by tcgc */
  getSseUnionType(sdkType: tcgc.SdkType): go.UnionStruct {
    if ((sdkType.kind !== "union" && sdkType.kind !== "enum") || !this.getSseMetadata(sdkType)) {
      throw new AdapterError(
        "InternalError",
        `missing SSE union metadata for kind ${sdkType.kind}`,
        sdkType.__raw?.node,
      );
    }
    return this.getUnionStruct(sdkType, this.codeModel.options["slice-elements-byval"] ?? false);
  }

  /**
   * returns the package for the adapted tcgc code model.
   *
   * NOTE: this is temporary and will go away with namespaces.
   * @returns the module or package to contain the adapted tcgc model
   */
  getPkg(): go.PackageContent {
    return this.codeModel.root.kind === "containingModule"
      ? this.codeModel.root.package
      : this.codeModel.root;
  }

  /**
   * converts all tcgc model/enum types to Go code model types
   */
  adaptTypes() {
    const queryOnlyModels = this.getQueryOnlyModels();
    for (const enumType of this.ctx.sdkPackage.enums) {
      if ((enumType.usage & tcgc.UsageFlags.ApiVersionEnum) !== 0) {
        // skip enums that are used for API version
        continue;
      } else if (
        (enumType.usage & tcgc.UsageFlags.Input) === 0 &&
        (enumType.usage & tcgc.UsageFlags.Output) === 0
      ) {
        // skip types without input and output usage
        continue;
      } else if (enumType.external) {
        // external types are defined in other modules
        continue;
      }
      const constType = this.getConstantType(enumType);
      this.getPkg().constants.push(constType);
      if (this.getSseMetadata(enumType)) {
        this.getPkg().unions.push(this.getSseUnionType(enumType));
      }
    }

    // a nullable union (e.g. string | Foo[] | null) is listed as a nullable wrapping the union.
    // a named union can also be listed directly, so each union is only adapted once.
    const sdkUnions = new Set<tcgc.SdkUnionType>();
    for (const sdkType of this.ctx.sdkPackage.unions) {
      const unwrapped = sdkType.kind === "nullable" ? sdkType.type : sdkType;
      if (unwrapped.kind === "union") {
        sdkUnions.add(unwrapped);
      }
    }
    for (const sdkUnion of sdkUnions) {
      if (sdkUnion.discriminatedOptions && !this.getSseMetadata(sdkUnion)) {
        continue;
      } else if (isExternalOnly(sdkUnion)) {
        continue;
      }
      const goUnion = this.getUnionStruct(
        sdkUnion,
        this.codeModel.options["slice-elements-byval"] ?? false,
      );
      this.getPkg().unions.push(goUnion);
    }

    for (const modelType of this.ctx.sdkPackage.models) {
      if (queryOnlyModels.has(modelType)) {
        continue;
      }
      if (modelType.name.length === 0) {
        // tcgc creates some unnamed models for spread params.
        // we don't use these so just skip them.
        continue;
      } else if (
        modelType.access === "internal" &&
        (modelType.usage & tcgc.UsageFlags.Spread) !== 0
      ) {
        // we don't use the internal models for spread params
        continue;
      } else if (
        (modelType.usage & tcgc.UsageFlags.Input) === 0 &&
        (modelType.usage & tcgc.UsageFlags.Output) === 0
      ) {
        // skip types without input and output usage
        continue;
      } else if (modelType.isGeneratedName && modelType.usage & tcgc.UsageFlags.MultipartFormData) {
        // we flatten these params into their underlying type
        continue;
      } else if (
        helpers.isHttpFileType(modelType) ||
        (modelType.baseModel && helpers.isHttpFileType(modelType.baseModel))
      ) {
        // use use streaming.MultipartContent from azcore
        continue;
      } else if (modelType.external) {
        // external types are defined in other modules
        continue;
      }

      const model = this.getModel(modelType);
      if (model.kind === "polymorphicModel" && helpers.isPolymorphicRoot(modelType)) {
        this.getPkg().interfaces.push(model.interface);
      }
      this.getPkg().models.push(model);
    }

    // add the synthesized models from TCGC for paged results
    for (const pagedResponse of this.getPagedResponses()) {
      // tsp allows custom paged responses, so we must check both the synthesized list and the models list
      const model = this.getModel(pagedResponse);
      if (!this.getPkg().models.includes(model)) {
        this.getPkg().models.push(model);
      }
    }

    for (const sdkUnion of sdkUnions) {
      if (
        sdkUnion.discriminatedOptions &&
        !this.getSseMetadata(sdkUnion) &&
        !isExternalOnly(sdkUnion)
      ) {
        this.getDiscriminatedUnion(sdkUnion);
      }
    }
  }

  /**
   * Finds models used only by bundled query parameters so they aren't emitted as payload models.
   * Rejects bundled query models also reachable from request or response bodies.
   */
  private getQueryOnlyModels(): Set<tcgc.SdkModelType> {
    const queryTypes = new Set<tcgc.SdkType>();
    const queryModels = new Set<tcgc.SdkModelType>();
    const payloadTypes = new Set<tcgc.SdkType>();
    const bodyTypes = new Set<tcgc.SdkType>();
    const visitType = (type: tcgc.SdkType, types: Set<tcgc.SdkType>): void => {
      if (types.has(type)) {
        return;
      }
      types.add(type);
      switch (type.kind) {
        case "array":
        case "dict":
          visitType(type.valueType, types);
          break;
        case "nullable":
          visitType(type.type, types);
          break;
        case "union":
          type.variantTypes.forEach((variant) => visitType(variant, types));
          break;
        case "model":
          type.properties.forEach((prop) => visitType(prop.type, types));
          if (type.baseModel) {
            visitType(type.baseModel, types);
          }
          if (type.additionalProperties) {
            visitType(type.additionalProperties, types);
          }
          Object.values(type.discriminatedSubtypes ?? {}).forEach((subtype) =>
            visitType(subtype, types),
          );
          break;
      }
    };
    const visitClient = (client: tcgc.SdkClientType<tcgc.SdkHttpOperation>): void => {
      for (const method of client.methods) {
        for (const param of method.operation.parameters) {
          const type = param.type.kind === "nullable" ? param.type.type : param.type;
          if (param.kind === "query" && type.kind === "model") {
            queryModels.add(type);
          }
          visitType(
            type,
            param.kind === "query" && type.kind === "model" ? queryTypes : payloadTypes,
          );
        }
        if (method.operation.bodyParam) {
          visitType(method.operation.bodyParam.type, bodyTypes);
        }
        for (const response of [
          ...method.operation.responses.values(),
          ...method.operation.exceptions.values(),
        ]) {
          if (response.type) {
            visitType(response.type, bodyTypes);
          }
        }
      }
      client.children?.forEach(visitClient);
    };
    this.ctx.sdkPackage.clients.forEach(visitClient);
    for (const model of queryModels) {
      if (bodyTypes.has(model)) {
        throw new AdapterError(
          "UnsupportedTsp",
          `model ${model.name} cannot be used for both bundled query parameters and request/response bodies`,
          model.__raw?.node,
        );
      }
    }
    return new Set(
      this.ctx.sdkPackage.models.filter(
        (model) => queryTypes.has(model) && !payloadTypes.has(model) && !bodyTypes.has(model),
      ),
    );
  }

  // returns the synthesized paged response types
  private getPagedResponses(): Array<tcgc.SdkModelType> {
    const pagedResponses = new Array<tcgc.SdkModelType>();
    const recursiveWalkClients = function (
      client: tcgc.SdkClientType<tcgc.SdkHttpOperation>,
    ): void {
      if (client.children && client.children.length > 0) {
        for (const child of client.children) {
          recursiveWalkClients(child);
        }
      }
      for (const sdkMethod of client.methods) {
        if (sdkMethod.kind !== "paging") {
          continue;
        }

        for (const httpResp of sdkMethod.operation.responses.values()) {
          if (!httpResp.type || httpResp.type.kind !== "model") {
            continue;
          }

          if (
            !pagedResponses.find((each) => each.name === (<tcgc.SdkModelType>httpResp.type).name)
          ) {
            pagedResponses.push(httpResp.type);
          }
        }
      }
    };

    for (const sdkClient of this.ctx.sdkPackage.clients) {
      recursiveWalkClients(sdkClient);
    }
    return pagedResponses;
  }

  /**
   * converts tcgc external type info (from @alternateType) to a Go external type.
   * minVersion is ignored as go mod tidy adds the latest version of any missing module.
   *
   * @param eti the tcgc external type info to convert
   * @param target the target to use for diagnostics
   * @returns the Go external type
   */
  getExternalType(eti: tcgc.ExternalTypeInfo, target?: tsp.DiagnosticTarget): go.ExternalType {
    const keyName = `external-${eti.identity}`;
    let externalType = this.types.get(keyName);
    if (externalType) {
      return <go.ExternalType>externalType;
    }

    // identity is the import path followed by the type name (e.g. github.com/contoso/module/pkg.Type)
    const splitAt = eti.identity.lastIndexOf(".");
    const importPath = eti.identity.substring(0, splitAt);
    const typeName = eti.identity.substring(splitAt + 1);
    if (splitAt < 1 || importPath.endsWith("/") || !/^[A-Za-z_]\w*$/.test(typeName)) {
      throw new AdapterError(
        "UnsupportedTsp",
        `external type identity ${eti.identity} must be in the format <import path>.<type name>`,
        target,
      );
    } else if (
      eti.package &&
      importPath !== eti.package &&
      !importPath.startsWith(`${eti.package}/`)
    ) {
      // package is the module containing the type, which can be in a subpackage of the module
      throw new AdapterError(
        "UnsupportedTsp",
        `external type identity ${eti.identity} must be in package ${eti.package} or one of its subpackages`,
        target,
      );
    }

    externalType = new go.ExternalType(typeName, importPath);
    this.types.set(keyName, externalType);
    return externalType;
  }

  // returns the Go code model type for the specified SDK type.
  // the operation is idempotent, so getting the same type multiple times
  // returns the same instance of the converted type.
  // mapElementsByValue is reserved for URI parameters, not spread bodies.
  getWireType(
    type: tcgc.SdkType,
    elementTypeByValue: boolean,
    substituteDiscriminator: boolean,
    xmlItemsName?: string,
    mapElementsByValue = false,
  ): Exclude<go.WireType, go.Ptr> {
    if (type.external) {
      return this.getExternalType(type.external, type.__raw?.node);
    }

    switch (type.kind) {
      case "boolean":
      case "bytes":
      case "decimal":
      case "decimal128":
      case "float":
      case "float32":
      case "float64":
      case "int8":
      case "int16":
      case "int32":
      case "int64":
      case "uint8":
      case "uint16":
      case "uint32":
      case "uint64":
      case "unknown":
      case "integer":
      case "safeint":
      case "plainDate":
      case "plainTime":
      case "string":
      case "url":
        return this.getBuiltInType(type);
      case "array": {
        let valueType = type.valueType;
        let nullable = false;
        if (valueType.kind === "nullable") {
          // unwrap the nullable type
          valueType = valueType.type;
          nullable = true;
        }
        // prefer elementTypeByValue. if false, then if the array elements have been explicitly marked as nullable then prefer that, else fall back to our usual algorithm
        const myElementTypeByValue = elementTypeByValue
          ? true
          : nullable
            ? false
            : this.codeModel.options["slice-elements-byval"] === true;

        const keyName = recursiveKeyName(
          `array-${myElementTypeByValue}-${mapElementsByValue}${xmlItemsName ? `-${xmlItemsName}` : ""}`,
          valueType,
          substituteDiscriminator,
        );

        let arrayType = this.types.get(keyName);
        if (arrayType) {
          return <go.Slice>arrayType;
        }

        const elementType = this.getWireType(
          valueType,
          elementTypeByValue,
          substituteDiscriminator,
          undefined,
          mapElementsByValue,
        );
        switch (elementType.kind) {
          case "constantDef":
          case "constantValue":
          case "etag":
          case "sseReader":
            throw new AdapterError(
              "UnsupportedTsp",
              `unsupported kind ${elementType.kind} for slice element type`,
              type.valueType.__raw?.node,
            );
        }

        let sliceElementType: go.SliceElementType;
        if (elementType.kind === "literal") {
          if (!helpers.isSliceElementLiteral(elementType)) {
            throw new AdapterError(
              "UnsupportedTsp",
              `unsupported literal kind ${elementType.type.kind} for slice element type`,
              type.valueType.__raw?.node,
            );
          }
          // literals are always encoded by value
          sliceElementType = elementType;
        } else {
          sliceElementType =
            !myElementTypeByValue && helpers.isPtrType(elementType)
              ? this.getPtrType(elementType)
              : elementType;
        }

        arrayType = new go.Slice(sliceElementType);
        arrayType.xmlName = xmlItemsName;
        this.types.set(keyName, arrayType);
        return arrayType;
      }
      case "endpoint": {
        return this.getStringType();
      }
      case "enum":
        return this.getConstantType(type);
      case "constant":
      case "enumvalue":
        return this.getLiteralValue(type);
      case "offsetDateTime":
        return this.getTimeType(type.encode, false);
      case "utcDateTime":
        // the utc flag drives emission of a .UTC() coercion before marshalling.
        // that only matters for RFC3339, the sole offset-preserving format (RFC7231
        // forces GMT and Unix is absolute), so restrict it to that encoding.
        return this.getTimeType(type.encode, getDateTimeEncoding(type.encode) === "RFC3339");
      case "dict": {
        const valueType = this.getMapValueType(
          type.valueType,
          elementTypeByValue,
          substituteDiscriminator,
          mapElementsByValue,
        );
        const keyName = recursiveKeyName(
          `dict-${elementTypeByValue}-${mapElementsByValue}${valueType.kind === "ptr" ? "-ptr" : ""}`,
          type.valueType,
          substituteDiscriminator,
        );
        let mapType = this.types.get(keyName);
        if (mapType) {
          return <go.Map>mapType;
        }
        mapType = new go.Map(valueType);
        this.types.set(keyName, mapType);
        return mapType;
      }
      case "duration": {
        switch (type.wireType.kind) {
          case "float":
          case "float32":
          case "float64":
          case "int32":
          case "int64":
          case "string":
            return this.getBuiltInType(type.wireType);
          default:
            throw new AdapterError(
              "UnsupportedTsp",
              `unsupported duration wire format kind ${type.wireType.kind}`,
              type.wireType.__raw?.node,
            );
        }
      }
      case "model":
        if (helpers.isPolymorphicRoot(type) && substituteDiscriminator) {
          this.getModel(type);
          return this.getDiscriminatedUnion(type);
        } else if (
          helpers.isHttpFileType(type) ||
          (type.baseModel && helpers.isHttpFileType(type.baseModel))
        ) {
          // Http.File type can only be binary or multipart/form
          // so check which serialization option is set
          if (type.serializationOptions.binary) {
            return this.getReadSeekCloser(false);
          }
          return this.getMultipartContent(false);
        }
        return this.getModel(type);
      case "nullable":
        return this.getWireType(
          type.type,
          elementTypeByValue,
          substituteDiscriminator,
          undefined,
          mapElementsByValue,
        );
      case "union":
        if (type.discriminatedOptions && !this.getSseMetadata(type)) {
          return this.getDiscriminatedUnion(type);
        }
        return this.getUnionStruct(type, elementTypeByValue);
      default:
        throw new AdapterError(
          "UnsupportedTsp",
          `unsupported type kind ${type.kind}`,
          type.__raw?.node,
        );
    }
  }

  private getTimeType(encode: string, utc: boolean): go.Time {
    const encoding = getDateTimeEncoding(encode);
    // the cache key must include utc since RFC3339 is shared by utcDateTime
    // (utc=true, needs a .UTC() coercion) and offsetDateTime (utc=false).
    const keyName = `${encoding}-${utc}`;
    let datetime = this.types.get(keyName);
    if (datetime) {
      return <go.Time>datetime;
    }
    datetime = new go.Time(encoding, utc);
    this.types.set(keyName, datetime);
    return datetime;
  }

  /**
   * returns the cached Go SSE reader type, creating it if needed
   *
   * @param eventType the union of possible events read from the stream
   * @returns the Go code model type for a streaming.SSEReader of the event type
   */
  getSSEReader(eventType: go.UnionStruct): go.SSEReader {
    const keyName = `sse-reader-${eventType.name}`;
    let ser = this.types.get(keyName);
    if (!ser) {
      ser = new go.SSEReader(eventType);
      this.types.set(keyName, ser);
    }
    return <go.SSEReader>ser;
  }

  // returns the Go code model type for an io.ReadSeekCloser
  getReadSeekCloser(sliceOf: boolean): go.ReadSeekCloser | go.Slice<go.ReadSeekCloser> {
    let keyName = "io-readseekcloser";
    if (sliceOf) {
      keyName = "sliceof-" + keyName;
    }
    let rsc = this.types.get(keyName);
    if (!rsc) {
      rsc = new go.ReadSeekCloser();
      if (sliceOf) {
        rsc = new go.Slice(rsc);
      }
      this.types.set(keyName, rsc);
    }
    return <go.ReadSeekCloser | go.Slice<go.ReadSeekCloser>>rsc;
  }

  /**
   * returns the Go code model type for streaming.MultipartContent.
   * contentType is the fixed content type for the part (e.g. "image/png").
   * different content types produce separate cached instances to avoid
   * shared state mutation across unrelated multipart fields.
   *
   * @param sliceOf set to true if this should be a slice of streaming.MultipartContent
   * @param contentType set when the request uses a fixed content type
   * @returns the go.MultipartContent instance
   */
  getMultipartContent(
    sliceOf: boolean,
    contentType?: string,
  ): go.MultipartContent | go.Slice<go.MultipartContent> {
    let keyName = "streaming-multipartcontent";
    if (contentType) {
      keyName += `-${contentType}`;
    }
    if (sliceOf) {
      keyName = "sliceof-" + keyName;
    }
    let mpc = this.types.get(keyName);
    if (!mpc) {
      const ct = contentType ? new go.Literal(this.getStringType(), `"${contentType}"`) : undefined;
      mpc = new go.MultipartContent(ct);
      if (sliceOf) {
        mpc = new go.Slice(mpc);
      }
      this.types.set(keyName, mpc);
    }
    return <go.MultipartContent | go.Slice<go.MultipartContent>>mpc;
  }

  private getBuiltInType(type: tcgc.SdkBuiltInType): Exclude<go.WireType, go.Ptr> {
    switch (type.kind) {
      case "unknown": {
        if (this.codeModel.options["rawjson-as-bytes"]) {
          const anyRawJSONKey = "any-raw-json";
          let anyRawJSON = this.types.get(anyRawJSONKey);
          if (anyRawJSON) {
            return <go.RawJSON>anyRawJSON;
          }
          anyRawJSON = new go.RawJSON();
          this.types.set(anyRawJSONKey, anyRawJSON);
          return anyRawJSON;
        }
        let anyType = this.types.get("any");
        if (anyType) {
          return <go.Any>anyType;
        }
        anyType = new go.Any();
        this.types.set("any", anyType);
        return anyType;
      }
      case "boolean": {
        const boolKey = type.encode === "string" ? "boolean-string" : "boolean";
        let primitiveBool = this.types.get(boolKey);
        if (primitiveBool) {
          return <go.Scalar<"bool">>primitiveBool;
        }
        primitiveBool = new go.Scalar("bool", type.encode === "string");
        this.types.set(boolKey, primitiveBool);
        return primitiveBool;
      }
      case "bytes":
        return this.adaptBytesType(type);
      case "plainDate": {
        const dateKey = "plainDate";
        let date = this.types.get(dateKey);
        if (date) {
          return <go.Time>date;
        }
        date = new go.Time("PlainDate", false);
        this.types.set(dateKey, date);
        return date;
      }
      case "decimal":
      case "decimal128": {
        const decimalKey = "float64";
        let decimalType = this.types.get(decimalKey);
        if (decimalType) {
          return <go.Scalar<"float64">>decimalType;
        }
        decimalType = new go.Scalar(decimalKey, type.encode === "string");
        this.types.set(decimalKey, decimalType);
        return decimalType;
      }
      case "float": // C# and Java define float as 32 bits so we're following suit
      case "float32": {
        const float32Key = "float32";
        let float32 = this.types.get(float32Key);
        if (float32) {
          return <go.Scalar<"float32">>float32;
        }
        float32 = new go.Scalar(float32Key, type.encode === "string");
        this.types.set(float32Key, float32);
        return float32;
      }
      case "float64": {
        const float64Key = "float64";
        let float64 = this.types.get(float64Key);
        if (float64) {
          return <go.Scalar<"float64">>float64;
        }
        float64 = new go.Scalar(float64Key, type.encode === "string");
        this.types.set(float64Key, float64);
        return float64;
      }
      case "int8":
      case "int16":
      case "int32":
      case "int64":
      case "uint8":
      case "uint16":
      case "uint32":
      case "uint64": {
        const keyName = type.encode === "string" ? `${type.kind}-string` : type.kind;
        let intType = this.types.get(keyName);
        if (intType) {
          return <go.Scalar>intType;
        }
        intType = new go.Scalar(type.kind, type.encode === "string");
        this.types.set(keyName, intType);
        return intType;
      }
      case "integer":
      case "safeint": {
        const safeintkey = type.encode === "string" ? "int64-string" : "int64";
        let int64 = this.types.get(safeintkey);
        if (int64) {
          return <go.Scalar<"int64">>int64;
        }
        int64 = new go.Scalar("int64", type.encode === "string");
        this.types.set(safeintkey, int64);
        return int64;
      }
      case "string":
      case "url": {
        if (type.crossLanguageDefinitionId === "Azure.Core.eTag") {
          return this.getETagType();
        }
        return this.getStringType();
      }
      case "plainTime": {
        const encoding = "PlainTime";
        let time = this.types.get(encoding);
        if (time) {
          return <go.Time>time;
        }
        time = new go.Time(encoding, false);
        this.types.set(encoding, time);
        return time;
      }
      default:
        throw new AdapterError(
          "UnsupportedTsp",
          `unsupported type kind ${type.kind}`,
          type.__raw?.node,
        );
    }
  }

  // converts an SdkEnumType to a go.ConstantType
  private getConstantType(enumType: tcgc.SdkEnumType): go.Constant {
    let constTypeName = helpers.getEffectiveName(enumType);
    if (enumType.access === "internal") {
      constTypeName = naming.getEscapedReservedName(naming.uncapitalize(constTypeName), "Type");
    }
    this.ensureUniqueTypeName(constTypeName, enumType);
    let constType = this.types.get(constTypeName);
    if (constType) {
      return <go.Constant>constType;
    }
    const accessPrefix = enumType.access === "internal" ? "p" : "P";
    constType = new go.Constant(
      this.getPkg(),
      constTypeName,
      getPrimitiveType(enumType.valueType),
      `${accessPrefix}ossible${constTypeName}Values`,
    );
    constType.values = this.getConstantValues(constType, enumType.values);
    constType.docs.summary = enumType.summary;
    constType.docs.description = enumType.doc;
    this.types.set(constTypeName, constType);
    return constType;
  }

  getETagType(): go.ETag {
    const etagKey = "etag";
    let etag = this.types.get(etagKey);
    if (etag) {
      return <go.ETag>etag;
    }
    etag = new go.ETag();
    this.types.set(etagKey, etag);
    return etag;
  }

  /**
   * returns a Go literal for the specified values
   *
   * @param type the underlying type of the literal
   * @param value the literal value
   * @param extensibleEnum when type's kind is constant, allows values that aren't predefined
   * @returns a Go literal
   */
  getLiteral<T extends go.LiteralType = go.LiteralType>(
    type: T,
    value: unknown,
    extensibleEnum: boolean = true,
  ): go.Literal<T> {
    let literalKey = `literal-${type.kind}`;
    switch (type.kind) {
      case "constant": {
        // find the const value that matches the clientDefaultValue
        const constantValue = type.values.find((v) => v.value === value);
        if (constantValue) {
          value = constantValue;
          literalKey = `literal-${constantValue.type.name}${constantValue.name}`;
        } else if (extensibleEnum === true) {
          // for extensible enums we allow any value
          literalKey = `${literalKey}-${type.name}`;
        } else {
          throw new AdapterError(
            "UnsupportedTsp",
            `invalid client side default ${<string>value} for fixed enum ${type.name}`,
          );
        }
        break;
      }
      case "encodedBytes":
        literalKey = `${literalKey}-${type.encoding}`;
        break;
      case "scalar":
        literalKey = `${literalKey}-${type.type}`;
        break;
      case "time":
        literalKey = `${literalKey}-${type.format}-${type.utc}`;
    }
    literalKey = `${literalKey}-${<string>value}`;
    let literalType = this.types.get(literalKey);
    if (!literalType) {
      literalType = new go.Literal(type, value);
      this.types.set(literalKey, literalType);
    }
    return <go.Literal<T>>literalType;
  }

  /** returns a pointer to the specified type */
  getPtrType<T extends go.PtrType>(goType: T): go.Ptr<T> {
    let ptrKey = "ptr-";
    switch (goType.kind) {
      case "constant":
      case "etag":
      case "model":
      case "multipartContent":
      case "polymorphicModel":
      case "unionStruct":
        ptrKey += goType.name;
        break;
      case "externalType":
        ptrKey += `${goType.kind}-${goType.importPath}.${goType.name}`;
        break;
      case "literal": {
        // enum-value literals hold a ConstantValue object; key by its unique name.
        const literal = goType.literal;
        ptrKey +=
          goType.type.kind === "constant"
            ? `${goType.kind}-${(<go.ConstantValue>literal).name}`
            : `${goType.kind}-${goType.type.kind}-${literal}`;
        break;
      }
      case "scalar":
        ptrKey += `${goType.kind}-${goType.type}-${goType.encodeAsString}`;
        break;
      case "string":
        ptrKey += `${goType.kind}`;
        break;
      case "time":
        ptrKey += `${goType.kind}-${goType.format}-${goType.utc}`;
        break;
      default:
        goType satisfies never;
    }

    let ptrType = this.types.get(ptrKey);
    if (!ptrType) {
      ptrType = new go.Ptr(goType);
      this.types.set(ptrKey, ptrType);
    }
    return <go.Ptr<T>>ptrType;
  }

  /** returns a Go string type */
  getStringType(): go.String {
    const stringKey = "string";
    let stringType = this.types.get(stringKey);
    if (!stringType) {
      stringType = new go.String();
      this.types.set(stringKey, stringType);
    }
    return <go.String>stringType;
  }

  // Model hierarchy metadata is populated by getModel after caching the root model.
  private getDiscriminatedUnion(src: tcgc.SdkModelType | tcgc.SdkUnionType): go.Interface {
    if (src.name.length === 0) {
      throw new AdapterError("InternalError", `unnamed ${src.kind}`, src.__raw?.node);
    }
    if (src.kind === "model" && !helpers.isPolymorphicRoot(src)) {
      throw new AdapterError(
        "InternalError",
        `type ${src.name} isn't a discriminator root`,
        src.__raw?.node,
      );
    }
    let typeName = helpers.getEffectiveName(src);
    if (src.access === "internal") {
      typeName = naming.uncapitalize(typeName);
    }
    const ifaceName = naming.createPolymorphicInterfaceName(typeName);
    const cached = this.types.get(ifaceName);
    if (cached) {
      if (
        cached.kind !== "interface" ||
        (src.kind === "union" && this.unionInterfaces.get(src) !== cached)
      ) {
        throw new AdapterError(
          "UnsupportedTsp",
          `duplicate discriminated union interface name ${ifaceName}`,
          src.__raw?.node,
        );
      }
      return cached;
    }

    let discriminatorField: string | undefined;
    switch (src.kind) {
      case "model": {
        const discriminatorProp = src.properties.find(
          (prop) => prop.kind === "property" && prop.discriminator,
        );
        // types used only in SSE payloads (e.g. @@usage without JSON) have no JSON options
        discriminatorField =
          discriminatorProp?.serializationOptions.json?.name ?? discriminatorProp?.serializedName;
        break;
      }
      case "union": {
        if (!src.discriminatedOptions) {
          throw new AdapterError(
            "InternalError",
            `type ${src.name} isn't a discriminated union`,
            src.__raw?.node,
          );
        }
        discriminatorField = src.discriminatedOptions.discriminatorPropertyName;
        break;
      }
    }
    if (!discriminatorField) {
      throw new AdapterError(
        "InternalError",
        `failed to find discriminator field for type ${src.name}`,
        src.__raw?.node,
      );
    }
    const iface = new go.Interface(this.getPkg(), ifaceName, discriminatorField);
    iface.docs.summary = src.summary;
    iface.docs.description = src.doc;
    this.types.set(ifaceName, iface);
    if (src.kind === "model") {
      if (src.baseModel && helpers.isPolymorphicRoot(src.baseModel)) {
        iface.parent = this.getDiscriminatedUnion(src.baseModel);
      }
      return iface;
    }

    this.unionInterfaces.set(src, iface);
    this.getPkg().interfaces.push(iface);

    const options = src.discriminatedOptions!;
    const usage = getUsageFlags(src.usage);
    for (const [tag, variant] of src.variants) {
      if (typeof tag !== "string") {
        throw new AdapterError(
          "UnsupportedTsp",
          `discriminated union ${src.name} requires named variants`,
          src.__raw?.node,
        );
      }
      const name = typeName + naming.ensureNameCase(tag);
      if (this.types.has(name)) {
        throw new AdapterError(
          "UnsupportedTsp",
          `duplicate discriminated union variant type name ${name}`,
          src.__raw?.node,
        );
      }
      const model = new go.PolymorphicModel(
        this.getPkg(),
        name,
        iface,
        new go.ModelAnnotations(false, false),
        usage,
      );
      model.discriminatorValue = this.getLiteral(this.getStringType(), tag);
      const field = new go.ModelField(
        naming.ensureNameCase(discriminatorField),
        this.getPtrType(model.discriminatorValue),
        discriminatorField,
        new go.ModelFieldAnnotations(true, false, false, true),
      );
      field.defaultValue = model.discriminatorValue;
      model.fields.push(field);
      iface.possibleTypes.push(model);
      this.types.set(name, model);

      if (options.envelope === "none") {
        if (variant.kind !== "model") {
          throw new AdapterError(
            "UnsupportedTsp",
            `inline discriminated union ${src.name} requires model variants`,
            src.__raw?.node,
          );
        }
        model.fields.push(
          ...this.getModelFields(variant).filter(
            (field) => field.serializedName !== options.discriminatorPropertyName,
          ),
        );
      } else {
        const type = this.getWireType(variant, false, true);
        const fieldType = helpers.isPtrType(type) ? this.getPtrType(type) : type;
        const serializedName = options.envelopePropertyName!;
        model.fields.push(
          new go.ModelField(
            naming.ensureNameCase(serializedName),
            fieldType,
            serializedName,
            new go.ModelFieldAnnotations(true, false, false, false),
          ),
        );
      }
      const fieldNames = new Set<string>();
      for (const field of model.fields) {
        if (fieldNames.has(field.name)) {
          throw new AdapterError(
            "UnsupportedTsp",
            `duplicate field name ${field.name} in discriminated union variant ${model.name}`,
            src.__raw?.node,
          );
        }
        fieldNames.add(field.name);
      }
      this.getPkg().models.push(model);
    }
    return iface;
  }

  /**
   * the Go package is flat, so types from different tsp namespaces (or of different
   * kinds) can map to the same Go type name. report a collision instead of merging them.
   */
  private ensureUniqueTypeName(
    name: string,
    src: tcgc.SdkModelType | tcgc.SdkEnumType | tcgc.SdkUnionType,
  ): void {
    const existing = this.typeNameSources.get(name);
    if (!existing) {
      this.typeNameSources.set(name, src);
    } else if (existing !== src) {
      throw new AdapterError(
        "NameCollision",
        `types ${existing.crossLanguageDefinitionId} and ${src.crossLanguageDefinitionId} both map to type name ${name}`,
        src.__raw?.node,
      );
    }
  }

  // converts an SdkModelType to a go.ModelType or go.PolymorphicType if the model is polymorphic
  private getModel(model: tcgc.SdkModelType): go.Model | go.PolymorphicModel {
    let modelName = helpers.getEffectiveName(model);
    if (model.access === "internal") {
      modelName = naming.getEscapedReservedName(naming.uncapitalize(modelName), "Model");
    }
    this.ensureUniqueTypeName(modelName, model);
    let modelType = this.types.get(modelName);
    if (modelType) {
      if (
        (modelType.kind === "interface" &&
          [...this.unionInterfaces.values()].includes(modelType)) ||
        (modelType.kind === "polymorphicModel" &&
          [...this.unionInterfaces.values()].includes(modelType.interface))
      ) {
        throw new AdapterError(
          "UnsupportedTsp",
          `duplicate discriminated union ${modelType.kind === "interface" ? "interface" : "variant type"} name ${modelName}`,
          model.__raw?.node,
        );
      }
      return <go.Model | go.PolymorphicModel>modelType;
    }

    const usage = getUsageFlags(model.usage);

    let omitSerde = false;
    const omitValue = helpers.getClientOption<string>("omitSerdeMethods", model, this.ctx.program);
    if (omitValue) {
      switch (omitValue) {
        case "all":
          omitSerde = true;
          break;
        default:
          this.ctx.program.reportDiagnostic({
            code: "InvalidClientOption",
            severity: "warning",
            message: `invalid omitSerdeMethods value ${omitValue} on model ${model.name}`,
            target: model.__raw?.node ?? tsp.NoTarget,
          });
      }
    }

    const annotations = new go.ModelAnnotations(
      omitSerde,
      (model.usage & tcgc.UsageFlags.MultipartFormData) !== 0,
    );
    if (helpers.isPolymorphicRoot(model) || model.discriminatorValue) {
      let iface: go.Interface | undefined;
      let discriminatorLiteral: go.Literal | undefined;

      if (helpers.isPolymorphicRoot(model)) {
        // root type, we can get the InterfaceType directly from it
        iface = this.getDiscriminatedUnion(model);
      } else {
        // walk the parents until we find the first root type
        let parent = model.baseModel;
        while (parent) {
          if (helpers.isPolymorphicRoot(parent)) {
            iface = this.getDiscriminatedUnion(parent);
            break;
          }
          parent = parent.baseModel;
        }
        if (!iface) {
          throw new AdapterError(
            "InternalError",
            `failed to find discriminator interface name for type ${model.name}`,
          );
        }
      }

      if (model.discriminatorValue) {
        // find the discriminator property and create the discriminator literal based on it
        for (const prop of model.properties) {
          if (prop.kind === "property" && prop.discriminator) {
            discriminatorLiteral = this.getDiscriminatorLiteral(prop);
            break;
          }
        }
      }

      modelType = new go.PolymorphicModel(this.getPkg(), modelName, iface, annotations, usage);
      modelType.discriminatorValue = discriminatorLiteral;
    } else {
      modelType = new go.Model(this.getPkg(), modelName, annotations, usage);
      // no XML support for polymorphic types
      if (
        model.serializationOptions.xml?.name &&
        model.serializationOptions.xml.name !== modelType.name
      ) {
        modelType.xmlName = model.serializationOptions.xml.name;
      }
    }

    modelType.docs.summary = model.summary;
    modelType.docs.description = model.doc;
    if (modelType.docs.summary) {
      if (!modelType.docs.summary.startsWith(modelName)) {
        modelType.docs.summary = go.prefixDocWithName(modelName, modelType.docs.summary);
      }
    } else if (modelType.docs.description) {
      if (!modelType.docs.description.startsWith(modelName)) {
        modelType.docs.description = go.prefixDocWithName(modelName, modelType.docs.description);
      }
    }

    // Cache the shell before following references back to this model or its hierarchy.
    this.types.set(modelName, modelType);
    if (modelType.kind === "polymorphicModel" && helpers.isPolymorphicRoot(model)) {
      modelType.interface.rootType = modelType;
      for (const subType of Object.values(model.discriminatedSubtypes ?? {})) {
        const possibleType = this.getModel(subType);
        if (possibleType.kind !== "polymorphicModel") {
          throw new AdapterError(
            "InternalError",
            `type ${subType.name} isn't a polymorphic subtype of ${model.name}`,
            subType.__raw?.node,
          );
        }
        modelType.interface.possibleTypes.push(possibleType);
      }
    }

    modelType.fields.push(...this.getModelFields(model));
    return modelType;
  }

  private getModelFields(model: tcgc.SdkModelType): Array<go.ModelField> {
    const content = helpers.aggregateProperties(this.ctx, model);
    const fields = content.props.map((prop) => {
      const field = this.getModelField(prop, model);
      const origin = content.origins.get(prop) ?? prop;
      let propertyId = this.propertyIds.get(origin);
      if (propertyId === undefined) {
        propertyId = this.propertyIds.size;
        this.propertyIds.set(origin, propertyId);
      }
      field.propertyId = propertyId;
      return field;
    });
    if (content.addlProps) {
      const annotations = new go.ModelFieldAnnotations(false, false, true, false);
      const addlPropsType = new go.Map(this.getMapValueType(content.addlProps, false, false));
      fields.push(new go.ModelField("AdditionalProperties", addlPropsType, "", annotations));
    }
    return fields;
  }

  private getDiscriminatorLiteral(sdkProp: tcgc.SdkModelPropertyType): go.Literal {
    switch (sdkProp.type.kind) {
      case "constant":
      case "enumvalue":
        return this.getLiteralValue(sdkProp.type);
      default:
        throw new AdapterError(
          "UnsupportedTsp",
          `unsupported type kind ${sdkProp.type.kind} for discriminator property ${sdkProp.name}`,
          sdkProp.__raw?.node,
        );
    }
  }

  private getModelField(
    prop: tcgc.SdkModelPropertyType,
    modelType: tcgc.SdkModelType,
  ): go.ModelField {
    const annotations = new go.ModelFieldAnnotations(prop.optional === false, false, false, false);
    // for multipart/form data containing models, default to fields not being pointer-to-type as we
    // don't have to deal with JSON patch shenanigans. only the optional fields will be pointer-to-type.
    const isMultipartFormData = (modelType.usage & tcgc.UsageFlags.MultipartFormData) !== 0;

    let type: go.WireType;
    if (prop.encode && prop.type.kind === "array") {
      type = this.getSliceArray(prop.type, prop.encode);
    } else if (prop.serializationOptions.multipart?.isFilePart) {
      // for file parts, check if the tsp defines a fixed content type
      // (e.g. HttpPart<File<"image/png">>). if so, bake it into the MultipartContent type.
      const multipartOpts = prop.serializationOptions.multipart;
      const fixedContentType =
        multipartOpts?.contentType?.type.kind === "constant" &&
        multipartOpts.defaultContentTypes.length === 1
          ? multipartOpts.defaultContentTypes[0]
          : undefined;
      type = this.getMultipartContent(prop.type.kind === "array", fixedContentType);
    } else {
      type = this.getWireType(
        prop.type,
        isMultipartFormData,
        true,
        prop.serializationOptions.xml?.itemsName,
      );
    }

    if (prop.visibility) {
      // the field is read-only IFF the only visibility attribute present is Read.
      // a field can have Read & Create set which means it's required on input and
      // returned on output.
      if (prop.visibility.length === 1 && prop.visibility[0] === http.Visibility.Read) {
        annotations.readOnly = true;
      }
    }

    let serializedName: string;
    if (prop.serializationOptions.json) {
      serializedName = prop.serializationOptions.json.name;
    } else if (prop.serializationOptions.xml) {
      serializedName = prop.serializationOptions.xml.name;
    } else {
      // there are some edge cases where serializationOptions is empty so we fall back to serializedName.
      // e.g. /typespec-go/test/tsp/HardwareSecurityModules.Management/CloudHsmCluster.tsp#L99-L105
      serializedName = prop.serializedName;
    }

    const fieldName = helpers.getEffectiveName({
      name: prop.name,
      isExactName: prop.isExactName,
      access: prop.access,
    });

    // pointer-capable types are wrapped in a pointer. the exception is multipart/form
    // data fields, which default to by-value with only the optional ones being
    // pointer-to-type (see the isMultipartFormData comment above).
    const usePtr = isMultipartFormData ? prop.optional : true;
    const field = new go.ModelField(
      fieldName,
      usePtr && helpers.isPtrType(type) ? this.getPtrType(type) : type,
      serializedName,
      annotations,
    );
    field.docs.summary = prop.summary;
    field.docs.description = prop.doc;

    if (prop.discriminator && modelType.discriminatorValue) {
      // the presence of modelType.discriminatorValue tells us that this
      // property is on a model that's not the root discriminator
      annotations.isDiscriminator = true;
      field.defaultValue = this.getDiscriminatorLiteral(prop);
    } else if (prop.clientDefaultValue) {
      const unwrappedPtr = go.unwrapPtr(type);
      if (!go.isLiteralValueType(unwrappedPtr)) {
        throw new AdapterError(
          "InternalError",
          `unexpected client side default kind ${unwrappedPtr.kind} for field ${field.name}`,
          prop.__raw?.node,
        );
      }

      field.defaultValue = this.getLiteral(
        unwrappedPtr,
        prop.clientDefaultValue,
        helpers.isExtensibleEnum(prop.type),
      );
      if (!field.docs.summary && !field.docs.description) {
        field.docs.summary = helpers.getClientDefaultValueDoc(field.defaultValue);
      }
    }

    if (prop.serializationOptions.xml?.attribute) {
      field.xmlKind = "attribute";
    } else if (prop.serializationOptions.xml?.unwrapped) {
      if (type.kind === "string") {
        field.xmlKind = "text";
      } else {
        field.xmlKind = "unwrappedList";
      }
    }

    if (helpers.hasDecorator("@deserializeEmptyStringAsNull", prop.decorators)) {
      field.annotations.unmarshalEmptyStringAsNil = true;
    }

    // it's possible for different models to reference the same property definition
    if (!this.fieldsMap.has(prop)) {
      this.fieldsMap.set(prop, field);
    }

    return field;
  }

  private getConstantValues(
    type: go.Constant,
    valueTypes: Array<tcgc.SdkEnumValueType>,
  ): Array<go.ConstantValue> {
    const values = new Array<go.ConstantValue>();
    for (const valueType of valueTypes) {
      let valueTypeName = `${type.name}${helpers.getEffectiveName(valueType)}`;
      if (valueType.enumType.access === "internal") {
        valueTypeName = naming.getEscapedReservedName(naming.uncapitalize(valueTypeName), "Type");
      }

      if (this.constValues.has(valueTypeName)) {
        // we have a type name collision. while tsp will prevent this
        // from directly being authored, it can happen due to how names
        // are computed. consider the following example.
        //
        // union ContentTypes { "application/json" | "application/*+json" }
        //
        // naming.ensureNameCase() will discard the "*+" chars in the
        // second value. as a result, both entries will have the name
        // "ApplicationJSON".
        // instead of being clever, report a NameCollision diagnostic so
        // that the tsp author can define the desired names.
        throw new AdapterError(
          "NameCollision",
          `enum value ${valueType.name} was renamed to ${valueTypeName} which collides with an existing value`,
          valueType.__raw?.node,
        );
      }

      const value = new go.ConstantValue(valueTypeName, type, valueType.value);
      value.docs.summary = valueType.summary;
      value.docs.description = valueType.doc;
      this.constValues.set(valueTypeName, value);

      values.push(value);
    }
    return values;
  }

  private adaptBytesType(sdkType: tcgc.SdkBuiltInType): go.EncodedBytes {
    let format: go.BytesEncoding = "Std";
    if (sdkType.encode === "base64url") {
      format = "URL";
    }
    const keyName = `bytes-${format}`;
    let bytesType = this.types.get(keyName);
    if (bytesType) {
      return <go.EncodedBytes>bytesType;
    }
    bytesType = new go.EncodedBytes(format);
    this.types.set(keyName, bytesType);
    return bytesType;
  }

  private getLiteralValue(constType: tcgc.SdkConstantType | tcgc.SdkEnumValueType): go.Literal {
    if (constType.kind === "enumvalue") {
      const goConstType = this.getConstantType(constType.enumType);
      // find the matching enum value
      let goConstValue: go.ConstantValue | undefined;
      for (const value of goConstType.values) {
        if (value.value === constType.value) {
          goConstValue = value;
          break;
        }
      }
      if (!goConstValue) {
        throw new AdapterError(
          "InternalError",
          `failed to find const value for ${constType.value} in const ${goConstType.name}`,
          constType.__raw?.node,
        );
      }
      const keyName = `literal-${goConstValue.name}`;
      let literalConst = this.types.get(keyName);
      if (literalConst) {
        return <go.Literal>literalConst;
      }
      const constValue = this.constValues.get(goConstValue.name);
      if (!constValue) {
        throw new AdapterError(
          "InternalError",
          `failed to find const value for ${constType.name} in enum ${constType.enumType.name}`,
          constType.__raw?.node,
        );
      }
      literalConst = new go.Literal(this.getConstantType(constType.enumType), constValue);
      this.types.set(keyName, literalConst);
      return literalConst;
    }

    switch (constType.valueType.kind) {
      case "boolean": {
        const keyName = `literal-boolean-${constType.value}`;
        let literalBool = this.types.get(keyName);
        if (literalBool) {
          return <go.Literal>literalBool;
        }
        literalBool = new go.Literal(new go.Scalar("bool", false), constType.value);
        this.types.set(keyName, literalBool);
        return literalBool;
      }
      case "bytes": {
        const keyName = `literal-bytes-${constType.value}`;
        let literalByteArray = this.types.get(keyName);
        if (literalByteArray) {
          return <go.Literal>literalByteArray;
        }
        literalByteArray = new go.Literal(
          this.adaptBytesType(constType.valueType),
          constType.value,
        );
        this.types.set(keyName, literalByteArray);
        return literalByteArray;
      }
      case "decimal":
      case "decimal128": {
        const keyName = `literal-${constType.valueType.kind}-${constType.value}`;
        let literalDecimal = this.types.get(keyName);
        if (literalDecimal) {
          return <go.Literal>literalDecimal;
        }
        literalDecimal = new go.Literal(new go.Scalar("float64", false), constType.value);
        this.types.set(keyName, literalDecimal);
        return literalDecimal;
      }
      /*case 'date':
      case 'datetime': {
        // TODO: tcgc doesn't expose the encoding for date/datetime constant types
        const encoding = getDateTimeEncoding(constType.encode);
        const keyName = `literal-${encoding}-${constType.value}`;
        let literalTime = this.types.get(keyName);
        if (literalTime) {
          return <go.LiteralValue>literalTime;
        }
        literalTime = new go.LiteralValue(new go.TimeType(encoding), constType.value);
        this.types.set(keyName, literalTime);
        return literalTime;
      }*/
      case "int8":
      case "int16":
      case "int32":
      case "int64":
      case "uint8":
      case "uint16":
      case "uint32":
      case "uint64": {
        const keyName = `literal-${constType.valueType.kind}-${constType.value}`;
        let literalInt = this.types.get(keyName);
        if (literalInt) {
          return <go.Literal>literalInt;
        }
        literalInt = new go.Literal(
          new go.Scalar(constType.valueType.kind, false),
          constType.value,
        );
        this.types.set(keyName, literalInt);
        return literalInt;
      }
      case "float32":
      case "float64": {
        const keyName = `literal-${constType.valueType.kind}-${constType.value}`;
        let literalFloat = this.types.get(keyName);
        if (literalFloat) {
          return <go.Literal>literalFloat;
        }
        literalFloat = new go.Literal(
          new go.Scalar(constType.valueType.kind, false),
          constType.value,
        );
        this.types.set(keyName, literalFloat);
        return literalFloat;
      }
      case "string":
      case "url": {
        const keyName = `literal-string-${constType.value}`;
        let literalString = this.types.get(keyName);
        if (literalString) {
          return <go.Literal>literalString;
        }
        literalString = new go.Literal(this.getStringType(), constType.value);
        this.types.set(keyName, literalString);
        return literalString;
      }
      default:
        throw new AdapterError(
          "UnsupportedTsp",
          `unsupported kind ${constType.valueType.kind} for LiteralValue`,
          constType.valueType.__raw?.node,
        );
    }

    // TODO: tcgc doesn't support duration as a literal value
  }

  /** adapts the SDK type to a Go map value type */
  private getMapValueType(
    sdkType: tcgc.SdkType,
    elementTypeByValue: boolean,
    substituteDiscriminator: boolean,
    mapElementsByValue = false,
  ): go.MapValueType {
    const valueType = this.getWireType(
      sdkType,
      elementTypeByValue,
      substituteDiscriminator,
      undefined,
      mapElementsByValue,
    );
    switch (valueType.kind) {
      case "constantDef":
      case "constantValue":
      case "etag":
      case "multipartContent":
      case "literal":
      case "sseReader":
        throw new AdapterError(
          "UnsupportedTsp",
          `unsupported kind ${valueType.kind} for map value type`,
          sdkType.__raw?.node,
        );
      default:
        return !mapElementsByValue && helpers.isPtrType(valueType)
          ? this.getPtrType(valueType)
          : valueType;
    }
  }

  /** adapts the SDK type to an encoded string array type */
  private getSliceArray(
    sdkType: tcgc.SdkArrayType,
    encoding: tcgc.ArrayKnownEncoding,
  ): go.SliceArray {
    let keySegment: string;
    switch (sdkType.valueType.kind) {
      case "enum":
        keySegment = `enum-${sdkType.valueType.name}`;
        break;
      default:
        keySegment = sdkType.valueType.kind;
    }

    const keyName = `array-encoded-${keySegment}-${encoding}`;
    let sliceArray = this.types.get(keyName);
    if (sliceArray) {
      return <go.SliceArray>sliceArray;
    }

    let elementType: go.SliceArrayElementType;
    switch (sdkType.valueType.kind) {
      case "enum":
        switch (sdkType.valueType.valueType.kind) {
          case "string":
            elementType = this.getConstantType(sdkType.valueType);
            break;
          default:
            throw new AdapterError(
              "UnsupportedTsp",
              `unsupported enum value kind ${sdkType.valueType.valueType.kind} for string encoded array`,
              sdkType.__raw?.node,
            );
        }
        break;
      case "string":
        elementType = this.getStringType();
        break;
      default:
        throw new AdapterError(
          "UnsupportedTsp",
          `unsupported kind ${sdkType.valueType.kind} for string encoded array`,
          sdkType.__raw?.node,
        );
    }

    sliceArray = new go.SliceArray(
      this.codeModel.options["slice-elements-byval"] ? elementType : this.getPtrType(elementType),
      getSliceArrayDelimiter(encoding),
    );

    this.types.set(keyName, sliceArray);
    return sliceArray;
  }

  private getUnionStruct(
    sdkUnion: tcgc.SdkUnionType | tcgc.SdkEnumType,
    elementTypeByValue: boolean,
  ): go.UnionStruct {
    if (sdkUnion.name.length === 0) {
      throw new AdapterError("InternalError", "unnamed union", sdkUnion.__raw?.node);
    }

    // Keep an enum's ordinary value representation separate from its event representation.
    const unionName =
      helpers.getEffectiveName(sdkUnion) + (sdkUnion.kind === "enum" ? "Event" : "");
    this.ensureUniqueTypeName(unionName, sdkUnion);
    let goUnion = this.types.get(unionName);
    if (goUnion) {
      return <go.UnionStruct>goUnion;
    }

    goUnion = new go.UnionStruct(this.getPkg(), unionName, this.getUnionStructFlags(sdkUnion));
    this.types.set(unionName, goUnion);
    const sseMetadata = this.getSseMetadata(sdkUnion);
    const variants =
      sdkUnion.kind === "union"
        ? sdkUnion.variantTypes
        : sseMetadata!.events.map((event) => event.type);
    const fieldNames = new Set<string>();
    for (const [index, variant] of variants.entries()) {
      // a discriminated base held by value would drop the fields of its subtypes.
      // substituting its interface also applies to the elements of slices and maps.
      const type = this.getWireType(variant, elementTypeByValue, true);
      if (type.kind === "externalType") {
        throw new AdapterError(
          "UnsupportedTsp",
          `external type ${type.importPath}.${type.name} is not supported as a union variant`,
          variant.__raw?.node,
        );
      } else if (sseMetadata && isDiscriminatedVariant(type)) {
        throw new AdapterError(
          "UnsupportedTsp",
          `discriminated type ${recursiveVariantFieldName(type)} is not supported as an SSE event`,
          variant.__raw?.node,
        );
      } else if (!go.isUnionVariantType(type)) {
        throw new AdapterError(
          "UnsupportedTsp",
          `unsupported kind ${variant.kind} for union variant`,
          variant.__raw?.node,
        );
      }

      const fieldType = helpers.isPtrType(type) ? this.getPtrType(type) : type;
      const baseName = recursiveVariantFieldName(fieldType);
      let fieldName = baseName;
      for (let suffix = 1; fieldNames.has(fieldName); suffix++) {
        fieldName = `${baseName}${suffix}`;
      }
      fieldNames.add(fieldName);
      const variantField = new go.UnionField(fieldName, fieldType);
      if (sseMetadata) {
        variantField.sse = this.getSseEvent(sdkUnion, sseMetadata, variant, index);
      }
      goUnion.fields.push(variantField);
    }

    goUnion.docs.summary = sdkUnion.summary;
    goUnion.docs.description = sdkUnion.doc;
    if (goUnion.docs.summary) {
      if (!goUnion.docs.summary.startsWith(unionName)) {
        goUnion.docs.summary = go.prefixDocWithName(unionName, goUnion.docs.summary);
      }
    } else if (goUnion.docs.description) {
      if (!goUnion.docs.description.startsWith(unionName)) {
        goUnion.docs.description = go.prefixDocWithName(unionName, goUnion.docs.description);
      }
    }

    return goUnion;
  }

  /**
   * creates the SSE info for the specified union variant.
   *
   * @param sdkUnion the union containing the variant
   * @param sseMetadata the SSE metadata for sdkUnion
   * @param variant the variant to adapt
   * @param variantIndex the index of variant within sdkUnion
   * @returns the adapted SSE info
   */
  private getSseEvent(
    sdkUnion: tcgc.SdkUnionType | tcgc.SdkEnumType,
    sseMetadata: tcgc.SdkSseMetadata,
    variant: tcgc.SdkType,
    variantIndex: number,
  ): go.SseEvent {
    // tcgc creates one event per union variant, in variant order. we still match on
    // the underlying tsp type so we don't silently adapt the wrong event.
    let event: tcgc.SdkSseEventMetadata | undefined = sseMetadata.events[variantIndex];
    if (event?.type.__raw !== variant.__raw) {
      event = sseMetadata.events.find((each) => each.type.__raw === variant.__raw);
    }
    if (!event) {
      throw new AdapterError(
        "InternalError",
        `didn't find SSE event for variant ${variant.kind} of union ${sdkUnion.name}`,
        variant.__raw?.node ?? sdkUnion.__raw?.node,
      );
    }

    // the data field contains the payload, which is the complete event
    // type unless the event type is an envelope
    const sseEvent = new go.SseEvent(
      getSseEventFormat(event.payloadContentType, event.payloadType),
      event.isTerminalEvent,
    );
    // unnamed variants have no event field and are received as message events
    sseEvent.name = event.eventType;

    if (sseEvent.format === "Text" && !isTextPayloadType(event.payloadType)) {
      throw new AdapterError(
        "UnsupportedTsp",
        `unsupported kind ${event.payloadType.kind} for text SSE event payload in union ${sdkUnion.name}`,
        variant.__raw?.node ?? sdkUnion.__raw?.node,
      );
    }

    if (event.isEventEnvelope) {
      if (event.type.kind !== "model") {
        throw new AdapterError(
          "UnsupportedTsp",
          `unsupported kind ${event.type.kind} for SSE event envelope in union ${sdkUnion.name}`,
          variant.__raw?.node ?? sdkUnion.__raw?.node,
        );
      }

      const payloadProp = event.type.properties.find(
        (prop) => prop.__raw?.kind === "ModelProperty" && isEventData(this.ctx.program, prop.__raw),
      );
      if (!payloadProp) {
        // the @data property can be nested within the envelope, which we don't support
        throw new AdapterError(
          "UnsupportedTsp",
          `didn't find the @data property on SSE event envelope ${event.type.name} in union ${sdkUnion.name}`,
          event.type.__raw?.node ?? sdkUnion.__raw?.node,
        );
      }

      // A recursive envelope's payload field might still be undergoing adaptation.
      sseEvent.envelopeField =
        this.fieldsMap.get(payloadProp) ?? this.getModelField(payloadProp, event.type);
    }

    return sseEvent;
  }

  /**
   * determines whether a union is used as a sum type, an SSE event type, or both
   *
   * @param sdkUnion the union type to inspect
   * @returns the flags describing the union's usage
   */
  private getUnionStructFlags(sdkUnion: tcgc.SdkUnionType | tcgc.SdkEnumType): go.UnionStructFlags {
    const usage = this.getUnionUsage().get(sdkUnion);
    const noFlags = <go.UnionStructFlags>0;
    let usageFlags = noFlags;

    if (usage?.sseMetadata) {
      usageFlags |= go.UnionStructFlags.SseType;
    }
    if (usage?.isValueType && sdkUnion.kind === "union") {
      usageFlags |= go.UnionStructFlags.SumType;
    }

    if (usageFlags === noFlags) {
      // Explicit @usage can retain unions that have no method or model references.
      usageFlags = go.UnionStructFlags.SumType;
    }

    return usageFlags;
  }

  /**
   * builds (once) and returns the index of union usage info.
   *
   * the index is built by walking the client hierarchy and the models, as tcgc
   * doesn't surface this info on SdkUnionType. it's keyed by tcgc union type,
   * which is safe as tcgc caches the SdkUnionType created for a given tsp union,
   * so instances are stable.
   * @returns the union usage index for the tcgc code model
   */
  private getUnionUsage(): Map<tcgc.SdkUnionType | tcgc.SdkEnumType, UnionUsage> {
    if (this.unionUsage) {
      return this.unionUsage;
    }

    const index = new Map<tcgc.SdkUnionType | tcgc.SdkEnumType, UnionUsage>();

    const getUsage = function (sdkType?: tcgc.SdkType): UnionUsage | undefined {
      if (sdkType?.kind !== "union" && sdkType?.kind !== "enum") {
        return undefined;
      }
      let usage = index.get(sdkType);
      if (!usage) {
        usage = { isValueType: false };
        index.set(sdkType, usage);
      }
      return usage;
    };

    // a stream's payload type is the union in the stream metadata. for SSE streams,
    // the per-event info is in the adjacent SSE metadata.
    const addStreamUsage = function (
      streamMetadata?: tcgc.SdkStreamMetadata,
      sseMetadata?: tcgc.SdkSseMetadata,
    ): void {
      const usage = getUsage(streamMetadata?.streamType);
      if (!usage) {
        return;
      }
      usage.streamMetadata ??= streamMetadata;
      usage.sseMetadata ??= sseMetadata;
    };

    // anywhere else a union is referenced it's used as a value. the type can be
    // nested within containers, e.g. a slice of unions.
    const valueTypes = new Set<tcgc.SdkType>();
    const recursiveAddValueTypeUsage = function (sdkType?: tcgc.SdkType): void {
      if (!sdkType || valueTypes.has(sdkType)) {
        return;
      }
      valueTypes.add(sdkType);
      switch (sdkType.kind) {
        case "array":
          recursiveAddValueTypeUsage(sdkType.valueType);
          break;
        case "dict":
          recursiveAddValueTypeUsage(sdkType.valueType);
          break;
        case "nullable":
          recursiveAddValueTypeUsage(sdkType.type);
          break;
        case "union": {
          const usage = getUsage(sdkType);
          if (usage) {
            usage.isValueType = true;
          }
          for (const variant of sdkType.variantTypes) {
            recursiveAddValueTypeUsage(variant);
          }
          break;
        }
      }
    };

    const recursiveIndexClient = function (
      sdkClient: tcgc.SdkClientType<tcgc.SdkHttpOperation>,
    ): void {
      for (const sdkMethod of sdkClient.methods) {
        if (sdkMethod.response.streamMetadata) {
          addStreamUsage(sdkMethod.response.streamMetadata, sdkMethod.response.sseMetadata);
        } else {
          recursiveAddValueTypeUsage(sdkMethod.response.type);
        }

        const bodyParam = sdkMethod.operation.bodyParam;
        if (bodyParam?.streamMetadata) {
          addStreamUsage(bodyParam.streamMetadata, bodyParam.sseMetadata);
        }

        for (const param of sdkMethod.parameters) {
          recursiveAddValueTypeUsage(param.type);
        }
      }

      if (sdkClient.children) {
        for (const child of sdkClient.children) {
          recursiveIndexClient(child);
        }
      }
    };

    for (const sdkClient of this.ctx.sdkPackage.clients) {
      recursiveIndexClient(sdkClient);
    }

    // unions can also be referenced from model fields or additional properties, never appearing
    // directly in a method signature
    for (const sdkModel of this.ctx.sdkPackage.models) {
      const { props, addlProps } = helpers.aggregateProperties(this.ctx, sdkModel);
      recursiveAddValueTypeUsage(addlProps);
      for (const property of props) {
        recursiveAddValueTypeUsage(property.type);
      }
    }

    this.unionUsage = index;
    return index;
  }
}

function getUsageFlags(usage: tcgc.UsageFlags): go.UsageFlags {
  let flags = go.UsageFlags.None;
  if (usage & tcgc.UsageFlags.Input) {
    flags |= go.UsageFlags.Input;
  }
  if (usage & tcgc.UsageFlags.Output) {
    flags |= go.UsageFlags.Output;
  }
  return flags;
}

/** returns true if the type is only referenced by external types (i.e. via @alternateType) */
function isExternalOnly(type: tcgc.SdkUnionType): boolean {
  return (
    (type.usage & tcgc.UsageFlags.External) !== 0 &&
    (type.usage & (tcgc.UsageFlags.Input | tcgc.UsageFlags.Output)) === 0
  );
}

function getPrimitiveType(
  type: tcgc.SdkBuiltInType,
): "bool" | "float32" | "float64" | "int32" | "int64" | "string" {
  switch (type.kind) {
    case "boolean":
      return "bool";
    case "float32":
    case "float64":
    case "int32":
    case "int64":
    case "string":
      return type.kind;
    case "integer":
    case "safeint":
      return "int64";
    default:
      throw new AdapterError(
        "UnsupportedTsp",
        `unhandled tcgc.SdkBuiltInKinds: ${type.kind}`,
        type.__raw?.node,
      );
  }
}

function getSliceArrayDelimiter(encoding: string): go.SliceArrayDelimiter {
  switch (encoding) {
    case "commaDelimited":
      return "comma";
    case "spaceDelimited":
      return "space";
    case "pipeDelimited":
      return "pipe";
    case "newlineDelimited":
      return "newline";
    default:
      throw new AdapterError("UnsupportedTsp", `unsupported array encoding ${encoding}`);
  }
}

function getDateTimeEncoding(encoding: string): go.TimeFormat {
  switch (encoding) {
    case "rfc3339":
      return "RFC3339";
    case "rfc7231":
      return "RFC7231";
    case "unixTimestamp":
      return "Unix";
    default:
      throw new AdapterError("UnsupportedTsp", `unsupported date time encoding ${encoding}`);
  }
}

function recursiveKeyName(
  root: string,
  obj: tcgc.SdkType,
  substituteDiscriminator: boolean,
): string {
  if (obj.external) {
    return `${root}-external-${obj.external.identity}`;
  }
  switch (obj.kind) {
    case "array":
      return recursiveKeyName(`${root}-array`, obj.valueType, substituteDiscriminator);
    case "constant":
      return recursiveKeyName(`${root}-constant`, obj.valueType, substituteDiscriminator);
    case "enum":
      return `${root}-${obj.name}`;
    case "enumvalue":
      return `${root}-${obj.enumType.name}-${obj.value}`;
    case "dict":
      return recursiveKeyName(`${root}-dict`, obj.valueType, substituteDiscriminator);
    case "plainDate":
      return `${root}-dateType`;
    case "utcDateTime":
      return `${root}-${getDateTimeEncoding(obj.encode)}`;
    case "duration":
      return `${root}-${obj.wireType.kind}`;
    case "model":
      if (substituteDiscriminator) {
        return `${root}-${naming.createPolymorphicInterfaceName(obj.name)}`;
      }
      return `${root}-${obj.name}`;
    case "nullable":
      return recursiveKeyName(root, obj.type, substituteDiscriminator);
    case "plainTime":
      if (obj.encode !== "rfc3339") {
        throw new AdapterError(
          "UnsupportedTsp",
          `unsupported time encoding ${obj.encode}`,
          obj.__raw?.node,
        );
      }
      return `${root}-timeRFC3339`;
    default:
      return `${root}-${obj.kind}`;
  }
}

/**
 * returns true if the variant is a discriminated type or a slice/map of them
 *
 * @param type the variant type to inspect
 * @returns true if the variant holds an interface
 */
function isDiscriminatedVariant(type: go.WireType): boolean {
  switch (type.kind) {
    case "interface":
      return true;
    case "map":
    case "slice":
      return isDiscriminatedVariant(type.itemType);
    default:
      return false;
  }
}

function recursiveVariantFieldName(type: go.WireType): string {
  switch (type.kind) {
    case "constant":
    case "model":
    case "polymorphicModel":
      return type.name;
    case "interface":
      // name the field after the hierarchy's base type, not its interface
      return type.rootType?.name ?? type.name;
    case "encodedBytes":
      return "Bytes";
    case "literal":
      return `Literal${recursiveVariantFieldName(type.type)}`;
    case "map":
      return `MapOf${recursiveVariantFieldName(type.itemType)}`;
    case "ptr":
      return recursiveVariantFieldName(type.ptrType);
    case "slice":
      return `SliceOf${recursiveVariantFieldName(type.itemType)}`;
    case "scalar":
      return naming.capitalize(type.type);
    default:
      return naming.capitalize(type.kind);
  }
}

/**
 * returns the format of an SSE event's data field.
 *
 * @param contentType the content type of the event payload, if specified
 * @param payloadType the type of the event payload
 * @returns the adapted format
 */
function getSseEventFormat(
  contentType: string | undefined,
  payloadType: tcgc.SdkType,
): go.SseEventFormat {
  if (contentType) {
    return contentType.match(/json/i) ? "JSON" : "Text";
  }

  // tcgc leaves the content type unset when @Events.contentType isn't specified,
  // so it's inferred from the payload type the same way the http lib does it.
  switch (payloadType.kind) {
    case "array":
    case "dict":
    case "model":
    case "nullable":
    case "union":
      return "JSON";
    default:
      return "Text";
  }
}

/**
 * returns true if the SSE event payload type can be received as text,
 * i.e. the data field is used verbatim.
 *
 * @param payloadType the type of the event payload
 * @returns true if the payload is text
 */
function isTextPayloadType(payloadType: tcgc.SdkType): boolean {
  switch (payloadType.kind) {
    case "string":
      return true;
    case "constant":
      return payloadType.valueType.kind === "string";
    default:
      return false;
  }
}

/** how a tcgc union type is used across the tcgc code model */
interface UnionUsage {
  /** indicates the union is referenced as a value, e.g. a method parameter or model field */
  isValueType: boolean;

  /** the stream metadata, when the union is the payload type of a stream */
  streamMetadata?: tcgc.SdkStreamMetadata;

  /** the SSE metadata, when the union is the event type of an SSE stream */
  sseMetadata?: tcgc.SdkSseMetadata;
}
