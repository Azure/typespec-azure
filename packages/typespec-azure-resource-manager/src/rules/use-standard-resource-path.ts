import {
  createRule,
  fileRef,
  isTemplateDeclarationOrInstance,
  paramMessage,
  type Interface,
  type Namespace,
  type Operation,
} from "@typespec/compiler";
import { createMetadataInfo, getHttpOperation, type HttpOperation } from "@typespec/http";
import { getArmProviderNamespace } from "../namespace.js";
import { resolveArmResources, type ResolvedResource } from "../resource.js";
import {
  isInternalTypeSpec,
  isTemplatedInterfaceOperation,
  isTrackedResourceOperation,
} from "./utils.js";

const resourceTypePattern = /^.*\/providers\/\w+\.\w+\/\w+.*/i;
const resourceGroupScopePattern =
  /^\/subscriptions\/\{\w+\}\/resourceGroups\/\{\w+\}\/providers\/.+/i;
const invalidNestedPatterns = [
  /^.*\/providers\/\w+\.\w+\/\w+\/\{\w+\}(?:\/\w+\/(?!default)\w+){1,2}$/i,
  /^.*\/providers\/\w+\.\w+(?:\/\w+\/(default|\{\w+\})){1,2}(?:\/\w+\/(?!default)\w+)+$/i,
  /^.*\/providers\/\w+\.\w+\/\w+\/(?:\/\w+\/(default|\{\w+\})){0,3}\{\w+\}(?:\/\{\w+\})+.*$/i,
  /^.*\/providers\/\w+\.\w+(?:\/\w+\/(default|\{\w+\})){0,2}(?:\/\w+\/(?!default)\w+)+\/\{\w+\}.*$/i,
];
const providerNamePattern = /providers\/([\w.]+)/g;
const providerPascalCasePattern = /^[A-Z][a-z0-9]+(.([A-Z]{1,3}[a-z0-9]+)+[A-Z]{0,2})+$/;
const resourceCrudVerbs = new Set(["get", "put", "patch", "delete"]);

function markPathSeen(pathsByNamespace: Map<string, Set<string>>, namespace: string, path: string) {
  const paths = getOrCreatePathSet(pathsByNamespace, namespace);
  if (paths.has(path)) return false;
  paths.add(path);
  return true;
}

function getOrCreatePathSet(pathsByNamespace: Map<string, Set<string>>, namespace: string) {
  let paths = pathsByNamespace.get(namespace);
  if (paths === undefined) {
    paths = new Set<string>();
    pathsByNamespace.set(namespace, paths);
  }
  return paths;
}

function isValidNestedResourcePath(resource: ResolvedResource): boolean {
  const [childType, childName] = resource.resourceInstancePath
    .split("/")
    .filter((segment) => segment.length > 0)
    .slice(-2);
  const expectedChildType = resource.resourceType.types.at(-1);
  if (
    expectedChildType === undefined ||
    childType?.toLowerCase() !== expectedChildType.toLowerCase()
  ) {
    return false;
  }

  return isResourceNameSegment(childName, resource);
}

function isResourceNameSegment(segment: string | undefined, resource: ResolvedResource): boolean {
  if (segment !== undefined && /^\{[^{}]+\}$/.test(segment)) return true;
  const singletonNames = resource.singleton?.keyValue;
  if (segment === undefined || singletonNames === undefined) return false;

  return (Array.isArray(singletonNames) ? singletonNames : [singletonNames]).some(
    (name) => name.toLowerCase() === segment.toLowerCase(),
  );
}

function getNestedResourcePathValidity(resources: ResolvedResource[]) {
  const paths = new Map<string, boolean>();
  for (const resource of resources) {
    if (resource.parent === undefined) continue;

    const isValid = isValidNestedResourcePath(resource);
    paths.set(
      resource.resourceInstancePath,
      (paths.get(resource.resourceInstancePath) ?? true) && isValid,
    );
  }
  return paths;
}

