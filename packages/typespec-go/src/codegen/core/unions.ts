/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as go from "../../codemodel/index.js";
import { CodegenError } from "./errors.js";
import * as helpers from "./helpers.js";
import { ImportManager } from "./imports.js";

/** the union types content to emit */
export interface Unions {
  /** content for unions.go */
  types: string;

  /** content for unions_serde.go */
  serde: string;
}

/**
 * creates the content for unions.go and unions_serde.go files.
 * if the package contains no union types, undefined is returned.
 *
 * @param pkg contains the package content
 * @returns the text for the files or undefined
 */
export function generateUnions(pkg: go.PackageContent): Unions | undefined {
  if (pkg.unions.length === 0) {
    return undefined;
  }

  const indent = new helpers.Indentation();
  const imports = new ImportManager(pkg);

  const typeDefs = generateUnionTypes(pkg.unions, imports, indent);
  let text = helpers.contentPreamble(pkg);
  text += imports.text();
  text += typeDefs;

  return {
    types: text,
    serde: generateUnionsSerde(pkg),
  };
}

/**
 * creates the union type definitions
 *
 * @param goUnions the union types to emit
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the text for the union type definitions
 */
function generateUnionTypes(
  goUnions: Array<go.UnionStruct>,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  let text = "";
  for (const goUnion of goUnions) {
    // the adapter has already prefixed the union's docs with its name
    text += helpers.formatDocComment(goUnion.docs);
    text += `type ${goUnion.name} struct {\n`;
    indent.push();
    for (const field of helpers.getUnionFields(goUnion)) {
      imports.addForType(field.type);
      text += helpers.formatDocCommentWithPrefix(field.name, field.docs);
      text += `${indent.get()}${field.name} ${go.getTypeDeclaration(field.type, goUnion.pkg)}\n`;
    }
    text += `${indent.pop().get()}}\n\n`;
  }

  return text;
}

/**
 * creates the un/marshalling implementations
 *
 * @param pkg contains the package content
 * @returns the un/marshalling methods
 */
function generateUnionsSerde(pkg: go.PackageContent): string {
  const indent = new helpers.Indentation();
  const imports = new ImportManager(pkg);

  const sse = generateSerdeSseType(pkg.unions, imports, indent);
  const sum = generateSerdeSumType(pkg.unions, imports, indent);
  let content = sse.content + sum.content;
  if (sse.emitProbe || sum.emitProbe) {
    content += jsonKindProbe;
  }
  if (sse.emitFloat || sum.emitFloat) {
    content += jsonNumberIsFloat;
  }
  if (sse.emitRequired || sum.emitRequired) {
    content += hasRequiredFields;
  }
  if (sse.emitLiteral || sum.emitLiteral) {
    content += hasLiteralValue;
  }

  let text = helpers.contentPreamble(pkg);
  text += imports.text();
  text += content;

  return text;
}

/**
 * creates the JSON un/marshalling implementations for unions used as sum types
 *
 * @param unions the union types to inspect
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the generated content and flags indicating which JSON helpers are needed
 */
function generateSerdeSumType(
  unions: Array<go.UnionStruct>,
  imports: ImportManager,
  indent: helpers.Indentation,
): unmarshalInfo {
  let emitProbe = false;
  let emitFloat = false;
  let emitRequired = false;
  let emitLiteral = false;

  let content = "";
  for (const goUnion of unions) {
    if (!(goUnion.usage & go.UnionStructFlags.SumType)) {
      continue;
    }

    imports.add("encoding/json");
    imports.add("fmt");
    content += generateMarshalJson(goUnion, indent);
    const result = generateUnmarshalJson(goUnion, indent);
    content += result.content;
    // an object-only union whose variants always match (e.g. via a fallback) has no error branch
    if (result.content.includes("errors.New(")) {
      imports.add("errors");
    }

    // don't overwrite an existing true with false
    emitProbe = emitProbe ? true : result.emitProbe;
    emitFloat = emitFloat ? true : result.emitFloat;
    emitRequired = emitRequired ? true : result.emitRequired;
    emitLiteral ||= result.emitLiteral;
  }

  return { content, emitProbe, emitFloat, emitRequired, emitLiteral };
}

/**
 * creates the MarshalJSON method for the specified union type
 *
 * @param goUnion the type for which to emit the method
 * @param indent the indentation helper currently in scope
 * @returns the text for the MarshalJSON method
 */
