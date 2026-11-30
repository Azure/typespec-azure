import {
  createRule,
  fileRef,
  getEffectiveModelType,
  getNamespaceFullName,
  ignoreDiagnostics,
  isErrorType,
  isType,
  listServices,
  paramMessage,
  type Interface,
  type Model,
  type Namespace,
  type Operation,
  type Program,
} from "@typespec/compiler";
import { getAllHttpServices } from "@typespec/http";
import {
  findVersionedNamespace,
  getAddedOnVersions,
  getRemovedOnVersions,
  getVersion,
  resolveVersions,
  type Version,
  type VersionResolution,
} from "@typespec/versioning";
import { isArmProviderNamespace } from "../namespace.js";
import { getArmResourceOperationData } from "../operations.js";
import {
  getArmResource,
  parseArmResourceInstancePath,
  resolveArmResources,
  type ResolvedResource,
} from "../resource.js";

export const resourceRequiredOperationsRule = createRule({
  name: "resource-required-operations",
  description: "Tracked ARM resources must define PUT and PATCH lifecycle operations.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/resource-required-operations",
  docs: fileRef.fromPackageRoot("src/rules/resource-required-operations.md"),
  messages: {
    missingPut: paramMessage`Tracked resource '${"name"}' must have a PUT operation.`,
    missingPatch: paramMessage`Tracked resource '${"name"}' must have a PATCH operation.`,
    missingPutVersions: paramMessage`Tracked resource '${"name"}' must have a PUT operation for ${"versions"}.`,
    missingPatchVersions: paramMessage`Tracked resource '${"name"}' must have a PATCH operation for ${"versions"}.`,
  },
  create(context) {
    return {
      root(program) {
        const statuses = new Map<string, ResourceStatus>();
        for (const view of resolveResourceViews(program)) {
          const groups = groupResources(
            (view.resources ?? []).filter((resource) => resource.kind === "Tracked"),
          );
          for (const candidate of getTrackedPatchOperations(program, view)) {
            const group = groups.get(candidate.key) ?? {
              key: candidate.key,
              target: candidate.type,
              name: candidate.name,
              resources: [],
              patchPaths: new Set<string>(),
            };
            group.patchPaths.add(normalizePath(candidate.path));
            groups.set(candidate.key, group);
          }

          for (const group of groups.values()) {
            const status = statuses.get(group.key) ?? {
              target: group.target,
              name: group.name,
              missingPutVersions: new Set<string>(),
              missingPatchVersions: new Set<string>(),
              missingPutWithoutVersion: false,
              missingPatchWithoutVersion: false,
            };
            const hasPut = group.resources.some((resource) =>
              (resource.operations.lifecycle.createOrUpdate ?? []).some(
                (operation) => operation.httpOperation.verb.toLowerCase() === "put",
              ),
            );
            if (!hasPut) {
              if (view.version === undefined) status.missingPutWithoutVersion = true;
              else status.missingPutVersions.add(view.version);
            }

            const paths = new Set(
              group.resources.map((resource) => normalizePath(resource.resourceInstancePath)),
            );
            for (const path of paths) {
              if (isPrivateEndpointProxyPath(path)) continue;
              const hasPatch =
                group.patchPaths.has(path) ||
                group.resources.some(
                  (resource) =>
                    normalizePath(resource.resourceInstancePath) === path &&
                    (resource.operations.lifecycle.update ?? []).some(
                      (operation) =>
                        operation.httpOperation.verb.toLowerCase() === "patch" &&
                        normalizePath(operation.path) === path,
                    ),
                );
              if (!hasPatch) {
                if (view.version === undefined) status.missingPatchWithoutVersion = true;
                else status.missingPatchVersions.add(view.version);
              }
            }
            statuses.set(group.key, status);
          }
        }

        for (const status of statuses.values()) {
          reportMissing("put", status);
          reportMissing("patch", status);
        }

        function reportMissing(verb: "put" | "patch", status: ResourceStatus) {
          const withoutVersion =
            verb === "put" ? status.missingPutWithoutVersion : status.missingPatchWithoutVersion;
          const versions = verb === "put" ? status.missingPutVersions : status.missingPatchVersions;
          if (withoutVersion) {
            context.reportDiagnostic({
              target: status.target,
              messageId: verb === "put" ? "missingPut" : "missingPatch",
              format: { name: status.name },
            });
          }
          if (versions.size > 0) {
            context.reportDiagnostic({
              target: status.target,
              messageId: verb === "put" ? "missingPutVersions" : "missingPatchVersions",
              format: { name: status.name, versions: [...versions].join(", ") },
            });
          }
        }
      },
    };
  },
});

