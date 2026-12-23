import { getAllProperties } from "@azure-tools/typespec-azure-core";
import {
  createRule,
  fileRef,
  paramMessage,
  type DiagnosticTarget,
  type Model,
  type Program,
} from "@typespec/compiler";
import { isHeader, isPathParam, isQueryParam } from "@typespec/http";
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

        const reportedMissingPut = new Set<string>();
        const reportedMissingPatch = new Set<string>();

        for (const resource of resources) {
          const model = resource.type;
          const readOperations = resource.operations.lifecycle.read;
          if (
            isInternalTypeSpec(program, model) ||
            !hasLocationProperty(program, model) ||
            !readOperations?.length
          ) {
            continue;
          }

          const readOperation = readOperations[0].operation;
          const target: DiagnosticTarget = readOperation.interface ?? readOperation ?? model;
          const path = normalizePath(resource.resourceInstancePath);
          const verbs = verbsByPath.get(path);

          if (!verbs?.has("put") && !reportedMissingPut.has(path)) {
            reportedMissingPut.add(path);
            context.reportDiagnostic({
              target,
              messageId: "missingPut",
              format: { name: model.name },
            });
          }

          if (
            !verbs?.has("patch") &&
            !isPrivateEndpointProxyPath(path) &&
            !reportedMissingPatch.has(path)
          ) {
            reportedMissingPatch.add(path);
            context.reportDiagnostic({
              target,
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

function hasLocationProperty(program: Program, model: Model): boolean {
  const location = getAllProperties(model).get("location");
  return (
    location !== undefined &&
    !isPathParam(program, location) &&
    !isQueryParam(program, location) &&
    !isHeader(program, location)
  );
}

function isPrivateEndpointProxyPath(path: string): boolean {
  return path.toLowerCase().includes("privateendpointconnectionproxies");
}

function normalizePath(path: string): string {
  return path.replace(/\{[^{}]+\}/g, "{}").toLowerCase();
}
