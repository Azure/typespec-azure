import {
  type Model,
  type SemanticNodeListener,
  ListenerFlow,
  createRule,
  fileRef,
  getDiscriminatedUnionFromInheritance,
  getDiscriminator,
  getLocationContext,
  getNamespaceFullName,
  getService,
  isTemplateDeclarationOrInstance,
  listOperationsIn,
  listServices,
  navigateType,
  paramMessage,
} from "@typespec/compiler";
import { split } from "change-case";
import { createTCGCContext } from "../context.js";
import { getAccessOverride, getAlternateType } from "../decorators.js";
import { getLibraryName, isExactClientName } from "../public-utils.js";
import { createClientTspAugmentDecoratorCodeFix } from "./codefix-helpers.js";

interface SuffixConvention {
  messageId: "options" | "request" | "response";
  badSuffix: string;
  replacementSuffix: string;
  shouldSkip?: (model: Model, csharpName: string) => boolean;
}

const suffixConventions: readonly SuffixConvention[] = [
  {
    messageId: "options",
    badSuffix: "Options",
    replacementSuffix: "Config",
    shouldSkip: (_model, csharpName) => csharpName.endsWith("ClientOptions"),
  },
  {
    messageId: "request",
    badSuffix: "Request",
    replacementSuffix: "Content",
  },
  {
    messageId: "response",
    badSuffix: "Response",
    replacementSuffix: "Result",
    shouldSkip: isStandardAzureCoreErrorResponse,
  },
];

function getSuggestedName(name: string, convention: SuffixConvention) {
  return name.slice(0, -convention.badSuffix.length) + convention.replacementSuffix;
}

