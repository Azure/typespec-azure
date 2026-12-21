import { getUnionAsEnum } from "@azure-tools/typespec-azure-core";
import {
  createRule,
  fileRef,
  getLocationContext,
  paramMessage,
  type Enum,
  type Model,
  type Operation,
  type Union,
} from "@typespec/compiler";

import { createTCGCContext } from "../context.js";
import {
  getAccessOverride,
  getAlternateType,
  isInScope,
  shouldGenerateConvenient,
  shouldGenerateProtocol,
} from "../decorators.js";
import { getLibraryName, isExactClientName } from "../public-utils.js";

const genericModelNames = [
  "NameAvailabilityContent",
  "NameAvailabilityResult",
  "NameAvailabilityRequest",
  "NameAvailabilityResponse",
  "NameAvailabilityParameters",
  "CheckNameAvailabilityContent",
  "CheckNameAvailabilityResult",
  "CheckNameAvailabilityRequest",
  "CheckNameAvailabilityResponse",
  "CheckNameAvailabilityParameters",
];
const genericReasonNames = [
  "NameUnavailableReason",
  "NameUnavailabilityReason",
  "CheckNameAvailabilityReason",
  "CheckNameUnavailableReason",
];

export const csharpNameAvailabilityRule = createRule({
  name: "csharp-name-availability",
  description: "Avoid generic C# name-availability operation and type names.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/csharp-name-availability",
  docs: fileRef.fromPackageRoot("src/rules/csharp-name-availability.md"),
  messages: {
    default: paramMessage`C# name '${"name"}' is too generic. Choose a resource- or provider-qualified name and use @clientName("<chosen name>", "csharp") if needed.`,
  },
  create(context) {
    const tcgcContext = createTCGCContext(context.program, "@typespec/http-client-csharp", {
      mutateNamespace: false,
    });

    function check(type: Operation | Model | Enum | Union, genericNames: readonly string[]) {
      if (
        getLocationContext(context.program, type).type !== "project" ||
        getAccessOverride(tcgcContext, type) === "internal" ||
        (type.kind !== "Operation" && getAlternateType(tcgcContext, type) !== undefined)
      ) {
        return;
      }
      const name = getLibraryName(tcgcContext, type, "csharp");
      const csharpName = isExactClientName(tcgcContext, type)
        ? name
        : name.charAt(0).toUpperCase() + name.slice(1);
      if (
        genericNames.includes(csharpName) &&
        (type.kind !== "Union" || getUnionAsEnum(type)[0] !== undefined)
      ) {
        context.reportDiagnostic({ target: type, format: { name } });
      }
    }

    return {
      operation(operation) {
        if (
          isInScope(tcgcContext, operation) &&
          (shouldGenerateProtocol(tcgcContext, operation) ||
            shouldGenerateConvenient(tcgcContext, operation)) &&
          tcgcContext.getClientForOperation(operation)
        ) {
          check(operation, ["CheckNameAvailability", "CheckNameAvailabilityAsync"]);
        }
      },
      // Named types are checked as public source declarations, not inferred emitted API.
      model: (model) => check(model, genericModelNames),
      enum: (type) => check(type, genericReasonNames),
      union: (union) => check(union, genericReasonNames),
    };
  },
});