interface ResourceGroup {
  key: string;
  target: Model;
  name: string;
  resources: ResolvedResource[];
  patchPaths: Set<string>;
}

interface ResourceStatus {
  target: Model;
  name: string;
  missingPutVersions: Set<string>;
  missingPatchVersions: Set<string>;
  missingPutWithoutVersion: boolean;
  missingPatchWithoutVersion: boolean;
}

interface ResourceView {
  resources?: ResolvedResource[];
  version?: string;
  namespace?: Namespace;
  resolution?: VersionResolution;
}

interface TrackedPatchOperation {
  key: string;
  type: Model;
  name: string;
  path: string;
}

function resolveResourceViews(program: Program): ResourceView[] {
  const services = listServices(program)
    .map(({ type }) => type)
    .filter((service) => isArmProviderNamespace(program, service));
  const versionedServices = services.flatMap((service) => {
    const namespace = findVersionedNamespace(program, service);
    if (namespace === undefined) return [];
    return resolveVersions(program, namespace)
      .filter((resolution) => resolution.rootVersion !== undefined)
      .map((resolution) => ({
        namespace,
        version: resolution.rootVersion!,
        resolution,
      }));
  });
  const uniqueVersionedServices = [
    ...new Map(
      versionedServices.map((selection) => [
        `${getNamespaceFullName(selection.namespace)}:${selection.version.value}`,
        selection,
      ]),
    ).values(),
  ];

  if (uniqueVersionedServices.length === 0) {
    return [{ resources: resolveArmResources(program).resources }];
  }

  const includeNamespace =
    new Set(uniqueVersionedServices.map(({ namespace }) => namespace)).size > 1;
  return uniqueVersionedServices.map(({ namespace, version, resolution }) => {
    const provider = resolveArmResources(program, {
      serviceVersions: [{ namespace, version }],
    });
    const versionLabel = includeNamespace
      ? `${getNamespaceFullName(namespace)} ${version.value}`
      : version.value;
    return {
      resources: provider.resources,
      namespace,
      version: versionLabel,
      resolution,
    };
  });
}

function groupResources(resources: ResolvedResource[]): Map<string, ResourceGroup> {
  const groups = new Map<string, ResourceGroup>();
  for (const resource of resources) {
    const key = getResourceKey(
      resource.providerNamespace,
      resource.resourceType.provider,
      resource.resourceType.types,
      resource.type.name,
    );
    const group = groups.get(key) ?? {
      key,
      target: resource.type,
      name: resource.resourceName,
      resources: [],
      patchPaths: new Set<string>(),
    };
    group.resources.push(resource);
    groups.set(key, group);
  }
  return groups;
}

