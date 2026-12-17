import {
  type DiagnosticTarget,
  type Model,
  type SemanticNodeListener,
  type Type,
  createRule,
  fileRef,
  isArrayModelType,
  isRecordModelType,
  isTemplateDeclarationOrInstance,
} from "@typespec/compiler";

export const armNoRecordRule = createRule({
  name: "arm-no-record",
  docs: fileRef.fromPackageRoot("src/rules/arm-no-record.md"),
  severity: "warning",
  description: "Don't use Record types for ARM resources.",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-no-record",
  messages: {
    default:
      "Model properties or operation parameters should not be of type Record. ARM requires Resource provider teams to define types explicitly.",
    extends:
      "Models should not extend type Record. ARM requires Resource provider teams to define types explicitly.",
    is: "Models should not equate to type Record. ARM requires Resource provider teams to define types explicitly.",
    spread:
      "Models should not spread type Record. ARM requires Resource provider teams to define types explicitly.",
  },
  create(context): SemanticNodeListener {
    function checkModel(model: Model) {
      const source = model.baseModel ?? model.sourceModel;
      if (source && containsRecord(source)) {
        checkNoRecord(source, model, model.baseModel ? "extends" : "is");
      } else if (
        model.name &&
        model.sourceModels.some(
          (source) => source.usage === "spread" && containsRecord(source.model),
        )
      ) {
        context.reportDiagnostic({ target: model, messageId: "spread" });
      }
    }

    function containsRecord(type: Type): boolean {
      if (type.kind === "Union") {
        return (
          !type.name && [...type.variants.values()].some((variant) => containsRecord(variant.type))
        );
      }
      if (type.kind !== "Model") return false;

      // Named models own their diagnostics; following their uses would report them again.
      if (type.name && !context.program.checker.isStdType(type)) return false;
      if (isRecordModelType(type)) return true;
      return isArrayModelType(type) && containsRecord(type.indexer.value);
    }

    function checkNoRecord(type: Type, target: DiagnosticTarget, kind?: "extends" | "is") {
      if (containsRecord(type)) {
        context.reportDiagnostic({
          code: "arm-no-record",
          target: target,
          messageId: kind || "default",
        });
      }
    }

    return {
      operation: (op) => {
        if (!isTemplateDeclarationOrInstance(op)) checkNoRecord(op.returnType, op);
      },
      model: (type) => checkModel(type),
      modelProperty: (prop) => checkNoRecord(prop.type, prop),
      unionVariant: (variant) => {
        if (variant.union.name) checkNoRecord(variant.type, variant);
      },
    };
  },
});