function generateMarshalJson(goUnion: go.UnionStruct, indent: helpers.Indentation): string {
  const receiver = getReceiverName(goUnion);
  let text = `func (${receiver} ${goUnion.name}) MarshalJSON() ([]byte, error) {\n`;
  text += `${indent.get()}var val any\n`;
  text += `${indent.get()}set := 0\n`;

  // check each field for nil, if it's not nil, assign it to val and increment set count
  for (const field of goUnion.fields) {
    text += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: `${receiver}.${field.name} != nil`,
      body: (indent) => {
        let controlBlock = `${indent.get()}val = ${receiver}.${field.name}\n`;
        controlBlock += `${indent.get()}set++\n`;
        return controlBlock;
      },
    })}\n`;
  }

  // switch on the number of fields set.
  // 0 - return an error stating no fields were set
  // 1 - marshal the value
  // more than 1 - return an error stating only one field can be set
  text += `${indent.get()}${helpers.buildSwitchCase(
    indent,
    "set",
    [
      {
        expression: "0",
        clause: (indent) =>
          `${indent.get()}return nil, fmt.Errorf("%T has no value", ${receiver})\n`,
      },
      {
        expression: "1",
        clause: (indent) => `${indent.get()}return json.Marshal(val)\n`,
      },
    ],
    {
      clause: (indent) =>
        `${indent.get()}return nil, fmt.Errorf("set only one field in %T", ${receiver})\n`,
    },
  )}`;

  text += "}\n\n";
  return text;
}

/** the unmarshal content to emit */
interface unmarshalInfo {
  content: string;
  emitFloat: boolean;
  emitProbe: boolean;
  emitRequired: boolean;
  emitLiteral: boolean;
}

/**
 * creates the UnmarshalJSON method for the specified union type.
 *
 * mixed types e.g. string, number, array, object - requires jsonKind probe, might require jsonNumberIsFloat
 * mixed objects e.g. Cat, Dog, Snake, Record<T>  - requires hasRequiredFields, no jsonKind prob
 *
 * note that homogenous scalar types get folded into an enum by tcgc
 * so we don't have to handle that case.  e.g. "1 | 2 | 3.14" will be
 * an enum type handled by the standard un/marshalling logic.
 *
 * if goUnion contains mixed types then emit probe + switch/case for jsonKind
 *   if there are mixed JSON numbers, collapse into single "case jsonNumber:"
 * if goUnion contains mixed object types then "else" clause unmarshals into the Record<T>
 *   if this is in mixed types case, collapse into single "case jsonObject:"
 *
 * @param goUnion the type for which to emit the method
 * @param indent the indentation helper currently in scope
 * @returns the text for the UnmarshalJSON method and true/false if the JSON probe helper code should be emitted
 */
function generateUnmarshalJson(
  goUnion: go.UnionStruct,
  indent: helpers.Indentation,
): unmarshalInfo {
  const receiver = getReceiverName(goUnion);
  let text = `func (${receiver} *${goUnion.name}) UnmarshalJSON(data []byte) (err error) {\n`;
  text += `${indent.get()}defer func() {\n`;
  text += `${indent.push().get()}${helpers.buildIfBlock(indent, {
    condition: "err != nil",
    body: (indent) =>
      `${indent.get()}err = fmt.Errorf("unmarshalling type %T: %s", ${receiver}, err.Error())\n`,
  })}\n`;
  text += `${indent.pop().get()}}()\n`;
  const mixedTypes = getForMixedTypes(goUnion);
  if (mixedTypes) {
    text += `${indent.get()}${helpers.buildSwitchCase(
      indent,
      "probeJSONKind(data)",
      mixedTypes.cases,
      {
        clause: (indent) => `${indent.get()}err = errors.New("unexpected JSON token")\n`,
      },
    )}`;
  } else {
    text += generateUnmarshalObjects(goUnion, indent);
  }

  text += `${indent.get()}return\n`;
  text += "}\n\n";

  return {
    content: text,
    emitFloat: mixedTypes ? mixedTypes.emitFloat : false,
    emitProbe: mixedTypes ? true : false,
    emitRequired: mixedTypes ? mixedTypes.emitRequired : hasProbeFields(goUnion.fields),
    emitLiteral: mixedTypes ? mixedTypes.emitLiteral : hasLiteralFields(goUnion.fields),
  };
}

/**
 * generates the unmarshalling code for JSON objects.
 * this includes typed and untyped objects i.e. Record<T>.
 *
 * @param goUnion the type for which to emit the code
 * @param indent the indentation helper currently in scope
 * @returns the text for unmarshalling JSON objects
 */
function generateUnmarshalObjects(goUnion: go.UnionStruct, indent: helpers.Indentation): string {
  // this is a union of object types e.g. Cat | Dog | Record<T>
  const receiver = getReceiverName(goUnion);
  let text = `${indent.get()}var rawMsg map[string]json.RawMessage\n`;
  text += `${indent.get()}${helpers.buildIfBlock(indent, {
    condition: "err = json.Unmarshal(data, &rawMsg); err != nil",
    body: (indent) => `${indent.get()}return\n`,
  })}\n`;

  text += generateObjectMatch(
    goUnion,
    groupJsonObjects(goUnion.fields),
    indent,
    (field, indent) => generateUnmarshalVariant(receiver, field, indent),
    (indent) => `${indent.get()}err = errors.New("could not determine variant")\n`,
  );
  return text;
}

/**
 * generates the statement that unmarshals the JSON into the specified variant.
 * discriminated types, and slices/maps of them, are decoded by their interface's unmarshaller.
 *
 * @param receiver the name of the union's receiver
 * @param field the variant into which the JSON is unmarshalled
 * @param indent the indentation helper currently in scope
 * @returns the text for the statement
 */
function generateUnmarshalVariant(
  receiver: string,
  field: go.UnionField,
  indent: helpers.Indentation,
): string {
  if (helpers.recursiveUnwrapMapSlice(field.type).kind === "interface") {
    return `${indent.get()}${receiver}.${field.name}, err = ${helpers.getDiscriminatorUnmarshallerName(field.type)}(data)\n`;
  }
  return `${indent.get()}err = json.Unmarshal(data, &${receiver}.${field.name})\n`;
}

/**
 * generates the unmarshalling code for a JSON string when multiple variants are strings.
 * string literal variants are matched first, followed by the known values of enum variants.
 * any other value is unmarshalled into the string variant, else the first enum variant.
 *
 * @param goUnion the type for which to emit the code
 * @param fields the variants that are unmarshalled from a JSON string
 * @param indent the indentation helper currently in scope
 * @returns the text for unmarshalling JSON strings
 */
function generateUnmarshalStrings(
  goUnion: go.UnionStruct,
  fields: Array<go.UnionField>,
  indent: helpers.Indentation,
): string {
  const receiver = getReceiverName(goUnion);
  const unmarshal = (field: go.UnionField) => (indent: helpers.Indentation) =>
    `${indent.get()}err = json.Unmarshal(data, &${receiver}.${field.name})\n`;

  // a value can only be matched by one case, the first variant to claim it wins
  const claimed = new Set<string>();
  const cases = new Array<helpers.caseStatement>();
  const addCase = (field: go.UnionField, values: Array<unknown>) => {
    const unclaimed = new Array<string>();
    for (const value of values.map((value) => String(value))) {
      // also skips duplicate values within the same variant (e.g. enum members with the same value)
      if (!claimed.has(value)) {
        claimed.add(value);
        unclaimed.push(value);
      }
    }
    if (unclaimed.length === 0) {
      return;
    }
    cases.push({
      expression: unclaimed.map((value) => helpers.formatGoStringLiteral(value)).join(", "),
      clause: unmarshal(field),
    });
  };

  const fallback =
    fields.find((field) => go.unwrapPtr(field.type).kind === "string") ??
    fields.find((field) => go.unwrapPtr(field.type).kind === "constant");

  for (const field of fields) {
    const type = go.unwrapPtr(field.type);
    if (type.kind === "literal") {
      addCase(field, [getLiteralWireValue(type)]);
    }
  }
  for (const field of fields) {
    const type = go.unwrapPtr(field.type);
    // the fallback receives its known values via the default case
    if (type.kind === "constant" && field !== fallback) {
      addCase(
        field,
        type.values.map((value) => value.value),
      );
    }
  }

  const jsonStr = "jsonStr";
  let text = `${indent.get()}var ${jsonStr} string\n`;
  text += `${indent.get()}${helpers.buildIfBlock(indent, {
    condition: `err = json.Unmarshal(data, &${jsonStr}); err != nil`,
    body: (indent) => `${indent.get()}return\n`,
  })}\n`;
  text += `${indent.get()}${helpers.buildSwitchCase(indent, jsonStr, cases, {
    clause: fallback
      ? unmarshal(fallback)
      : (indent) => `${indent.get()}err = errors.New("could not determine variant")\n`,
  })}`;
  return text;
}

/**
 * generates the unmarshalling code for a JSON array when multiple variants are slices.
 * the variant is chosen by the JSON kind of the array's first non-null element. when multiple
 * variants contain JSON objects, that element is matched like an object variant
 * (e.g. by its discriminator value). an empty or all-null array matches any variant so it's
 * unmarshalled into the first one whose elements can be null, else the first one.
 *
 * @param goUnion the type for which to emit the code
 * @param fields the variants that are unmarshalled from a JSON array
 * @param indent the indentation helper currently in scope
 * @returns the text for unmarshalling JSON arrays
 */
function generateUnmarshalArrays(
  goUnion: go.UnionStruct,
  fields: Array<go.UnionField>,
  indent: helpers.Indentation,
): string {
  const receiver = getReceiverName(goUnion);
  const fieldsByKind = new Map<string, Array<go.UnionField>>();
  for (const field of fields) {
    const elementKind = getJsonArrayElementProbeKind(field.type);
    const kindFields = elementKind ? (fieldsByKind.get(elementKind) ?? []) : [];
    // only elements that are JSON objects can be told apart by their content
    if (!elementKind || (kindFields.length > 0 && elementKind !== "jsonObject")) {
      throw new CodegenError(
        "UnsupportedTsp",
        `union ${goUnion.name} has multiple slice variants whose elements can't be distinguished`,
      );
    }
    kindFields.push(field);
    fieldsByKind.set(elementKind, kindFields);
  }

  const cases = new Array<helpers.caseStatement>();
  for (const [elementKind, kindFields] of fieldsByKind) {
    if (kindFields.length === 1) {
      cases.push({
        expression: elementKind,
        clause: (indent) => generateUnmarshalVariant(receiver, kindFields[0], indent),
      });
      continue;
    }
    cases.push({
      expression: elementKind,
      clause: (indent) => {
        let text = `${indent.get()}var rawMsg map[string]json.RawMessage\n`;
        text += `${indent.get()}${helpers.buildIfBlock(indent, {
          condition: "err = json.Unmarshal(element, &rawMsg); err != nil",
          body: (indent) => `${indent.get()}return\n`,
        })}\n`;
        text += generateObjectMatch(
          goUnion,
          groupJsonObjects(kindFields, getSliceElementType),
          indent,
          (field, indent) => generateUnmarshalVariant(receiver, field, indent),
          (indent) => `${indent.get()}err = errors.New("could not determine variant")\n`,
          getSliceElementType,
        );
        return text;
      },
    });
  }
  cases.sort((a, b) => helpers.sortAscending(a.expression, b.expression));

  let text = `${indent.get()}var elements []json.RawMessage\n`;
  text += `${indent.get()}${helpers.buildIfBlock(indent, {
    condition: "err = json.Unmarshal(data, &elements); err != nil",
    body: (indent) => `${indent.get()}return\n`,
  })}\n`;
  // null elements don't identify the variant so the first non-null element is probed
  text += `${indent.get()}var element json.RawMessage\n`;
  text += `${indent.get()}for _, each := range elements {\n`;
  text += `${indent.push().get()}${helpers.buildIfBlock(indent, {
    condition: "probeJSONKind(each) != jsonNull",
    body: (indent) => `${indent.get()}element = each\n${indent.get()}break\n`,
  })}\n`;
  text += `${indent.pop().get()}}\n`;
  // an empty or all-null array matches any variant, so prefer one whose elements can be null
  const emptyTarget = fields.find((field) => getSliceElementType(field).kind === "ptr") ?? fields[0];
  text += `${indent.get()}${helpers.buildIfBlock(indent, {
    condition: "element == nil",
    body: (indent) =>
      `${generateUnmarshalVariant(receiver, emptyTarget, indent)}${indent.get()}return\n`,
  })}\n`;
  text += `${indent.get()}${helpers.buildSwitchCase(indent, "probeJSONKind(element)", cases, {
    clause: (indent) => `${indent.get()}err = errors.New("could not determine variant")\n`,
  })}`;
  return text;
}

