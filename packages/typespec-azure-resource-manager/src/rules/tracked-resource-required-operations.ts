import { getAllProperties } from "@azure-tools/typespec-azure-core";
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
  type Model,
  type Operation,
  type Program,
} from "@typespec/compiler";
import { getAllHttpServices } from "@typespec/http";
import { findVersionedNamespace, resolveVersions } from "@typespec/versioning";
import { isArmProviderNamespace } from "../namespace.js";
import { getArmResourceOperationData } from "../operations.js";
import {
  parseArmResourceInstancePath,
  resolveArmResources,
  type ResolvedResource,
} from "../resource.js";

export const trackedResourceRequiredOperationsRule = createRule({
  name: "tracked-resource-required-operations",
  description: "Tracked ARM resources must define PUT and PATCH lifecycle operations.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/tracked-resource-required-operations",
  docs: fileRef.fromPackageRoot("src/rules/tracked-resource-required-operations.md"),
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
        const views = resolveResourceViews(program);
        for (const view of views) {
          for (const [key, resources] of groupResources(view.resources ?? [])) {
            const resource = resources[0];
            const status = statuses.get(key) ?? {
              target: resource.type,
              name: resource.type.name,
              missingPutVersions: new Set<string>(),
              missingPatchVersions: new Set<string>(),
              missingPutWithoutVersion: false,
              missingPatchWithoutVersion: false,
            };
            const paths = new Set(
              resources.map((item) => normalizePath(item.resourceInstancePath)),
            );
            for (const path of paths) {
              const pathResources = resources.filter(
                (item) => normalizePath(item.resourceInstancePath) === path,
              );
              if (!hasOperation(pathResources, "createOrUpdate", "put", path)) {
                if (view.version === undefined) status.missingPutWithoutVersion = true;
                else status.missingPutVersions.add(view.version);
              }

              const hasPatch = hasOperation(pathResources, "update", "patch", path);
              if (!hasPatch && !isPrivateEndpointProxyPath(path)) {
                if (view.version === undefined) status.missingPatchWithoutVersion = true;
                else status.missingPatchVersions.add(view.version);
              }
            }
            statuses.set(key, status);
          }
        }

        const consolidated = new Map<string, ResourceStatus>();
        for (const status of statuses.values()) {
          const namespace = status.target.namespace
            ? getNamespaceFullName(status.target.namespace)
            : "";
          const key = `${namespace}:${status.name}`;
          const merged = consolidated.get(key) ?? {
            target: status.target,
            name: status.name,
            missingPutVersions: new Set<string>(),
            missingPatchVersions: new Set<string>(),
            missingPutWithoutVersion: false,
            missingPatchWithoutVersion: false,
          };
          for (const version of status.missingPutVersions) merged.missingPutVersions.add(version);
          for (const version of status.missingPatchVersions)
            merged.missingPatchVersions.add(version);
          merged.missingPutWithoutVersion ||= status.missingPutWithoutVersion;
          merged.missingPatchWithoutVersion ||= status.missingPatchWithoutVersion;
          consolidated.set(key, merged);
        }

        for (const status of consolidated.values()) {
          reportMissing("put", status);
          reportMissing("patch", status);
        }

        if (views.length === 1 && views[0].version === undefined) {
          for (const candidate of findPatchOnlyResources(program)) {
            if (statuses.has(candidate.key)) continue;
            context.reportDiagnostic({
              target: candidate.type,
              messageId: "missingPut",
              format: { name: candidate.type.name },
            });
          }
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
  return uniqueVersionedServices.map(({ namespace, version }) => {
    const provider = resolveArmResources(program, {
      serviceVersions: [{ namespace, version }],
    });
    const versionLabel = includeNamespace
      ? `${getNamespaceFullName(namespace)} ${version.value}`
      : version.value;
    return {
      resources: provider.resources,
      version: versionLabel,
    };
  });
}

function groupResources(resources: ResolvedResource[]): Map<string, ResolvedResource[]> {
  const groups = new Map<string, ResolvedResource[]>();
  for (const resource of resources) {
    if (!hasLocationProperty(resource.type)) continue;
    const key = getResourceKey(
      resource.providerNamespace,
      resource.resourceType.provider,
      resource.resourceType.types,
      resource.type.name,
    );
    const group = groups.get(key) ?? [];
    group.push(resource);
    groups.set(key, group);
  }
  return groups;
}

function findPatchOnlyResources(program: Program): { key: string; type: Model }[] {
  const candidates: { key: string; type: Model }[] = [];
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
        path === undefined ||
        !hasLocationProperty(type) ||
        type.namespace === undefined
      ) {
        continue;
      }

      candidates.push({
        key: getResourceKey(
          getNamespaceFullName(type.namespace),
          path.resourceType.provider,
          path.resourceType.types,
          type.name,
        ),
        type,
      });
    }
  }
  return [...new Map(candidates.map((candidate) => [candidate.key, candidate])).values()];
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

function hasOperation(
  resources: ResolvedResource[],
  kind: "createOrUpdate" | "update",
  verb: "put" | "patch",
  path: string,
): boolean {
  return resources.some((resource) =>
    (resource.operations.lifecycle[kind] ?? []).some(
      (operation) =>
        operation.httpOperation.verb.toLowerCase() === verb &&
        normalizePath(operation.path) === path,
    ),
  );
}

function isPrivateEndpointProxyPath(path: string): boolean {
  return path.toLowerCase().includes("privateendpointconnectionproxies");
}

function normalizePath(path: string): string {
  return path.replace(/\{[^{}]+\}/g, "{}").toLowerCase();
}