export const csharpModelSuffixRule = createRule({
  name: "csharp-model-suffix",
  docs: fileRef.fromPackageRoot("src/rules/csharp-model-suffix.md"),
  description: "Model names should use recommended suffixes for C# SDKs.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/csharp-model-suffix",
  async: true,
  messages: {
    options: paramMessage`Model '${"modelName"}' ends with 'Options'. Use 'Config' suffix instead (e.g. '${"suggestion"}'). Use @clientName("${"suggestion"}", "csharp") to rename it for C#.`,
    request: paramMessage`Model '${"modelName"}' ends with 'Request'. Use 'Content' suffix instead (e.g. '${"suggestion"}'). Use @clientName("${"suggestion"}", "csharp") to rename it for C#.`,
    response: paramMessage`Model '${"modelName"}' ends with 'Response'. Use 'Result' suffix instead (e.g. '${"suggestion"}'). Use @clientName("${"suggestion"}", "csharp") to rename it for C#.`,
    operation: paramMessage`The C# model name '${"modelName"}' ends in 'Operation', a suffix reserved for operation objects, not DTOs. Choose a name that describes the model's role and use @clientName("<chosen name>", "csharp") if needed.`,
    data: paramMessage`Management-plane model '${"modelName"}' ends with 'Data' but has no established ARM resource-data role. Choose a descriptive name appropriate to its contract, check for C# naming collisions, and use a C#-scoped @clientName override. Do not change inheritance or the wire contract to satisfy this rule.`,
  },
  create(context) {
    const tcgcContext = createTCGCContext(context.program, "@typespec/http-client-csharp", {
      mutateNamespace: false,
    });

    return {
      model: (model: Model) => {
        if (model.node === undefined) return;

        const csharpName = getLibraryName(tcgcContext, model, "csharp");
        const convention = suffixConventions.find(
          (x) => csharpName.endsWith(x.badSuffix) && !x.shouldSkip?.(model, csharpName),
        );
        if (convention !== undefined) {
          const suggestion = getSuggestedName(csharpName, convention);
          context.reportDiagnostic({
            messageId: convention.messageId,
            format: { modelName: csharpName, suggestion },
            target: model,
            codefixes: [
              createClientTspAugmentDecoratorCodeFix(model, "clientName", context.program, [
                `"${suggestion}"`,
                `"csharp"`,
              ]),
            ],
          });
          return;
        }

        // Operation checks public project declarations, including unused DTOs.
        if (
          model.name &&
          !isTemplateDeclarationOrInstance(model) &&
          getLocationContext(context.program, model).type === "project" &&
          getAccessOverride(tcgcContext, model) !== "internal" &&
          !getAlternateType(tcgcContext, model) &&
          endsWithOperation(csharpName, isExactClientName(tcgcContext, model))
        ) {
          context.reportDiagnostic({
            messageId: "operation",
            target: model,
            format: { modelName: csharpName },
          });
        }
      },
      async exit() {
        // Data checks only models reachable through public ARM operations.
        const {
          getArmResource,
          isArmProviderNamespace,
          isCustomAzureResource,
          isArmVirtualResource,
        } = await import("@azure-tools/typespec-azure-resource-manager");
        const operations = listServices(context.program)
          .filter((service) => isArmProviderNamespace(context.program, service.type))
          .flatMap((service) => listOperationsIn(service.type))
          .filter((operation) => {
            if (getAccessOverride(tcgcContext, operation) === "internal") return false;
            // Nested data-plane services do not inherit an enclosing ARM service's scope.
            for (let ns = operation.namespace; ns; ns = ns.namespace) {
              if (getService(context.program, ns)) {
                return isArmProviderNamespace(context.program, ns);
              }
            }
            return false;
          });

        const models = new Set<Model>();
        const listeners: SemanticNodeListener = {
          model(model) {
            if (getAccessOverride(tcgcContext, model) === "internal" || models.has(model)) {
              return ListenerFlow.NoRecursion;
            }
            // Library properties can expose project models, so keep them traversable.
            models.add(model);
            const discriminator = getDiscriminator(context.program, model);
            if (discriminator) {
              const [union] = getDiscriminatedUnionFromInheritance(
                context.program,
                model,
                discriminator,
              );
              for (const variant of union.variants.values()) {
                navigateType(variant, listeners, {});
              }
            }
            return undefined;
          },
          modelProperty(property) {
            if (getAccessOverride(tcgcContext, property) === "internal") {
              return ListenerFlow.NoRecursion;
            }
            return undefined;
          },
        };
        for (const operation of operations) {
          navigateType(operation.parameters, listeners, {});
          navigateType(operation.returnType, listeners, {});
        }

        for (const model of models) {
          if (
            model.node === undefined ||
            getLocationContext(context.program, model).type !== "project"
          )
            continue;

          const modelName = getLibraryName(tcgcContext, model, "csharp");
          if (split(modelName).at(-1)?.toLowerCase() !== "data") continue;

          // Use registered ARM roles, never the spelling or shape of a base model.
          // Custom/virtual resource projections are emitter-specific: leave them alone too.
          let resourceData = false;
          for (let base: Model | undefined = model; base; base = base.baseModel) {
            if (
              getArmResource(context.program, base) ||
              isCustomAzureResource(context.program, base) ||
              isArmVirtualResource(context.program, base)
            ) {
              resourceData = true;
              break;
            }
          }
          if (resourceData) continue;

          context.reportDiagnostic({ messageId: "data", target: model, format: { modelName } });
        }
      },
    };
  },
});

function endsWithOperation(name: string, exact: boolean): boolean {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return false;
  if (exact) return name.endsWith("Operation");
  // C# identifier normalization capitalizes words and removes underscores.
  return name
    .replace(/(?:^|_+)([a-z])/g, (_, letter: string) => letter.toUpperCase())
    .replace(/_/g, "")
    .endsWith("Operation");
}

function isStandardAzureCoreErrorResponse(model: Model, csharpName: string) {
  if (csharpName !== "ErrorResponse") return false;
  const namespace = model.namespace ? getNamespaceFullName(model.namespace) : "";
  return (
    namespace === "Azure.Core.Foundations" || namespace === "Azure.ResourceManager.CommonTypes"
  );
}