/**
 * returns the element type of a slice variant
 *
 * @param field the slice variant
 * @returns the slice's element type, or the variant's type if it isn't a slice
 */
function getSliceElementType(field: go.UnionField): go.WireType {
  return field.type.kind === "slice" ? field.type.itemType : field.type;
}

/**
 * returns the jsonKind value for the elements of a slice variant
 *
 * @param variantType the slice variant to inspect
 * @returns the constant value or undefined if the elements' JSON kind can't be determined
 */
function getJsonArrayElementProbeKind(variantType: go.UnionVariantType): string | undefined {
  if (variantType.kind !== "slice") {
    return undefined;
  }
  const elementType = go.unwrapPtr(variantType.itemType);
  return go.isUnionVariantType(elementType) ? getJsonProbeKindForType(elementType) : undefined;
}

/**
 * creates the conditional logic for matching JSON object variants.
 * models are probed for literal values and field presence, with a map as the fallback.
 *
 * @param goUnion the union type containing the variants
 * @param jsonObjects the ordered object variants to match, with any map last
 * @param indent the indentation helper currently in scope
 * @param onMatch creates the content for a matching variant
 * @param onNoMatch creates the content when no variant matches and there is no map fallback
 * @param getType returns each variant's wire payload type, defaulting to its field type
 * @param requiredOnly omit optional fields for SSE payload matching, retaining JSON value shape probes otherwise
 * @returns the text for the conditional logic
 */
function generateObjectMatch(
  goUnion: go.UnionStruct,
  jsonObjects: Array<go.UnionField>,
  indent: helpers.Indentation,
  onMatch: (field: go.UnionField, indent: helpers.Indentation) => string,
  onNoMatch: (indent: helpers.Indentation) => string,
  getType: (field: go.UnionField) => go.WireType = (field) => field.type,
  requiredOnly: boolean = false,
): string {
  // the codegen below assumes at most one map variant, which it treats
  // as the fallback. a union with multiple maps (e.g. Foo | Record<int32>
  // | Record<string>) would generate incorrect code, so fail instead.
  if (jsonObjects.filter((field) => getType(field).kind === "map").length > 1) {
    throw new CodegenError(
      "UnsupportedTsp",
      `union ${goUnion.name} has multiple map variants which is not supported`,
    );
  }

  const fallback = getObjectFallback(jsonObjects, getType);
  const candidates = jsonObjects.filter((field) => getType(field).kind !== "map");
  if (fallback && candidates[candidates.length - 1] === fallback) {
    // the fallback receives the object regardless so it doesn't need its own condition
    candidates.pop();
  }
  if (candidates.length === 0) {
    return fallback ? onMatch(fallback, indent) : onNoMatch(indent);
  }

  let ifBlock: helpers.ifBlock = { condition: "", body: () => "" };
  const elseIfBlocks = new Array<helpers.ifBlock>();
  for (let i = 0; i < candidates.length; ++i) {
    const field = candidates[i];
    const type = getType(field);

    let condition: string;
    if (type.kind === "interface") {
      condition = getInterfaceMatchCondition(goUnion, type, jsonObjects, getType, requiredOnly);
    } else {
      const model = getObjectModel(type);
      if (!model) {
        // we already validated this earlier. however it lets
        // the compiler treat field.type as a model type.
        throw new CodegenError("InternalError", `unexpected union type ${type.kind}`);
      }
      condition = getModelMatchCondition(goUnion, model, jsonObjects, getType, requiredOnly);
    }
    const body = (indent: helpers.Indentation) => onMatch(field, indent);
    if (i === 0) {
      ifBlock = {
        condition: condition,
        body: body,
      };
    } else {
      elseIfBlocks.push({
        condition: condition,
        body: body,
      });
    }
  }

  const elseBlock: helpers.elseBlock = {
    body: fallback ? (indent) => onMatch(fallback, indent) : onNoMatch,
  };

  return `${indent.get()}${helpers.buildIfBlock(indent, ifBlock, elseIfBlocks, elseBlock)}\n`;
}

/**
 * creates the condition that matches a JSON object to the specified model
 *
 * @param goUnion the union type containing the variants
 * @param model the model to match
 * @param jsonObjects the object variants within the union
 * @param getType returns each variant's wire payload type
 * @param requiredOnly omit optional fields for SSE payload matching
 * @returns the text for the condition
 */
