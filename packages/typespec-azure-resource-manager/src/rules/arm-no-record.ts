import {
  type DiagnosticTarget,
  type Model,
  type SemanticNodeListener,
  type Type,
  createRule,
  fileRef,
  isArrayModelType,
  isRecordModelType,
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
    const program = context.program;

    function isStdRecord(type: Type): boolean {
      return type.kind === "Model" && program.checker.isStdType(type, "Record");
    }

    function containsDirectRecord(type: Type, visited = new Set<Type>()): boolean {
      if (visited.has(type)) {
        return false;
      }
      visited.add(type);

      if (isStdRecord(type)) {
        return true;
      }
      if (type.kind === "Model" && isArrayModelType(program, type)) {
        return containsDirectRecord(type.indexer.value, visited);
      }
      if (type.kind === "Union" && !type.name) {
        for (const variant of type.variants.values()) {
          if (containsDirectRecord(variant.type, visited)) {
            return true;
          }
        }
      }
      if (type.kind === "Tuple") {
        return type.values.some((item) => containsDirectRecord(item, visited));
      }
      return false;
    }

    function checkModel(model: Model) {
      if (isStdRecord(model) || isArrayModelType(program, model)) {
        return;
      }
      if (model.baseModel !== undefined) {
        if (isStdRecord(model.baseModel)) {
          report(model, "extends");
        }
        return;
      }
      if (model.sourceModel !== undefined) {
        if (isStdRecord(model.sourceModel)) {
          report(model, "is");
        }
        return;
      }
      if (isRecordModelType(program, model)) {
        report(model, "spread");
      }
    }

    function checkNoRecord(type: Type, target: DiagnosticTarget) {
      if (containsDirectRecord(type)) {
        report(target, "default");
      }
    }

    function report(target: DiagnosticTarget, messageId: "default" | "extends" | "is" | "spread") {
      context.reportDiagnostic({
        code: "arm-no-record",
        target,
        messageId,
      });
    }

    return {
      operation: (op) => checkNoRecord(op.returnType, op),
      model: (type) => checkModel(type),
      modelProperty: (prop) => checkNoRecord(prop.type, prop),
      unionVariant: (variant) => checkNoRecord(variant.type, variant),
    };
  },
});
