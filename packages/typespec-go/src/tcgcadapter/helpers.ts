/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as tcgc from "@azure-tools/typespec-client-generator-core";
import * as tsp from "@typespec/compiler";

import * as go from "../codemodel/index.js";
import * as naming from "../naming/index.js";

/** source data used to compute XMLInfo */
export interface XMLSourceInfo {
  /** the Go type name */
  goTypeName: string;

  /**
   * the original type name. can be different from
   * goTypeName in some cases (e.g. stuttering cleanup)
   */
  orTypeName: string;

  /** the model/model field type */
  type: go.WireType;

  /** XML serialization data when available */
  xml?: tcgc.XmlSerializationOptions;
}

/**
 * returns true if model is a polymorphic root type.
 *
 * @param model the model to inspect
 * @returns true if the model is a polymorphic root
 */
export function isPolymorphicRoot(model: tcgc.SdkModelType): boolean {
  if (model.discriminatedSubtypes) {
    // when there are sub-types we know for sure it's a polymorphic root
    return true;
  } else if (model.discriminatorProperty && !model.discriminatorValue) {
    // we can land here if it's a root but has no child types
    return true;
  } else {
    return false;
  }
}

/** narrows a literal to the subset of literals supported as a slice element type */
export function isSliceElementLiteral(
  literal: go.Literal,
): literal is go.Literal<go.Constant | go.Scalar | go.String> {
  switch (literal.type.kind) {
    case "constant":
    case "scalar":
    case "string":
      return true;
    default:
      return false;
  }
}

/** narrows type to a PtrType within the conditional block */
export function isPtrType<T extends Exclude<go.WireType, go.Ptr>>(
  type: T,
): type is Extract<T, go.PtrType> {
  switch (type.kind) {
    case "constant":
    case "etag":
    case "externalType":
    case "literal":
    case "model":
    case "multipartContent":
    case "polymorphicModel":
    case "scalar":
    case "string":
    case "time":
    case "unionStruct":
      return true;
    default:
      return false;
  }
}

/** contains the set of client options */
const clientOptionKinds = [
  "emitContentTypeHeader",
  "monomorphicResponseFieldName",
  "omitSerdeMethods",
  "responseEnvelopeName",
] as const;
export type ClientOptionKind = (typeof clientOptionKinds)[number];

/**
 * returns the value of the specified client option if found in the provided decorators, otherwise returns undefined.
 * reports a warning diagnostic for any client options found with an unrecognized name
 *
 * @param option the client option to search for
 * @param src the source to search for the client option
 * @param program the tsp Program currently in scope, used to report warning diagnostics for unhandled key/value pairs
 * @returns the value of the client option if found, otherwise undefined
 */
export function getClientOption<T extends boolean | string>(
  option: ClientOptionKind,
  src: tcgc.SdkServiceMethod<tcgc.SdkHttpOperation> | tcgc.SdkModelType,
  program: tsp.Program,
): T | undefined {
  const clientOptions = src.decorators.filter(
    (decorator) => decorator.name === "Azure.ClientGenerator.Core.@clientOption",
  );
  for (const clientOption of clientOptions) {
    const optionName = <string>clientOption.arguments["name"];
    if (!clientOptionKinds.includes(optionName as ClientOptionKind)) {
      program.reportDiagnostic({
        code: "InvalidClientOption",
        severity: "warning",
        message: `invalid client option ${optionName}`,
        target: src.__raw?.node ?? tsp.NoTarget,
      });
      continue;
    }

    // ensure that the option is valid for the provided source
    let valid: boolean;
    switch (src.kind) {
      case "model":
        valid = optionName === "omitSerdeMethods";
        break;
      default:
        // this branch is currently all method types
        valid =
          optionName === "emitContentTypeHeader" ||
          optionName === "monomorphicResponseFieldName" ||
          optionName === "responseEnvelopeName";
    }

    if (!valid) {
      program.reportDiagnostic({
        code: "InvalidClientOption",
        severity: "warning",
        message: `inapplicable client option ${optionName}`,
        target: src.__raw?.node ?? tsp.NoTarget,
      });
      continue;
    }

    const optionValue = <T>clientOption.arguments["value"];
    if (optionName === option) {
      return optionValue;
    }
  }
  return undefined;
}