function getModelMatchCondition(
  goUnion: go.UnionStruct,
  model: go.Model | go.PolymorphicModel,
  jsonObjects: Array<go.UnionField>,
  getType: (field: go.UnionField) => go.WireType,
  requiredOnly: boolean,
): string {
  const conditions = getLiteralFields(model).map((modelField) => {
    const literal = go.unwrapPtr(modelField.type);
    if (literal.kind !== "literal") {
      throw new CodegenError("InternalError", `expected literal for ${modelField.name}`);
    }
    return formatHasLiteralValue(goUnion, modelField.serializedName, literal);
  });
  if (model.kind === "polymorphicModel") {
    conditions.unshift(
      formatHasLiteralValue(
        goUnion,
        model.interface.discriminatorField,
        getDiscriminatorValue(model),
      ),
    );
  }
  // a discriminator value that's unique within the union identifies the subtype
  // so field presence isn't probed. otherwise fall back to probing the shape.
  if (model.kind === "model" || !isUniquelyDiscriminated(model, jsonObjects, getType)) {
    const probeFields = getJsonFieldsForProbe(model, requiredOnly);
    const probeArgs = ["rawMsg", ...probeFields].join(", ");
    conditions.push(
      requiredOnly && probeFields.length === 0
        ? "rawMsg != nil"
        : `hasRequiredFields(${probeArgs})`,
    );
  }
  return conditions.join(" && ");
}

/**
 * creates the condition that matches a JSON object to the specified discriminated type.
 * the object matches when its discriminator contains the value of any known subtype.
 * when another variant can carry one of those values, the base model's shape is also probed.
 *
 * @param goUnion the union type containing the variant
 * @param iface the interface for the discriminated type
 * @param jsonObjects the object variants within the union
 * @param getType returns each variant's wire payload type
 * @param requiredOnly omit optional fields for SSE payload matching
 * @returns the text for the condition
 */
function getInterfaceMatchCondition(
  goUnion: go.UnionStruct,
  iface: go.Interface,
  jsonObjects: Array<go.UnionField>,
  getType: (field: go.UnionField) => go.WireType,
  requiredOnly: boolean,
): string {
  const values = getInterfaceDiscriminatorValues(iface);
  if (values.length === 0) {
    // a base type without subtypes can only be identified by its discriminator's presence
    return `hasRequiredFields(rawMsg, ${JSON.stringify(iface.discriminatorField)})`;
  }
  const condition = values
    .map((value) => formatHasLiteralValue(goUnion, iface.discriminatorField, value))
    .join(" || ");
  if (!iface.rootType || isInterfaceUniquelyDiscriminated(iface, jsonObjects, getType)) {
    return condition;
  }
  const probeFields = getJsonFieldsForProbe(iface.rootType, requiredOnly);
  const probe = `hasRequiredFields(${["rawMsg", ...probeFields].join(", ")})`;
  return values.length > 1 ? `(${condition}) && ${probe}` : `${condition} && ${probe}`;
}

/**
 * determines if no other variant can carry any of the interface's discriminator values
 *
 * @param iface the interface to inspect
 * @param fields the object variants within the union
 * @param getType returns each variant's wire payload type
 * @returns true if the discriminator values identify the interface
 */
function isInterfaceUniquelyDiscriminated(
  iface: go.Interface,
  fields: Array<go.UnionField>,
  getType: (field: go.UnionField) => go.WireType,
): boolean {
  return getInterfaceDiscriminatorValues(iface).every((value) =>
    isDiscriminatorValueUnique(
      iface.discriminatorField,
      getLiteralWireValue(value),
      iface,
      fields,
      getType,
    ),
  );
}

/**
 * returns the distinct discriminator values of the interface's known subtypes
 *
 * @param iface the interface to inspect
 * @returns the discriminator values
 */
function getInterfaceDiscriminatorValues(iface: go.Interface): Array<go.Literal> {
  const seen = new Set<unknown>();
  const values = new Array<go.Literal>();
  for (const possibleType of iface.possibleTypes) {
    const value = getDiscriminatorValue(possibleType);
    const wireValue = getLiteralWireValue(value);
    if (!seen.has(wireValue)) {
      seen.add(wireValue);
      values.push(value);
    }
  }
  return values;
}

/**
 * creates the condition that checks if a JSON object's field contains a literal value
 *
 * @param goUnion the union type containing the variant
 * @param fieldName the serialized name of the field to check
 * @param literal the expected value
 * @returns the text for the condition
 */
function formatHasLiteralValue(
  goUnion: go.UnionStruct,
  fieldName: string,
  literal: go.Literal,
): string {
  return `hasLiteralValue[${go.getTypeDeclaration(literal.type, goUnion.pkg)}](rawMsg, ${JSON.stringify(fieldName)}, ${helpers.formatLiteralValue(literal, false)})`;
}

/**
 * returns the variant that receives a JSON object that matches no other variant.
 * a map is preferred, followed by a discriminated type with a base model, which
 * receives any discriminator value that's unknown to the union.
 *
 * @param jsonObjects the ordered object variants, with any map last
 * @param getType returns each variant's wire payload type
 * @returns the fallback variant or undefined if there isn't one
 */
function getObjectFallback(
  jsonObjects: Array<go.UnionField>,
  getType: (field: go.UnionField) => go.WireType,
): go.UnionField | undefined {
  const last = jsonObjects[jsonObjects.length - 1];
  if (getType(last).kind === "map") {
    return last;
  }
  const withBase = jsonObjects.filter((field) => {
    const type = getType(field);
    return type.kind === "interface" && type.rootType !== undefined;
  });
  // with more than one base type, there's no way to choose between them
  return withBase.length === 1 ? withBase[0] : undefined;
}

/**
 * returns the model for a JSON object variant
 *
 * @param type the variant's wire payload type
 * @returns the model or undefined if the type isn't a model or pointer-to-model
 */
function getObjectModel(type: go.WireType): go.Model | go.PolymorphicModel | undefined {
  if (go.isPtr(type, "model", "polymorphicModel")) {
    return type.ptrType;
  }
  // slice elements can be held by value
  return type.kind === "model" || type.kind === "polymorphicModel" ? type : undefined;
}

/**
 * returns the required string and scalar literal fields used to identify a model
 *
 * @param model the model to inspect
 * @returns the fields with literal constraints that can be probed in JSON
 */
function getLiteralFields(model: go.Model | go.PolymorphicModel): Array<go.ModelField> {
  return model.fields.filter((field) => {
    const type = go.unwrapPtr(field.type);
    return (
      field.annotations.required &&
      // the subtype's discriminator is matched separately via the model's discriminator value.
      // discriminators inherited from an enclosing hierarchy are retained as literal checks.
      !(
        model.kind === "polymorphicModel" &&
        field.serializedName === model.interface.discriminatorField
      ) &&
      type.kind === "literal" &&
      (type.type.kind === "string" || type.type.kind === "scalar")
    );
  });
}

