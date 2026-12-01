import { fileRef, paramMessage } from "@typespec/compiler";
import { createArmRule } from "./arm-rule.js";
import { getInterface } from "./utils.js";

/**
 * verify an resource should have delete operation
 */
export const deleteOperationMissingRule = createArmRule({
  name: "no-resource-delete-operation",
  docs: fileRef.fromPackageRoot("src/rules/no-resource-delete-operation.md"),
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-resource-delete-operation",
  description: "Check for resources that must have a delete operation.",
  messages: {
    default: paramMessage`Resource '${"name"}' must have a delete operation.`,
  },
  create(context) {
    return {
      armResource: (armResource) => {
        if (
          armResource.operations.lifecycle.createOrUpdate &&
          !armResource.operations.lifecycle.delete
        ) {
          const resourceInterface = getInterface(armResource);
          context.reportDiagnostic({
            target: resourceInterface ?? armResource.typespecType,
            format: {
              name: armResource.name,
            },
          });
        }
      },
    };
  },
});
