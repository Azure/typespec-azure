import {
  type Model,
  type Namespace,
  type Program,
  createRule,
  fileRef,
  getLocationContext,
  getNamespaceFullName,
  getService,
  isTemplateDeclarationOrInstance,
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

export const csharpNoBannedSuffixRule = createRule({
  name: "csharp-no-banned-suffix",
  docs: fileRef.fromPackageRoot("src/rules/csharp-no-banned-suffix.md"),
  description: "Avoid banned model-name suffixes in C# SDKs.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/csharp-no-banned-suffix",
  async: true,
  messages: {
    options: paramMessage`Model '${"modelName"}' ends with 'Options'. Use 'Config' suffix instead (e.g. '${"suggestion"}'). Use @clientName("${"suggestion"}", "csharp") to rename it for C#.`,
    request: paramMessage`Model '${"modelName"}' ends with 'Request'. Use 'Content' suffix instead (e.g. '${"suggestion"}'). Use @clientName("${"suggestion"}", "csharp") to rename it for C#.`,
    response: paramMessage`Model '${"modelName"}' ends with 'Response'. Use 'Result' suffix instead (e.g. '${"suggestion"}'). Use @clientName("${"suggestion"}", "csharp") to rename it for C#.`,
    operation: paramMessage`The C# model name '${"modelName"}' ends in 'Operation', a suffix reserved for operation objects, not DTOs. Choose a name that describes the model's role and use @clientName("<chosen name>", "csharp") if needed.`,
    data: paramMessage`Management-plane model '${"modelName"}' ends with 'Data' but has no established ARM resource-data role. Choose a descriptive name appropriate to its contract, check for C# naming collisions, and use a C#-scoped @clientName override. Do not change inheritance or the wire contract to satisfy this rule.`,
    definition: paramMessage`The C# model name '${"modelName"}' ends in 'Definition'. Choose a descriptive domain- or role-appropriate name, avoid single-word names, naming collisions, and reserved suffixes, and use @clientName("<chosen name>", "csharp") if needed.`,
  },
  create(context) {
    const tcgcContext = createTCGCContext(context.program, "@typespec/http-client-csharp", {
      mutateNamespace: false,
    });
    const dataModels: Model[] = [];
    const definitionModels: Model[] = [];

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

        // Check public project declarations whether or not an operation uses them.
        if (
          !model.name ||
          isTemplateDeclarationOrInstance(model) ||
          getLocationContext(context.program, model).type !== "project" ||
          getAccessOverride(tcgcContext, model) === "internal" ||
          getAlternateType(tcgcContext, model)
        )
          return;

        const normalizedName = normalizeCSharpIdentifier(
          csharpName,
          isExactClientName(tcgcContext, model),
        );
        if (normalizedName?.endsWith("Operation")) {
          context.reportDiagnostic({
            messageId: "operation",
            target: model,
            format: { modelName: csharpName },
          });
        }
        if (split(csharpName).at(-1)?.toLowerCase() === "data") {
          dataModels.push(model);
        }
        if (normalizedName?.endsWith("Definition")) {
          definitionModels.push(model);
        }
      },
      async exit() {
        if (dataModels.length === 0 && definitionModels.length === 0) return;
        // Defer loading the ARM library until a Data or Definition declaration needs checking.
        const { isArmProviderNamespace, resolveArmResources } =
          await import("@azure-tools/typespec-azure-resource-manager");

        let resolvedArmResourceModels: Set<Model> | undefined;
        const getResolvedArmResourceModels = (): Set<Model> => {
          resolvedArmResourceModels ??= new Set(
            (resolveArmResources(context.program).resources ?? []).map((r) => r.type),
          );
          return resolvedArmResourceModels;
        };

        for (const model of dataModels) {
          // The nearest service determines the plane, including nested services.
          const serviceNamespace = getEnclosingServiceNamespace(context.program, model);
          if (!serviceNamespace || !isArmProviderNamespace(context.program, serviceNamespace)) {
            continue;
          }

          // Use resolved ARM resources, never the spelling or shape of a base model.
          const armResourceModels = getResolvedArmResourceModels();
          let resourceData = false;
          for (let base: Model | undefined = model; base; base = base.baseModel) {
            if (armResourceModels.has(base)) {
              resourceData = true;
              break;
            }
          }
          if (resourceData) continue;

          context.reportDiagnostic({
            messageId: "data",
            target: model,
            format: { modelName: getLibraryName(tcgcContext, model, "csharp") },
          });
        }

        for (const model of definitionModels) {
          const serviceNamespace = getEnclosingServiceNamespace(context.program, model);
          if (
            serviceNamespace &&
            isArmProviderNamespace(context.program, serviceNamespace) &&
            getResolvedArmResourceModels().has(model)
          ) {
            continue;
          }

          context.reportDiagnostic({
            messageId: "definition",
            target: model,
            format: { modelName: getLibraryName(tcgcContext, model, "csharp") },
          });
        }
      },
    };
  },
});

function normalizeCSharpIdentifier(name: string, exact: boolean): string | undefined {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return undefined;
  if (exact) return name;
  // C# identifier normalization capitalizes words and removes underscores.
  return name
    .replace(/(?:^|_+)([a-z])/g, (_, letter: string) => letter.toUpperCase())
    .replace(/_/g, "");
}

function getEnclosingServiceNamespace(program: Program, model: Model): Namespace | undefined {
  let namespace = model.namespace;
  while (namespace && !getService(program, namespace)) {
    namespace = namespace.namespace;
  }
  return namespace;
}

function isStandardAzureCoreErrorResponse(model: Model, csharpName: string) {
  if (csharpName !== "ErrorResponse") return false;
  const namespace = model.namespace ? getNamespaceFullName(model.namespace) : "";
  return (
    namespace === "Azure.Core.Foundations" || namespace === "Azure.ResourceManager.CommonTypes"
  );
}