/**
 * returns the number of literal values used to match a model, including any discriminator value
 *
 * @param model the model to inspect
 * @returns the count of literal values probed in JSON
 */
function getMatchLiteralCount(model: go.Model | go.PolymorphicModel): number {
  return getLiteralFields(model).length + (model.kind === "polymorphicModel" ? 1 : 0);
}

/**
 * determines if any variant's payload is a model with probeable literal fields
 *
 * @param fields the variants to inspect
 * @param getType returns each variant's wire payload type, defaulting to its field type
 * @returns true if any payload model is a discriminated subtype or has required string or scalar literal fields
 */
function hasLiteralFields(
  fields: Array<go.UnionField>,
  getType: (field: go.UnionField) => go.WireType = (field) => field.type,
): boolean {
  return fields.some((field) => {
    const type = getType(field);
    if (type.kind === "interface") {
      return type.possibleTypes.length > 0;
    }
    const model = getObjectModel(type);
    return (
      model !== undefined &&
      (model.kind === "polymorphicModel" || getLiteralFields(model).length > 0)
    );
  });
}

/**
 * determines if matching the variants requires probing for field presence
 *
 * @param fields the object variants to inspect
 * @param getType returns each variant's wire payload type, defaulting to its field type
 * @returns true if any payload model isn't identified by a unique discriminator value
 */
function hasProbeFields(
  fields: Array<go.UnionField>,
  getType: (field: go.UnionField) => go.WireType = (field) => field.type,
): boolean {
  return fields.some((field) => {
    const type = getType(field);
    if (type.kind === "interface") {
      return (
        type.possibleTypes.length === 0 ||
        (type.rootType !== undefined && !isInterfaceUniquelyDiscriminated(type, fields, getType))
      );
    }
    const model = getObjectModel(type);
    return (
      model?.kind === "model" ||
      (model?.kind === "polymorphicModel" && !isUniquelyDiscriminated(model, fields, getType))
    );
  });
}

/**
 * returns the discriminator value of a discriminated subtype
 *
 * @param model the subtype to inspect
 * @returns the discriminator value
 */
function getDiscriminatorValue(model: go.PolymorphicModel): go.Literal {
  if (!model.discriminatorValue) {
    throw new CodegenError("InternalError", `missing discriminator value for ${model.name}`);
  }
  return model.discriminatorValue;
}

/**
 * determines if no other variant can share the subtype's discriminator field and value.
 * discriminator values are only unique within a hierarchy, so subtypes from different
 * hierarchies, or models with a literal or untyped field of the same name, can collide.
 *
 * @param model the subtype to inspect
 * @param fields the object variants within the union
 * @param getType returns each variant's wire payload type
 * @returns true if the discriminator identifies the subtype
 */
function isUniquelyDiscriminated(
  model: go.PolymorphicModel,
  fields: Array<go.UnionField>,
  getType: (field: go.UnionField) => go.WireType,
): boolean {
  return isDiscriminatorValueUnique(
    model.interface.discriminatorField,
    getLiteralWireValue(getDiscriminatorValue(model)),
    model,
    fields,
    getType,
  );
}

/**
 * determines if no variant other than self can carry the discriminator field and value
 *
 * @param discriminatorField the serialized name of the discriminator field
 * @param value the discriminator's wire value
 * @param self the variant type that owns the value
 * @param fields the object variants within the union
 * @param getType returns each variant's wire payload type
 * @returns true if the discriminator value identifies self
 */
function isDiscriminatorValueUnique(
  discriminatorField: string,
  value: unknown,
  self: go.WireType,
  fields: Array<go.UnionField>,
  getType: (field: go.UnionField) => go.WireType,
): boolean {
  return !fields.some((field) => {
    const type = getType(field);
    if (type.kind === "interface") {
      if (type === self) {
        return false;
      } else if (type.discriminatorField === discriminatorField) {
        return getInterfaceDiscriminatorValues(type).some(
          (other) => getLiteralWireValue(other) === value,
        );
      }
      // a different hierarchy can still have an ordinary field with the same name
      const models = type.rootType ? [type.rootType, ...type.possibleTypes] : type.possibleTypes;
      return models.some((model) => canFieldCarryValue(model, discriminatorField, value));
    }
    const other = getObjectModel(type);
    if (!other || other === self) {
      return false;
    }
    if (
      other.kind === "polymorphicModel" &&
      other.interface.discriminatorField === discriminatorField
    ) {
      return getLiteralWireValue(getDiscriminatorValue(other)) === value;
    }
    return canFieldCarryValue(other, discriminatorField, value);
  });
}

/**
 * determines if the model has a field with the specified name that can contain the value
 *
 * @param model the model to inspect
 * @param fieldName the serialized name of the field
 * @param value the wire value
 * @returns true if the field exists and isn't a literal with a different value
 */
function canFieldCarryValue(
  model: go.Model | go.PolymorphicModel,
  fieldName: string,
  value: unknown,
): boolean {
  const field = model.fields.find((f) => f.serializedName === fieldName);
  if (!field) {
    return false;
  }
  // only a field with a different literal value can't carry the value
  const fieldType = go.unwrapPtr(field.type);
  return fieldType.kind !== "literal" || getLiteralWireValue(fieldType) === value;
}

/**
 * returns the value of a literal as it appears on the wire.
 * constants from different enums can share a value, so their names aren't compared.
 *
 * @param literal the literal to inspect
 * @returns the wire value
 */
function getLiteralWireValue(literal: go.Literal): unknown {
  return (<go.ConstantValue>literal.literal)?.kind === "constantValue"
    ? (<go.ConstantValue>literal.literal).value
    : literal.literal;
}

/**
 * returns the JSON field names used to probe if the JSON contains the target object.
 * JSON value unions use optional fields as shape discriminators. SSE payloads only probe required fields.
 *
 * @param model the model from which to select the probing fields
 * @param requiredOnly omit optional fields for SSE payload matching
 * @returns the list of field names
 */
function getJsonFieldsForProbe(
  model: go.Model | go.PolymorphicModel,
  requiredOnly: boolean,
): Array<string> {
  const fields = requiredOnly
    ? model.fields.filter((field) => field.annotations.required)
    : model.fields;
  return fields.slice(0, 4).map((field) => JSON.stringify(field.serializedName));
}

/** info for emitting mixed types */
interface mixedTypesInfo {
  cases: Array<helpers.caseStatement>;
  emitFloat: boolean;
  emitRequired: boolean;
  emitLiteral: boolean;
}

/**
 * determines if the union is a combination of mixed types.
 * if the union doesn't contain mixed types, undefined is returned.
 * e.g. number | object | string
 *
 * @param goUnion the type to inspect
 * @returns the mixedTypesInfo for the union or undefined
 */
