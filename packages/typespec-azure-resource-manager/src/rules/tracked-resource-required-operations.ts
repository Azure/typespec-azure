import { getAllProperties } from "@azure-tools/typespec-azure-core";
import { createRule, fileRef, paramMessage, type Model } from "@typespec/compiler";
import type { ArmResourceOperation } from "../operations.js";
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
        const verbsByPath = new Map<string, Set<string>>();

        for (const resource of resources) {
          for (const operations of Object.values(resource.operations.lifecycle)) {
            collectOperations(operations ?? []);
          }
          // Legacy @put/@patch operations authored with @action are resolved under actions.
          collectOperations(resource.operations.actions);
        }
        // Unassociated interface PUT/PATCH operations are exposed as provider operations.
        collectOperations(provider.providerOperations ?? []);

        const reportedMissingPut = new Set<Model>();
        const reportedMissingPatch = new Set<Model>();

        for (const resource of resources) {
          const model = resource.type;
          if (isInternalTypeSpec(program, model) || !hasLocationProperty(model)) {
            continue;
          }
          // Synthetic ancestors have no identity operation of their own.
          const hasIdentityOperation =
            (resource.operations.lifecycle.read?.length ?? 0) > 0 ||
            (resource.operations.lifecycle.createOrUpdate?.length ?? 0) > 0;
          if (!hasIdentityOperation) {
            continue;
          }

          const path = normalizePath(resource.resourceInstancePath);
          const verbs = verbsByPath.get(path);

          if (!verbs?.has("put") && !reportedMissingPut.has(model)) {
            reportedMissingPut.add(model);
            context.reportDiagnostic({
              target: model,
              messageId: "missingPut",
              format: { name: model.name },
            });
          }

          if (
            !verbs?.has("patch") &&
            !isPrivateEndpointProxyPath(path) &&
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

        function collectOperations(operations: readonly ArmResourceOperation[]) {
          for (const { path, httpOperation } of operations) {
            const verb = httpOperation.verb.toLowerCase();
            if (verb !== "put" && verb !== "patch") continue;
            const normalizedPath = normalizePath(path);
            let verbs = verbsByPath.get(normalizedPath);
            if (verbs === undefined) {
              verbs = new Set<string>();
              verbsByPath.set(normalizedPath, verbs);
            }
            verbs.add(verb);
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

function normalizePath(path: string): string {
  return path.replace(/\{[^{}]+\}/g, "{}").toLowerCase();
}
