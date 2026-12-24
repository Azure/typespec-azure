import { type Model, fileRef } from "@typespec/compiler";

import { getParentResource } from "@typespec/rest";
import type { ResolvedResource } from "../resource.js";
import { createArmRule } from "./arm-rule.js";
import { isInternalTypeSpec, isTrackedResource } from "./utils.js";

function hasLifecycleOperations(resource: ResolvedResource): boolean {
  return Object.values(resource.operations.lifecycle).some((ops) => (ops?.length ?? 0) > 0);
}

function isReadOnlySameModelSubRoute(resource: ResolvedResource): boolean {
  const { createOrUpdate, update, delete: del } = resource.operations.lifecycle;
  const isReadOnly =
    (createOrUpdate?.length ?? 0) === 0 && (update?.length ?? 0) === 0 && (del?.length ?? 0) === 0;
  return (
    isReadOnly &&
    resource.parent !== undefined &&
    resource.parent.type === resource.type &&
    hasLifecycleOperations(resource.parent)
  );
}

/**
 * verify if resource nesting beyond 3 levels
 */

export const beyondNestingRule = createArmRule({
  name: "beyond-nesting-levels",
  docs: fileRef.fromPackageRoot("src/rules/beyond-nesting-levels.md"),
  severity: "warning",
  description: "Tracked Resources must use 3 or fewer levels of nesting.",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/beyond-nesting-levels",
  messages: {
    default: "Tracked Resources must use 3 or fewer levels of nesting.",
  },
  create(context) {
    const reportedModels = new Set<Model>();

    function reportModel(model: Model) {
      if (reportedModels.has(model) || isInternalTypeSpec(context.program, model)) {
        return;
      }
      reportedModels.add(model);
      context.reportDiagnostic({
        target: model,
      });
    }

    return {
      armResource: (resource) => {
        if (
          resource.kind === "Tracked" &&
          resource.resourceType.types.length > 3 &&
          !isReadOnlySameModelSubRoute(resource)
        ) {
          reportModel(resource.type);
        }
      },
      model: (model: Model) => {
        if (reportedModels.has(model) || !isTrackedResource(model)) {
          return;
        }
        let levels = 1;
        let parent: Model | undefined = model;
        while (levels < 4) {
          parent = getParentResource(context.program, parent);
          if (parent) {
            levels++;
          } else {
            break;
          }
        }
        if (levels === 4) {
          reportModel(model);
        }
      },
    };
  },
});
