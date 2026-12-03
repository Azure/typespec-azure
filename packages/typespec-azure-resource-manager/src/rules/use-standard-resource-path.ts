import {
  createRule,
  fileRef,
  getKeyName,
  isTemplateDeclarationOrInstance,
  paramMessage,
  walkPropertiesInherited,
  type Interface,
  type Model,
  type Namespace,
  type Operation,
  type Program,
} from "@typespec/compiler";
import { getHttpOperation, isPathParam } from "@typespec/http";
import { getParentResource, getSegment } from "@typespec/rest";
import { getArmProviderNamespace } from "../namespace.js";
import { getArmOperationList, type ArmOperationKind } from "../operations.js";
import { listArmResources } from "../private.decorators.js";
import { getArmResource, getSingletonResourceKey, resolveArmResources } from "../resource.js";
import { isInternalTypeSpec, isTemplatedInterfaceOperation } from "./utils.js";

const resourceGroupScopePattern =
  /^\/subscriptions\/\{\w+\}\/resourceGroups\/\{\w+\}\/providers\/.+/i;
const subscriptionScopePattern = /^\/subscriptions\/\{\w+\}\/providers\/.+/i;
const providerNamePattern = /\/providers\/([^/]+)/gi;
const providerPascalCasePattern = /^[A-Z][a-z0-9]+(?:\.([A-Z]{1,3}[a-z0-9]+)+[A-Z]{0,2})+$/;
interface ResourcePathNode {
  collectionName: string;
  singletonNames: string[];
}

function isLiteralPathSegment(segment: string | undefined): segment is string {
  return segment !== undefined && segment.length > 0 && !/^\{[^{}]+\}$/.test(segment);
}

function getResourcePathNode(program: Program, model: Model): ResourcePathNode | undefined {
  const details = getArmResource(program, model);
  let collectionName = details?.collectionName;
  if (collectionName === undefined) {
    const keyProperty = [...walkPropertiesInherited(model)].find(
      (property) =>
        isPathParam(program, property) &&
        getKeyName(program, property) !== undefined &&
        getSegment(program, property) !== undefined,
    );
    collectionName = keyProperty === undefined ? undefined : getSegment(program, keyProperty);
  }
  if (collectionName === undefined) return undefined;

  const singletonKey = getSingletonResourceKey(program, model);
  const singletonProperty =
    singletonKey === undefined
      ? undefined
      : [...walkPropertiesInherited(model)].find(
          (property) => getKeyName(program, property) !== undefined,
        );
  const unionNames =
    singletonProperty?.type.kind === "Union"
      ? [...singletonProperty.type.variants.values()].flatMap((variant) =>
          variant.type.kind === "String" ? [variant.type.value] : [],
        )
      : [];

  return {
    collectionName,
    singletonNames: unionNames.length > 0 ? unionNames : singletonKey ? [singletonKey] : [],
  };
}

function getResourcePathHierarchy(
  program: Program,
  resourceType: Model,
  serviceNamespace: string,
): ResourcePathNode[] {
  const hierarchy: ResourcePathNode[] = [];
  const seen = new Set<Model>();
  const resourceNamespace =
    getArmResource(program, resourceType)?.armProviderNamespace || serviceNamespace;
  let current: Model | undefined = resourceType;

  while (current !== undefined && !seen.has(current)) {
    seen.add(current);
    const details = getArmResource(program, current);
    const modelNamespace =
      details?.armProviderNamespace ||
      (current.namespace === undefined
        ? undefined
        : getArmProviderNamespace(program, current.namespace));
    if (current !== resourceType && modelNamespace !== resourceNamespace) break;

    const node = getResourcePathNode(program, current);
    if (node !== undefined) hierarchy.unshift(node);

    current = getParentResource(program, current);
  }
  return hierarchy;
}

function isValidResourceName(segment: string | undefined, resource: ResourcePathNode): boolean {
  if (segment === undefined) return false;
  if (/^\{[^{}]+\}$/.test(segment)) return true;
  return resource.singletonNames.some((name) => name.toLowerCase() === segment.toLowerCase());
}

function isValidResourcePath(
  program: Program,
  path: string,
  resourceType: Model,
  kind: ArmOperationKind,
  serviceNamespace: string,
): { hasResourceType: boolean; valid: boolean } {
  const segments = path.split("/").filter((segment) => segment.length > 0);
  const providerIndex = segments.findLastIndex((segment) => segment.toLowerCase() === "providers");
  if (providerIndex < 0 || providerIndex + 1 >= segments.length) {
    return { hasResourceType: false, valid: false };
  }

  const resourceSegments = segments.slice(providerIndex + 2);
  const hasResourceType = isLiteralPathSegment(resourceSegments[0]);
  const hierarchy = getResourcePathHierarchy(program, resourceType, serviceNamespace);
  const isList = kind === "list";
  const expectedSegmentCount = hierarchy.length * 2 - (isList ? 1 : 0);

  if (
    !hasResourceType ||
    hierarchy.length === 0 ||
    resourceSegments.length !== expectedSegmentCount
  ) {
    return { hasResourceType, valid: false };
  }

  for (let index = 0; index < hierarchy.length; index++) {
    const resource = hierarchy[index];
    const typeIndex = index * 2;
    if (
      !isLiteralPathSegment(resource.collectionName) ||
      resourceSegments[typeIndex]?.toLowerCase() !== resource.collectionName.toLowerCase()
    ) {
      return { hasResourceType, valid: false };
    }

    const isCollectionList = isList && index === hierarchy.length - 1;
    if (!isCollectionList && !isValidResourceName(resourceSegments[typeIndex + 1], resource)) {
      return { hasResourceType, valid: false };
    }
  }

  return { hasResourceType, valid: true };
}

