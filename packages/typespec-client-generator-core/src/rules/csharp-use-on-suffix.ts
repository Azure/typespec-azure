import {
  createRule,
  fileRef,
  ListenerFlow,
  navigateType,
  paramMessage,
  type Model,
  type ModelProperty,
  type Type,
} from "@typespec/compiler";
import { $ } from "@typespec/compiler/typekit";
import { createTCGCContext } from "../context.js";
import {
  getAccessOverride,
  getAlternateType,
  getClientInitializationOptions,
  getUsageOverride,
  isInScope,
  shouldGenerateConvenient,
} from "../decorators.js";
import { getNonNullOptions, hasNoneVisibility } from "../internal-utils.js";
import { getLibraryName } from "../public-utils.js";

export const csharpUseOnSuffixRule = createRule({
  name: "csharp-use-on-suffix",
  description:
    "Timestamp properties and parameters should end with 'On' (or 'At' for AI libraries) for C# SDKs.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/csharp-use-on-suffix",
  docs: fileRef.fromPackageRoot("src/rules/csharp-use-on-suffix.md"),
  defaultOptions: { suffix: "On" as "On" | "At" },
  optionSchema: {
    type: "object",
    properties: {
      suffix: {
        type: "string",
        enum: ["On", "At"],
        description: "The required timestamp suffix. Use At for .NET SDK libraries under sdk/ai.",
      },
    },
    additionalProperties: false,
  },
  messages: {
    default: paramMessage`Timestamp property or parameter '${"propertyName"}' should end with '${"suffix"}' for C#. Choose a meaningful name such as 'Created${"suffix"}', 'Updated${"suffix"}', 'Started${"suffix"}', or 'Expires${"suffix"}'. Use a C#-scoped @clientName override to preserve the wire name.`,
  },
  create(context) {
    const { suffix } = context.options;
    const tcgcContext = createTCGCContext(context.program, "@azure-tools/typespec-csharp", {
      mutateNamespace: false,
    });
    const clients = tcgcContext.getClients();
    const operations = new Set(
      clients.flatMap((client) => tcgcContext.getOperationsForClient(client)),
    );
    const scalar = $(context.program).scalar;
    const parameterModels = new Set<Model>();
    const reachableModels = new Set<Model>();
    const properties: ModelProperty[] = [];
    const reportedNames = new Map<ModelProperty["node"], Set<string>>();

    function includeType(type: Type) {
      // Unlike operation usage resolution, this also follows inherited properties.
      navigateType(
        type,
        {
          model(model) {
            if (reachableModels.has(model)) return ListenerFlow.NoRecursion;
            reachableModels.add(model);
            return undefined;
          },
        },
        { visitDerivedTypes: true },
      );
    }

    function isTimestamp(type: Type, visiting = new Set<Type>()): boolean {
      if (visiting.has(type)) return false;
      visiting.add(type);
      if (
        type.kind === "ModelProperty" ||
        type.kind === "Scalar" ||
        type.kind === "Union" ||
        type.kind === "Model" ||
        type.kind === "Enum"
      ) {
        const alternate = getAlternateType(tcgcContext, type);
        if (alternate) {
          return alternate.kind !== "externalTypeInfo" && isTimestamp(alternate, visiting);
        }
      }
      if (type.kind === "ModelProperty") return isTimestamp(type.type, visiting);
      if (type.kind === "Scalar") {
        const { baseScalar } = type;
        return (
          scalar.isUtcDateTime(type) ||
          scalar.isOffsetDateTime(type) ||
          (baseScalar !== undefined && isTimestamp(baseScalar, visiting))
        );
      }
      if (type.kind === "Union") {
        const variants = getNonNullOptions(type);
        return variants.length === 1 && isTimestamp(variants[0], visiting);
      }
      return false;
    }

    function checkProperty(property: ModelProperty) {
      if (
        !property.node ||
        getAccessOverride(tcgcContext, property) === "internal" ||
        !isInScope(tcgcContext, property) ||
        hasNoneVisibility(tcgcContext, property) ||
        !isTimestamp(property)
      ) {
        return;
      }
      const propertyName = getLibraryName(tcgcContext, property, "csharp");
      if (propertyName.endsWith(suffix)) return;

      // Spread, inheritance, and parameter copies can share the same source declaration.
      const names = reportedNames.get(property.node) ?? new Set<string>();
      if (names.has(propertyName)) return;
      names.add(propertyName);
      reportedNames.set(property.node, names);

      context.reportDiagnostic({
        target: property,
        format: { propertyName, suffix },
      });
    }

    return {
      operation(operation) {
        parameterModels.add(operation.parameters);
        if (
          !operations.has(operation) ||
          getAccessOverride(tcgcContext, operation) === "internal" ||
          !isInScope(tcgcContext, operation) ||
          !shouldGenerateConvenient(tcgcContext, operation)
        ) {
          return;
        }
        includeType(operation.parameters);
        includeType(operation.returnType);
        for (const parameter of operation.parameters.properties.values()) checkProperty(parameter);
      },
      model(model) {
        if (getUsageOverride(tcgcContext, model)) includeType(model);
      },
      union(union) {
        if (getUsageOverride(tcgcContext, union)) includeType(union);
      },
      modelProperty(property) {
        properties.push(property);
      },
      exit() {
        for (const client of clients) {
          if (!client.type) continue;
          const parameters = getClientInitializationOptions(tcgcContext, client.type)?.parameters;
          if (parameters) includeType(parameters);
        }
        // Declarations can be visited before the operations or usage overrides that include them.
        for (const property of properties) {
          const model = property.model;
          if (
            !model ||
            !reachableModels.has(model) ||
            parameterModels.has(model) ||
            getAccessOverride(tcgcContext, model) === "internal" ||
            getAlternateType(tcgcContext, model) !== undefined
          ) {
            continue;
          }
          checkProperty(property);
        }
      },
    };
  },
});
