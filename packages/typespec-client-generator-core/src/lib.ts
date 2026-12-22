import {
  createTypeSpecLibrary,
  fileRef,
  type JSONSchemaType,
  paramMessage,
} from "@typespec/compiler";

import type {
  BrandedSdkEmitterOptionsInterface,
  TCGCEmitterOptions,
  UnbrandedSdkEmitterOptionsInterface,
} from "./internal-utils.js";

// `api-version` accepts either a string (single service / `latest` / `all`) or a
// map from service namespace names or nested namespace segments to versions.
const apiVersionSchema = {
  oneOf: [
    {
      type: "string",
      nullable: true,
    },
    {
      type: "object",
      additionalProperties: {
        oneOf: [
          { type: "string" },
          {
            type: "object",
            additionalProperties: true,
            required: [],
          },
        ],
      },
      required: [],
      nullable: true,
    },
  ],
  description:
    "Use this flag if you would like to generate the sdk only for a specific version. Default value is the latest version. Also accepts values `latest` and `all`. For multi-service packages, provide a map from each service namespace to its desired version. Nested namespaces must be represented as nested objects in `tspconfig.yaml`; services not listed default to their latest version.",
} as any;

export const UnbrandedSdkEmitterOptions = {
  "generate-protocol-methods": {
    "generate-protocol-methods": {
      type: "boolean",
      nullable: true,
      description:
        "When set to `true`, the emitter will generate low-level protocol methods for each service operation if `@protocolAPI` is not set for an operation. Default value is `true`.",
    },
  },
  "generate-convenience-methods": {
    "generate-convenience-methods": {
      type: "boolean",
      nullable: true,
      description:
        "When set to `true`, the emitter will generate convenience methods for each service operation if `@convenientAPI` is not set for an operation. Default value is `true`.",
    },
  },
  "use-client-name-for-friendly-name-source": {
    "use-client-name-for-friendly-name-source": {
      type: "boolean",
      nullable: true,
      description:
        "Use scoped `@clientName` overrides on source types when resolving `@friendlyName` templates. Default value is `true`. Set to `false` to preserve names based on the original TypeSpec source names.",
    },
  },
  "api-version": {
    "api-version": apiVersionSchema,
  },
  license: {
    license: {
      type: "object",
      additionalProperties: false,
      nullable: true,
      required: ["name"],
      properties: {
        name: {
          type: "string",
          nullable: false,
          description:
            "License name. The config is required. Predefined license are: MIT License, Apache License 2.0, BSD 3-Clause License, MPL 2.0, GPL-3.0, LGPL-3.0. For other license, you need to configure all the other license config manually.",
        },
        company: {
          type: "string",
          nullable: true,
          description: "License company name. It will be used in copyright sentences.",
        },
        link: {
          type: "string",
          nullable: true,
          description: "License link.",
        },
        header: {
          type: "string",
          nullable: true,
          description:
            "License header. It will be used in the header comment of generated client code.",
        },
        description: {
          type: "string",
          nullable: true,
          description: "License description. The full license text.",
        },
      },
      description: "License information for the generated client code.",
    },
  },
} as const;

const UnbrandedSdkEmitterOptionsInterfaceSchema: JSONSchemaType<UnbrandedSdkEmitterOptionsInterface> =
  {
    type: "object",
    additionalProperties: false,
    properties: {
      ...UnbrandedSdkEmitterOptions["generate-protocol-methods"],
      ...UnbrandedSdkEmitterOptions["generate-convenience-methods"],
      ...UnbrandedSdkEmitterOptions["use-client-name-for-friendly-name-source"],
      ...UnbrandedSdkEmitterOptions["api-version"],
      ...UnbrandedSdkEmitterOptions["license"],
    },
  };

export const BrandedSdkEmitterOptions = {
  "examples-dir": {
    "examples-dir": {
      type: "string",
      nullable: true,
      format: "absolute-path",
      description:
        "Overrides the directory for legacy JSON example files. When unset, TCGC looks for `examples.yaml` or `examples/*.yaml` at the project root, falling back to legacy JSON files in `examples` when no unified files are present.\n\n**Caution:** explicitly setting this option disables unified YAML discovery. See [Author API examples in YAML](https://azure.github.io/typespec-azure/docs/howtos/examples/).",
    },
  },
  namespace: {
    namespace: {
      type: "string",
      nullable: true,
      description:
        "Specifies the namespace you want to override for namespaces set in the spec. With this config, all namespace for the spec types will default to it.",
    },
  },
} as const;