function getForMixedTypes(goUnion: go.UnionStruct): mixedTypesInfo | undefined {
  const groupedObjects = groupJsonObjects(goUnion.fields);
  if (groupedObjects.length === goUnion.fields.length) {
    // all object types so not mixed
    return undefined;
  }

  let hasMixedTypes = false;

  for (let i = 1; i < goUnion.fields.length; ++i) {
    hasMixedTypes = goUnion.fields[i].type !== goUnion.fields[0].type;
    if (hasMixedTypes) {
      break;
    }
  }

  if (!hasMixedTypes) {
    return undefined;
  }

  const mixedNumbers = groupMixedJsonNumbers(goUnion);
  const mixedStrings = goUnion.fields.filter(
    (field) => getJsonProbeKindForType(field.type) === "jsonString",
  );
  const mixedArrays = goUnion.fields.filter(
    (field) => getJsonProbeKindForType(field.type) === "jsonArray",
  );

  const mixedTypes = new Array<helpers.caseStatement>();
  const receiver = getReceiverName(goUnion);
  for (const field of goUnion.fields) {
    if (
      (mixedNumbers.length > 1 && mixedNumbers.includes(field)) ||
      (mixedStrings.length > 1 && mixedStrings.includes(field)) ||
      (mixedArrays.length > 1 && mixedArrays.includes(field)) ||
      (groupedObjects.length > 1 && groupedObjects.includes(field))
    ) {
      // will process after since they will collapse into a single case statement
      continue;
    }

    mixedTypes.push({
      expression: getJsonProbeKindForType(field.type),
      clause: (indent) => generateUnmarshalVariant(receiver, field, indent),
    });
  }

  if (mixedNumbers.length > 1) {
    // first entry is always the float
    mixedTypes.push({
      expression: "jsonNumber",
      clause: (indent) => {
        const caseStatement = `${indent.get()}${helpers.buildIfBlock(
          indent,
          {
            condition: "jsonNumberIsFloat(data)",
            body: (indent) =>
              `${indent.get()}err = json.Unmarshal(data, &${receiver}.${mixedNumbers[0].name})\n`,
          },
          undefined,
          {
            body: (indent) =>
              `${indent.get()}err = json.Unmarshal(data, &${receiver}.${mixedNumbers[1].name})\n`,
          },
        )}\n`;
        return caseStatement;
      },
    });
  }

  if (mixedStrings.length > 1) {
    mixedTypes.push({
      expression: "jsonString",
      clause: (indent) => generateUnmarshalStrings(goUnion, mixedStrings, indent),
    });
  }

  if (mixedArrays.length > 1) {
    mixedTypes.push({
      expression: "jsonArray",
      clause: (indent) => generateUnmarshalArrays(goUnion, mixedArrays, indent),
    });
  }

  if (groupedObjects.length > 1) {
    mixedTypes.push({
      expression: "jsonObject",
      clause: (indent) => generateUnmarshalObjects(goUnion, indent),
    });
  }

  if (
    mixedNumbers.length > 1 ||
    mixedStrings.length > 1 ||
    mixedArrays.length > 1 ||
    groupedObjects.length > 1
  ) {
    mixedTypes.sort((a, b) => helpers.sortAscending(a.expression, b.expression));
  }

  mixedTypes.push({
    expression: "jsonEmpty",
    clause: (indent) => `${indent.get()}err = errors.New("unexpected end of JSON input")\n`,
  });

  mixedTypes.push({
    expression: "jsonNull",
    clause: (indent) => `${indent.get()}err = nil\n`,
  });

  // slice variants with object elements are matched on their first element
  const objectArrays = mixedArrays.filter(
    (field) => getJsonArrayElementProbeKind(field.type) === "jsonObject",
  );

  return {
    cases: mixedTypes,
    emitFloat: mixedNumbers.length > 1,
    emitRequired:
      (groupedObjects.length > 1 && hasProbeFields(groupedObjects)) ||
      (objectArrays.length > 1 && hasProbeFields(objectArrays, getSliceElementType)),
    emitLiteral:
      (groupedObjects.length > 1 && hasLiteralFields(groupedObjects)) ||
      (objectArrays.length > 1 && hasLiteralFields(objectArrays, getSliceElementType)),
  };
}

/**
 * returns an array containing mixed JSON number types (ints/floats).
 * if there is no mix of number types, an empty array is returned.
 *
 * @param goUnion the type for which to collect JSON number types
 * @returns an array of heterogenous number types or an empty array
 */
function groupMixedJsonNumbers(goUnion: go.UnionStruct): Array<go.UnionField> {
  const floatFields = new Array<go.UnionField>();
  const nonFloatFields = new Array<go.UnionField>();
  for (const field of goUnion.fields) {
    const scalarType = isJsonNumberType(field.type);
    if (!scalarType) {
      continue;
    }
    if (scalarType.startsWith("float")) {
      floatFields.push(field);
    } else {
      nonFloatFields.push(field);
    }
  }
  if (floatFields.length === 0 || nonFloatFields.length === 0) {
    // homogenous numbers, return empty array
    return [];
  }
  return floatFields.concat(nonFloatFields);
}

/**
 * returns all of the JSON object variant types within a union.
 * models with literal fields are tried first, followed by models with more fields.
 * any untyped object is the last entry.
 *
 * @param fields the variants from which to collect JSON objects
 * @param getType returns each variant's wire payload type
 * @returns an array of JSON object types
 */
function groupJsonObjects(
  fields: Array<go.UnionField>,
  getType: (field: go.UnionField) => go.WireType = (field) => field.type,
  requiredOnly: boolean = false,
): Array<go.UnionField> {
  const objectFields = new Array<go.UnionField>();
  for (const field of fields) {
    const type = getType(field);
    if (type.kind === "map" || type.kind === "interface" || getObjectModel(type)) {
      objectFields.push(field);
    }
  }

  // returns the count of literal values and fields used to match an object
  const getMatchWeight = (type: go.WireType): [number, number] | undefined => {
    if (type.kind === "interface") {
      // matched by its discriminator value, then ranked by its base model's fields.
      // a hierarchy without subtypes has no values so tagged variants are tried first.
      const rootFields = type.rootType?.fields ?? [];
      return [
        type.possibleTypes.length > 0 ? 1 : 0,
        requiredOnly
          ? rootFields.filter((field) => field.annotations.required).length
          : rootFields.length,
      ];
    }
    const model = getObjectModel(type);
    if (!model) {
      return undefined;
    }
    return [
      getMatchLiteralCount(model),
      requiredOnly
        ? model.fields.filter((field) => field.annotations.required).length
        : model.fields.length,
    ];
  };

  // Discriminator values and literal constraints are stronger evidence than field presence.
  // Probe field count breaks ties; maps remain the fallback.
  objectFields.sort((a, b) => {
    const aType = getType(a);
    const bType = getType(b);
    const aWeight = getMatchWeight(aType);
    const bWeight = getMatchWeight(bType);
    if (aWeight && bWeight) {
      return bWeight[0] - aWeight[0] || bWeight[1] - aWeight[1];
    } else if (aType.kind === "map" && bType.kind === "map") {
      return 0;
    } else if (aType.kind === "map") {
      return 1;
    } else if (aWeight) {
      return -1;
    }
    throw new CodegenError("InternalError", `unexpected union types ${a.type.kind} ${b.type.kind}`);
  });

  return objectFields;
}

/**
 * returns the underlying ScalarType for variantType. if the type
 * is not a scalar undefined is returned. note that bool, byte, and
 * rune scalar types are excluded thus return undefined.
 *
 * @param variantType the type to inspect
 * @returns the ScalarType or undefined
 */