/**
 * returns true if the response header should be omitted from the response envelope.
 *
 * currently, this is the case for `Content-Type` response headers whose value is
 * a literal/constant, unless the method opts in via the `emitContentTypeHeader`
 * client option. callers (response envelope construction and example mapping)
 * must keep the two sites in sync; use this helper from both.
 *
 * @param httpHeader the tcgc response header to inspect
 * @param sdkMethod the tcgc service method that owns the response
 * @param program the tsp Program currently in scope
 */
export function isOmittedResponseHeader(
  httpHeader: tcgc.SdkServiceResponseHeader,
  sdkMethod: tcgc.SdkServiceMethod<tcgc.SdkHttpOperation>,
  program: tsp.Program,
  options: go.Options,
): boolean {
  if (!httpHeader.serializedName.match(/^content-type$/i) || options["emit-content-type-header"]) {
    return false;
  }
  // literal/constant header values are folded into the request/response shape and
  // are therefore not surfaced as fields on the response envelope.
  if (httpHeader.type.kind !== "constant" && httpHeader.type.kind !== "enumvalue") {
    return false;
  }
  const preserveHeader = getClientOption<boolean>("emitContentTypeHeader", sdkMethod, program);
  return preserveHeader !== true;
}

/**
 * returns the record for the specified decorator's arguments if it exists
 *
 * @param name the name of the decorator to find
 * @param decorators the array of decorators to search
 * @returns the decorator's record of arguments or undefined
 */

export function hasDecorator(
  name: string,
  decorators: Array<tcgc.DecoratorInfo>,
): Record<string, any> | undefined {
  for (const decorator of decorators) {
    if (decorator.name.endsWith(name)) {
      return decorator.arguments;
    }
  }
  return undefined;
}

/**
 * returns a doc comment for a literal that's used as a client-side default.
 *
 * @param literal the literal for which to create the doc comment
 * @returns the doc comment
 */
export function getClientDefaultValueDoc(defaultValue: go.Literal | go.RuntimeValue): string {
  if (defaultValue.kind === "runtimeValue") {
    switch (defaultValue.value) {
      case "now":
        return "If not specified, the current time is used.";
      case "uuid":
        return "If not specified, a new UUID is generated.";
    }
  }

  const literal = defaultValue;
  let value = <string>literal.literal;
  switch (literal.type.kind) {
    case "constant":
      if ((<go.ConstantValue>literal.literal)?.kind === "constantValue") {
        value = (<go.ConstantValue>literal.literal).name;
      } else if (literal.type.type === "string") {
        value = `${literal.type.name}("${<string>literal.literal}")`;
      } else {
        value = `${literal.type.name}(${<string>literal.literal})`;
      }
      break;
    case "string":
      value = `"${value}"`;
      break;
  }
  return `The default value is ${value}.`;
}

/**
 * returns true if the type is an extensible enum (i.e. an enum or union-as-enum
 * with isFixed === false). nullable wrappers are unwrapped before the check.
 */
export function isExtensibleEnum(type: tcgc.SdkType): boolean {
  if (type.kind === "nullable") {
    return isExtensibleEnum(type.type);
  }
  return type.kind === "enum" && !type.isFixed;
}

/**
 * returns the effective Go name for a tcgc item that may carry an isExactName marker.
 * when isExactName is true (set by the tsp exact() function on @clientName), the name
 * (with any provided suffix appended verbatim) is honored as-authored apart from the
 * first character, whose casing must still obey Go's export rules: unexported/parameter
 * identifiers (lowerFirst, or access "internal" when lowerFirst is undefined) are lower-cased
 * while exported ones are upper-cased. otherwise the name (with any provided suffix appended)
 * is canonicalized via naming.ensureNameCase(), with lowerFirst optionally lowercasing the
 * first character for unexported/parameter identifiers.
 */
