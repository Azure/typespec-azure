import { getAllProperties } from "@azure-tools/typespec-azure-core";
import {
  createRule,
  fileRef,
  getEffectiveModelType,
  ignoreDiagnostics,
  isErrorType,
  isType,
  paramMessage,
  type Model,
  type Operation,
  type Program,
} from "@typespec/compiler";
import { getAllHttpServices } from "@typespec/http";
import { getArmResourceOperationData } from "../operations.js";
import { parseArmResourceInstancePath, resolveArmResources } from "../resource.js";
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
        const resolvedModels = new Set<Model>();
        const reportedMissingPut = new Set<Model>();
        const reportedMissingPatch = new Set<Model>();

        for (const resource of resources) {
          const model = resource.type;
          if (isInternalTypeSpec(program, model) || !hasLocationProperty(model)) {
            continue;
          }
          resolvedModels.add(model);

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

        for (const model of findPatchOnlyResources(program)) {
          if (
            isInternalTypeSpec(program, model) ||
            resolvedModels.has(model) ||
            reportedMissingPut.has(model)
          ) {
            continue;
          }
          reportedMissingPut.add(model);
          context.reportDiagnostic({
            target: model,
            messageId: "missingPut",
            format: { name: model.name },
          });
        }
      },
    };
  },
});

function findPatchOnlyResources(program: Program): Model[] {
  const candidates = new Set<Model>();
  for (const service of ignoreDiagnostics(getAllHttpServices(program))) {
    for (const httpOperation of service.operations) {
      if (httpOperation.verb.toLowerCase() !== "patch") continue;
      let source: Operation | undefined = httpOperation.operation;
      while (
        source !== undefined &&
        getArmResourceOperationData(program, source)?.kind !== "update"
      ) {
        source = source.sourceOperation;
      }
      if (source === undefined) continue;

      const type = getResponseResourceModel(program, httpOperation.operation);
      const path = parseArmResourceInstancePath(httpOperation.path);
      if (
        type === undefined ||
        type.name === "" ||
        path === undefined ||
        !hasLocationProperty(type)
      ) {
        continue;
      }

      candidates.add(type);
    }
  }
  return [...candidates];
}

function getResponseResourceModel(program: Program, operation: Operation): Model | undefined {
  if (operation.returnType.kind !== "Union") return undefined;
  for (const variant of operation.returnType.variants.values()) {
    if (isErrorType(variant.type) || variant.type.kind !== "Model") continue;
    const candidate = getEffectiveModelType(program, variant.type);
    if (hasLocationProperty(candidate)) return candidate;
    for (const argument of candidate.templateMapper?.args ?? []) {
      if (isType(argument) && argument.kind === "Model" && hasLocationProperty(argument)) {
        return argument;
      }
    }
  }
  return undefined;
}

function hasLocationProperty(model: Model): boolean {
  return getAllProperties(model).has("location");
}

function isPrivateEndpointProxyPath(path: string): boolean {
  return path.toLowerCase().includes("privateendpointconnectionproxies");
}
