import {
  createRule,
  fileRef,
  getDiscriminatedUnionFromInheritance,
  getDiscriminator,
  getLocationContext,
  getService,
  ListenerFlow,
  listOperationsIn,
  listServices,
  navigateType,
  paramMessage,
  type Model,
  type SemanticNodeListener,
} from "@typespec/compiler";
import { split } from "change-case";
import { createTCGCContext } from "../context.js";
import { getAccessOverride } from "../decorators.js";
import { getLibraryName } from "../public-utils.js";

export const csharpResourceDataSuffixRule = createRule({
  name: "csharp-resource-data-suffix",
  description: "Reserve the Data suffix for ARM resource-data models in C# SDKs.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/csharp-resource-data-suffix",
  docs: fileRef.fromPackageRoot("src/rules/csharp-resource-data-suffix.md"),
  async: true,
  messages: {
    default: paramMessage`Management-plane model '${"modelName"}' ends with 'Data' but has no established ARM resource-data role. Choose a descriptive name appropriate to its contract, check for C# naming collisions, and use a C#-scoped @clientName override. Do not change inheritance or the wire contract to satisfy this rule.`,
  },
  create(context) {
    const tcgcContext = createTCGCContext(context.program, "@azure-tools/typespec-csharp", {
      mutateNamespace: false,
    });
    return {
      async exit() {
        // Defer ARM dependency work until this opt-in rule actually runs.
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
            // A nested data-plane service does not inherit the enclosing service's scope.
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
            // Keep library models traversable: their properties can expose project models.
            models.add(model);
            const discriminator = getDiscriminator(context.program, model);
            if (discriminator) {
              // Follow only actual polymorphic variants, not arbitrary derived models.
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
          // Custom/virtual resource projections are emitter-specific: leave those alone too.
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

          context.reportDiagnostic({ target: model, format: { modelName } });
        }
      },
    };
  },
});
