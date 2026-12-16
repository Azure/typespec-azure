import { getUnionAsEnum } from "@azure-tools/typespec-azure-core";
import {
  createRule,
  fileRef,
  getDiscriminatedUnionFromInheritance,
  getDiscriminator,
  getLocationContext,
  isArrayModelType,
  isRecordModelType,
  ListenerFlow,
  listOperationsIn,
  listServices,
  navigateType,
  paramMessage,
  type Enum,
  type Model,
  type SemanticNodeListener,
  type Union,
} from "@typespec/compiler";
import { pascalCase } from "change-case";
import { createTCGCContext } from "../context.js";
import { getAccessOverride } from "../decorators.js";
import { getLibraryName, isExactClientName } from "../public-utils.js";

export const csharpNoReservedNamesRule = createRule({
  name: "csharp-no-reserved-names",
  description: "Avoid reserved public C# type names.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/csharp-no-reserved-names",
  docs: fileRef.fromPackageRoot("src/rules/csharp-no-reserved-names.md"),
  messages: {
    default: paramMessage`Public C# type '${"typeName"}' conflicts with reserved type '${"qualifiedName"}' from package '${"packageName"}'. Choose a descriptive name that explains the service/domain concept and use a C#-scoped @clientName override; review the name in context rather than adding a generic prefix or suffix.`,
  },
  async: true,
  create(context) {
    const tcgcContext = createTCGCContext(context.program, "@azure-tools/typespec-csharp", {
      mutateNamespace: false,
    });
    return {
      async exit() {
        // This opt-in rule must not load the large catalog during library initialization.
        const { default: catalog } = await import("./azc0034-reserved-type-names.generated.json", {
          with: { type: "json" },
        });
        const reservedTypeNames = new Map(Object.entries(catalog.reservedTypeNames));
        const reachable = new Set<Model | Enum | Union>();
        function visit(type: Model | Enum | Union) {
          if (getAccessOverride(tcgcContext, type) === "internal" || reachable.has(type)) {
            return ListenerFlow.NoRecursion;
          }
          reachable.add(type);
          return undefined;
        }
        const listeners: SemanticNodeListener = {
          model(model) {
            if (visit(model) === ListenerFlow.NoRecursion) return ListenerFlow.NoRecursion;
            // navigateType follows bases and inherited properties, but not derived types.
            // Only actual discriminator variants introduce additional reachable models.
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
          enum: visit,
          union: visit,
          modelProperty(property) {
            if (getAccessOverride(tcgcContext, property) === "internal") {
              return ListenerFlow.NoRecursion;
            }
            return undefined;
          },
        };
        for (const service of listServices(context.program)) {
          for (const operation of listOperationsIn(service.type)) {
            if (getAccessOverride(tcgcContext, operation) === "internal") continue;
            navigateType(operation.parameters, listeners, {});
            navigateType(operation.returnType, listeners, {});
          }
        }

        for (const type of reachable) {
          // Traverse library types to find project types, but never diagnose the library itself.
          if (
            !type.name ||
            !type.node ||
            getLocationContext(context.program, type).type !== "project"
          )
            continue;
          if (type.kind === "Model" && (isArrayModelType(type) || isRecordModelType(type))) {
            continue;
          }
          if (type.kind === "Union") {
            // Named-union emittedness is emitter-dependent. Restrict this approximation to
            // direct, non-nullable enum shapes with multiple literal members; do not infer
            // declarations for nullable wrappers, single literals, or flattened unions/enums.
            if (
              [...type.variants.values()].some(
                (variant) => variant.type.kind === "Union" || variant.type.kind === "Enum",
              )
            )
              continue;
            const [enumShape] = getUnionAsEnum(type);
            if (!enumShape || enumShape.nullable || enumShape.members.size < 2) continue;
          }

          const libraryName = getLibraryName(tcgcContext, type, "csharp");
          const typeName = isExactClientName(tcgcContext, type)
            ? libraryName
            : pascalCase(libraryName);
          // TypeSpec template specialization does not imply CLR generic arity. Keep metadata
          // keys (including backticks) intact rather than matching a stripped generic name.
          const conflict = reservedTypeNames.get(typeName);
          if (!conflict) continue;
          const { qualifiedName, packageName } = conflict;
          context.reportDiagnostic({
            target: type,
            format: { typeName, qualifiedName, packageName },
          });
        }
      },
    };
  },
});