function isJsonNumberType(variantType: go.UnionVariantType): go.ScalarType | undefined {
  if (variantType.kind !== "ptr") {
    return undefined;
  }

  const isScalarJsonNubmer = function (scalar: go.ScalarType): go.ScalarType | undefined {
    switch (scalar) {
      case "bool":
      case "byte":
      case "rune":
        return undefined;
      default:
        return scalar;
    }
  };

  const unwrapped = go.unwrapPtr(variantType);
  switch (unwrapped.kind) {
    case "literal":
      switch (unwrapped.type.kind) {
        case "scalar":
          return isScalarJsonNubmer(unwrapped.type.type);
        default:
          return undefined;
      }
    case "scalar":
      return isScalarJsonNubmer(unwrapped.type);
    default:
      return undefined;
  }
}

/**
 * returns the jsonKind value based on the provided type
 *
 * @param variantType the type to inspect
 * @returns the constant value
 */
function getJsonProbeKindForType(
  variantType: go.UnionVariantType | go.UnionVariantWireType,
): string {
  const getScalarProbe = function (scalar: go.ScalarType): string {
    switch (scalar) {
      case "bool":
        return "jsonBool";
      default:
        return "jsonNumber";
    }
  };

  const unwrapped = go.unwrapPtr(variantType);
  switch (unwrapped.kind) {
    case "constant":
      switch (unwrapped.type) {
        case "bool":
          return "jsonBool";
        case "string":
          return "jsonString";
        default:
          return "jsonNumber";
      }
    case "literal":
      switch (unwrapped.type.kind) {
        case "scalar":
          return getScalarProbe(unwrapped.type.type);
        default:
          return "jsonString";
      }
    case "map":
    case "interface":
    case "model":
    case "polymorphicModel":
      return "jsonObject";
    case "scalar":
      return getScalarProbe(unwrapped.type);
    case "slice":
      return "jsonArray";
    case "string":
      return "jsonString";
  }
}

/**
 * gets the receiver name based on type name
 *
 * @param goUnion the union type
 * @returns the receiver name
 */
function getReceiverName(goUnion: go.UnionStruct): string {
  return goUnion.name[0].toLowerCase();
}

/** code for sniffing JSON */
const jsonKindProbe = `
type jsonKind int

const (
	jsonUnknown jsonKind = iota
	jsonObject
	jsonArray
	jsonString
	jsonNumber
	jsonBool
	jsonNull
	jsonEmpty
)

func probeJSONKind(data []byte) jsonKind {
	if len(data) == 0 {
		return jsonEmpty
	}
	for _, b := range data {
		switch b {
		case ' ', '\\t', '\\r', '\\n':
			continue
		case '{':
			return jsonObject
		case '[':
			return jsonArray
		case '"':
			return jsonString
		case 't', 'f':
			return jsonBool
		case 'n':
			return jsonNull
		default:
			return jsonNumber
		}
	}
	return jsonUnknown
}
`;

/** code to disambiguate floats and ints */
const jsonNumberIsFloat = `
func jsonNumberIsFloat(data []byte) bool {
	for _, b := range data {
		switch b {
		case '.', 'e', 'E':
			return true
		}
	}
	return false
}
`;

/** code to check raw JSON for a slice of fields */
const hasRequiredFields = `
func hasRequiredFields(rawMsg map[string]json.RawMessage, fields ...string) bool {
	for _, field := range fields {
		if _, ok := rawMsg[field]; !ok {
			return false
		}
	}
	return len(fields) > 0
}
`;

const hasLiteralValue = `
func hasLiteralValue[T comparable](rawMsg map[string]json.RawMessage, field string, expected T) bool {
	var actual *T
	return json.Unmarshal(rawMsg[field], &actual) == nil && actual != nil && *actual == expected
}
`;

/**
 * creates the decode functions for the SSE union types
 *
 * @param unions the union types to inspect
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the generated content and flags indicating which JSON helpers are needed
 */
function generateSerdeSseType(
  unions: Array<go.UnionStruct>,
  imports: ImportManager,
  indent: helpers.Indentation,
): unmarshalInfo {
  const result: unmarshalInfo = {
    content: "",
    emitProbe: false,
    emitFloat: false,
    emitRequired: false,
    emitLiteral: false,
  };
  for (const goUnion of unions) {
    if (!(goUnion.usage & go.UnionStructFlags.SseType)) {
      continue;
    }

    const events = groupSseEvents(goUnion);
    result.content += generateSseDecoder(goUnion, events, imports, indent);
    result.emitRequired ||=
      events.message.length > 1 && hasProbeFields(events.message, getSsePayloadType);
    result.emitLiteral ||=
      events.message.length > 1 && hasLiteralFields(events.message, getSsePayloadType);
  }

  return result;
}

/** the name of the SSE event received when the event field is absent */
const messageEventName = "message";

/** the events within an SSE union, grouped by how they're discriminated */
interface sseEvents {
  /** the events identified by the content of the SSE event field */
  named: Array<go.UnionField>;

  /** the candidates received when the SSE event field is absent */
  message: Array<go.UnionField>;

  /** the unnamed terminal events, identified by the content of the SSE data field */
  terminal: Array<go.UnionField>;
}

/**
 * groups the variants of the specified SSE union by how they're discriminated
 *
 * @param goUnion the union type to inspect
 * @returns the grouped events
 */
function groupSseEvents(goUnion: go.UnionStruct): sseEvents {
  const events: sseEvents = { named: [], message: [], terminal: [] };
  for (const field of goUnion.fields) {
    if (!field.sse) {
      throw new CodegenError(
        "InternalError",
        `missing SSE info for field ${field.name} in union ${goUnion.name}`,
      );
    }

    if (field.sse.name) {
      events.named.push(field);
    } else if (helpers.isSseTerminalSentinel(field)) {
      // the terminal event has no event name so it's identified by its data
      events.terminal.push(field);
    } else {
      events.message.push(field);
    }
  }

  return events;
}

/**
 * creates the decode function for the specified SSE union type
 *
 * @param goUnion the type for which to emit the function
 * @param events the union's events grouped by how they're discriminated
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the text for the decode function
 */
