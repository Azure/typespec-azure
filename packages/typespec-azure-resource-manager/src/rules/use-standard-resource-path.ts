import { createHttpRule } from "@azure-tools/typespec-azure-core";
import {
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
import { isPathParam } from "@typespec/http";
import { getActionDetails, getSegment } from "@typespec/rest";
import { getArmProviderNamespace } from "../namespace.js";
import type { ArmOperationKind } from "../operations.js";
import { getArmResource, getSingletonResourceKey, resolveArmResources } from "../resource.js";
import { isInternalTypeSpec, isTemplatedInterfaceOperation } from "./utils.js";

const resourceGroupScopePattern =
  /^\/subscriptions\/\{\w+\}\/resourceGroups\/\{\w+\}\/providers\/.+/i;
const providerNamePattern = /\/providers\/([^/]+)/gi;
const providerPascalCasePattern = /^[A-Z][A-Za-z0-9]*(?:\.[A-Z][A-Za-z0-9]*)+$/;
interface ResourcePathLeaf {
  collectionName: string;
  singletonNames: string[];
}

function isLiteralPathSegment(segment: string | undefined): segment is string {
  return segment !== undefined && segment.length > 0 && !/^\{[^{}]+\}$/.test(segment);
}

function getResourcePathLeaf(program: Program, model: Model): ResourcePathLeaf | undefined {
  const details = getArmResource(program, model);
  const keyProperties = [...walkPropertiesInherited(model)].filter(
    (property) =>
      isPathParam(program, property) &&
      getKeyName(program, property) !== undefined &&
      getSegment(program, property) !== undefined,
  );
  const keyProperty = keyProperties[0];
  let collectionName = details?.collectionName;
  if (collectionName === undefined) {
    collectionName = keyProperty === undefined ? undefined : getSegment(program, keyProperty);
  }
  if (collectionName === undefined) return undefined;

  const singletonKey = getSingletonResourceKey(program, model);
  const singletonProperty =
    singletonKey === undefined
      ? keyProperty
      : keyProperties.find((property) => getKeyName(program, property) !== undefined);
  const unionNames =
    singletonProperty?.type.kind === "Union"
      ? [...singletonProperty.type.variants.values()].flatMap((variant) =>
          variant.type.kind === "String" ? [variant.type.value] : [],
        )
      : [];

  return {
    collectionName,
    singletonNames:
      unionNames.length > 0
        ? unionNames
        : singletonKey
          ? [singletonKey]
          : keyProperty?.type.kind === "String"
            ? [keyProperty.type.value]
            : [],
  };
}

function isValidResourceName(segment: string | undefined, resource: ResourcePathLeaf): boolean {
  if (segment === undefined) return false;
  if (/^\{[^{}]+\}$/.test(segment)) return true;
  return resource.singletonNames.some((name) => name.toLowerCase() === segment.toLowerCase());
}

function isValidResourcePath(
  program: Program,
  path: string,
  resourceType: Model,
  kind: ArmOperationKind,
): { hasResourceType: boolean; valid: boolean } {
  const segments = path.split("/").filter((segment) => segment.length > 0);
  const providerIndex = segments.findLastIndex((segment) => segment.toLowerCase() === "providers");
  if (providerIndex < 0 || providerIndex + 1 >= segments.length) {
    return { hasResourceType: false, valid: false };
  }

  const resourceSegments = segments.slice(providerIndex + 2);
  const hasResourceType = isLiteralPathSegment(resourceSegments[0]);
  const isList = kind === "list";
  const hasValidShape =
    resourceSegments.length % 2 === (isList ? 1 : 0) &&
    resourceSegments.every((segment, index) => index % 2 !== 0 || isLiteralPathSegment(segment));
  if (!hasResourceType || !hasValidShape) {
    return { hasResourceType, valid: false };
  }

  const leaf = getResourcePathLeaf(program, resourceType);
  const collection = resourceSegments.at(isList ? -1 : -2);
  const name = resourceSegments.at(-1);
  const leafMatchesPath = leaf?.collectionName.toLowerCase() === collection?.toLowerCase();
  return {
    hasResourceType,
    valid:
      isLiteralPathSegment(collection) &&
      (isList ||
        (name !== undefined &&
          (/^\{[^{}]+\}$/.test(name) ||
            !leafMatchesPath ||
            (leaf !== undefined && isValidResourceName(name, leaf))))),
  };
}

function isTrackedResource(resourceType: Model): boolean {
  return [...walkPropertiesInherited(resourceType)].some(
    (property) => property.name === "location",
  );
}

function isValidTrackedScope(path: string): boolean {
  return resourceGroupScopePattern.test(path);
}

export const useStandardResourcePathRule = createHttpRule({
  name: "use-standard-resource-path",
  description: "ARM resource paths must use valid resource, provider, and scope segments.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-standard-resource-path",
  docs: fileRef.fromPackageRoot("src/rules/use-standard-resource-path.md"),
  messages: {
    resourceType:
      "The path for a resource lifecycle (CRUD) operation must contain a resource type after the provider namespace.",
    nested: "The path for a resource operation must use the declared resource type/name structure.",
    tracked:
      "Tracked resource lifecycle operation paths must use resource-group scope under /subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}.",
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

    function checkResourceOperation(
      program: Program,
      operation: Operation,
      resourceType: Model,
      kind: ArmOperationKind,
      httpPath: string,
    ) {
      if (
        checkedResourceOperations.has(operation) ||
        kind === "action" ||
        kind === "other" ||
        getActionDetails(program, operation) !== undefined ||
        isTemplateDeclarationOrInstance(operation) ||
        isTemplatedInterfaceOperation(operation) ||
        isInternalTypeSpec(program, operation.interface ?? operation)
      ) {
        return;
      }

      const namespace = operation.interface?.namespace ?? operation.namespace;
      if (namespace === undefined) return;
      if (getArmProviderNamespace(program, namespace) === undefined) return;
      checkedResourceOperations.add(operation);

      const { hasResourceType, valid } = isValidResourcePath(program, httpPath, resourceType, kind);
      if (!hasResourceType) {
        context.reportDiagnostic({ target: operation, messageId: "resourceType" });
      } else if (!valid) {
        context.reportDiagnostic({ target: operation, messageId: "nested" });
      }

      if (kind !== "list" && isTrackedResource(resourceType) && !isValidTrackedScope(httpPath)) {
        context.reportDiagnostic({ target: operation, messageId: "tracked" });
      }
    }

    return {
      root(program) {
        for (const { type, operations } of resolveArmResources(program).resources ?? []) {
          for (const lifecycle of Object.values(operations.lifecycle)) {
            for (const { operation, kind, httpOperation } of lifecycle) {
              checkResourceOperation(program, operation, type, kind, httpOperation.path);
            }
          }
          for (const { operation, kind, httpOperation } of operations.lists) {
            checkResourceOperation(program, operation, type, kind, httpOperation.path);
          }
        }
      },
      httpOperation(httpOperation) {
        const program = context.program;
        const target = httpOperation.operation;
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

        // Inherited operations retain library source namespaces, so report on their owning interface.
        const diagnosticTarget = isInternalTypeSpec(program, target)
          ? (target.interface ?? target)
          : target;
        checkProviderPath(diagnosticTarget, namespace, httpOperation.path, serviceNamespace);
      },
    };
  },
});
