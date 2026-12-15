import { getUnionAsEnum } from "@azure-tools/typespec-azure-core";
import {
  createRule,
  fileRef,
  getLocationContext,
  isErrorModel,
  ListenerFlow,
  navigateType,
  paramMessage,
  walkPropertiesInherited,
  type Enum,
  type Model,
  type ModelProperty,
  type Operation,
  type Type,
  type Union,
} from "@typespec/compiler";
import {
  createMetadataInfo,
  getHttpOperation,
  resolveRequestVisibility,
  Visibility,
  type HttpOperation,
} from "@typespec/http";
import { getActionDetails, getCollectionActionDetails } from "@typespec/rest";
import { createTCGCContext } from "../context.js";
import {
  getAccessOverride,
  getAlternateType,
  getClientNamespace,
  getOverriddenClientMethod,
  isInScope,
  shouldGenerateConvenient,
  shouldGenerateProtocol,
} from "../decorators.js";
import { getNonNullOptions, getNullOption, responseOverrideKey } from "../internal-utils.js";
import {
  getEffectivePayloadType,
  getLibraryName,
  getWireName,
  isExactClientName,
} from "../public-utils.js";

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
    review: paramMessage`The C# name for this name-availability ${"role"} needs generated-surface review: ${"detail"}. Check identifier projection, model-name collisions, customizations, and compatibility before applying a C#-scoped @clientName override.`,
  },
  create(context) {
    const tcgcContext = createTCGCContext(context.program, "@typespec/http-client-csharp", {
      mutateNamespace: false,
    });
    const reported = new Set<NamedType>();
    const metadata = createMetadataInfo(context.program);
    const operations: Operation[] = [];
    const references = new Map<Model | Enum | Union, Set<Operation>>();
    const identifiedOperations = new Map<
      Operation,
      { http: HttpOperation; bodies: [Model, boolean][] }
    >();
    const reusableTypes = new Set<Model | Enum | Union>();
    const collidingTypes = new Set<Model | Enum | Union>();

    function check(
      type: NamedType,
      role: string,
      pattern: string,
      valid: RegExp,
      dedicated = true,
    ) {
      if (
        reported.has(type) ||
        getLocationContext(context.program, type).type !== "project" ||
        getAccessOverride(tcgcContext, type) === "internal" ||
        (type.kind !== "Operation" && getAlternateType(tcgcContext, type) !== undefined)
      ) {
        return;
      }
      const name = getLibraryName(tcgcContext, type, "csharp");
      // Reuse and domain-shaped contracts do not establish dedicated transport roles.
      if (
        (type.kind !== "Operation" && reusableTypes.has(type)) ||
        (!dedicated &&
          !/NameAvailability|NameUnavailable|NameUnavailability/.test(type.name + ":" + name))
      ) {
        reported.add(type);
        context.reportDiagnostic({
          target: type,
          messageId: "review",
          format: {
            role,
            detail:
              "the contract may be a reusable domain type rather than a dedicated transport type",
          },
        });
        return;
      }
      const exact = isExactClientName(tcgcContext, type);
      // Do not reproduce the emitter's identifier/acronym normalization here.
      if (
        !exact &&
        (!/^[A-Za-z][A-Za-z0-9]*$/.test(name) || /(?:Ip|Db|Os)(?=[A-Z]|$)/.test(name))
      ) {
        reported.add(type);
        context.reportDiagnostic({
          target: type,
          messageId: "review",
          format: { role, detail: "the effective identifier requires C# normalization" },
        });
        return;
      }
      let projectedName = exact ? name : name.charAt(0).toUpperCase() + name.slice(1);
      if (!exact && type.kind === "Model") {
        const renamed = projectedName.replace(/Request$/, "Content").replace(/Response$/, "Result");
        if (renamed !== projectedName && collidingTypes.has(type)) {
          reported.add(type);
          context.reportDiagnostic({
            target: type,
            messageId: "review",
            format: {
              role,
              detail: "a model-suffix transformation has a known type-name collision",
            },
          });
          return;
        }
        projectedName = renamed;
      }
      const match = valid.exec(projectedName);
      const noun = match?.[1];
      if (!match || noun === "Check") {
        reported.add(type);
        context.reportDiagnostic({ target: type, format: { role, pattern } });
        return;
      }
      return noun;
    }

    function getPayloadProperty(
      model: Model,
      name: string,
      visibility: Visibility,
      explicit: boolean,
    ): ModelProperty | undefined {
      return [...walkPropertiesInherited(model)].find(
        (property) =>
          metadata.isPayloadProperty(property, visibility, explicit) &&
          getWireName(tcgcContext, property) === name,
      );
    }

    function isExposedProperty(property: ModelProperty): boolean {
      return (
        isInScope(tcgcContext, property) &&
        getAccessOverride(tcgcContext, property) !== "internal" &&
        getAlternateType(tcgcContext, property) === undefined
      );
    }

    function unwrapNullable(type: Type): Type {
      if (type.kind !== "Union" || getNullOption(type) === undefined) return type;
      const options = getNonNullOptions(type);
      return options.length === 1 ? options[0] : type;
    }

    function conveniencePublic(operation: Operation): boolean {
      const parameters = (getOverriddenClientMethod(tcgcContext, operation) ?? operation)
        .parameters;
      return (
        shouldGenerateConvenient(tcgcContext, operation) &&
        [...walkPropertiesInherited(parameters)].every((parameter) => {
          if (!isInScope(tcgcContext, parameter)) return true;
          if (getAccessOverride(tcgcContext, parameter) === "internal") return false;
          const type = unwrapNullable(parameter.type);
          return (
            getAlternateType(tcgcContext, parameter) !== undefined ||
            (type.kind !== "Model" && type.kind !== "Enum" && type.kind !== "Union") ||
            getAccessOverride(tcgcContext, type) !== "internal"
          );
        })
      );
    }

    function successBodies(http: HttpOperation): Map<Model, boolean> {
      const bodies = new Map<Model, boolean>();
      for (const response of http.responses) {
        const status = response.statusCodes;
        if (
          status === "*" ||
          (typeof status === "number"
            ? status < 200 || status >= 300
            : status.end < 200 || status.start >= 300) ||
          isErrorModel(context.program, response.type)
        ) {
          continue;
        }
        for (const { body } of response.responses) {
          if (body?.bodyKind !== "single") continue;
          const type = unwrapNullable(body.type);
          if (type.kind !== "Model" || isErrorModel(context.program, type)) continue;
          const model = getEffectivePayloadType(tcgcContext, type, Visibility.Read);
          const explicit = body.isExplicit && body.containsMetadataAnnotations;
          // A bodyless alternative must not erase a result, nor repeated statuses/media duplicate it.
          bodies.set(model, (bodies.get(model) ?? false) || explicit);
        }
      }
      return bodies;
    }

    function identifyOperation(operation: Operation) {
      const action = getActionDetails(context.program, operation);
      const collection = getCollectionActionDetails(context.program, operation);
      const [http, diagnostics] = getHttpOperation(context.program, operation);
      // HTTP resolution owns these errors; do not infer a compliant family from a failed binding.
      if (diagnostics.some((diagnostic) => diagnostic.severity === "error")) return;
      const bodies = successBodies(http);
      const availableBodies = [...bodies].filter(([model, explicit]) => {
        const available = getPayloadProperty(model, "nameAvailable", Visibility.Read, explicit);
        return (
          available && context.program.checker.isStdType(unwrapNullable(available.type), "boolean")
        );
      });
      const knownAction =
        action?.name === "checkNameAvailability" ||
        collection?.name.split("/").at(-1) === "checkNameAvailability";
      const methodCandidate =
        /^check(?:[A-Z][A-Za-z0-9]*)?NameAvailability$/i.test(operation.name) ||
        /^Check(?:[A-Z][A-Za-z0-9]*)?NameAvailability$/.test(
          getLibraryName(tcgcContext, operation),
        );
      if (
        !knownAction &&
        !(
          http.verb === "post" &&
          availableBodies.length > 0 &&
          (/\/checkNameAvailability$/.test(http.path) || methodCandidate)
        )
      )
        return;

      if (!shouldGenerateProtocol(tcgcContext, operation) && !conveniencePublic(operation)) return;
      identifiedOperations.set(operation, { http, bodies: availableBodies });
    }

    function checkOperation(
      operation: Operation,
      http: HttpOperation,
      availableBodies: [Model, boolean][],
    ) {
      const nouns = [
        check(
          operation,
          "method",
          "Check<Resource>NameAvailability",
          /^Check(.+)NameAvailability$/,
        ),
      ];

      // Protocol methods use runtime request/response types, not the convenience payload models.
      if (!conveniencePublic(operation)) {
        return;
      }
      const override = getOverriddenClientMethod(tcgcContext, operation);
      const body = http.parameters.body;
      const bodyType = body?.bodyKind === "single" ? unwrapNullable(body.type) : undefined;
      const bodyProperty = override
        ? [...walkPropertiesInherited(override.parameters)].find(
            (parameter) => unwrapNullable(parameter.type) === bodyType,
          )
        : body?.property;
      if (
        body?.bodyKind === "single" &&
        bodyType?.kind === "Model" &&
        bodyProperty &&
        isExposedProperty(bodyProperty)
      ) {
        const visibility = resolveRequestVisibility(context.program, operation, http.verb);
        const request = getEffectivePayloadType(tcgcContext, bodyType, visibility);
        const name = getPayloadProperty(request, "name", visibility, body.isExplicit);
        const resourceType = getPayloadProperty(request, "type", visibility, body.isExplicit);
        // A name/type-only contract is a wrapper; richer resource shapes still need domain review.
        const dedicatedRequest =
          !!name &&
          !!resourceType &&
          !request.indexer &&
          [...walkPropertiesInherited(request)].every(
            (property) =>
              !metadata.isPayloadProperty(property, visibility, body.isExplicit) ||
              ["name", "type"].includes(getWireName(tcgcContext, property)),
          ) &&
          context.program.checker.isStdType(name.type, "string") &&
          (context.program.checker.isStdType(resourceType.type, "string") ||
            resourceType.type.kind === "String");
        nouns.push(
          check(
            request,
            "request model",
            "<Resource>NameAvailabilityContent",
            /^(.+)NameAvailabilityContent$/,
            dedicatedRequest,
          ),
        );
      } else if (override && bodyType?.kind === "Model" && !bodyProperty) {
        context.reportDiagnostic({
          target: operation,
          messageId: "review",
          format: {
            role: "request model",
            detail: "the overridden parameters reshape the request model's public exposure",
          },
        });
      }

      // Ordinary parameter overrides retain the HTTP response, even when they declare void.
      // Only the explicit response-replacement functions change the method's response type.
      const responseReplaced =
        override && context.program.stateMap(responseOverrideKey).get(override);
      for (const [response, explicit] of responseReplaced ? [] : availableBodies) {
        const reason = getPayloadProperty(response, "reason", Visibility.Read, explicit);
        nouns.push(
          check(
            response,
            "response model",
            "<Resource>NameAvailabilityResult",
            /^(.+)NameAvailabilityResult$/,
          ),
        );

        const reasonType = reason && isExposedProperty(reason) && unwrapNullable(reason.type);
        if (
          reasonType &&
          (reasonType.kind === "Enum" ||
            (reasonType.kind === "Union" &&
              reasonType.variants.size > 1 &&
              [...reasonType.variants.values()].every(
                (variant) => variant.type.kind !== "Union" && variant.type.kind !== "Enum",
              ) &&
              getUnionAsEnum(reasonType)[0] !== undefined))
        ) {
          nouns.push(
            check(
              reasonType,
              "reason type",
              "<Resource>NameUnavailableReason",
              /^(.+)NameUnavailableReason$/,
              false,
            ),
          );
        }
      }
      if (new Set(nouns.filter((noun) => noun !== undefined)).size > 1) {
        context.reportDiagnostic({ target: operation, messageId: "inconsistent" });
      }
    }

    return {
      operation(operation) {
        if (
          getLocationContext(context.program, operation).type === "project" &&
          getAccessOverride(tcgcContext, operation) !== "internal" &&
          isInScope(tcgcContext, operation) &&
          (shouldGenerateProtocol(tcgcContext, operation) ||
            shouldGenerateConvenient(tcgcContext, operation)) &&
          tcgcContext.getClientForOperation(operation)
        ) {
          operations.push(operation);
        }
      },
      exit() {
        for (const operation of operations) identifyOperation(operation);
        if (identifiedOperations.size === 0) return;
        // Native traversal includes inherited bases and avoids a second graph walker.
        // References establish possible reuse/collisions, not the actual generated API.
        for (const operation of operations.filter(conveniencePublic)) {
          const record = (type: Model | Enum | Union) => {
            if (
              getLocationContext(context.program, type).type !== "project" ||
              getAccessOverride(tcgcContext, type) === "internal" ||
              getAlternateType(tcgcContext, type) !== undefined
            ) {
              return ListenerFlow.NoRecursion;
            }
            const owners = references.get(type) ?? new Set<Operation>();
            if (owners.has(operation)) return ListenerFlow.NoRecursion;
            owners.add(operation);
            references.set(type, owners);
            if (!identifiedOperations.has(operation)) reusableTypes.add(type);
            return undefined;
          };
          const listeners = {
            model: record,
            enum: record,
            union: record,
            modelProperty: (property: ModelProperty) =>
              isExposedProperty(property) ? undefined : ListenerFlow.NoRecursion,
          };
          const override = getOverriddenClientMethod(tcgcContext, operation);
          navigateType((override ?? operation).parameters, listeners, {});
          navigateType(
            override && context.program.stateMap(responseOverrideKey).get(override)
              ? override.returnType
              : operation.returnType,
            listeners,
            {},
          );
        }
        const projectedTypes = new Map<string, Map<string, Model | Enum | Union>>();
        for (const type of references.keys()) {
          const name = getLibraryName(tcgcContext, type);
          const exact = isExactClientName(tcgcContext, type);
          if (!exact && !/^[A-Za-z][A-Za-z0-9]*$/.test(name)) continue;
          const identifier = exact ? name : name.charAt(0).toUpperCase() + name.slice(1);
          const projectedName =
            !exact && type.kind === "Model"
              ? identifier.replace(/Request$/, "Content").replace(/Response$/, "Result")
              : identifier;
          const namespace = getClientNamespace(tcgcContext, type);
          const names = projectedTypes.get(namespace) ?? new Map<string, Model | Enum | Union>();
          const other = names.get(projectedName);
          if (other) {
            collidingTypes.add(other);
            collidingTypes.add(type);
          }
          names.set(projectedName, type);
          projectedTypes.set(namespace, names);
        }
        for (const [operation, { http, bodies }] of identifiedOperations) {
          checkOperation(operation, http, bodies);
        }
      },
    };
  },
});