function generateSseDecoder(
  goUnion: go.UnionStruct,
  events: sseEvents,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/streaming");

  const funcName = go.getSseDecoderName(goUnion);

  const article = goUnion.name.match(/^[aeiou]/i) ? "an" : "a";
  let summary = `${funcName} maps an SSE event to ${article} ${goUnion.name} value.`;
  if (events.terminal.length) {
    imports.add("io");
    summary += ` Terminal events ${events.terminal.map((field) => getSseTerminalValue(goUnion, field)).join(", ")} end the stream.`;
  }

  let text = helpers.formatDocComment({ summary: summary });
  text += `func ${funcName}(frame streaming.SSEFrame) (${goUnion.name}, bool, error) {\n`;

  for (const terminal of events.terminal) {
    let condition = `s := string(frame.Data); s == ${getSseTerminalValue(goUnion, terminal)}`;
    if (terminal.sse?.format === "JSON") {
      imports.add("encoding/json");
      condition = `s := (*string)(nil); json.Unmarshal(frame.Data, &s) == nil && s != nil && *s == ${getSseTerminalValue(goUnion, terminal)}`;
    }
    text += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: condition,
      body: (indent) => `${indent.get()}return ${goUnion.name}{}, false, io.EOF\n`,
    })}\n`;
  }

  const cases = new Array<helpers.caseStatement>();
  if (events.message.length) {
    // a variant explicitly named message takes precedence for the message event name
    const hasNamedMessage = events.named.some((field) => field.sse?.name === messageEventName);
    cases.push({
      expression: hasNamedMessage ? `""` : `"", "${messageEventName}"`,
      clause: (indent) => generateSseMessageClause(goUnion, events.message, imports, indent),
    });
  }

  for (const named of events.named) {
    // an event named message is also received when the SSE event field is absent
    const expression =
      named.sse!.name === messageEventName && !events.message.length
        ? `"", "${messageEventName}"`
        : `"${named.sse!.name}"`;
    cases.push({
      expression: expression,
      clause: (indent) => generateSseEventClause(goUnion, named, imports, indent),
    });
  }

  imports.add("fmt");
  text += `${indent.get()}${helpers.buildSwitchCase(indent, "frame.Type", cases, {
    clause: (indent) => {
      return `${indent.get()}return ${goUnion.name}{}, false, fmt.Errorf("unknown SSE event %q", frame.Type)\n`;
    },
  })}`;

  text += "}\n\n"; // end func
  return text;
}

/**
 * returns the SSE data payload type, unwrapping an event envelope when present
 *
 * @param field the variant for the event
 * @returns the envelope field's type or the complete variant type
 */
function getSsePayloadType(field: go.UnionField): go.WireType {
  return field.sse?.envelopeField?.type ?? field.type;
}

/**
 * creates the clause that decodes an unnamed SSE event.
 * multiple candidates are distinguished by their JSON object payloads.
 *
 * @param goUnion the union type containing the events
 * @param fields the candidate variants for an unnamed event
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the text for the clause
 */
function generateSseMessageClause(
  goUnion: go.UnionStruct,
  fields: Array<go.UnionField>,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  if (fields.length === 1) {
    return generateSseEventClause(goUnion, fields[0], imports, indent);
  }
  const objects = groupJsonObjects(fields, getSsePayloadType, true);
  if (objects.length !== fields.length || fields.some((field) => field.sse?.format === "Text")) {
    throw new CodegenError(
      "UnsupportedTsp",
      `multiple unnamed events in union ${goUnion.name} require JSON object payloads`,
    );
  }
  imports.add("encoding/json");
  imports.add("fmt");
  let text = `${indent.get()}var rawMsg map[string]json.RawMessage\n`;
  text += `${indent.get()}${helpers.buildIfBlock(indent, {
    condition: "err := json.Unmarshal(frame.Data, &rawMsg); err != nil",
    body: (indent) => `${indent.get()}return ${goUnion.name}{}, false, err\n`,
  })}\n`;
  text += generateObjectMatch(
    goUnion,
    objects,
    indent,
    (field, indent) => generateSseEventClause(goUnion, field, imports, indent),
    (indent) =>
      `${indent.get()}return ${goUnion.name}{}, false, fmt.Errorf("could not determine variant for ${goUnion.name}")\n`,
    getSsePayloadType,
    true,
  );
  return text;
}

/**
 * creates the clause that deserializes the SSE data field into the specified event
 *
 * @param goUnion the union type containing the event
 * @param field the variant for the event to deserialize
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the text for the clause
 */
function generateSseEventClause(
  goUnion: go.UnionStruct,
  field: go.UnionField,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  const sse = field.sse!;

  // for an event envelope, the data field contains only the payload
  // which is deserialized into the envelope's field
  const payloadType = getSsePayloadType(field);

  let text: string;
  let payloadVar: string;
  if (sse.format === "JSON" && sse.envelopeField) {
    imports.add("encoding/json");
    const envelopeType = go.getTypeDeclaration(go.unwrapPtr(field.type), goUnion.pkg);
    text = `${indent.get()}var v ${envelopeType}\n`;
    // Decode through the model codec to preserve property encodings and discriminator handling.
    text += `${indent.get()}data, err := json.Marshal(map[string]json.RawMessage{${JSON.stringify(sse.envelopeField.serializedName)}: frame.Data})\n`;
    text += `${indent.get()}${helpers.buildErrCheck(indent, "err", `${goUnion.name}{}, false`)}\n`;
    text += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: "err := json.Unmarshal(data, &v); err != nil",
      body: (indent) => `${indent.get()}return ${goUnion.name}{}, false, err\n`,
    })}\n`;
    text += `${indent.get()}return ${goUnion.name}{${field.name}: ${field.type.kind === "ptr" ? "&v" : "v"}}, ${sse.terminal}, nil\n`;
    return text;
  } else if (sse.format === "Text") {
    // the data field is the payload verbatim
    text = `${indent.get()}s := string(frame.Data)\n`;
    payloadVar = "s";
  } else {
    imports.add("encoding/json");
    imports.addForType(payloadType);
    text = `${indent.get()}var v ${go.getTypeDeclaration(go.unwrapPtr(payloadType), goUnion.pkg)}\n`;
    text += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: "err := json.Unmarshal(frame.Data, &v); err != nil",
      body: (indent) => `${indent.get()}return ${goUnion.name}{}, false, err\n`,
    })}\n`;
    payloadVar = "v";
  }

  const terminal = sse.terminal ? "true" : "false";
  text += `${indent.get()}return ${goUnion.name}{${field.name}: ${getSseEventValue(goUnion, field, payloadVar)}}, ${terminal}, nil\n`;
  return text;
}

/**
 * returns the expression that assigns the deserialized payload to the union's variant
 *
 * @param goUnion the union type containing the event
 * @param field the variant for the event
 * @param payloadVar the name of the variable containing the payload
 * @returns the text for the expression
 */
function getSseEventValue(
  goUnion: go.UnionStruct,
  field: go.UnionField,
  payloadVar: string,
): string {
  const envelopeField = field.sse?.envelopeField;
  if (envelopeField) {
    const payload = envelopeField.type.kind === "ptr" ? `&${payloadVar}` : payloadVar;
    const envelopeType = go.getTypeDeclaration(go.unwrapPtr(field.type), goUnion.pkg);
    return `&${envelopeType}{${envelopeField.name}: ${payload}}`;
  }

  return field.type.kind === "ptr" ? `&${payloadVar}` : payloadVar;
}

/**
 * returns the value of the data field that identifies the terminal event
 *
 * @param goUnion the union type containing the event
 * @param field the variant for the terminal event
 * @returns the text for the value
 */
function getSseTerminalValue(goUnion: go.UnionStruct, field: go.UnionField): string {
  const literal = go.unwrapPtr(field.type);
  if (literal.kind !== "literal") {
    // without a literal value there's nothing to discriminate the terminal event on
    throw new CodegenError(
      "UnsupportedTsp",
      `unsupported kind ${literal.kind} for the terminal SSE event in union ${goUnion.name}`,
    );
  }

  return helpers.formatLiteralValue(literal, false);
}