const BrandedSdkEmitterOptionsSchema: JSONSchemaType<BrandedSdkEmitterOptionsInterface> = {
  type: "object",
  additionalProperties: false,
  properties: {
    ...UnbrandedSdkEmitterOptionsInterfaceSchema.properties!,
    ...BrandedSdkEmitterOptions["examples-dir"],
    ...BrandedSdkEmitterOptions["namespace"],
  },
};

const TCGCEmitterOptionsSchema: JSONSchemaType<TCGCEmitterOptions> = {
  type: "object",
  additionalProperties: false,
  properties: {
    "emitter-name": {
      type: "string",
      nullable: true,
      description: "Set `emitter-name` to output TCGC code models for specific language's emitter.",
    },
    ...BrandedSdkEmitterOptionsSchema.properties!,
  },
};

const diagnosticDocsBaseUrl =
  "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/reference/diagnostics";

/**
 * Build the `docs` and `url` fields for a diagnostic from its code. `docs` points at the source
 * markdown used to generate the reference page; `url` links to that published page so editors can
 * surface it (for example as a clickable diagnostic code).
 */
function doc(code: string) {
  return {
    docs: fileRef.fromPackageRoot(`src/diagnostics/${code}.md`),
    url: `${diagnosticDocsBaseUrl}/${code}`,
  };
}

