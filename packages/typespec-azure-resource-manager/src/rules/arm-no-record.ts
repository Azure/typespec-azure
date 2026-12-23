import {
  type DiagnosticTarget,
  type Model,
  type SemanticNodeListener,
  type Type,
  createRule,
  fileRef,
  getLocationContext,
  getProperty,
  isArrayModelType,
  isRecordModelType,
  isTemplateDeclarationOrInstance,
} from "@typespec/compiler";
import { getArmResource } from "../resource.js";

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
    const checkedModels = new Set<Model>();
    const reportedModels = new Set<object>();

    function checkModel(model: Model) {
      if (checkedModels.has(model)) return;
      checkedModels.add(model);
      // The semantic walker does not visit model-is or spread sources.
      if (model.baseModel) {
        checkModel(model.baseModel);
      }
      for (const source of model.sourceModels) {
        checkModel(source.model);
      }

      const source = model.sourceModel ?? model.baseModel;
      if (source && containsRecord(source)) {
        reportModelDiagnostic(model, model.sourceModel ? "is" : "extends");
      } else if (
        model.name &&
        model.sourceModels.some(
          (source) => source.usage === "spread" && containsRecord(source.model),
        )
      ) {
        reportModelDiagnostic(model, "spread");
      }

      if (
        getLocationContext(context.program, model).type === "project" &&
        (!source || getLocationContext(context.program, source).type !== "project")
      ) {
        const properties = getProperty(model, "properties");
        // A project-supplied resource body can retain the library field's location.
        if (
          properties &&
          containsRecord(properties.type) &&
          getLocationContext(context.program, properties).type === "library" &&
          getArmResource(context.program, model)
        ) {
          reportModelDiagnostic(model);
        }
      }
    }

    function reportModelDiagnostic(
      model: Model,
      messageId: "default" | "extends" | "is" | "spread" = "default",
    ) {
      const key = model.node ?? model;
      if (reportedModels.has(key)) return;
      reportedModels.add(key);
      context.reportDiagnostic({ code: "arm-no-record", target: model, messageId });
    }

    function containsRecord(type: Type, seen = new Set<Type>()): boolean {
      if (seen.has(type)) return false;
      seen.add(type);

      if (type.kind === "Union") {
        return (
          !type.name &&
          [...type.variants.values()].some((variant) => containsRecord(variant.type, seen))
        );
      }
      if (type.kind !== "Model") return false;

      // Named models own their diagnostics; following their uses would report them again.
      if (type.name && !context.program.checker.isStdType(type)) return false;
      if (isRecordModelType(type)) {
        return (
          type.name !== "" ||
          type.sourceModels.length === 0 ||
          type.sourceModels.some((source) => containsRecord(source.model, seen))
        );
      }
      return isArrayModelType(type) && containsRecord(type.indexer.value, seen);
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
