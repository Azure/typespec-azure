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
import { getHttpOperation } from "@typespec/http";
import { getActionDetails } from "@typespec/rest";
import { createTCGCContext } from "../context.js";
import {
  getAccessOverride,
  getAlternateType,
  getOverriddenClientMethod,
  isInScope,
  shouldGenerateConvenient,
  shouldGenerateProtocol,
} from "../decorators.js";
import { getLibraryName, isExactClientName } from "../public-utils.js";

type NamedType = Operation | Model | Enum | Union;

export const csharpNameAvailabilityRule = createRule({
  name: "csharp-name-availability",
  description: "Name-availability APIs should use resource-qualified C# names.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/csharp-name-availability",
  docs: fileRef.fromPackageRoot("src/rules/csharp-name-availability.md"),
  messages: {
    default: paramMessage`The C# name for this name-availability ${"role"} should use ${"pattern"}. Choose the actual resource or provider domain and review generated-name collisions and compatibility before applying a C#-scoped @clientName override.`,
    inconsistent:
      "The associated C# name-availability names use different resource nouns. Review the contract and align the names where appropriate, checking compatibility and collisions.",
  },
  create(context) {
    const tcgcContext = createTCGCContext(context.program, "@typespec/http-client-csharp", {
      mutateNamespace: false,
    });
    const reported = new Set<NamedType>();

    function check(type: NamedType, role: string, pattern: string, valid: RegExp) {
      if (
        reported.has(type) ||
        getLocationContext(context.program, type).type !== "project" ||
        getAccessOverride(tcgcContext, type) === "internal" ||
        (type.kind !== "Operation" && getAlternateType(tcgcContext, type) !== undefined)
      ) {
        return;
      }
      const name = getLibraryName(tcgcContext, type, "csharp");
      // Avoid approximating C# identifier and acronym transformations for complex names.
      if (!/^[A-Za-z][A-Za-z0-9]*$/.test(name)) return;
      const exact = isExactClientName(tcgcContext, type);
      let projectedName = exact ? name : name.charAt(0).toUpperCase() + name.slice(1);
      if (!exact && type.kind === "Model") {
        projectedName = projectedName.replace(/Request$/, "Content").replace(/Response$/, "Result");
      }
      if (
        type.kind !== "Operation" &&
        !/NameAvailability|NameUnavailable|NameUnavailability/.test(projectedName)
      ) {
        return;
      }
      const match = valid.exec(projectedName);
      if (!match) {
        reported.add(type);
        context.reportDiagnostic({ target: type, format: { role, pattern } });
      }
      const noun = match?.[1];
      return noun && /^(?:[A-Z][a-z]+)+$/.test(noun) && !/(?:Ip|Db|Os)(?=[A-Z]|$)/.test(noun)
        ? noun
        : undefined;
    }

    return {
      operation(operation) {
        const action = getActionDetails(context.program, operation);
        if (
          action?.kind !== "specified" ||
          action.name !== "checkNameAvailability" ||
          getLocationContext(context.program, operation).type !== "project" ||
          getAccessOverride(tcgcContext, operation) === "internal" ||
          !isInScope(tcgcContext, operation) ||
          (!shouldGenerateProtocol(tcgcContext, operation) &&
            !shouldGenerateConvenient(tcgcContext, operation)) ||
          !tcgcContext.getClientForOperation(operation)
        ) {
          return;
        }

        const [http] = getHttpOperation(context.program, operation);
        const body = http.parameters.body;
        const conveniencePublic =
          shouldGenerateConvenient(tcgcContext, operation) &&
          !(
            body?.bodyKind === "single" &&
            body.isExplicit &&
            body.type.kind === "Model" &&
            body.property &&
            getAlternateType(tcgcContext, body.property) === undefined &&
            getAccessOverride(tcgcContext, body.type) === "internal"
          );
        if (!shouldGenerateProtocol(tcgcContext, operation) && !conveniencePublic) return;

        const nouns = [
          check(
            operation,
            "method",
            "Check<Resource>NameAvailability",
            /^Check(.+)NameAvailability$/,
          ),
        ];

        // Protocol methods use runtime request/response types, not the convenience payload models.
        if (!conveniencePublic || getOverriddenClientMethod(tcgcContext, operation)) {
          return;
        }
        if (
          body?.bodyKind === "single" &&
          body.isExplicit &&
          body.type.kind === "Model" &&
          body.property &&
          isInScope(tcgcContext, body.property) &&
          getAlternateType(tcgcContext, body.property) === undefined
        ) {
          nouns.push(
            check(
              body.type,
              "request model",
              "<Resource>NameAvailabilityContent",
              /^(.+)NameAvailabilityContent$/,
            ),
          );
        }

        const bodies = http.responses
          .filter(
            (response) =>
              typeof response.statusCodes === "number" &&
              response.statusCodes >= 200 &&
              response.statusCodes < 300,
          )
          .flatMap((response) => response.responses.map((content) => content.body))
          .filter((response) => response?.bodyKind === "single");
        if (bodies.length !== 1 || bodies[0]?.type.kind !== "Model") return;
        const response = bodies[0].type;
        const reason = response.properties.get("reason");
        const available = response.properties.get("nameAvailable");
        if (!available || !isInScope(tcgcContext, available)) return;
        nouns.push(
          check(
            response,
            "response model",
            "<Resource>NameAvailabilityResult",
            /^(.+)NameAvailabilityResult$/,
          ),
        );

        if (
          reason &&
          isInScope(tcgcContext, reason) &&
          getAccessOverride(tcgcContext, reason) !== "internal" &&
          getAlternateType(tcgcContext, reason) === undefined &&
          (reason.type.kind === "Enum" ||
            (reason.type.kind === "Union" &&
              reason.type.variants.size > 1 &&
              [...reason.type.variants.values()].every(
                (variant) => variant.type.kind !== "Union" && variant.type.kind !== "Enum",
              ) &&
              getUnionAsEnum(reason.type)[0] !== undefined))
        ) {
          nouns.push(
            check(
              reason.type,
              "reason type",
              "<Resource>NameUnavailableReason",
              /^(.+)NameUnavailableReason$/,
            ),
          );
        }
        if (new Set(nouns.filter((noun) => noun !== undefined)).size > 1) {
          context.reportDiagnostic({ target: operation, messageId: "inconsistent" });
        }
      },
    };
  },
});
