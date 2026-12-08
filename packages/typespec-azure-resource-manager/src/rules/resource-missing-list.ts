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
import { findVersionedNamespace, getAllVersions } from "@typespec/versioning";
import { isArmLibraryNamespace, isArmProviderNamespace } from "../namespace.js";
import { getArmResourceOperationList } from "../operations.js";
import {
  resolveArmResourceOperations,
  resolveArmResources,
  type ResolvedResource,
} from "../resource.js";
import { normalizeArmResourcePath } from "../utils.js";
import { isInternalTypeSpec } from "./utils.js";

export const resourceMissingListRule = createRule({
  name: "resource-missing-list",
  description: "ARM resources must have a list operation at their containing or parent scope.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/resource-missing-list",
  docs: fileRef.fromPackageRoot("src/rules/resource-missing-list.md"),
  messages: {
    default: paramMessage`Resource '${"name"}' must have a LIST operation at '${"path"}'${"versions"}${"service"}.`,
  },
  create(context) {
    return {
      root(program) {
        const resources = resolveArmResources(program).resources ?? [];
        const originalModels = new Map(resources.map(({ type }) => [type.node ?? type, type]));
        const versionedNamespaces = new Set<Namespace>();
        const unversionedModels = new Map<Namespace, Set<Model>>();

        for (const model of new Set(resources.map(({ type }) => type))) {
          // A resolved identity can combine same-named operations from multiple services.
          for (const { kind, operation } of getArmResourceOperationList(program, model)) {
            if (kind !== "read" && kind !== "createOrUpdate") continue;
            const service = getArmServiceNamespace(program, operation);
            if (service === undefined) continue;
            const versioned = findVersionedNamespace(program, service);
            if (versioned && isArmProviderNamespace(program, versioned)) {
              versionedNamespaces.add(versioned);
            } else {
              let models = unversionedModels.get(service);
              if (models === undefined) {
                models = new Set();
                unversionedModels.set(service, models);
              }
              models.add(model);
            }
          }
        }

        const results: { namespace: Namespace; missing: Map<object, Map<string, MissingList>> }[] =
          [];
        for (const [namespace, models] of unversionedModels) {
          const missing = new Map<object, Map<string, MissingList>>();
          const scopedResources = [...models].flatMap((type) =>
            resolveArmResourceOperations(program, type, namespace).map((resource) => ({
              ...resource,
              type,
            })),
          );
          collectMissingLists(program, scopedResources, originalModels, missing);
          results.push({ namespace, missing });
        }
        for (const namespace of versionedNamespaces) {
          const missing = new Map<object, Map<string, MissingList>>();
          for (const version of getAllVersions(program, namespace) ?? []) {
            const snapshot = resolveArmResources(program, {
              serviceVersions: [{ namespace, version }],
            });
            collectMissingLists(
              program,
              snapshot.resources ?? [],
              originalModels,
              missing,
              version.value,
            );
          }
          results.push({ namespace, missing });
        }

        for (const { namespace, missing } of results) {
          for (const collections of missing.values()) {
            for (const { target, path, versions } of collections.values()) {
              context.reportDiagnostic({
                target,
                format: {
                  name: target.name,
                  path,
                  versions: versions.size > 0 ? ` for ${[...versions].join(", ")}` : "",
                  service:
                    results.length > 1 ? ` in service '${getNamespaceFullName(namespace)}'` : "",
                },
              });
            }
          }
        }
      },
    };
  },
});

interface MissingList {
  target: Model;
  path: string;
  versions: Set<string>;
}

interface Collection {
  target: Model;
  path: string;
  hasList: boolean;
}

type ListResource = Pick<
  ResolvedResource,
  "type" | "resourceType" | "resourceInstancePath" | "operations"
>;

function getIdentityOperations(program: Program, resource: ListResource): Operation[] {
  const { read, createOrUpdate } = resource.operations.lifecycle;
  return [...(read ?? []), ...(createOrUpdate ?? [])]
    .map(({ operation }) => operation)
    .filter((operation) => getArmServiceNamespace(program, operation) !== undefined);
}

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

function collectMissingLists(
  program: Program,
  resources: readonly ListResource[],
  originalModels: ReadonlyMap<object, Model>,
  missing: Map<object, Map<string, MissingList>>,
  version?: string,
): void {
  const groups = new Map<object, Map<string, Collection>>();
  for (const resource of resources) {
    if (
      getIdentityOperations(program, resource).length === 0 ||
      resource.resourceType.types.length === 0
    ) {
      continue;
    }

    const path = resource.resourceInstancePath.slice(
      0,
      resource.resourceInstancePath.lastIndexOf("/"),
    );
    if (path.length === 0) continue;
    const normalizedPath = normalizeArmResourcePath(path);
    const modelKey = resource.type.node ?? resource.type;
    let collections = groups.get(modelKey);
    if (collections === undefined) {
      collections = new Map();
      groups.set(modelKey, collections);
    }

    let collection = collections.get(normalizedPath);
    if (collection === undefined) {
      collection = {
        target: originalModels.get(modelKey) ?? resource.type,
        path,
        hasList: false,
      };
      collections.set(normalizedPath, collection);
    }
    collection.hasList ||= resource.operations.lists.some(
      (list) =>
        list.httpOperation.verb === "get" && normalizeArmResourcePath(list.path) === normalizedPath,
    );
  }

  for (const [modelKey, collections] of groups) {
    for (const [path, collection] of collections) {
      if (collection.hasList) continue;
      let missingCollections = missing.get(modelKey);
      if (missingCollections === undefined) {
        missingCollections = new Map();
        missing.set(modelKey, missingCollections);
      }
      let item = missingCollections.get(path);
      if (item === undefined) {
        item = { target: collection.target, path: collection.path, versions: new Set() };
        missingCollections.set(path, item);
      }
      if (version !== undefined) item.versions.add(version);
    }
  }
}
