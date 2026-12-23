import { getUnionAsEnum } from "@azure-tools/typespec-azure-core";
import {
  createRule,
  fileRef,
  getLocationContext,
  isArrayModelType,
  isRecordModelType,
  isTemplateDeclarationOrInstance,
  paramMessage,
  type Enum,
  type Model,
  type Union,
} from "@typespec/compiler";
import { pascalCase } from "change-case";
import { createTCGCContext } from "../context.js";
import { getAccessOverride, getAlternateType } from "../decorators.js";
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
    const declarations: (Model | Enum | Union)[] = [];
    function collect(type: Model | Enum | Union) {
      if (
        !type.name ||
        !type.node ||
        getLocationContext(context.program, type).type !== "project" ||
        getAccessOverride(tcgcContext, type) === "internal" ||
        getAlternateType(tcgcContext, type) ||
        ((type.kind === "Model" || type.kind === "Union") && isTemplateDeclarationOrInstance(type))
      )
        return;
      declarations.push(type);
    }
    return {
      model: collect,
      enum: collect,
      union: collect,
      async exit() {
        if (declarations.length === 0) return;
        // This opt-in rule must not load the large catalog during library initialization.
        const { default: catalog } = await import("./azc0034-reserved-type-names.generated.json", {
          with: { type: "json" },
        });
        const reservedTypeNames = new Map<string, { fqn?: string; packageName: string }>(
          Object.entries(catalog.reservedTypeNames),
        );
        for (const type of declarations) {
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
          const { packageName } = conflict;
          const qualifiedName = conflict.fqn ?? `${packageName}.${typeName}`;
          context.reportDiagnostic({
            target: type,
            format: { typeName, qualifiedName, packageName },
          });
        }
      },
    };
  },
});
