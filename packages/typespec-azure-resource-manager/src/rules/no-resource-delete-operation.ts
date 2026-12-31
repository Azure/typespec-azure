import { fileRef, paramMessage } from "@typespec/compiler";
import { normalizeArmResourcePath } from "../utils.js";
import { createArmRule } from "./arm-rule.js";
import { isInternalTypeSpec } from "./utils.js";

/**
 * Verify that an ARM resource with a create/update operation also has a delete operation.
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
      armProvider: (provider) => {
        const resources = provider.resources ?? [];
        const deletePaths = new Set<string>();
        for (const resource of resources) {
          for (const deleteOp of resource.operations.lifecycle.delete ?? []) {
            if (deleteOp.httpOperation.verb.toLowerCase() === "delete") {
              deletePaths.add(normalizeArmResourcePath(deleteOp.path));
            }
          }
        }

        const reportedPaths = new Set<string>();
        for (const resource of resources) {
          const model = resource.type;
          const createOrUpdate = resource.operations.lifecycle.createOrUpdate?.filter(
            (op) => op.httpOperation.verb.toLowerCase() === "put",
          );
          if (isInternalTypeSpec(context.program, model) || !createOrUpdate?.length) {
            continue;
          }

          const normalizedPath = normalizeArmResourcePath(resource.resourceInstancePath);
          if (deletePaths.has(normalizedPath) || reportedPaths.has(normalizedPath)) {
            continue;
          }

          reportedPaths.add(normalizedPath);
          const createOp = createOrUpdate[0].operation;
          context.reportDiagnostic({
            target: createOp.interface ?? createOp ?? model,
            format: {
              name: model.name,
            },
          });
        }
      },
    };
  },
});
