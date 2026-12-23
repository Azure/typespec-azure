import {
  type ModelProperty,
  type Operation,
  createRule,
  fileRef,
  isTemplateDeclarationOrInstance,
} from "@typespec/compiler";
import { getVersions } from "@typespec/versioning";
import { isTemplatedInterfaceOperation } from "./utils.js";

function isApiVersionParam(prop: ModelProperty): boolean {
  return prop.name === "apiVersion" && prop.type.kind === "Scalar" && prop.type.name === "string";
}

export const apiVersionRule = createRule({
  name: "operation-missing-api-version",
  docs: fileRef.fromPackageRoot("src/rules/operation-missing-api-version.md"),
  description: "Operations need an api version parameter.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/operation-missing-api-version",
  messages: {
    default: `Operation is missing an api version parameter.`,
  },
  create(context) {
    return {
      operation: (op: Operation) => {
        if (isTemplateDeclarationOrInstance(op) || isTemplatedInterfaceOperation(op)) return;
        if (getVersions(context.program, op)[1] === undefined) return;
        for (const param of op.parameters.properties.values()) {
          if (isApiVersionParam(param)) return;
        }
        context.reportDiagnostic({
          target: op,
        });
      },
    };
  },
});
