import { getAllProperties } from "@azure-tools/typespec-azure-core";
import { createRule, fileRef, paramMessage, type Model } from "@typespec/compiler";
import { resolveArmResources } from "../resource.js";
import { isInternalTypeSpec } from "./utils.js";

export const trackedResourceRequiredOperationsRule = createRule({
  name: "tracked-resource-required-operations",
  description: "Tracked ARM resources must define PUT and PATCH lifecycle operations.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/tracked-resource-required-operations",
  docs: fileRef.fromPackageRoot("src/rules/tracked-resource-required-operations.md"),
  messages: {
    missingPut: paramMessage`Tracked resource '${"name"}' must have a PUT operation.`,
    missingPatch: paramMessage`Tracked resource '${"name"}' must have a PATCH operation.`,
  },
  create(context) {
    return {
      exitNamespace(namespace) {
        if (namespace !== context.program.getGlobalNamespaceType()) return;
        const program = context.program;
        const provider = resolveArmResources(program);
        const resources = provider.resources ?? [];
        const reportedMissingPut = new Set<Model>();
        const reportedMissingPatch = new Set<Model>();

        for (const resource of resources) {
          const model = resource.type;
          if (isInternalTypeSpec(program, model) || !hasLocationProperty(model)) {
            continue;
          }

          const hasPut = (resource.operations.lifecycle.createOrUpdate ?? []).some(
            (operation) => operation.httpOperation.verb.toLowerCase() === "put",
          );
          if (!hasPut && !reportedMissingPut.has(model)) {
            reportedMissingPut.add(model);
            context.reportDiagnostic({
              target: model,
              messageId: "missingPut",
              format: { name: model.name },
            });
          }

          const hasPatch = (resource.operations.lifecycle.update ?? []).some(
            (operation) => operation.httpOperation.verb.toLowerCase() === "patch",
          );
          if (
            !hasPatch &&
            !isPrivateEndpointProxyPath(resource.resourceInstancePath) &&
            !reportedMissingPatch.has(model)
          ) {
            reportedMissingPatch.add(model);
            context.reportDiagnostic({
              target: model,
              messageId: "missingPatch",
              format: { name: model.name },
            });
          }
        }
      },
    };
  },
});

function hasLocationProperty(model: Model): boolean {
  return getAllProperties(model).has("location");
}

function isPrivateEndpointProxyPath(path: string): boolean {
  return path.toLowerCase().includes("privateendpointconnectionproxies");
}
