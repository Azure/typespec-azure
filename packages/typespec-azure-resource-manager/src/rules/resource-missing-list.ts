import {
  createRule,
  fileRef,
  getNamespaceFullName,
  paramMessage,
  type Model,
  type Namespace,
  type Operation,
  type Program,
} from "@typespec/compiler";
import { isArmLibraryNamespace, isArmProviderNamespace } from "../namespace.js";
import { getArmResourceOperationList } from "../operations.js";
import { resolveArmResourceOperations, resolveArmResources } from "../resource.js";
import { normalizeArmResourcePath } from "../utils.js";
import { isInternalTypeSpec } from "./utils.js";

export const resourceMissingListRule = createRule({
  name: "resource-missing-list",
  description: "ARM resources must have a list operation at their containing or parent scope.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/resource-missing-list",
  docs: fileRef.fromPackageRoot("src/rules/resource-missing-list.md"),
  messages: {
    default: paramMessage`Resource '${"name"}' must have a LIST operation at '${"path"}'${"service"}.`,
  },
  create(context) {
    return {
      root(program) {
        const resources = resolveArmResources(program).resources ?? [];
        const serviceModels = new Map<Namespace, Set<Model>>();

        for (const model of new Set(resources.map(({ type }) => type))) {
          // A resolved identity can combine same-named operations from multiple services.
          for (const { kind, operation } of getArmResourceOperationList(program, model)) {
            if (kind !== "read" && kind !== "createOrUpdate") continue;
            const service = getArmServiceNamespace(program, operation);
            if (service === undefined) continue;
            let models = serviceModels.get(service);
            if (models === undefined) {
              models = new Set();
              serviceModels.set(service, models);
            }
            models.add(model);
          }
        }

        for (const [namespace, models] of serviceModels) {
          const service =
            serviceModels.size > 1 ? ` in service '${getNamespaceFullName(namespace)}'` : "";
          for (const model of models) {
            for (const path of findMissingListPaths(program, model, namespace)) {
              context.reportDiagnostic({
                target: model,
                format: { name: model.name, path, service },
              });
            }
          }
        }
      },
    };
  },
});

function getArmServiceNamespace(program: Program, operation: Operation): Namespace | undefined {
  if (isInternalTypeSpec(program, operation.interface ?? operation)) return undefined;
  let namespace = operation.interface?.namespace ?? operation.namespace;
  while (namespace !== undefined) {
    if (isArmLibraryNamespace(program, namespace)) return undefined;
    if (isArmProviderNamespace(program, namespace)) return namespace;
    namespace = namespace.namespace;
  }
  return undefined;
}

function findMissingListPaths(program: Program, model: Model, namespace: Namespace): string[] {
  const collections = new Map<string, { path: string; hasList: boolean }>();
  for (const resource of resolveArmResourceOperations(program, model, namespace)) {
    const { read, createOrUpdate } = resource.operations.lifecycle;
    if (
      resource.resourceType.types.length === 0 ||
      ![...(read ?? []), ...(createOrUpdate ?? [])].some(
        ({ operation }) => getArmServiceNamespace(program, operation) !== undefined,
      )
    ) {
      continue;
    }

    const path = resource.resourceInstancePath.slice(
      0,
      resource.resourceInstancePath.lastIndexOf("/"),
    );
    if (path.length === 0) continue;
    const normalizedPath = normalizeArmResourcePath(path);
    let collection = collections.get(normalizedPath);
    if (collection === undefined) {
      collection = { path, hasList: false };
      collections.set(normalizedPath, collection);
    }
    collection.hasList ||= resource.operations.lists.some(
      (list) =>
        list.httpOperation.verb === "get" && normalizeArmResourcePath(list.path) === normalizedPath,
    );
  }

  return [...collections.values()].filter(({ hasList }) => !hasList).map(({ path }) => path);
}