export function getEffectiveName(
  src: { name: string; isExactName?: boolean; access?: tcgc.AccessFlags },
  lowerFirst?: boolean,
  suffix?: string,
): string {
  const name = suffix ? `${src.name}${suffix}` : src.name;
  if (src.isExactName) {
    // exact names are honored as-authored, but Go's export rules still dictate
    // the first character's casing.
    if (lowerFirst ?? src.access === "internal") {
      return naming.uncapitalize(name);
    }
    // NOTE: for exact names, we don't want to use naming.ensureNameCase() because it will
    // apply additional transformations (e.g. acronym upper-casing) that would violate the
    // "exact" contract. Go only exports identifiers that begin with an upper-case letter,
    // so strip any leading non-letter characters (e.g. '_', digits) before upper-casing.
    const exportable = name.replace(/^[^\p{L}]+/u, "");
    if (exportable.length === 0) {
      return name;
    }
    return exportable.charAt(0).toUpperCase() + exportable.slice(1);
  }
  return naming.ensureNameCase(name, lowerFirst);
}

/** returns true if model is a TypeSpec.Http.File type */
export function isHttpFileType(model: tcgc.SdkModelType): boolean {
  // we use startsWith('file') as there might be multiple
  // instances with different suffixes (e.g. File1, File2, etc)
  return (
    model.namespace.toLowerCase() === "typespec.http" && model.name.toLowerCase().startsWith("file")
  );
}

// aggregate the properties from the provided type and its parent types.
// this includes any inherited additional properties.
// origins maps each property to the base-most property it overrides (or itself).
export function aggregateProperties(
  sdkContext: tcgc.SdkContext,
  model: tcgc.SdkModelType,
): {
  props: Array<tcgc.SdkModelPropertyType>;
  addlProps?: tcgc.SdkType;
  origins: Map<tcgc.SdkModelPropertyType, tcgc.SdkModelPropertyType>;
} {
  const allProps = new Array<tcgc.SdkModelPropertyType>();
  const origins = new Map<tcgc.SdkModelPropertyType, tcgc.SdkModelPropertyType>();
  for (const prop of model.properties) {
    if (tcgc.isHttpMetadata(sdkContext, prop)) {
      continue;
    }
    allProps.push(prop);
    origins.set(prop, prop);
  }

  let addlProps = model.additionalProperties;
  let parent = model.baseModel;
  while (parent) {
    for (const parentProp of parent.properties) {
      if (tcgc.isHttpMetadata(sdkContext, parentProp)) {
        continue;
      }
      // a subtype can override a property with a different client name (e.g. @@clientName on
      // the subtype's discriminator), so match on the declared TypeSpec name first. this is how
      // the compiler identifies overrides (see getOverriddenProperty in @typespec/compiler).
      // __raw is used only as an identity key as tcgc doesn't expose the overridden property.
      // TODO: https://github.com/Azure/typespec-azure/issues/6340
      const exists =
        allProps.find(
          (p) =>
            p.__raw !== undefined &&
            parentProp.__raw !== undefined &&
            p.__raw.name === parentProp.__raw.name,
        ) ?? allProps.find((p) => p.name === parentProp.name);
      if (exists) {
        // don't add the duplicate. the TS compiler has better enforcement than OpenAPI
        // to ensure that duplicate fields with different types aren't added.
        origins.set(exists, parentProp);
        continue;
      }
      allProps.push(parentProp);
      origins.set(parentProp, parentProp);
    }
    // if we haven't found additional properties yet and the parent has it, use it
    if (!addlProps && parent.additionalProperties) {
      addlProps = parent.additionalProperties;
    }
    parent = parent.baseModel;
  }
  return { props: allProps, addlProps: addlProps, origins: origins };
}
