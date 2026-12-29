import {
  fileRef,
  paramMessage,
  type Model,
  type Operation,
  type Program,
} from "@typespec/compiler";
import { isArmLibraryNamespace, isArmProviderNamespace } from "../namespace.js";
import { normalizeArmResourcePath } from "../utils.js";
import { createArmRule } from "./arm-rule.js";
import { isInternalTypeSpec } from "./utils.js";

export const resourceMissingListRule = createArmRule({
  name: "resource-missing-list",
  description: "ARM resources must have a list operation at their containing or parent scope.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/resource-missing-list",
  docs: fileRef.fromPackageRoot("src/rules/resource-missing-list.md"),
  messages: {
    default: paramMessage`Resource '${"name"}' must have a LIST operation at '${"path"}'.`,
  },
  create(context) {
    return {
      armProvider(provider) {
        const program = context.program;
        const collectionsByModel = new Map<
          Model,
          Map<string, { path: string; hasList: boolean }>
        >();
        for (const resource of provider.resources ?? []) {
          const { read, createOrUpdate } = resource.operations.lifecycle;
          if (
            resource.resourceType.types.length === 0 ||
            ![...(read ?? []), ...(createOrUpdate ?? [])].some(({ operation }) =>
              isArmServiceOperation(program, operation),
            )
          ) {
            continue;
          }

          // Match the LIST to the resolved instance route. Checking whether that route
          // matches the resource's declared scope belongs in a separate rule.
          const path = resource.resourceInstancePath.slice(
            0,
            resource.resourceInstancePath.lastIndexOf("/"),
          );
          if (path.length === 0) continue;
          const normalizedPath = normalizeArmResourcePath(path);
          let collections = collectionsByModel.get(resource.type);
          if (collections === undefined) {
            collections = new Map();
            collectionsByModel.set(resource.type, collections);
          }
          let collection = collections.get(normalizedPath);
          if (collection === undefined) {
            collection = { path, hasList: false };
            collections.set(normalizedPath, collection);
          }
          collection.hasList ||= resource.operations.lists.some(
            (list) =>
              list.httpOperation.verb === "get" &&
              normalizeArmResourcePath(list.path) === normalizedPath,
          );
        }

        for (const [model, collections] of collectionsByModel) {
          for (const { path, hasList } of collections.values()) {
            if (!hasList) {
              context.reportDiagnostic({
                target: model,
                format: { name: model.name, path },
              });
            }
          }
        }
      },
    };
  },
});

function isArmServiceOperation(program: Program, operation: Operation): boolean {
  if (isInternalTypeSpec(program, operation.interface ?? operation)) return false;
  let namespace = operation.interface?.namespace ?? operation.namespace;
  while (namespace !== undefined) {
    if (isArmLibraryNamespace(program, namespace)) return false;
    if (isArmProviderNamespace(program, namespace)) return true;
    namespace = namespace.namespace;
  }
  return false;
}