export const $lib = createTypeSpecLibrary({
  name: "@azure-tools/typespec-client-generator-core",
  diagnostics: {
    "union-model-discriminator-conflict": {
      ...doc("union-model-discriminator-conflict"),
      severity: "error",
      messages: {
        default: paramMessage`Discriminated union '${"unionName"}' cannot be converted to a polymorphic SDK model because model '${"modelName"}' in its hierarchy uses @discriminator. Use @discriminated on the union without @discriminator on its model hierarchy, or set \`convertDiscriminatedUnionsToModels\` to \`false\` to retain union representations.`,
      },
    },
    "union-model-conversion-conflict": {
      ...doc("union-model-conversion-conflict"),
      severity: "error",
      messages: {
        default: paramMessage`Discriminated union '${"unionName"}' has conflicting discriminator metadata for its base model hierarchy. Use consistent discriminator properties and tag mappings, or set \`convertDiscriminatedUnionsToModels\` to \`false\` to retain union representations.`,
      },
    },
    "union-null": {
      ...doc("union-null"),
      severity: "warning",
      messages: {
        default: "Cannot have a union containing only null types.",
      },
    },
    "union-circular": {
      ...doc("union-circular"),
      severity: "warning",
      messages: {
        default: "Cannot have a union containing self.",
      },
    },
    "invalid-access": {
      ...doc("invalid-access"),
      severity: "error",
      messages: {
        default: `Access value must be "public" or "internal".`,
      },
    },
    "invalid-usage": {
      ...doc("invalid-usage"),
      severity: "error",
      messages: {
        default: `Usage value must be one of: 2 (input), 4 (output), 256 (json), or 512 (xml).`,
      },
    },
    "lro-status-metadata-structural-property": {
      ...doc("lro-status-metadata-structural-property"),
      severity: "error",
      messages: {
        default: paramMessage`@lroStatusMetadata cannot select the status monitor's ${"role"} property '${"propertyName"}'.`,
      },
    },
    "lro-operation-id-invalid-target": {
      ...doc("lro-operation-id-invalid-target"),
      severity: "error",
      messages: {
        default:
          "@lroOperationId can only be applied to a path parameter of the linked status-monitor operation or a string-like property of its response model.",
      },
    },
    "lro-operation-id-duplicate": {
      ...doc("lro-operation-id-duplicate"),
      severity: "error",
      messages: {
        default:
          "@lroOperationId selects more than one source of the same kind on the linked status-monitor operation in the active emitter scope.",
      },
    },
    "lro-operation-id-missing-link": {
      ...doc("lro-operation-id-missing-link"),
      severity: "error",
      messages: {
        default:
          "@lroOperationId requires the linked status-monitor operation to be reached through a response header or URL-valued body property.",
      },
    },
    "conflicting-multipart-model-usage": {
      ...doc("conflicting-multipart-model-usage"),
      severity: "error",
      messages: {
        default: paramMessage`Model '${"modelName"}' cannot be used as both multipart/form-data input and regular body input. You can create a separate model with name 'model ${"modelName"}FormData' extends ${"modelName"} {}`,
      },
    },
    "wrong-client-decorator": {
      ...doc("wrong-client-decorator"),
      severity: "warning",
      messages: {
        default: "@client should decorate namespace or interface in client.tsp",
      },
    },
    "unsupported-kind": {
      ...doc("unsupported-kind"),
      severity: "warning",
      messages: {
        default: paramMessage`Unsupported kind ${"kind"}`,
      },
    },
    "server-param-not-path": {
      ...doc("server-param-not-path"),
      severity: "error",
      messages: {
        default: paramMessage`Template argument ${"templateArgumentName"} is not a path parameter, it is a ${"templateArgumentType"}. It has to be a path.`,
      },
    },
    "multiple-response-types": {
      ...doc("multiple-response-types"),
      severity: "warning",
      messages: {
        default: paramMessage`Multiple response types found in operation ${"operation"}. Some emitters might not support returning all of these response types`,
      },
    },
    "no-corresponding-method-param": {
      ...doc("no-corresponding-method-param"),
      severity: "error",
      messages: {
        default: paramMessage`Missing HTTP operation parameter "${"paramName"}" in method "${"methodName"}". Please check the method definition.`,
      },
    },
    "unsupported-protocol": {
      ...doc("unsupported-protocol"),
      severity: "error",
      messages: {
        default: "Currently we only support HTTP and HTTPS protocols",
      },
    },
    "no-emitter-name": {
      ...doc("no-emitter-name"),
      severity: "warning",
      messages: {
        default: "Can not find name for your emitter, please check your emitter name.",
      },
    },
    "unsupported-generic-decorator-arg-type": {
      ...doc("unsupported-generic-decorator-arg-type"),
      severity: "warning",
      messages: {
        default: paramMessage`Can not parse the arg type for decorator "${"decoratorName"}".`,
      },
    },
    "empty-client-name": {
      ...doc("empty-client-name"),
      severity: "warning",
      messages: {
        default: `Cannot pass an empty value to the @clientName decorator`,
      },
    },
    "override-parameters-mismatch": {
      ...doc("override-parameters-mismatch"),
      severity: "error",
      messages: {
        default: paramMessage`Method "${"methodName"}" has different parameters definition from the override operation. Please check the parameter defined in the override operation: "${"checkParameter"}".`,
      },
    },
    "override-response-replacement": {
      ...doc("override-response-replacement"),
      severity: "warning",
      messages: {
        default: paramMessage`Method "${"methodName"}" has an intentional response replacement in the override operation. Suppress this warning if the replacement is expected.`,
      },
    },
    "duplicate-client-name": {
      ...doc("duplicate-client-name"),
      severity: "error",
      messages: {
        default: paramMessage`Client name: "${"name"}" is duplicated in language scope: "${"scope"}"`,
        nonDecorator: paramMessage`Client name: "${"name"}" is defined somewhere causing naming conflicts in language scope: "${"scope"}"`,
      },
    },
    "duplicate-client-name-warning": {
      ...doc("duplicate-client-name-warning"),
      severity: "warning",
      messages: {
        default: paramMessage`Client name: "${"name"}" is duplicated in language scope: "${"scope"}"`,
        nonDecorator: paramMessage`Client name: "${"name"}" is defined somewhere causing naming conflicts in language scope: "${"scope"}"`,
      },
    },
    "client-name-ineffective": {
      ...doc("client-name-ineffective"),
      severity: "error",
      messages: {
        default: paramMessage`Application of @clientName decorator to ${"name"} is not effective because it is applied to the override method. Please apply it on the original method definition "${"originalMethodName"}" instead.`,
      },
    },
    "example-loading": {
      ...doc("example-loading"),
      severity: "warning",
      messages: {
        default: paramMessage`Skipped loading invalid example file: ${"filename"}. Error: ${"error"}`,
        noDirectory: paramMessage`Skipping example loading from ${"directory"} because there was an error reading the directory.`,
        noOperationId: paramMessage`Skipping example file ${"filename"} because it does not contain an operationId and/or title.`,
      },
    },
    "duplicate-example-file": {
      ...doc("duplicate-example-file"),
      severity: "error",
      messages: {
        default: paramMessage`Example file ${"filename"} uses duplicate title '${"title"}' for operationId '${"operationId"}'`,
      },
    },
    "example-value-no-mapping": {
      ...doc("example-value-no-mapping"),
      severity: "warning",
      messages: {
        default: paramMessage`Value in example file '${"relativePath"}' does not follow its definition:\n${"value"}`,
      },
    },
    "flatten-polymorphism": {
      ...doc("flatten-polymorphism"),
      severity: "error",
      messages: {
        default: `Cannot flatten property of polymorphic type.`,
      },
    },
    "conflict-access-override": {
      ...doc("conflict-access-override"),
      severity: "warning",
      messages: {
        default: `@access override conflicts with the access calculated from operation or other @access override.`,
      },
    },
    "empty-client-namespace": {
      ...doc("empty-client-namespace"),
      severity: "warning",
      messages: {
        default: `Cannot pass an empty value to the @clientNamespace decorator`,
      },
    },
    "invalid-alternate-type": {
      ...doc("invalid-alternate-type"),
      severity: "error",
      messages: {
        default: paramMessage`Invalid alternate type. If the source type is Scalar, the alternate type must also be Scalar. Found alternate type kind: '${"kindName"}'`,
      },
    },
    "invalid-initialized-by": {
      ...doc("invalid-initialized-by"),
      severity: "error",
      messages: {
        default: paramMessage`Invalid 'initializedBy' value. ${"message"}`,
      },
    },
    "invalid-deserializeEmptyStringAsNull-target-type": {
      ...doc("invalid-deserializeEmptyStringAsNull-target-type"),
      severity: "error",
      messages: {
        default:
          "@deserializeEmptyStringAsNull can only be applied to `ModelProperty` of type 'string' or a `Scalar` derived from 'string'.",
      },
    },
    "invalid-encode-for-collection-format": {
      ...doc("invalid-encode-for-collection-format"),
      severity: "warning",
      messages: {
        default:
          "Only encode of `ArrayEncoding.pipeDelimited` and `ArrayEncoding.spaceDelimited` is supported for collection format.",
      },
    },
    "invalid-client-lro-result": {
      ...doc("invalid-client-lro-result"),
      severity: "error",
      messages: {
        default: paramMessage`${"reason"}`,
      },
    },
    "non-head-bool-response-decorator": {
      ...doc("non-head-bool-response-decorator"),
      severity: "warning",
      messages: {
        default: paramMessage`@responseAsBool decorator can only be used on HEAD operations. Will ignore decorator on ${"operationName"}.`,
      },
    },
    "require-versioned-service": {
      ...doc("require-versioned-service"),
      severity: "warning",
      description: "Require a versioned service to use this decorator",
      messages: {
        default: paramMessage`Service "${"serviceName"}" must be versioned if you want to apply the "${"decoratorName"}" decorator`,
      },
    },
    "missing-service-versions": {
      ...doc("missing-service-versions"),
      severity: "error",
      description: "Missing service versions",
      messages: {
        default: paramMessage`The @clientApiVersions decorator is missing one or more versions defined in ${"serviceName"}. Client API must support all service versions to ensure compatibility. Missing versions: ${"missingVersions"}. Please update the client API to support all required service versions.`,
      },
    },
    "invalid-client-doc-mode": {
      ...doc("invalid-client-doc-mode"),
      severity: "error",
      messages: {
        default: paramMessage`Invalid mode '${"mode"}' for @clientDoc decorator. Valid values are "append" or "replace".`,
      },
    },
    "multiple-param-alias": {
      ...doc("multiple-param-alias"),
      severity: "warning",
      messages: {
        default: paramMessage`Multiple param aliases applied to '${"originalName"}'. Only the first one '${"firstParamAlias"}' will be used.`,
      },
    },
    "client-location-conflict": {
      ...doc("client-location-conflict"),
      severity: "warning",
      messages: {
        default:
          "@clientLocation with string target could not be used for multiple root clients scenario",
        operationToOperation:
          "`@clientLocation` cannot be used to move an operation to another operation. Operations can only be moved to interfaces or namespaces.",
        modelPropertyToClientInitialization: paramMessage`There is already a parameter called '${"parameterName"}' in the client initialization.`,
        modelPropertyToString:
          "`@clientLocation` can only move model properties to interfaces or namespaces.",
        parameterTypeConflict: paramMessage`@clientLocation cannot move multiple parameters named '${"parameterName"}' with different types to the same client. This often happens when @clientLocation is applied to a templated parameter that is instantiated with different types. Move the parameter on each operation instead, so that it has a consistent type on the client.`,
      },
    },
    "client-location-wrong-type": {
      ...doc("client-location-wrong-type"),
      severity: "warning",
      messages: {
        default:
          "`@clientLocation` could only move operation to the interface or namespace belong to the root namespace with `@service`.",
      },
    },
    "legacy-hierarchy-building-conflict": {
      ...doc("legacy-hierarchy-building-conflict"),
      severity: "warning",
      messages: {
        "property-type-mismatch": paramMessage`@hierarchyBuilding decorator: property '${"propertyName"}' on model '${"childModel"}' has type that does not match the same-named property supplied by the new base chain (rooted at '${"parentModel"}'). The property is dropped from '${"childModel"}' to satisfy the rebase rule (own properties are filtered against the new base chain by name). Consider aligning the types or removing the property from '${"childModel"}'.`,
      },
    },
    "legacy-hierarchy-building-circular-reference": {
      ...doc("legacy-hierarchy-building-circular-reference"),
      severity: "error",
      messages: {
        default: "@hierarchyBuilding decorator causes recursive base type reference.",
      },
    },
    "missing-scope": {
      ...doc("missing-scope"),
      severity: "error",
      messages: {
        default: paramMessage`@scope decorator should be applied with ${"decoratorName"} since it is highly likely this is language-specific`,
      },
    },
    "required-parameter-scoped-out": {
      ...doc("required-parameter-scoped-out"),
      severity: "warning",
      messages: {
        default: paramMessage`Required parameter "${"paramName"}" is scoped out for emitter "${"scope"}". This may cause runtime errors unless the parameter is provided through other means (e.g., custom headers).`,
      },
    },
    "external-library-version-mismatch": {
      ...doc("external-library-version-mismatch"),
      severity: "warning",
      messages: {
        default: paramMessage`External library version mismatch. There are multiple versions of ${"libraryName"}: ${"versionA"} and ${"versionB"}. Please unify the versions.`,
      },
    },
    "external-type-on-model-property": {
      ...doc("external-type-on-model-property"),
      severity: "warning",
      messages: {
        default: `@alternateType with external type information cannot be applied to model properties. Please apply it to the type definition itself (Scalar, Model, Enum, or Union) instead.`,
      },
    },
    "invalid-mark-as-lro-target": {
      ...doc("invalid-mark-as-lro-target"),
      severity: "warning",
      messages: {
        default: paramMessage`@markAsLro decorator can only be applied to operations that return a model. We will ignore this decorator.`,
      },
    },
    "mark-as-lro-ineffective": {
      ...doc("mark-as-lro-ineffective"),
      severity: "error",
      messages: {
        default: paramMessage`@markAsLro decorator is ineffective since this operation already returns real LRO metadata. Please remove the @markAsLro decorator.`,
      },
    },
    "invalid-mark-as-pageable-target": {
      ...doc("invalid-mark-as-pageable-target"),
      severity: "warning",
      messages: {
        default: paramMessage`@markAsPageable decorator can only be applied to operations that return a model with a property decorated with @pageItems or a property named 'value'. We will ignore this decorator.`,
      },
    },
    "mark-as-pageable-ineffective": {
      ...doc("mark-as-pageable-ineffective"),
      severity: "warning",
      messages: {
        default: paramMessage`@markAsPageable decorator is ineffective since this operation is already marked as pageable with @list decorator. Please remove the @markAsPageable decorator.`,
      },
    },
    "api-version-undefined": {
      ...doc("api-version-undefined"),
      severity: "warning",
      messages: {
        default: paramMessage`The API version specified in the config: "${"version"}" is not defined in service versioning list. Fall back to the latest version.`,
      },
    },
    "root-client-missing-service": {
      ...doc("root-client-missing-service"),
      severity: "error",
      messages: {
        default: "Root namespace decorated with @client must have service config.",
      },
    },
    "invalid-client-service-multiple": {
      ...doc("invalid-client-service-multiple"),
      severity: "error",
      messages: {
        default: "`@client` with multiple services is only allowed on `Namespace`.",
      },
    },
    "inconsistent-multiple-service-dependency": {
      ...doc("inconsistent-multiple-service-dependency"),
      severity: "error",
      messages: {
        default: paramMessage`Services merged into client "${"clientName"}" depend on different versions of "${"dependencyName"}": ${"versions"}.`,
      },
    },
    "client-option": {
      ...doc("client-option"),
      severity: "warning",
      messages: {
        default:
          "@clientOption is experimental and should only be used for temporary workarounds. This usage must be suppressed.",
      },
    },
    "decorator-requires-scope": {
      ...doc("decorator-requires-scope"),
      severity: "warning",
      messages: {
        default: paramMessage`@${"decoratorName"} should be applied with a language scope of ${"allowedScopes"}.`,
      },
    },
    "conflicting-scope": {
      ...doc("conflicting-scope"),
      severity: "warning",
      messages: {
        default: paramMessage`@${"decoratorName"} received conflicting scope values: the options bag specifies "${"optionsScope"}" while the legacy positional argument specifies "${"legacyScope"}". The options bag value will be used; the legacy positional argument is ignored.`,
      },
    },
    "unnecessary-emitter-option": {
      severity: "warning",
      messages: {
        default: paramMessage`The option "${"optionName"}" is only applicable to Java and C# emitters and has no effect for "${"emitterName"}".`,
      },
    },
    "replace-parameter-not-found": {
      ...doc("replace-parameter-not-found"),
      severity: "error",
      messages: {
        default: paramMessage`Parameter "${"paramName"}" not found in operation "${"operationName"}".`,
      },
    },
    "reorder-parameter-not-found": {
      ...doc("reorder-parameter-not-found"),
      severity: "error",
      messages: {
        default: paramMessage`Parameter "${"paramName"}" specified in reorder list not found in operation "${"operationName"}".`,
      },
    },
    "reorder-parameter-missing": {
      ...doc("reorder-parameter-missing"),
      severity: "error",
      messages: {
        default: paramMessage`Parameter "${"paramName"}" from operation "${"operationName"}" is missing in reorder list.`,
      },
    },
    "add-parameter-duplicate": {
      ...doc("add-parameter-duplicate"),
      severity: "error",
      messages: {
        default: paramMessage`Parameter "${"paramName"}" already exists in operation "${"operationName"}".`,
      },
    },
    "reorder-parameter-duplicate": {
      ...doc("reorder-parameter-duplicate"),
      severity: "error",
      messages: {
        default: paramMessage`Parameter "${"paramName"}" appears more than once in the reorder list for operation "${"operationName"}".`,
      },
    },
    "remove-parameter-not-found": {
      ...doc("remove-parameter-not-found"),
      severity: "error",
      messages: {
        default: paramMessage`Parameter "${"paramName"}" not found in operation "${"operationName"}".`,
      },
    },
    "nested-client-service-not-subset": {
      ...doc("nested-client-service-not-subset"),
      severity: "error",
      messages: {
        default:
          "Nested client's services must be a subset of the parent client's services. If no service is needed, omit the `service` property to inherit from the parent.",
      },
    },
    "auto-merge-service-conflict": {
      ...doc("auto-merge-service-conflict"),
      severity: "error",
      messages: {
        default: "Auto-merging service client must be empty.",
      },
    },
    "client-default-value-type-mismatch": {
      ...doc("client-default-value-type-mismatch"),
      severity: "warning",
      messages: {
        default: paramMessage`Client default value type "${"valueType"}" does not match property type "${"propertyType"}". The default value type should match the property type.`,
      },
    },
  },
  emitter: {
    options: TCGCEmitterOptionsSchema,
  },
});

const { reportDiagnostic, createDiagnostic, createStateSymbol } = $lib;

export { createDiagnostic, createStateSymbol, reportDiagnostic };