function isTrackedResource(resourceType: Model): boolean {
  return [...walkPropertiesInherited(resourceType)].some(
    (property) => property.name === "location",
  );
}

function isValidTrackedScope(path: string, kind: ArmOperationKind): boolean {
  if (resourceGroupScopePattern.test(path)) return true;
  return kind === "list" && subscriptionScopePattern.test(path);
}

export const useStandardResourcePathRule = createRule({
  name: "use-standard-resource-path",
  description: "ARM resource paths must use valid resource, provider, and scope segments.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-standard-resource-path",
  docs: fileRef.fromPackageRoot("src/rules/use-standard-resource-path.md"),
  messages: {
    resourceType:
      "The path for a bound lifecycle operation must contain a resource type after the provider namespace.",
    nested: "The path for a resource operation must use the declared resource type/name structure.",
    tracked:
      "Tracked resource lifecycle paths must use resource-group scope; tracked-resource lists must use resource-group or subscription scope.",
    providerCase: paramMessage`Provider namespace '${"namespaces"}' in path '${"path"}' must use PascalCase.`,
    providerNamespaceCase: paramMessage`ARM provider namespace '${"namespace"}' must use PascalCase.`,
    providerNamespace: paramMessage`The last provider namespace '${"pathNamespace"}' in path '${"path"}' must match the ARM service namespace '${"serviceNamespace"}'.`,
  },
  create(context) {
    const checkedProviderNamespaces = new Set<Namespace>();
    const checkedResourceOperations = new Set<Operation>();

    function checkProviderPath(
      target: Operation | Interface,
      serviceNamespaceTarget: Namespace,
      path: string,
      serviceNamespace: string,
    ) {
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
      ).filter((provider) => !provider.includes("{") && !provider.includes("}"));
      const lastProviderNamespace = providerNamespaces.at(-1);
      const invalidProviderNamespaces = new Set(
        providerNamespaces.filter(
          (provider) =>
            !providerPascalCasePattern.test(provider) &&
            !(provider === serviceNamespace && !validServiceNamespace),
        ),
      );

      if (invalidProviderNamespaces.size > 0) {
        context.reportDiagnostic({
          target,
          messageId: "providerCase",
          format: { namespaces: [...invalidProviderNamespaces].join(", "), path },
        });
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

    function checkBoundResourceOperation(
      program: Program,
      operation: Operation,
      resourceType: Model,
      kind: ArmOperationKind,
      resolvedPath?: string,
    ) {
      if (
        checkedResourceOperations.has(operation) ||
        kind === "action" ||
        kind === "other" ||
        isTemplateDeclarationOrInstance(operation) ||
        isTemplatedInterfaceOperation(operation) ||
        isInternalTypeSpec(program, operation.interface ?? operation)
      ) {
        return;
      }

      const namespace = operation.interface?.namespace ?? operation.namespace;
      if (namespace === undefined) return;
      const serviceNamespace = getArmProviderNamespace(program, namespace);
      if (serviceNamespace === undefined) return;
      checkedResourceOperations.add(operation);

      const httpPath = resolvedPath ?? getHttpOperation(program, operation)[0].path;
      const { hasResourceType, valid } = isValidResourcePath(
        program,
        httpPath,
        resourceType,
        kind,
        serviceNamespace,
      );
      if (!hasResourceType) {
        context.reportDiagnostic({ target: operation, messageId: "resourceType" });
      } else if (!valid) {
        context.reportDiagnostic({ target: operation, messageId: "nested" });
      }

      if (isTrackedResource(resourceType) && !isValidTrackedScope(httpPath, kind)) {
        context.reportDiagnostic({ target: operation, messageId: "tracked" });
      }
    }

    return {
      root(program) {
        for (const { type, operations } of resolveArmResources(program).resources ?? []) {
          for (const lifecycle of Object.values(operations.lifecycle)) {
            for (const { operation, kind, httpOperation } of lifecycle) {
              checkBoundResourceOperation(program, operation, type, kind, httpOperation.path);
            }
          }
          for (const { operation, kind, httpOperation } of operations.lists) {
            checkBoundResourceOperation(program, operation, type, kind, httpOperation.path);
          }
        }

        // Malformed routes and unmatched lists can be absent from resolved resource operations.
        for (const { typespecType } of listArmResources(program)) {
          for (const { operation, kind, resource } of getArmOperationList(program, typespecType) ??
            []) {
            if (resource !== undefined)
              checkBoundResourceOperation(program, operation, resource, kind);
          }
        }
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
        // Inherited operations retain library source namespaces, so report on their owning interface.
        const diagnosticTarget = isInternalTypeSpec(program, target)
          ? (target.interface ?? target)
          : target;
        checkProviderPath(diagnosticTarget, namespace, httpOperation.path, serviceNamespace);
      },
    };
  },
});
