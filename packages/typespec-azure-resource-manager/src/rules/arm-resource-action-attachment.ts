import { createRule, fileRef, paramMessage, type Operation } from "@typespec/compiler";

import type { ArmResourceOperation } from "../operations.js";
import { resolveArmResources } from "../resource.js";
import { isInternalTypeSpec } from "./utils.js";

export const armResourceActionAttachmentRule = createRule({
  name: "arm-resource-action-attachment",
  description:
    "Resource actions should be attached to the resource identified by the full operation path.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-action-attachment",
  docs: fileRef.fromPackageRoot("src/rules/arm-resource-action-attachment.md"),
  messages: {
    default: paramMessage`The action should be attached to the appropriate resource. The operation path contains the resource segment '${"segment"}' beyond the instance path of resource '${"resourceName"}'. Correct the path, or attach the action operation to the appropriate resource, creating intermediate resources if necessary.`,
  },
  create(context) {
    return {
      exitNamespace(namespace) {
        if (namespace !== context.program.getGlobalNamespaceType()) return;
        const program = context.program;
        const actions = new Map<
          Operation,
          { action: ArmResourceOperation; instancePath: string; resourceName: string }
        >();

        for (const resource of resolveArmResources(program).resources ?? []) {
          const instancePath = resource.resourceInstancePath;
          for (const action of resource.operations.actions) {
            if (action.httpOperation.verb !== "post") continue;
            const existing = actions.get(action.operation);
            // Compare against the most specific resource the action is attached to.
            if (
              existing === undefined ||
              getSegments(instancePath).length > getSegments(existing.instancePath).length
            ) {
              actions.set(action.operation, {
                action,
                instancePath,
                resourceName: resource.type.name,
              });
            }
          }
        }

        for (const [operation, { action, instancePath, resourceName }] of actions) {
          if (isInternalTypeSpec(program, operation)) continue;
          const segment = findExtraResourceSegment(action.httpOperation.path, instancePath);
          if (segment === undefined) continue;
          context.reportDiagnostic({
            target: operation,
            format: { segment, resourceName },
          });
        }
      },
    };
  },
});

/**
 * Returns the last `type/{name}` segment pair that appears between the resource instance path
 * and the final action segment of the operation path.
 */
function findExtraResourceSegment(operationPath: string, instancePath: string): string | undefined {
  const remainder = getSegments(operationPath).slice(getSegments(instancePath).length);
  let result: string | undefined;
  for (let i = 0; i + 2 < remainder.length; i++) {
    const typeSegment = remainder[i];
    const nameSegment = remainder[i + 1];
    if (
      !isVariableSegment(typeSegment) &&
      typeSegment.toLowerCase() !== "providers" &&
      isVariableSegment(nameSegment)
    ) {
      result = `${typeSegment}/${nameSegment}`;
    }
  }
  return result;
}

function getSegments(path: string): string[] {
  return path.split("/").filter((s) => s.length > 0);
}

function isVariableSegment(segment: string): boolean {
  return segment.startsWith("{") && segment.endsWith("}");
}