function getTrackedPatchOperations(program: Program, view: ResourceView): TrackedPatchOperation[] {
  const candidates: TrackedPatchOperation[] = [];
  for (const service of ignoreDiagnostics(getAllHttpServices(program))) {
    if (view.namespace !== undefined && !isWithin(service.namespace, view.namespace)) continue;
    for (const httpOperation of service.operations) {
      let source: Operation | undefined = httpOperation.operation;
      let registeredOperation: Operation | undefined;
      while (source !== undefined) {
        if (getArmResourceOperationData(program, source)?.kind === "update") {
          registeredOperation = source;
          break;
        }
        source = source.sourceOperation;
      }
      if (registeredOperation === undefined || httpOperation.verb.toLowerCase() !== "patch")
        continue;
      if (
        view.resolution !== undefined &&
        (!isAvailable(program, registeredOperation, view.resolution) ||
          !isAvailable(program, httpOperation.operation, view.resolution))
      ) {
        continue;
      }

      const type = getTrackedResourceModel(program, httpOperation.operation);
      if (type === undefined) continue;
      if (view.resolution !== undefined && !isAvailable(program, type, view.resolution)) continue;
      const resource = getArmResource(program, type);
      const pathInfo = parseArmResourceInstancePath(httpOperation.path);
      if (resource?.kind !== "Tracked" || pathInfo === undefined) continue;

      candidates.push({
        key: getResourceKey(
          resource.armProviderNamespace,
          pathInfo.resourceType.provider,
          pathInfo.resourceType.types,
          type.name,
        ),
        type,
        name: resource.name,
        path: pathInfo.resourceInstancePath,
      });
    }
  }
  return candidates;
}

function getTrackedResourceModel(program: Program, operation: Operation): Model | undefined {
  const returnType = operation.returnType;
  if (returnType.kind !== "Union") return undefined;
  for (const variant of returnType.variants.values()) {
    if (isErrorType(variant.type) || variant.type.kind !== "Model") continue;
    const candidate = getEffectiveModelType(program, variant.type);
    if (getArmResource(program, candidate)?.kind === "Tracked") return candidate;
    for (const argument of candidate.templateMapper?.args ?? []) {
      if (isType(argument) && argument.kind === "Model") {
        const resource = getArmResource(program, argument);
        if (resource?.kind === "Tracked") return argument;
      }
    }
  }
  return undefined;
}

function getResourceKey(
  providerNamespace: string,
  provider: string,
  types: string[],
  modelName: string,
): string {
  return [
    providerNamespace.toLowerCase(),
    provider.toLowerCase(),
    ...types.map((type) => type.toLowerCase()),
    modelName,
  ].join("/");
}

function isPrivateEndpointProxyPath(path: string): boolean {
  return path.toLowerCase().includes("privateendpointconnectionproxies");
}

function normalizePath(path: string): string {
  return path.replace(/\{[^{}]+\}/g, "{}").toLowerCase();
}

function isWithin(namespace: Namespace, ancestor: Namespace): boolean {
  for (
    let current: Namespace | undefined = namespace;
    current !== undefined;
    current = current.namespace
  ) {
    if (current === ancestor) return true;
  }
  return false;
}

function isAvailable(
  program: Program,
  type: Model | Operation | Interface,
  resolution: VersionResolution,
): boolean {
  const added = getAddedOnVersions(program, type) ?? [];
  const removed = getRemovedOnVersions(program, type) ?? [];
  const namespaces = new Set([...added, ...removed].map((version) => version.namespace));
  for (const namespace of namespaces) {
    const selected = resolution.versions.get(namespace);
    const versions = selected ? [selected] : (getVersion(program, namespace)?.getVersions() ?? []);
    const events: { version: Version; added: boolean }[] = [
      ...added
        .filter((version) => version.namespace === namespace)
        .map((version) => ({ version, added: true })),
      ...removed
        .filter((version) => version.namespace === namespace)
        .map((version) => ({ version, added: false })),
    ].sort((a, b) => a.version.index - b.version.index);
    const states = versions.map((version) => {
      let available = events[0]?.added === false;
      for (const event of events) {
        if (event.version.index > version.index) break;
        available = event.added;
      }
      return available;
    });
    if (type.kind === "Model" ? !states.some(Boolean) : !states.every(Boolean)) return false;
  }
  return type.kind !== "Operation" || type.interface === undefined
    ? true
    : isAvailable(program, type.interface, resolution);
}