export const useStandardResourcePathRule = createRule({
  name: "use-standard-resource-path",
  description: "ARM resource paths must use valid resource, provider, and scope segments.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-standard-resource-path",
  docs: fileRef.fromPackageRoot("src/rules/use-standard-resource-path.md"),
  messages: {
    resourceType:
      "The path for a GET, PUT, PATCH, or DELETE operation must contain a resource type after the provider namespace.",
    nested: "The path for a nested resource must follow the resource type and name pattern.",
    tracked:
      "Tracked resources must use paths under /subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}.",
    providerCase: paramMessage`Provider namespace '${"namespaces"}' in path '${"path"}' must use PascalCase.`,
    providerNamespaceCase: paramMessage`ARM provider namespace '${"namespace"}' must use PascalCase.`,
    providerNamespace: paramMessage`The last provider namespace '${"pathNamespace"}' in path '${"path"}' must match the ARM service namespace '${"serviceNamespace"}'.`,
  },
  create(context) {
    let nestedResourcePaths = new Map<string, boolean>();
    const metadata = createMetadataInfo(context.program);
    const checkedProviderPaths = new Map<string, Set<string>>();
    const checkedProviderNamespaces = new Set<Namespace>();
    const checkedResourcePaths = new Map<string, Set<string>>();
    const checkedTrackedPaths = new Map<string, Set<string>>();

    function checkProviderPath(
      target: Operation | Interface,
      serviceNamespaceTarget: Namespace,
      path: string,
      serviceNamespace: string,
    ) {
      if (!markPathSeen(checkedProviderPaths, serviceNamespace, path)) return;

      const validServiceNamespace = providerPascalCasePattern.test(serviceNamespace);
      if (!validServiceNamespace && !checkedProviderNamespaces.has(serviceNamespaceTarget)) {
        checkedProviderNamespaces.add(serviceNamespaceTarget);
        context.reportDiagnostic({
          target: serviceNamespaceTarget,
          messageId: "providerNamespaceCase",
          format: { namespace: serviceNamespace },
        });
      }

      const providerNamespaces = Array.from(
        path.matchAll(providerNamePattern),
        (match) => match[1],
      );
      const lastProviderNamespace = providerNamespaces.at(-1);
      if (validServiceNamespace) {
        const invalidProviderNamespaces = new Set(
          providerNamespaces.filter((provider) => !providerPascalCasePattern.test(provider)),
        );

        if (invalidProviderNamespaces.size > 0) {
          context.reportDiagnostic({
            target,
            messageId: "providerCase",
            format: { namespaces: [...invalidProviderNamespaces].join(", "), path },
          });
        }
      }

      if (lastProviderNamespace !== undefined && lastProviderNamespace !== serviceNamespace) {
        context.reportDiagnostic({
          target,
          messageId: "providerNamespace",
          format: {
            pathNamespace: lastProviderNamespace,
            path,
            serviceNamespace,
          },
        });
      }
    }

    function checkResourceTypeAndNestedPath(
      target: Operation | Interface,
      path: string,
      verb: string,
      serviceNamespace: string,
    ) {
      if (
        !resourceCrudVerbs.has(verb) ||
        !markPathSeen(checkedResourcePaths, serviceNamespace, path)
      ) {
        return;
      }

      if (!resourceTypePattern.test(path)) {
        context.reportDiagnostic({ target, messageId: "resourceType" });
      }

      const knownNestedPathIsValid = nestedResourcePaths.get(path);
      if (
        knownNestedPathIsValid === false ||
        (knownNestedPathIsValid === undefined &&
          invalidNestedPatterns.some((pattern) => pattern.test(path)))
      ) {
        context.reportDiagnostic({ target, messageId: "nested" });
      }
    }

    function checkTrackedResourcePath(
      target: Operation | Interface,
      operation: HttpOperation,
      serviceNamespace: string,
    ) {
      if (!isTrackedResourceOperation(context.program, operation, metadata)) {
        return;
      }

      const { path } = operation;
      const isInvalidPath =
        !resourceGroupScopePattern.test(path) ||
        invalidNestedPatterns.some((pattern) => pattern.test(path));

      if (isInvalidPath && markPathSeen(checkedTrackedPaths, serviceNamespace, path)) {
        context.reportDiagnostic({ target, messageId: "tracked" });
      }
    }

    return {
      root(program) {
        const resources = resolveArmResources(program).resources ?? [];
        nestedResourcePaths = getNestedResourcePathValidity(resources);
      },
      operation(target) {
        const program = context.program;
        if (
          isTemplateDeclarationOrInstance(target) ||
          isTemplatedInterfaceOperation(target) ||
          isInternalTypeSpec(program, target.interface ?? target)
        ) {
          return;
        }

        const namespace = target.interface?.namespace ?? target.namespace;
        if (namespace === undefined) return;

        const serviceNamespace = getArmProviderNamespace(program, namespace);
        if (serviceNamespace === undefined) return;

        const [httpOperation] = getHttpOperation(program, target);
        const { path, verb } = httpOperation;
        // Inherited operations retain library source namespaces, so report on their owning interface.
        const diagnosticTarget = isInternalTypeSpec(program, target)
          ? (target.interface ?? target)
          : target;

        checkProviderPath(diagnosticTarget, namespace, path, serviceNamespace);
        checkResourceTypeAndNestedPath(diagnosticTarget, path, verb, serviceNamespace);
        checkTrackedResourcePath(diagnosticTarget, httpOperation, serviceNamespace);
      },
    };
  },
});
