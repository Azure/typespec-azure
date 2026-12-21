import {
  createRule,
  fileRef,
  paramMessage,
  type ModelProperty,
  type Type,
} from "@typespec/compiler";
import { $ } from "@typespec/compiler/typekit";

import { createTCGCContext } from "../context.js";
import {
  getAccessOverride,
  getAlternateType,
  getOverriddenClientMethod,
  isInScope,
  shouldGenerateConvenient,
  shouldGenerateProtocol,
} from "../decorators.js";
import { getNonNullOptions, hasNoneVisibility } from "../internal-utils.js";
import { getHttpOperationWithCache, getLibraryName, isExactClientName } from "../public-utils.js";
import { getCSharpDateTimeName } from "./csharp-date-time-name.js";

export const csharpTimestampSuffixRule = createRule({
  name: "csharp-timestamp-suffix",
  description:
    "Timestamp properties and parameters should end with 'On' (or 'At' for AI libraries) for C# SDKs.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/csharp-timestamp-suffix",
  docs: fileRef.fromPackageRoot("src/rules/csharp-timestamp-suffix.md"),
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
    default: paramMessage`Timestamp property or parameter '${"propertyName"}' should end with '${"suffix"}' for C#. Choose a meaningful name such as 'Created${"suffix"}', 'Updated${"suffix"}', 'Started${"suffix"}', or 'Expires${"suffix"}'. Use @clientName(exact("<chosen name>"), "csharp") to preserve the wire name and bypass C# name normalization; exact() prevents 'At' names from being normalized to 'On'.`,
  },
  create(context) {
    const { suffix } = context.options;
    const tcgcContext = createTCGCContext(context.program, "@azure-tools/typespec-csharp", {
      mutateNamespace: false,
    });
    const operations = new Set(
      tcgcContext.getClients().flatMap((client) => tcgcContext.getOperationsForClient(client)),
    );
    const scalar = $(context.program).scalar;
    const reportedNames = new Map<ModelProperty["node"], Set<string>>();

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
          scalar.isPlainDate(type) ||
          (baseScalar !== undefined && isTimestamp(baseScalar, visiting))
        );
      }
      if (type.kind === "Union") {
        const variants = getNonNullOptions(type);
        return variants.length === 1 && isTimestamp(variants[0], visiting);
      }
      return false;
    }

    function checkProperty(property: ModelProperty, useCamelCase = false) {
      if (
        !property.node ||
        getAccessOverride(tcgcContext, property) === "internal" ||
        !isInScope(tcgcContext, property) ||
        hasNoneVisibility(tcgcContext, property) ||
        !isTimestamp(property)
      ) {
        return;
      }
      const clientName = getLibraryName(tcgcContext, property, "csharp");
      const propertyName = isExactClientName(tcgcContext, property)
        ? clientName
        : getCSharpDateTimeName(clientName, useCamelCase);
      if (propertyName.endsWith(suffix)) return;

      // Spread, inheritance, and parameter copies can share the same source declaration.
      // Use the configured name so property/parameter casing does not duplicate a finding.
      const names = reportedNames.get(property.node) ?? new Set<string>();
      if (names.has(clientName)) return;
      names.add(clientName);
      reportedNames.set(property.node, names);

      context.reportDiagnostic({
        target: property,
        format: { propertyName, suffix },
      });
    }

    return {
      operation(operation) {
        if (
          !operations.has(operation) ||
          getAccessOverride(tcgcContext, operation) === "internal" ||
          !isInScope(tcgcContext, operation)
        ) {
          return;
        }
        if (shouldGenerateConvenient(tcgcContext, operation)) {
          const method = getOverriddenClientMethod(tcgcContext, operation) ?? operation;
          for (const parameter of method.parameters.properties.values()) {
            checkProperty(parameter, true);
          }
        } else if (shouldGenerateProtocol(tcgcContext, operation)) {
          // Protocol methods retain typed non-body parameters, but replace the body with content.
          // HTTP resolution also handles implicit bodies and parameters inferred from URI templates.
          const httpOperation = getHttpOperationWithCache(tcgcContext, operation);
          for (const { param } of httpOperation.parameters.parameters) {
            checkProperty(param, true);
          }
        }
      },
      model(model) {
        if (
          getAccessOverride(tcgcContext, model) === "internal" ||
          getAlternateType(tcgcContext, model) !== undefined
        ) {
          return;
        }
        for (const property of model.properties.values()) checkProperty(property);
      },
    };
  },
});
