/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as go from "../../codemodel/index.js";
import * as naming from "../../naming/index.js";
import { CodegenError } from "./errors.js";
import * as helpers from "./helpers.js";
import { ImportManager } from "./imports.js";
import { Scope } from "./scope.js";

export interface ModelsSerDe {
  models: string;
  serDe: string;
}

/**
 * Creates the content for the models.go file.
 *
 * @param pkg contains the package content
 * @param options the emitter options
 * @param emitter the emitter type
 * @returns the text for the files or the empty string
 */
export function generateModels(
  pkg: go.PackageContent,
  options: go.Options,
  emitter: "openapi" | "tsp",
): ModelsSerDe {
  if (pkg.models.length === 0) {
    return {
      models: "",
      serDe: "",
    };
  }

  // this list of packages to import
  const modelImports = new ImportManager(pkg);
  const serdeImports = new ImportManager(pkg);
  let modelText = helpers.contentPreamble(pkg);

  const indent = new helpers.Indentation();

  // we do model generation first as it can add imports to the imports list
  const modelDefs = generateModelDefs(modelImports, serdeImports, pkg, options, indent);

  modelText += modelImports.text();

  // populate helpers
  let needsJSONPopulate = false;
  let needsJSONPopulateAny = false;
  let needsJSONPopulateAsString = false;
  let needsJSONPopulateByteArray = false;
  let needsJSONPopulateMultipart = false;
  let needsJSONPopulateStringArray = false;
  let needsJSONPopulateTime = false;

  // unpopulate helpers
  let needsJSONUnpopulate = false;
  let needsJSONUnpopulateFromString = false;
  let needsJSONUnpopulateStringArray = false;
  let needsJSONUnpopulateTime = false;
  let serdeTextBody = "";
  for (const modelDef of modelDefs) {
    modelText += modelDef.text(indent);

    modelDef.Methods.sort((a: ModelMethod, b: ModelMethod) => {
      return helpers.sortAscending(a.name, b.name);
    });
    for (const method of modelDef.Methods) {
      if (method.desc.length > 0) {
        modelText += `${helpers.comment(method.desc, "// ", undefined, helpers.commentLength)}\n`;
      }
      modelText += method.text;
    }

    modelDef.SerDe.methods.sort((a: ModelMethod, b: ModelMethod) => {
      return helpers.sortAscending(a.name, b.name);
    });
    for (const method of modelDef.SerDe.methods) {
      if (method.desc.length > 0) {
        serdeTextBody += `${helpers.comment(method.desc, "// ", undefined, helpers.commentLength)}\n`;
      }
      serdeTextBody += method.text;
    }

    // select populate helpers to emit
    if (modelDef.SerDe.needsJSONPopulate) {
      needsJSONPopulate = true;
    }
    if (modelDef.SerDe.needsJSONPopulateAsString) {
      needsJSONPopulateAsString = true;
    }
    if (modelDef.SerDe.needsJSONPopulateAny) {
      needsJSONPopulateAny = true;
    }
    if (modelDef.SerDe.needsJSONPopulateByteArray) {
      needsJSONPopulateByteArray = true;
    }
    if (modelDef.SerDe.needsJSONPopulateMultipart) {
      needsJSONPopulateMultipart = true;
    }
    if (modelDef.SerDe.needsJSONPopulateStringArray) {
      needsJSONPopulateStringArray = true;
    }
    if (modelDef.SerDe.needsJSONPopulateTime) {
      needsJSONPopulateTime = true;
    }

    // select unpopulate helpers to emit
    if (modelDef.SerDe.needsJSONUnpopulate) {
      needsJSONUnpopulate = true;
    }
    if (modelDef.SerDe.needsJSONUnpopulateFromString) {
      needsJSONUnpopulateFromString = true;
    }
    if (modelDef.SerDe.needsJSONUnpopulateStringArray) {
      needsJSONUnpopulateStringArray = true;
    }
    if (modelDef.SerDe.needsJSONUnpopulateTime) {
      needsJSONUnpopulateTime = true;
    }
  }

  if (needsJSONPopulate) {
    serdeImports.add("reflect");
    serdeImports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore");
    serdeTextBody += "func populate(m map[string]any, k string, v any) {\n";
    serdeTextBody += `${indent.get()}if v == nil {\n`;
    serdeTextBody += `${indent.push().get()}return\n`;
    serdeTextBody += `${indent.pop().get()}} else if azcore.IsNullValue(v) {\n`;
    serdeTextBody += `${indent.push().get()}m[k] = nil\n`;
    serdeTextBody += `${indent.pop().get()}} else if !reflect.ValueOf(v).IsNil() {\n`;
    serdeTextBody += `${indent.push().get()}m[k] = v\n`;
    serdeTextBody += `${indent.pop().get()}}\n`;
    serdeTextBody += "}\n\n";
  }
  if (needsJSONPopulateAsString) {
    serdeImports.add("reflect");
    serdeImports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore");
    serdeTextBody +=
      "func populateAsString(m map[string]any, k string, v any, fn func() string) {\n";
    serdeTextBody += `${indent.get()}${helpers.buildIfBlock(
      indent,
      {
        condition: "v == nil",
        body: (indent) => `${indent.get()}return\n`,
      },
      [
        {
          condition: "azcore.IsNullValue(v)",
          body: (indent) => `${indent.get()}m[k] = nil\n`,
        },
        {
          condition: "!reflect.ValueOf(v).IsNil()",
          body: (indent) => `${indent.get()}m[k] = fn()\n`,
        },
      ],
    )}\n`;
    serdeTextBody += "}\n\n";
  }
  if (needsJSONPopulateTime) {
    serdeImports.add("time");
    serdeImports.add("reflect");
    serdeImports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore");
    serdeTextBody +=
      "func populateTime[T dateTimeConstraints](m map[string]any, k string, t *time.Time, utc bool) {\n";
    serdeTextBody += `${indent.get()}if t == nil {\n`;
    serdeTextBody += `${indent.push().get()}return\n`;
    serdeTextBody += `${indent.pop().get()}} else if azcore.IsNullValue(t) {\n`;
    serdeTextBody += `${indent.push().get()}m[k] = nil\n`;
    serdeTextBody += `${indent.pop().get()}} else if !reflect.ValueOf(t).IsNil() {\n`;
    indent.push();
    serdeTextBody += `${indent.get()}tt := *t\n`;
    serdeTextBody += `${indent.get()}if utc {\n`;
    serdeTextBody += `${indent.push().get()}tt = tt.UTC()\n`;
    serdeTextBody += `${indent.pop().get()}}\n`;
    serdeTextBody += `${indent.get()}newTime := T(tt)\n`;
    serdeTextBody += `${indent.get()}m[k] = (*T)(&newTime)\n`;
    indent.pop();
    serdeTextBody += `${indent.get()}}\n`;
    serdeTextBody += "}\n\n";
  }
  if (needsJSONPopulateAny) {
    serdeImports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore");
    serdeTextBody += "func populateAny(m map[string]any, k string, v any) {\n";
    serdeTextBody += `${indent.get()}if v == nil {\n`;
    serdeTextBody += `${indent.push().get()}return\n`;
    serdeTextBody += `${indent.pop().get()}} else if azcore.IsNullValue(v) {\n`;
    serdeTextBody += `${indent.push().get()}m[k] = nil\n`;
    serdeTextBody += `${indent.pop().get()}} else {\n`;
    serdeTextBody += `${indent.push().get()}m[k] = v\n`;
    serdeTextBody += `${indent.pop().get()}}\n`;
    serdeTextBody += "}\n\n";
  }
  if (needsJSONPopulateByteArray) {
    serdeImports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore");
    serdeImports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime");
    serdeTextBody +=
      "func populateByteArray[T any](m map[string]any, k string, b []T, convert func() any) {\n";
    serdeTextBody += `${indent.get()}if azcore.IsNullValue(b) {\n`;
    serdeTextBody += `${indent.push().get()}m[k] = nil\n`;
    serdeTextBody += `${indent.pop().get()}} else if len(b) == 0 {\n`;
    serdeTextBody += `${indent.push().get()}return\n`;
    serdeTextBody += `${indent.pop().get()}} else {\n`;
    serdeTextBody += `${indent.push().get()}m[k] = convert()\n`;
    serdeTextBody += `${indent.pop().get()}}\n`;
    serdeTextBody += "}\n\n";
  }
  if (needsJSONUnpopulate) {
    serdeImports.add("fmt");
    serdeTextBody += "func unpopulate(data json.RawMessage, fn string, v any) error {\n";
    serdeTextBody += `${indent.get()}if data == nil || string(data) == "null" {\n`;
    serdeTextBody += `${indent.push().get()}return nil\n`;
    serdeTextBody += `${indent.pop().get()}}\n`;
    serdeTextBody += `${indent.get()}if err := json.Unmarshal(data, v); err != nil {\n`;
    serdeTextBody += `${indent.push().get()}return fmt.Errorf("struct field %s: %s", fn, err.Error())\n`;
    serdeTextBody += `${indent.pop().get()}}\n`;
    serdeTextBody += `${indent.get()}return nil\n`;
    serdeTextBody += "}\n\n";
  }
  if (needsJSONUnpopulateFromString) {
    serdeImports.add("fmt");
    serdeTextBody +=
      "func unpopulateFromString(data json.RawMessage, fn string, f func(s string) error) error {\n";
    serdeTextBody += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: `data == nil || string(data) == "null"`,
      body: (indent) => `${indent.get()}return nil\n`,
    })}\n`;
    serdeTextBody += `${indent.get()}var encodedValue string\n`;
    serdeTextBody += `${indent.get()}err := json.Unmarshal(data, &encodedValue)\n`;
    serdeTextBody += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: "err == nil",
      body: (indent) => `${indent.get()}err = f(encodedValue)\n`,
    })}\n`;
    serdeTextBody += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: "err != nil",
      body: (indent) =>
        `${indent.get()}return fmt.Errorf("struct field %s: %s", fn, err.Error())\n`,
    })}\n`;
    serdeTextBody += `${indent.get()}return nil\n`;
    serdeTextBody += "}\n\n";
  }
  if (needsJSONUnpopulateStringArray) {
    serdeImports.add("strings");
    serdeTextBody +=
      "func unpopulateStringArray[T ~string](data json.RawMessage, fn string, v *[]T, d string) error {\n";
    serdeTextBody += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: `data == nil || string(data) == "null"`,
      body: (indent) => `${indent.get()}return nil\n`,
    })}\n`;
    serdeTextBody += `${indent.get()}var encodedValue string\n`;
    serdeTextBody += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: "err := json.Unmarshal(data, &encodedValue); err != nil",
      body: (indent) =>
        `${indent.get()}return fmt.Errorf("struct field %s: %s", fn, err.Error())\n`,
    })}\n`;
    serdeTextBody += `${indent.get()}${helpers.buildIfBlock(indent, {
      condition: `encodedValue == ""`,
      body: (indent) => {
        let bodyContent = `${indent.get()}*v = []T{}\n`;
        bodyContent += `${indent.get()}return nil\n`;
        return bodyContent;
      },
    })}\n`;
    serdeTextBody += `${indent.get()}values := strings.Split(encodedValue, d)\n`;
    serdeTextBody += `${indent.get()}result := make([]T, len(values))\n`;
    serdeTextBody += `${indent.get()}${helpers.buildForBlock(
      indent,
      "i := range values",
      (indent) => {
        return `${indent.get()}result[i] = T(values[i])\n`;
      },
    )}`;
    serdeTextBody += `${indent.get()}*v = result\n`;
    serdeTextBody += `${indent.get()}return nil\n`;
    serdeTextBody += "}\n\n";
  }
  if (needsJSONUnpopulateTime) {
    serdeImports.add("fmt");
    serdeImports.add("time");
    serdeTextBody +=
      "func unpopulateTime[T dateTimeConstraints](data json.RawMessage, fn string, t **time.Time) error {\n";
    serdeTextBody += `${indent.get()}if data == nil || string(data) == "null" {\n`;
    serdeTextBody += `${indent.push().get()}return nil\n`;
    serdeTextBody += `${indent.pop().get()}}\n`;
    serdeTextBody += `${indent.get()}var aux T\n`;
    serdeTextBody += `${indent.get()}if err := json.Unmarshal(data, &aux); err != nil {\n`;
    serdeTextBody += `${indent.push().get()}return fmt.Errorf("struct field %s: %s", fn, err.Error())\n`;
    serdeTextBody += `${indent.pop().get()}}\n`;
    serdeTextBody += `${indent.get()}newTime := time.Time(aux)\n`;
    serdeTextBody += `${indent.get()}*t = &newTime\n`;
    serdeTextBody += `${indent.get()}return nil\n`;
    serdeTextBody += "}\n\n";
  }
  if (needsJSONPopulateMultipart) {
    serdeImports.add("encoding/json");
    serdeTextBody += "func populateMultipartJSON(m map[string]any, k string, v any) error {\n";
    serdeTextBody += `${indent.get()}data, err := json.Marshal(v)\n`;
    serdeTextBody += `${indent.get()}if err != nil {\n`;
    serdeTextBody += `${indent.push().get()}return err\n`;
    serdeTextBody += `${indent.pop().get()}}\n`;
    serdeTextBody += `${indent.get()}m[k] = data\n`;
    serdeTextBody += `${indent.get()}return nil\n`;
    serdeTextBody += "}\n\n";
  }
  if (needsJSONPopulateStringArray) {
    serdeImports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore");
    serdeImports.add("strings");
    serdeTextBody +=
      "func populateStringArray[T ~string](m map[string]any, k string, v []T, d string) {";
    serdeTextBody += `${indent.get()}${helpers.buildIfBlock(
      indent,
      {
        condition: "azcore.IsNullValue(v)",
        body: (indent) => `${indent.get()}m[k] = nil\n`,
      },
      [
        {
          condition: "v != nil",
          body: (indent) => {
            let controlBlock = `${indent.get()}encodedValue := make([]string, len(v))\n`;
            controlBlock += `${indent.get()}${helpers.buildForBlock(
              indent,
              "i := range v",
              (indent) => {
                return `${indent.get()}encodedValue[i] = string(v[i])\n`;
              },
            )}`;
            controlBlock += `${indent.get()}m[k] = strings.Join(encodedValue, d)\n`;
            return controlBlock;
          },
        },
      ],
    )}\n`;
    serdeTextBody += "}\n\n";
  }
  if (needsJSONUnpopulateTime || needsJSONPopulateTime) {
    const formats = new Array<string>(
      "datetime.PlainDate",
      "datetime.PlainTime",
      "datetime.RFC3339",
      "datetime.Unix",
    );
    serdeTextBody += `type dateTimeConstraints interface {\n`;
    // rfc1123 and rfc7231 are mutually exclusive based on the emitter
    switch (emitter) {
      case "openapi":
        formats.push("datetime.RFC1123");
        break;
      case "tsp":
        formats.push("datetime.RFC7231");
        break;
    }
    serdeTextBody += `${indent.get()}${formats.sort().join(" | ")}\n`;
    serdeTextBody += "}\n\n";
  }
  let serdeText = "";
  if (serdeTextBody.length > 0) {
    serdeText = helpers.contentPreamble(pkg);
    serdeText += serdeImports.text();
    serdeText += serdeTextBody;
  }
  return {
    models: modelText,
    serDe: serdeText,
  };
}

/**
 * converts model types to an array of ModelDef types
 *
 * @param modelImports the import manager for the models file
 * @param serdeImports the import manager for the models_serde file
 * @param pkg contains the package content
 * @param options the Go emitter options
 * @returns an array of ModelDefs
 */
function generateModelDefs(
  modelImports: ImportManager,
  serdeImports: ImportManager,
  pkg: go.PackageContent,
  options: go.Options,
  indent: helpers.Indentation,
): Array<ModelDef> {
  const models = pkg.models;
  const modelDefs = new Array<ModelDef>();
  for (const model of models) {
    for (const field of model.fields) {
      const fieldType = go.unwrapPtr(field.type);
      const descriptionMods = new Array<string>();
      if (field.annotations.readOnly) {
        descriptionMods.push("READ-ONLY");
      } else if (
        field.annotations.required &&
        (fieldType.kind !== "literal" || model.usage === go.UsageFlags.Output)
      ) {
        descriptionMods.push("REQUIRED");
      } else if (fieldType.kind === "literal" || go.isSlice(fieldType, "literal")) {
        if (!field.annotations.required) {
          descriptionMods.push("FLAG");
        }
        descriptionMods.push("CONSTANT");
      }
      if (
        (fieldType.kind === "literal" || go.isSlice(fieldType, "literal")) &&
        model.usage !== go.UsageFlags.Output
      ) {
        // add a comment with the const value for const properties that are sent over the wire
        if (field.docs.description) {
          field.docs.description += "\n";
        } else {
          field.docs.description = "";
        }
        field.docs.description += `Field has constant value ${formatLiteralValue(fieldType, model.pkg, false)}, any specified value is ignored.`;
      } else if (fieldType.kind === "rawJSON") {
        // raw JSON is emitted as []byte, so document that the field contains raw
        // JSON and that the caller is responsible for marshaling their data structure.
        if (field.docs.description) {
          field.docs.description += "\n";
        } else {
          field.docs.description = "";
        }
        field.docs.description += "The contents of this field are raw JSON.";
      }
      if (field.docs.description) {
        descriptionMods.push(field.docs.description);
      }
      if (
        descriptionMods.length > 1 &&
        go.startsWithDocListItem(descriptionMods[descriptionMods.length - 1]!)
      ) {
        // a leading list item can't share a line with the modifiers; joining
        // them would demote it to prose.
        const description = descriptionMods.pop()!;
        field.docs.description = `${descriptionMods.join("; ")}\n${description}`;
      } else {
        field.docs.description = descriptionMods.join("; ");
      }
    }

    const serDeFormat = helpers.getSerDeFormat(model, pkg);
    const modelDef = new ModelDef(model, serDeFormat);
    for (const field of modelDef.Model.fields) {
      modelImports.addForType(field.type);
    }

    if (model.kind === "model" && serDeFormat === "XML" && !model.annotations.omitSerDeMethods) {
      serdeImports.add("encoding/xml");
      let needsDateTimeMarshalling = false;
      let byteArrayFormat = false;
      for (const field of model.fields) {
        const fieldType = go.unwrapPtr(field.type);
        if (fieldType.kind !== "etag") {
          // azcore.ETag un/marshals on its own so no need to
          // import azcore as we don't explicitly reference the type
          serdeImports.addForType(fieldType);
        }
        if (fieldType.kind === "time") {
          needsDateTimeMarshalling = true;
        } else if (fieldType.kind === "encodedBytes") {
          byteArrayFormat = true;
        }
      }
      // due to differences in XML marshallers/unmarshallers, we use different codegen than for JSON
      const needsXMLDictionaryUnmarshalling = needsXMLDictionaryHelper(model);
      if (
        needsDateTimeMarshalling ||
        model.xmlName ||
        needsXMLArrayMarshalling(model) ||
        byteArrayFormat ||
        needsXMLNestedModelMarshalling(model)
      ) {
        generateXMLMarshaller(modelDef, serdeImports, indent);
        if (needsDateTimeMarshalling || needsXMLDictionaryUnmarshalling || byteArrayFormat) {
          generateXMLUnmarshaller(modelDef, serdeImports, indent);
        }
      } else if (needsXMLDictionaryUnmarshalling) {
        generateXMLMarshaller(modelDef, serdeImports, indent);
        generateXMLUnmarshaller(modelDef, serdeImports, indent);
      }
      modelDefs.push(modelDef);
      continue;
    }
    if (model.kind === "polymorphicModel") {
      generateDiscriminatorMarkerMethod(model.interface, modelDef, indent);
      for (let parent = model.interface.parent; parent !== undefined; parent = parent.parent) {
        generateDiscriminatorMarkerMethod(parent, modelDef, indent);
      }
    }
    if (model.annotations.multipartFormData) {
      generateToMultipartForm(modelDef, indent);
      modelDef.SerDe.needsJSONPopulateMultipart = true;
    } else if (!model.annotations.omitSerDeMethods) {
      generateJSONMarshaller(modelDef, serdeImports, indent);
      generateJSONUnmarshaller(modelDef, options, serdeImports, indent);
    }
    modelDefs.push(modelDef);
  }
  return modelDefs;
}

function needsXMLDictionaryHelper(modelType: go.Model): boolean {
  for (const field of modelType.fields) {
    // additional properties uses an internal wrapper type with its own serde impl
    if (field.type.kind === "map" && !go.isAdditionalProperties(field)) {
      return true;
    }
  }
  return false;
}

/**
 * returns true if the model contains one or more slices,
 * indicating that a custom marshaler is required.
 * we use a custom marshaler to omit the XML tags for empty
 * slices (the default marshaler will include them).
 *
 * @param modelType the model to check for slice fields
 * @returns true if a custom marshaler is required
 */
function needsXMLArrayMarshalling(modelType: go.Model): boolean {
  for (const prop of modelType.fields) {
    if (prop.type.kind === "slice") {
      return true;
    }
  }
  return false;
}

/**
 * returns true if the model contains one or more nested models
 * where the field's serialized name is different from the model's
 * XML name. the field's serialized name takes precedence.
 *
 * @param modelType the model to inspect
 * @returns true if a custom marshaller is required
 */
function needsXMLNestedModelMarshalling(modelType: go.Model): boolean {
  for (const field of modelType.fields) {
    if (fieldNeedsXMLNestedModelMarshalling(field)) {
      return true;
    }
  }
  return false;
}

/**
 * narrows field to a Model or Ptr<Model> type that requires custom
 * marshalling due to the field's serialized name being different from
 * the model's XML name.
 *
 * @param field the field to inspect
 * @returns a Model or Ptr<Model> that requires custom marshalling
 */
function fieldNeedsXMLNestedModelMarshalling(
  field: go.ModelField,
): field is go.ModelField & { type: go.Model | go.Ptr<go.Model> } {
  const fieldType = go.unwrapPtr(field.type);
  return (
    fieldType.kind === "model" && !!fieldType.xmlName && field.serializedName !== fieldType.xmlName
  );
}

// generates discriminator marker method
function generateDiscriminatorMarkerMethod(
  type: go.Interface,
  modelDef: ModelDef,
  indent: helpers.Indentation,
) {
  if (!type.rootType) {
    const interfaceMethod = `is${type.name}`;
    modelDef.Methods.push({
      name: interfaceMethod,
      desc: "",
      text: `func (*${modelDef.Model.name}) ${interfaceMethod}() {}\n\n`,
    });
    return;
  }
  const typeName = type.rootType.name;
  const receiver = modelDef.receiverName();
  const interfaceMethod = `Get${typeName}`;
  let method = `func (${receiver} *${modelDef.Model.name}) ${interfaceMethod}() *${typeName} {`;
  if (type.rootType.name === modelDef.Model.name) {
    // the marker method is on the discriminator itself, so just return the receiver
    method += ` return ${receiver} }\n\n`;
  } else {
    // the marker method is on a child type, so return an instance of the parent
    // type by copying the parent values into a new instance.
    method += `\n${indent.get()}return &${type.rootType.name}{\n`;
    indent.push();
    for (const field of type.rootType.fields) {
      // the child's field can have a different name when it overrides the root's
      // property with a different client name (e.g. a renamed discriminator).
      const childField = modelDef.Model.fields.find((f) =>
        field.propertyId !== undefined ? f.propertyId === field.propertyId : f.name === field.name,
      );
      if (!childField) {
        throw new CodegenError(
          "InternalError",
          `failed to find field for ${type.rootType.name}.${field.name} in type ${modelDef.Model.name}`,
        );
      }
      // an override can narrow the property's type (e.g. int64 to int32) which isn't assignable in Go
      if (!isAssignable(field.type, childField.type, modelDef.Model.pkg)) {
        const fieldType = go.getTypeDeclaration(field.type, modelDef.Model.pkg);
        const childFieldType = go.getTypeDeclaration(childField.type, modelDef.Model.pkg);
        throw new CodegenError(
          "UnsupportedTsp",
          `field ${modelDef.Model.name}.${childField.name} of type ${childFieldType} overrides ${type.rootType.name}.${field.name} of type ${fieldType} which is not supported`,
        );
      }
      method += `${indent.get()}${field.name}: ${modelDef.receiverName()}.${childField.name},\n`;
    }
    method += `${indent.pop().get()}}\n}\n\n`;
  }
  modelDef.Methods.push({
    name: interfaceMethod,
    desc: `${interfaceMethod} implements the ${type.name} interface for type ${modelDef.Model.name}.`,
    text: method,
  });
}

/**
 * determines if a value of type source can be assigned to a field of type target in Go
 *
 * @param target the type of the field being assigned
 * @param source the type of the value being assigned
 * @param pkg the package in which the assignment is made
 * @returns true if the assignment compiles
 */
function isAssignable(target: go.WireType, source: go.WireType, pkg: go.PackageType): boolean {
  if (target.kind === "any") {
    return true;
  } else if (target.kind === "interface") {
    // a discriminated type implements its interface and any of the interface's parents
    let iface =
      source.kind === "interface"
        ? source
        : go.isPtr(source, "polymorphicModel")
          ? source.ptrType.interface
          : undefined;
    for (; iface; iface = iface.parent) {
      if (iface === target) {
        return true;
      }
    }
    return false;
  }
  return go.getTypeDeclaration(target, pkg) === go.getTypeDeclaration(source, pkg);
}

function generateToMultipartForm(modelDef: ModelDef, indent: helpers.Indentation) {
  const receiver = modelDef.receiverName();
  const scope = Scope.forFunction(modelDef.Model.pkg, [receiver]);
  const objectMap = scope.declare("objectMap");
  // each err is scoped to its if statement
  const err = scope.child().declare("err");
  let method = `func (${receiver} ${modelDef.Model.name}) toMultipartFormData() (map[string]any, error) {\n`;
  method += `${indent.get()}${objectMap} := make(map[string]any)\n`;
  for (const field of modelDef.Model.fields) {
    const star = helpers.deref(field.type);
    const isJSONPart = helpers.isMultipartJSONPart(field.type);
    // optional slices/maps aren't pointer-to-type, but an absent value must not be sent as JSON null
    const nilCheck =
      field.type.kind === "ptr" ||
      (isJSONPart &&
        !field.annotations.required &&
        (field.type.kind === "slice" || field.type.kind === "map"));
    if (nilCheck) {
      method += `${indent.get()}if ${receiver}.${field.name} != nil {\n`;
      indent.push();
    }
    if (isJSONPart) {
      method += `${indent.get()}if ${err} := populateMultipartJSON(${objectMap}, "${field.serializedName}", ${star}${receiver}.${field.name}); ${err} != nil {\n`;
      method += `${indent.push().get()}return nil, ${err}\n`;
      method += `${indent.pop().get()}}\n`;
    } else {
      method += `${indent.get()}${objectMap}["${field.serializedName}"] = ${star}${receiver}.${field.name}\n`;
    }
    if (nilCheck) {
      indent.pop();
      method += `${indent.get()}}\n`;
    }
  }
  method += `${indent.get()}return ${objectMap}, nil\n}\n\n`;
  modelDef.SerDe.methods.push({
    name: "toMultipartFormData",
    desc: `toMultipartFormData converts ${modelDef.Model.name} to multipart/form data.`,
    text: method,
  });
}

/**
 * generates the MarshalJSON method for the provided type.
 * the method impl is added to modelDef.SerDe.methods.
 *
 * @param modelDef the type for which to emit the method
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 */
function generateJSONMarshaller(
  modelDef: ModelDef,
  imports: ImportManager,
  indent: helpers.Indentation,
): void {
  if (modelDef.Model.kind === "model" && modelDef.Model.fields.length === 0) {
    // non-discriminated types without content don't need a custom marshaller.
    // there is a case in network where child is allOf base and child has no properties.
    return;
  }
  imports.add("encoding/json");
  const typeName = modelDef.Model.name;
  const receiver = modelDef.receiverName();
  const scope = Scope.forFunction(modelDef.Model.pkg, [receiver]);
  const objectMap = scope.declare("objectMap");
  let marshaller = `func (${receiver} ${typeName}) MarshalJSON() ([]byte, error) {\n`;
  marshaller += `${indent.get()}${objectMap} := make(map[string]any)\n`;
  marshaller += generateJSONMarshallerBody(modelDef, receiver, objectMap, scope, imports, indent);
  marshaller += `${indent.get()}return json.Marshal(${objectMap})\n`;
  marshaller += "}\n\n";
  modelDef.SerDe.methods.push({
    name: "MarshalJSON",
    desc: `MarshalJSON implements the json.Marshaller interface for type ${typeName}.`,
    text: marshaller,
  });
}

/**
 * generates the contents of MarshalJSON that encode the target type
 *
 * @param modelDef the type being encoded
 * @param receiver the name of the receiver in the MarshalJSON method
 * @param objectMap the name of the map that holds the encoded fields
 * @param scope the scope of the MarshalJSON method
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the text for encoding the target type
 */
function generateJSONMarshallerBody(
  modelDef: ModelDef,
  receiver: string,
  objectMap: string,
  scope: Scope,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  let marshaller = "";
  let addlProps: go.Map | undefined;
  for (const field of modelDef.Model.fields) {
    if (go.isAdditionalProperties(field)) {
      addlProps = field.type;
      continue;
    }
    // pointer-ness is captured in the code model, so dispatch on the unwrapped
    // type and read isPtr to decide pointer-to-type emission.
    const fieldType = go.unwrapPtr(field.type);
    const deref = helpers.deref(field.type);
    if (field.annotations.isDiscriminator) {
      if (field.defaultValue) {
        marshaller += `${indent.get()}${objectMap}["${field.serializedName}"] = ${helpers.formatLiteralValue(field.defaultValue, true)}\n`;
      } else {
        // if there's no discriminator value (e.g. Fish in test server), use the field's value.
        // this will enable support for custom types that aren't (yet) described in the swagger.
        marshaller += `${indent.get()}${objectMap}["${field.serializedName}"] = ${receiver}.${field.name}\n`;
      }
    } else if (fieldType.kind === "encodedBytes") {
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime");
      marshaller += `${indent.get()}populateByteArray(${objectMap}, "${field.serializedName}", ${receiver}.${field.name}, func() any {\n`;
      marshaller += `${indent.push().get()}return runtime.EncodeByteArray(${receiver}.${field.name}, runtime.Base64${fieldType.encoding}Format)\n`;
      marshaller += `${indent.pop().get()}})\n`;
      modelDef.SerDe.needsJSONPopulateByteArray = true;
    } else if (go.isSlice(fieldType, "encodedBytes")) {
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime");
      const closure = scope.child();
      const encodedValue = closure.declare("encodedValue");
      const i = closure.child().declare("i");
      marshaller += `${indent.get()}populateByteArray(${objectMap}, "${field.serializedName}", ${receiver}.${field.name}, func() any {\n`;
      marshaller += `${indent.push().get()}${encodedValue} := make([]string, len(${receiver}.${field.name}))\n`;
      marshaller += `${indent.get()}for ${i} := 0; ${i} < len(${receiver}.${field.name}); ${i}++ {\n`;
      marshaller += `${indent.push().get()}${encodedValue}[${i}] = runtime.EncodeByteArray(${receiver}.${field.name}[${i}], runtime.Base64${fieldType.itemType.encoding}Format)\n`;
      marshaller += `${indent.pop().get()}}\n`;
      marshaller += `${indent.get()}return ${encodedValue}\n`;
      marshaller += `${indent.pop().get()}})\n`;
      modelDef.SerDe.needsJSONPopulateByteArray = true;
    } else if (go.isSlice(fieldType, "time")) {
      const source = `${receiver}.${field.name}`;
      const elementType = go.unwrapPtr(fieldType.itemType);
      const elementPtr = helpers.deref(fieldType.itemType);
      // aux is declared at method level so each time slice field needs its own
      const aux = scope.declare("aux");
      const loop = scope.child();
      const i = loop.declare("i");
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
      marshaller += `${indent.get()}${aux} := make([]${elementPtr}datetime.${elementType.format}, len(${source}), len(${source}))\n`;
      marshaller += `${indent.get()}for ${i} := 0; ${i} < len(${source}); ${i}++ {\n`;
      if (elementType.utc && elementPtr === "*") {
        const utcTime = loop.child().declare("utcTime");
        // pointer elements must be nil-checked before normalizing to UTC
        marshaller += `${indent.push().get()}if ${source}[${i}] != nil {\n`;
        marshaller += `${indent.push().get()}${utcTime} := ${source}[${i}].UTC()\n`;
        marshaller += `${indent.get()}${aux}[${i}] = (*datetime.${elementType.format})(&${utcTime})\n`;
        marshaller += `${indent.pop().get()}}\n`;
        indent.pop();
      } else {
        const utcCall = elementType.utc ? ".UTC()" : "";
        marshaller += `${indent.push().get()}${aux}[${i}] = (${elementPtr}datetime.${elementType.format})(${source}[${i}]${utcCall})\n`;
        indent.pop();
      }
      marshaller += `${indent.get()}}\n`;
      marshaller += `${indent.get()}populate(${objectMap}, "${field.serializedName}", ${aux})\n`;
      modelDef.SerDe.needsJSONPopulate = true;
    } else if (fieldType.kind === "literal" || go.isSlice(fieldType, "literal")) {
      const setter = `${objectMap}["${field.serializedName}"] = ${formatLiteralValue(fieldType, modelDef.Model.pkg, true)}`;
      if (!field.annotations.required) {
        marshaller += `${indent.get()}if ${receiver}.${field.name} != nil {\n`;
        marshaller += `${indent.push().get()}${setter}\n`;
        marshaller += `${indent.pop().get()}}\n`;
      } else {
        marshaller += `${indent.get()}${setter}\n`;
      }
    } else if (fieldType.kind === "rawJSON") {
      marshaller += `${indent.get()}populate(${objectMap}, "${field.serializedName}", json.RawMessage(${receiver}.${field.name}))\n`;
      modelDef.SerDe.needsJSONPopulate = true;
    } else {
      if (field.defaultValue) {
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/to");
        marshaller += `${indent.get()}if ${receiver}.${field.name} == nil {\n`;
        marshaller += `${indent.push().get()}${receiver}.${field.name} = to.Ptr(${helpers.formatLiteralValue(field.defaultValue, true)})\n`;
        marshaller += `${indent.pop().get()}}\n`;
      }
      if (
        go.isScalar(
          fieldType,
          "uint8",
          "uint16",
          "uint32",
          "uint64",
          "int8",
          "int16",
          "int32",
          "int64",
        ) &&
        fieldType.encodeAsString
      ) {
        imports.add("strconv");
        marshaller += `${indent.get()}populateAsString(${objectMap}, "${field.serializedName}", ${receiver}.${field.name}, func() string {\n`;
        const isSigned = fieldType.type.startsWith("int");
        let fieldExpr = `${deref}${receiver}.${field.name}`;
        if (
          (fieldType.type.startsWith("uint") && fieldType.type !== "uint64") ||
          (fieldType.type.startsWith("int") && fieldType.type !== "int64")
        ) {
          fieldExpr = `${isSigned ? "int64" : "uint64"}(${fieldExpr})`;
        }
        marshaller += `${indent.push().get()}return strconv.${isSigned ? "FormatInt" : "FormatUint"}(${fieldExpr}, 10)\n`;
        marshaller += `${indent.pop().get()}})\n`;
        modelDef.SerDe.needsJSONPopulateAsString = true;
      } else if (go.isScalar(fieldType, "bool") && fieldType.encodeAsString) {
        imports.add("strconv");
        marshaller += `${indent.get()}populateAsString(${objectMap}, "${field.serializedName}", ${receiver}.${field.name}, func() string {\n`;
        marshaller += `${indent.push().get()}return strconv.FormatBool(${deref}${receiver}.${field.name})\n`;
        marshaller += `${indent.pop().get()}})\n`;
        modelDef.SerDe.needsJSONPopulateAsString = true;
      } else {
        let populate: string;
        // some helpers require extra args after the common ones
        let populateArgs = "";
        if (fieldType.kind === "time") {
          imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
          populate = `populateTime[datetime.${fieldType.format}]`;
          populateArgs = `, ${fieldType.utc}`;
          modelDef.SerDe.needsJSONPopulateTime = true;
        } else if (fieldType.kind === "any") {
          populate = "populateAny";
          modelDef.SerDe.needsJSONPopulateAny = true;
        } else if (fieldType.kind === "sliceArray") {
          populate = "populateStringArray";
          populateArgs = `, "${getSliceArrayDelimiter(fieldType.delimiter)}"`;
          modelDef.SerDe.needsJSONPopulateStringArray = true;
        } else {
          populate = "populate";
          modelDef.SerDe.needsJSONPopulate = true;
        }
        marshaller += `${indent.get()}${populate}(${objectMap}, "${field.serializedName}", ${receiver}.${field.name}${populateArgs})\n`;
      }
    }
  }
  if (addlProps) {
    const loop = scope.child();
    const key = loop.declare("key");
    const val = loop.declare("val");
    marshaller += `${indent.get()}if ${receiver}.AdditionalProperties != nil {\n`;
    marshaller += `${indent.push().get()}for ${key}, ${val} := range ${receiver}.AdditionalProperties {\n`;
    const discriminatorCheck = modelDef.Model.fields
      .filter((field) => field.annotations.isDiscriminator)
      .map((field) => `${key} == "${field.serializedName}"`)
      .join(" || ");
    if (discriminatorCheck) {
      marshaller += `${indent.push().get()}if ${discriminatorCheck} {\n`;
      marshaller += `${indent.push().get()}continue\n`;
      marshaller += `${indent.pop().get()}}\n`;
      indent.pop();
    }
    if (go.isPtr(addlProps.itemType, "time") && addlProps.itemType.ptrType.utc) {
      // normalize utc datetimes before casting the (pointer) map value
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
      const utcTime = loop.child().declare("utcTime");
      marshaller += `${indent.push().get()}if ${val} != nil {\n`;
      marshaller += `${indent.push().get()}${utcTime} := ${val}.UTC()\n`;
      marshaller += `${indent.get()}${objectMap}[${key}] = (*datetime.${addlProps.itemType.ptrType.format})(&${utcTime})\n`;
      marshaller += `${indent.pop().get()}} else {\n`;
      marshaller += `${indent.push().get()}${objectMap}[${key}] = nil\n`;
      marshaller += `${indent.pop().get()}}\n`;
    } else {
      let assignment = val;
      if (go.isPtr(addlProps.itemType, "time")) {
        assignment = `(*${addlProps.itemType.ptrType.format})(${val})`;
      }
      marshaller += `${indent.push().get()}${objectMap}[${key}] = ${assignment}\n`;
    }
    marshaller += `${indent.pop().get()}}\n`;
    marshaller += `${indent.pop().get()}}\n`;
  }
  return marshaller;
}

/**
 * generates the UnmarshalJSON method for the provided type.
 * the method impl is added to modelDef.SerDe.methods.
 *
 * @param modelDef the type for which to emit the method
 * @param options the Go emitter options
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 */
function generateJSONUnmarshaller(
  modelDef: ModelDef,
  options: go.Options,
  imports: ImportManager,
  indent: helpers.Indentation,
): void {
  // there's a corner-case where a derived type might not add any new fields (Cookiecuttershark).
  // in this case skip adding the unmarshaller as it's not necessary and doesn't compile.
  if (modelDef.Model.fields.length === 0) {
    return;
  }
  imports.add("encoding/json");
  imports.add("fmt");
  const typeName = modelDef.Model.name;
  const receiver = modelDef.receiverName();
  const scope = Scope.forFunction(modelDef.Model.pkg, [receiver, "data"]);
  const rawMsg = scope.declare("rawMsg");
  const err = scope.child().declare("err");
  let unmarshaller = `func (${receiver} *${typeName}) UnmarshalJSON(data []byte) error {\n`;
  unmarshaller += `${indent.get()}var ${rawMsg} map[string]json.RawMessage\n`;
  unmarshaller += `${indent.get()}if ${err} := json.Unmarshal(data, &${rawMsg}); ${err} != nil {\n`;
  unmarshaller += `${indent.push().get()}return fmt.Errorf("unmarshalling type %T: %s", ${receiver}, ${err}.Error())\n`;
  unmarshaller += `${indent.pop().get()}}\n`;
  unmarshaller += generateJSONUnmarshallerBody(
    modelDef,
    receiver,
    rawMsg,
    scope,
    options,
    imports,
    indent,
  );
  unmarshaller += "}\n\n";
  modelDef.SerDe.methods.push({
    name: "UnmarshalJSON",
    desc: `UnmarshalJSON implements the json.Unmarshaller interface for type ${typeName}.`,
    text: unmarshaller,
  });
}

/**
 * generates the contents of UnmarshalJSON that decode the target type
 *
 * @param modelDef the type being decoded
 * @param receiver the receiver for the UnmarshalJSON method
 * @param rawMsg the name of the map that holds the raw fields
 * @param scope the scope of the UnmarshalJSON method
 * @param options the Go emitter options
 * @param imports the import manager currently in scope
 * @param indent the indentation helper currently in scope
 * @returns the text for decoding the target type
 */
function generateJSONUnmarshallerBody(
  modelDef: ModelDef,
  receiver: string,
  rawMsg: string,
  scope: Scope,
  options: go.Options,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  // key and val are declared by the for statement and err by its body.
  // they're allocated together as they don't overlap.
  const loop = scope.child();
  const key = loop.declare("key");
  const val = loop.declare("val");
  const err = loop.declare("err");
  // we almost always need to have an error check when unmarshaling the values.
  // however, fields that are raw JSON don't require any unmarshaling. so, if all
  // of the fields in a type are raw JSON, then the error check isn't necessary
  // and can be elided (the linter complains about it otherwise).
  let needsErrCheck = false;

  const emitAddlProps = function (addlProps: go.Map): string {
    // indent is at the case body level when called
    let addlPropsText = `${indent.get()}if ${receiver}.AdditionalProperties == nil {\n`;
    const ref = addlProps.itemType.kind === "ptr" ? "&" : "";
    addlPropsText += `${indent.push().get()}${receiver}.AdditionalProperties = ${go.getTypeDeclaration(addlProps, modelDef.Model.pkg)}{}\n`;
    addlPropsText += `${indent.pop().get()}}\n`;
    addlPropsText += `${indent.get()}if ${val} != nil {\n`;
    // declared within the if statement in the default case
    const aux = loop.child().child().declare("aux");
    let auxType = go.getTypeDeclaration(go.unwrapPtr(addlProps.itemType), modelDef.Model.pkg);
    let assignment = `${ref}${aux}`;
    if (go.isPtr(addlProps.itemType, "time")) {
      imports.add("time");
      auxType = addlProps.itemType.ptrType.format;
      assignment = `(*time.Time)(${assignment})`;
    }
    addlPropsText += `${indent.push().get()}var ${aux} ${auxType}\n`;
    if (helpers.recursiveUnwrapMapSlice(addlProps.itemType).kind === "interface") {
      addlPropsText += `${indent.get()}${aux}, ${err} = ${helpers.getDiscriminatorUnmarshallerName(addlProps.itemType)}(${val})\n`;
    } else {
      addlPropsText += `${indent.get()}${err} = json.Unmarshal(${val}, &${aux})\n`;
    }
    addlPropsText += `${indent.get()}${receiver}.AdditionalProperties[${key}] = ${assignment}\n`;
    addlPropsText += `${indent.pop().get()}}\n`;
    addlPropsText += `${indent.get()}delete(${rawMsg}, ${key})\n`;
    needsErrCheck = true;
    return addlPropsText;
  };

  const emitSwitchCase = function (): string {
    // indent is at level 2 (for loop body) when called
    let unmarshalBody = "";
    let addlProps: go.Map | undefined;
    unmarshalBody += `${indent.get()}switch ${key} {\n`;
    for (const field of modelDef.Model.fields) {
      if (go.isAdditionalProperties(field)) {
        addlProps = field.type;
        continue;
      }
      // dispatch on the unwrapped type; pointer-ness is captured in the code model.
      const fieldType = go.unwrapPtr(field.type);
      unmarshalBody += `${indent.get()}case "${field.serializedName}":\n`;
      indent.push(); // case body level
      const caseScope = loop.child();
      if (helpers.recursiveUnwrapMapSlice(fieldType).kind === "interface") {
        unmarshalBody += `${indent.get()}${receiver}.${field.name}, ${err} = ${helpers.getDiscriminatorUnmarshallerName(fieldType)}(${val})\n`;
        needsErrCheck = true;
      } else if (fieldType.kind === "sliceArray") {
        unmarshalBody += `${indent.get()}${err} = unpopulateStringArray(${val}, "${field.name}", &${receiver}.${field.name}, "${getSliceArrayDelimiter(fieldType.delimiter)}")\n`;
        modelDef.SerDe.needsJSONUnpopulateStringArray = true;
        needsErrCheck = true;
      } else if (fieldType.kind === "time") {
        unmarshalBody += `${indent.get()}${err} = unpopulateTime[datetime.${fieldType.format}](${val}, "${field.name}", &${receiver}.${field.name})\n`;
        modelDef.SerDe.needsJSONUnpopulateTime = true;
        needsErrCheck = true;
      } else if (go.isSlice(fieldType, "time")) {
        imports.add("time");
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
        const elementType = go.unwrapPtr(fieldType.itemType);
        const elementPtr = helpers.deref(fieldType.itemType);
        const aux = caseScope.declare("aux");
        const au = caseScope.child().declare("au");
        unmarshalBody += `${indent.get()}var ${aux} []${elementPtr}datetime.${elementType.format}\n`;
        unmarshalBody += `${indent.get()}${err} = unpopulate(${val}, "${field.name}", &${aux})\n`;
        unmarshalBody += `${indent.get()}for _, ${au} := range ${aux} {\n`;
        unmarshalBody += `${indent.push().get()}${receiver}.${field.name} = append(${receiver}.${field.name}, (${elementPtr}time.Time)(${au}))\n`;
        unmarshalBody += `${indent.pop().get()}}\n`;
        modelDef.SerDe.needsJSONUnpopulate = true;
        needsErrCheck = true;
      } else if (fieldType.kind === "encodedBytes") {
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime");
        unmarshalBody += `${indent.get()}if ${val} != nil && string(${val}) != "null" {\n`;
        unmarshalBody += `${indent.push().get()}${err} = runtime.DecodeByteArray(string(${val}), &${receiver}.${field.name}, runtime.Base64${fieldType.encoding}Format)\n`;
        unmarshalBody += `${indent.pop().get()}}\n`;
        needsErrCheck = true;
      } else if (go.isSlice(fieldType, "encodedBytes")) {
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime");
        const encodedValue = caseScope.declare("encodedValue");
        const i = caseScope.child().child().declare("i");
        unmarshalBody += `${indent.get()}var ${encodedValue} []string\n`;
        unmarshalBody += `${indent.get()}${err} = unpopulate(${val}, "${field.name}", &${encodedValue})\n`;
        unmarshalBody += `${indent.get()}if ${err} == nil && len(${encodedValue}) > 0 {\n`;
        indent.push();
        unmarshalBody += `${indent.get()}${receiver}.${field.name} = make([][]byte, len(${encodedValue}))\n`;
        unmarshalBody += `${indent.get()}for ${i} := 0; ${i} < len(${encodedValue}) && ${err} == nil; ${i}++ {\n`;
        unmarshalBody += `${indent.push().get()}${err} = runtime.DecodeByteArray(${encodedValue}[${i}], &${receiver}.${field.name}[${i}], runtime.Base64${fieldType.itemType.encoding}Format)\n`;
        unmarshalBody += `${indent.pop().get()}}\n`;
        indent.pop();
        unmarshalBody += `${indent.get()}}\n`;
        modelDef.SerDe.needsJSONUnpopulate = true;
        needsErrCheck = true;
      } else if (fieldType.kind === "rawJSON") {
        unmarshalBody += `${indent.get()}if string(${val}) != "null" {\n`;
        unmarshalBody += `${indent.push().get()}${receiver}.${field.name} = ${val}\n`;
        unmarshalBody += `${indent.pop().get()}}\n`;
      } else if (go.isScalar(fieldType, "bool") && fieldType.encodeAsString) {
        imports.add("strconv");
        imports.add("strings");
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/to");
        const closure = caseScope.child();
        const encodedValue = closure.declare("encodedValue");
        const v = closure.declare("v");
        const parseErr = closure.declare("parseErr");
        unmarshalBody += `${indent.get()}${err} = unpopulateFromString(${val}, "${field.name}", func(${encodedValue} string) error {\n`;
        unmarshalBody += `${indent.push().get()}${v}, ${parseErr} := strconv.ParseBool(strings.ToLower(${encodedValue}))\n`;
        unmarshalBody += `${indent.get()}${helpers.buildIfBlock(indent, {
          condition: `${parseErr} == nil`,
          body: (indent) => `${indent.get()}${receiver}.${field.name} = to.Ptr(${v})\n`,
        })}\n`;
        unmarshalBody += `${indent.get()}return ${parseErr}\n`;
        unmarshalBody += `${indent.pop().get()}})\n`;
        modelDef.SerDe.needsJSONUnpopulateFromString = true;
        needsErrCheck = true;
      } else if (
        go.isScalar(
          fieldType,
          "uint8",
          "uint16",
          "uint32",
          "uint64",
          "int8",
          "int16",
          "int32",
          "int64",
        ) &&
        fieldType.encodeAsString
      ) {
        const scalarType = fieldType.type;
        imports.add("strconv");
        imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/to");
        const closure = caseScope.child();
        const encodedValue = closure.declare("encodedValue");
        const v = closure.declare("v");
        const parseErr = closure.declare("parseErr");
        unmarshalBody += `${indent.get()}${err} = unpopulateFromString(${val}, "${field.name}", func(${encodedValue} string) error {\n`;
        unmarshalBody += `${indent.push().get()}${v}, ${parseErr} := strconv.${fieldType.type.startsWith("int") ? "ParseInt" : "ParseUint"}(${encodedValue}, 10, 0)\n`;
        unmarshalBody += `${indent.get()}${helpers.buildIfBlock(indent, {
          condition: `${parseErr} == nil`,
          body: (indent) => {
            let fieldExpr = v;
            if (
              (scalarType.startsWith("uint") && scalarType !== "uint64") ||
              (scalarType.startsWith("int") && scalarType !== "int64")
            ) {
              fieldExpr = `${scalarType}(${fieldExpr})`;
            }
            return `${indent.get()}${receiver}.${field.name} = to.Ptr(${fieldExpr})\n`;
          },
        })}\n`;
        unmarshalBody += `${indent.get()}return ${parseErr}\n`;
        unmarshalBody += `${indent.pop().get()}})\n`;
        modelDef.SerDe.needsJSONUnpopulateFromString = true;
        needsErrCheck = true;
      } else {
        const unpopulateField = `${err} = unpopulate(${val}, "${field.name}", &${receiver}.${field.name})\n`;
        if (fieldType.kind === "string" && field.annotations.unmarshalEmptyStringAsNil) {
          unmarshalBody += `${indent.get()}${helpers.buildIfBlock(indent, {
            condition: `string(${val}) != \`""\``,
            body: (indent) => `${indent.get()}${unpopulateField}`,
          })}\n`;
        } else {
          unmarshalBody += `${indent.get()}${unpopulateField}`;
        }
        modelDef.SerDe.needsJSONUnpopulate = true;
        needsErrCheck = true;
      }
      unmarshalBody += `${indent.get()}delete(${rawMsg}, ${key})\n`;
      indent.pop(); // back to switch level
    }
    if (addlProps) {
      unmarshalBody += `${indent.get()}default:\n`;
      indent.push(); // case body level
      unmarshalBody += emitAddlProps(addlProps);
      indent.pop();
    } else if (options["disallow-unknown-fields"]) {
      unmarshalBody += `${indent.get()}default:\n`;
      unmarshalBody += `${indent.push().get()}${err} = fmt.Errorf("unmarshalling type %T, unknown field %q", ${receiver}, ${key})\n`;
      indent.pop();
      needsErrCheck = true;
    }
    unmarshalBody += `${indent.get()}}\n`;
    return unmarshalBody;
  };

  let unmarshalBody = `${indent.get()}for ${key}, ${val} := range ${rawMsg} {\n`;
  indent.push(); // level 2 (for loop body)

  // emitSwitchCase sets needsErrCheck so we must call it first
  const switchCaseBody = emitSwitchCase();

  if (needsErrCheck) {
    unmarshalBody += `${indent.get()}var ${err} error\n`;
  }
  unmarshalBody += switchCaseBody;
  if (needsErrCheck) {
    unmarshalBody += `${indent.get()}if ${err} != nil {\n`;
    unmarshalBody += `${indent.push().get()}return fmt.Errorf("unmarshalling type %T: %s", ${receiver}, ${err}.Error())\n`;
    unmarshalBody += `${indent.pop().get()}}\n`;
  }
  indent.pop(); // level 1
  unmarshalBody += `${indent.get()}}\n`; // end for key, val := range rawMsg
  unmarshalBody += `${indent.get()}return nil\n`;
  return unmarshalBody;
}

/**
 * returns the delimiter to emit for the specified value
 *
 * @param delimiter the name of the delimiter
 * @returns the delimiter text
 */
function getSliceArrayDelimiter(delimiter: go.SliceArrayDelimiter): string {
  switch (delimiter) {
    case "comma":
      return ",";
    case "space":
      return " ";
    case "pipe":
      return "|";
    case "newline":
      return "\\n";
  }
}

/** the names declared by a custom XML marshaller/unmarshaller for its alias type */
interface XMLAliasNames {
  /** the scope of the method */
  scope: Scope;
  /** the alias type for the model */
  alias: string;
  /** the local that wraps the receiver in the alias type */
  aux: string;
}

/**
 * creates the scope for a custom XML marshaller/unmarshaller and declares its alias names.
 *
 * @param modelDef the type for which to implement the method
 * @param receiver the receiver of the method
 * @param params the parameter names of the method
 * @returns the scope and alias names for the method
 */
function newXMLAliasNames(
  modelDef: ModelDef,
  receiver: string,
  params: Array<string>,
): XMLAliasNames {
  // the locals also yield to the imported packages
  const scope = Scope.forFunction(modelDef.Model.pkg, [receiver, ...params, "time", "xml"]);
  return { scope, alias: scope.declare("alias"), aux: scope.declare("aux") };
}

/**
 * generates an implementation of MarshalXML for the provided type.
 * the method impl is added to modelDef.SerDe.methods.
 *
 * @param modelDef the type for which to implement MarshalXML
 * @param imports the import manager currently in scope
 */
function generateXMLMarshaller(
  modelDef: ModelDef,
  imports: ImportManager,
  indent: helpers.Indentation,
): void {
  // only needed for types with time.Time, maps, or where the XML name doesn't match the type name
  const receiver = modelDef.receiverName();
  const names = newXMLAliasNames(modelDef, receiver, ["enc", "start"]);
  const desc = `MarshalXML implements the xml.Marshaller interface for type ${modelDef.Model.name}.`;
  let text = `func (${receiver} ${modelDef.Model.name}) MarshalXML(enc *xml.Encoder, start xml.StartElement) error {\n`;
  if (modelDef.Model.xmlName) {
    text += `${indent.get()}start.Name.Local = ${helpers.formatGoStringLiteral(modelDef.Model.xmlName)}\n`;
  }
  // declare the type aliases for custom marshalling first
  // as the containing type's alias type depends on them.
  // fields of the same model type share its alias.
  for (const field of modelDef.Model.fields) {
    if (fieldNeedsXMLNestedModelMarshalling(field)) {
      const fieldType = go.unwrapPtr(field.type);
      if (!names.scope.lookup(fieldType)) {
        const nestedAlias = names.scope.declareFor(fieldType, naming.uncapitalize(fieldType.name));
        text += `${indent.get()}type ${nestedAlias} ${fieldType.name}\n`;
      }
    }
  }
  text += generateAliasType(modelDef.Model, receiver, names, true, imports, indent);
  for (const field of modelDef.Model.fields) {
    const fieldType = go.unwrapPtr(field.type);
    if (fieldType.kind === "slice") {
      text += `${indent.get()}if ${receiver}.${field.name} != nil {\n`;
      text += `${indent.push().get()}${names.aux}.${field.name} = &${receiver}.${field.name}\n`;
      text += `${indent.pop().get()}}\n`;
    } else if (go.isAdditionalProperties(field) || fieldType.kind === "map") {
      text += `${indent.get()}${names.aux}.${field.name} = (additionalProperties)(${receiver}.${field.name})\n`;
    } else if (fieldType.kind === "encodedBytes") {
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime");
      const encoded = names.scope.child().declare(`encoded${field.name}`);
      text += `${indent.get()}if ${receiver}.${field.name} != nil {\n`;
      indent.push();
      text += `${indent.get()}${encoded} := runtime.EncodeByteArray(${receiver}.${field.name}, runtime.Base64${fieldType.encoding}Format)\n`;
      text += `${indent.get()}${names.aux}.${field.name} = &${encoded}\n`;
      indent.pop();
      text += `${indent.get()}}\n`;
    } else if (fieldNeedsXMLNestedModelMarshalling(field)) {
      text += `${indent.get()}${helpers.buildIfBlock(indent, {
        condition: `${receiver}.${field.name} != nil`,
        body: (indent) =>
          `${indent.get()}${names.aux}.${field.name} = (*${names.scope.lookup(fieldType)})(${receiver}.${field.name})\n`,
      })}\n`;
    }
  }
  text += `${indent.get()}return enc.EncodeElement(${names.aux}, start)\n`;
  text += "}\n\n";
  modelDef.SerDe.methods.push({ name: "MarshalXML", desc: desc, text: text });
}

/**
 * generates an implementation of UnmarshalXML for the provided type.
 * the method impl is added to modelDef.SerDe.methods.
 *
 * @param modelDef the type for which to implement UnmarshalXML
 * @param imports the import manager currently in scope
 */
function generateXMLUnmarshaller(
  modelDef: ModelDef,
  imports: ImportManager,
  indent: helpers.Indentation,
): void {
  // non-polymorphic case, must be something with time.Time
  const receiver = modelDef.receiverName();
  const names = newXMLAliasNames(modelDef, receiver, ["dec", "start"]);
  const desc = `UnmarshalXML implements the xml.Unmarshaller interface for type ${modelDef.Model.name}.`;
  let text = `func (${receiver} *${modelDef.Model.name}) UnmarshalXML(dec *xml.Decoder, start xml.StartElement) error {\n`;
  text += generateAliasType(modelDef.Model, receiver, names, false, imports, indent);
  // each err is scoped to its if statement
  const err = names.scope.child().declare("err");
  text += `${indent.get()}if ${err} := dec.DecodeElement(${names.aux}, &start); ${err} != nil {\n`;
  text += `${indent.push().get()}return ${err}\n`;
  text += `${indent.pop().get()}}\n`;
  for (const field of modelDef.Model.fields) {
    const fieldType = go.unwrapPtr(field.type);
    if (fieldType.kind === "time") {
      text += `${indent.get()}if ${names.aux}.${field.name} != nil && !(*time.Time)(${names.aux}.${field.name}).IsZero() {\n`;
      text += `${indent.push().get()}${receiver}.${field.name} = (*time.Time)(${names.aux}.${field.name})\n`;
      text += `${indent.pop().get()}}\n`;
    } else if (go.isAdditionalProperties(field) || fieldType.kind === "map") {
      text += `${indent.get()}${receiver}.${field.name} = (map[string]*string)(${names.aux}.${field.name})\n`;
    } else if (fieldType.kind === "encodedBytes") {
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime");
      const blockErr = names.scope.child().child().declare("err");
      text += `${indent.get()}if ${names.aux}.${field.name} != nil {\n`;
      indent.push();
      text += `${indent.get()}if ${blockErr} := runtime.DecodeByteArray(*${names.aux}.${field.name}, &${receiver}.${field.name}, runtime.Base64${fieldType.encoding}Format); ${blockErr} != nil {\n`;
      text += `${indent.push().get()}return ${blockErr}\n`;
      text += `${indent.pop().get()}}\n`;
      indent.pop();
      text += `${indent.get()}}\n`;
    }
  }
  text += `${indent.get()}return nil\n`;
  text += "}\n\n";
  modelDef.SerDe.methods.push({ name: "UnmarshalXML", desc: desc, text: text });
}

/**
 * generates an alias type used by custom XML marshaller/unmarshaller
 *
 * @param modelType the type for which to create the alias
 * @param receiver the name of the receiver for the type's serde method
 * @param names the alias names declared by the serde method
 * @param forMarshal when true, indicates type is to be used in a marshaller (else an unmarshaller)
 * @returns the text for an initialized type alias
 */
function generateAliasType(
  modelType: go.Model | go.PolymorphicModel,
  receiver: string,
  names: XMLAliasNames,
  forMarshal: boolean,
  imports: ImportManager,
  indent: helpers.Indentation,
): string {
  let text = `${indent.get()}type ${names.alias} ${modelType.name}\n`;
  text += `${indent.get()}${names.aux} := &struct {\n`;
  text += `${indent.push().get()}*${names.alias}\n`;
  for (const field of modelType.fields) {
    const fieldType = go.unwrapPtr(field.type);
    const sn = getXMLSerialization(field, modelType.pkg);
    if (fieldType.kind === "time") {
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
      text += `${indent.get()}${field.name} *datetime.${fieldType.format} ${helpers.formatXMLStructTag(sn)}\n`;
    } else if (go.isAdditionalProperties(field) || fieldType.kind === "map") {
      text += `${indent.get()}${field.name} additionalProperties ${helpers.formatXMLStructTag(sn)}\n`;
    } else if (fieldType.kind === "slice") {
      text += `${indent.get()}${field.name} *${go.getTypeDeclaration(fieldType, modelType.pkg)} ${helpers.formatXMLStructTag(sn)}\n`;
    } else if (fieldType.kind === "encodedBytes") {
      text += `${indent.get()}${field.name} *string ${helpers.formatXMLStructTag(sn)}\n`;
    } else if (forMarshal && fieldNeedsXMLNestedModelMarshalling(field)) {
      // only the marshaller declares the nested alias. the unmarshaller decodes
      // nested models through the embedded alias directly into the receiver.
      text += `${indent.get()}${field.name} *${names.scope.lookup(fieldType)} ${helpers.formatXMLStructTag(field.serializedName)}\n`;
    }
  }  text += `${indent.pop().get()}}{\n`;
  let rec = receiver;
  if (forMarshal) {
    rec = "&" + rec;
  }
  text += `${indent.push().get()}${names.alias}: (*${names.alias})(${rec}),\n`;
  if (forMarshal) {
    // emit code to initialize time fields
    for (const field of modelType.fields) {
      const fieldType = go.unwrapPtr(field.type);
      if (fieldType.kind !== "time") {
        continue;
      }
      imports.add("github.com/Azure/azure-sdk-for-go/sdk/azcore/runtime/datetime");
      text += `${indent.get()}${field.name}: (*datetime.${fieldType.format})(${receiver}.${field.name}),\n`;
    }
  }
  text += `${indent.pop().get()}}\n`;
  return text;
}

/** represents a method on a model */
interface ModelMethod {
  name: string;
  desc: string;
  text: string;
}

/** used to track which serde helpers and methods are required for a struct */
class SerDeInfo {
  methods: Array<ModelMethod>;
  needsJSONPopulate: boolean;
  needsJSONPopulateAny: boolean;
  needsJSONPopulateAsString: boolean;
  needsJSONPopulateByteArray: boolean;
  needsJSONPopulateMultipart: boolean;
  needsJSONPopulateTime: boolean;
  needsJSONPopulateStringArray: boolean;
  needsJSONUnpopulate: boolean;
  needsJSONUnpopulateFromString: boolean;
  needsJSONUnpopulateStringArray: boolean;
  needsJSONUnpopulateTime: boolean;

  constructor() {
    this.methods = new Array<ModelMethod>();
    this.needsJSONPopulate = false;
    this.needsJSONPopulateAny = false;
    this.needsJSONPopulateAsString = false;
    this.needsJSONPopulateByteArray = false;
    this.needsJSONPopulateMultipart = false;
    this.needsJSONPopulateStringArray = false;
    this.needsJSONPopulateTime = false;
    this.needsJSONUnpopulate = false;
    this.needsJSONUnpopulateFromString = false;
    this.needsJSONUnpopulateStringArray = false;
    this.needsJSONUnpopulateTime = false;
  }
}

/** represents model definition as a Go struct */
class ModelDef {
  readonly Model: go.Model | go.PolymorphicModel;
  readonly Format: helpers.SerDeFormat;
  readonly SerDe: SerDeInfo;
  readonly Methods: Array<ModelMethod>;

  constructor(model: go.Model | go.PolymorphicModel, format: helpers.SerDeFormat) {
    this.Model = model;
    this.Format = format;
    this.SerDe = new SerDeInfo();
    this.Methods = new Array<ModelMethod>();
  }

  /** returns the text for the struct definition */
  text(indent: helpers.Indentation): string {
    let text = helpers.formatDocComment(this.Model.docs);
    text += `type ${this.Model.name} struct {\n`;

    // group fields by required/optional/read-only in that order
    this.Model.fields.sort((lhs: go.ModelField, rhs: go.ModelField): number => {
      if (
        (lhs.annotations.required && !rhs.annotations.required) ||
        (!lhs.annotations.readOnly && rhs.annotations.readOnly)
      ) {
        return -1;
      } else if (
        (rhs.annotations.readOnly && !lhs.annotations.readOnly) ||
        (!rhs.annotations.readOnly && lhs.annotations.readOnly)
      ) {
        return 1;
      } else {
        return 0;
      }
    });

    // used to track when to add an extra \n between fields that have comments
    let first = true;

    for (const field of this.Model.fields) {
      if (field.docs.summary || field.docs.description) {
        if (!first) {
          // add an extra new-line between fields IFF the field
          // has a comment and it's not the very first one.
          text += "\n";
        }
        text += helpers.formatDocComment(field.docs);
      }
      let typeName = go.getTypeDeclaration(field.type, this.Model.pkg);
      const fieldType = go.unwrapPtr(field.type);
      if (fieldType.kind === "literal") {
        // for constants we use the underlying type name; getTypeDeclaration above emits the pointer.
        typeName = `${helpers.deref(field.type)}${go.getLiteralTypeDeclaration(fieldType.type)}`;
      }
      let serialization = field.serializedName;
      if (this.Format === "JSON") {
        serialization += ",omitempty";
      } else if (this.Format === "XML") {
        serialization = getXMLSerialization(field, this.Model.pkg);
      }
      let tag = "";
      // only emit tags for XML; JSON uses custom marshallers/unmarshallers
      if (this.Format === "XML" && !go.isAdditionalProperties(field)) {
        tag = ` ${helpers.formatXMLStructTag(serialization)}`;
      }
      text += `${indent.get()}${field.name} ${typeName}${tag}\n`;
      first = false;
    }

    text += "}\n\n";
    return text;
  }

  /** returns the name to use for method receivers on this struct */
  receiverName(): string {
    const typeName = this.Model.name;
    return typeName[0].toLowerCase();
  }
}

/**
 * returns the serialization options to use in the XML tag on a model field
 *
 * @param field the field for which to construct the tag's contents
 * @returns the contents for the XML tag
 */
function getXMLSerialization(field: go.ModelField, pkg: go.PackageContent): string {
  let serialization = field.serializedName;
  switch (field.xmlKind) {
    case "attribute":
      serialization += ",attr";
      return serialization;
    case "text":
      serialization = ",chardata";
      return serialization;
  }

  if (field.type.kind === "slice") {
    // arrays can be wrapped or unwrapped.  here's a wrapped example
    // note how the array of apple objects is "wrapped" in GoodApples
    // <AppleBarrel>
    //   <GoodApples>
    //     <Apple>Fuji</Apple>
    //     <Apple>Gala</Apple>
    //   </GoodApples>
    // </AppleBarrel>

    // here's an unwrapped example, the array of slide objects
    // is embedded directly in the object (no "wrapping")
    // <slideshow>
    //   <slide>
    //     <title>Wake up to WonderWidgets!</title>
    //   </slide>
    //   <slide>
    //     <title>Overview</title>
    //   </slide>
    // </slideshow>

    // for unwrapped lists we use the serialized name on the field
    if (field.xmlKind !== "unwrappedList") {
      // start with the serialized name of the element, preferring xml name if available
      const unwrappedPtrType = go.unwrapPtr(field.type.itemType);
      const inner = field.type.xmlName
        ? field.type.xmlName
        : (go.hasXMLName(unwrappedPtrType) ?? go.getTypeDeclaration(unwrappedPtrType, pkg));
      serialization += `>${inner}`;
    }
  }
  return serialization;
}

/** expanded version of helpers.formatLiteralValue than handles slices */
function formatLiteralValue(
  type: go.Literal | go.Slice<go.Literal<go.Constant | go.Scalar | go.String>>,
  pkg: go.PackageContent,
  withCast: boolean,
): string {
  switch (type.kind) {
    case "literal":
      return helpers.formatLiteralValue(type, withCast);
    case "slice":
      return `[]${go.getTypeDeclaration(type.itemType.type, pkg)}{${helpers.formatLiteralValue(type.itemType, withCast)}}`;
  }
}
