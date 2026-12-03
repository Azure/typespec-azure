import {
  createRule,
  fileRef,
  getKeyName,
  getNamespaceFullName,
  isTemplateDeclaration,
  listServices,
  paramMessage,
  walkPropertiesInherited,
  type Model,
  type Namespace,
} from "@typespec/compiler";
import { unsafe_Realm as Realm } from "@typespec/compiler/experimental";
import { getHttpOperation, type HttpOperation } from "@typespec/http";
import { getParentResource, getSegment } from "@typespec/rest";
import { isArmProviderNamespace } from "../namespace.js";
import {
  getOriginalResourceOperationModels,
  isProviderOperation,
  type ArmOperationKind,
} from "../operations.js";
import { getArmResource, listArmResources } from "../private.decorators.js";
import {
  getArmVirtualResourceDetails,
  getSingletonResourceKey,
  resolveResourceBaseType,
  ResourceBaseType,
} from "../resource.js";
import { ArmStateKeys } from "../state.js";

interface ResourceNode {
  children: Map<string, ResourceNode>;
  singletonKeys: Set<string>;
}

interface ResourcePath {
  provider: string;
  scope: string;
  node: ResourceNode;
}

function createNode(): ResourceNode {
  return { children: new Map(), singletonKeys: new Set() };
}

export const providerOrResourceOperationRule = createRule({
  name: "provider-or-resource-operation",
  description:
    "Ensure ARM operations are associated with registered resources or explicitly marked as provider operations.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/provider-or-resource-operation",
  docs: fileRef.fromPackageRoot("src/rules/provider-or-resource-operation.md"),
  messages: {
    default:
      "This operation is not classified as an ARM resource operation. Mark it with @providerOperation or use a standard provider operation template.",
    missingResource: paramMessage`This ${"kind"} operation looks like an ARM resource operation. Use an ARM resource operation decorator or template associated with a registered resource model.`,
    unregisteredResource: paramMessage`The resource "${"resourceName"}" for this operation is not a registered ARM resource. Use a standard resource template or a resource registration decorator.`,
    mixedRegistration:
      "This operation is registered as both a provider operation and a resource operation. Remove @providerOperation or the resource operation registration.",
  },
  create(context) {
    const program = context.program;
    const services = new Set(listServices(program).map((service) => service.type));
    const owners = new Map<Namespace, Namespace | undefined>();
    const modelsByOperation = getOriginalResourceOperationModels(program);
    const roots = new Map<Namespace, Map<string, ResourceNode>>();
    const paths = new Map<Namespace, Map<Model, ResourcePath | undefined>>();
    const visiting = new Set<Model>();
    const modelArguments = new Map([
      ["Azure.ResourceManager.$armResourceRead", 0],
      ["Azure.ResourceManager.$armResourceCreateOrUpdate", 0],
      ["Azure.ResourceManager.$armResourceUpdate", 0],
      ["Azure.ResourceManager.$armResourceDelete", 0],
      ["Azure.ResourceManager.$armResourceCheckExistence", 0],
      ["Azure.ResourceManager.$armResourceList", 0],
      ["Azure.ResourceManager.$armResourceAction", 0],
      ["Azure.ResourceManager.Private.$legacyResourceOperation", 0],
      ["Azure.ResourceManager.Private.$legacyExtensionResourceOperation", 0],
      ["Azure.ResourceManager.Private.$extensionResourceOperation", 1],
      ["Azure.ResourceManager.Private.$builtInResourceOperation", 1],
    ]);

    for (const resource of listArmResources(program)) {
      const service = getOwner(resource.typespecType.namespace);
      if (service !== undefined)
        getResourcePath(resource.typespecType, service, resource.armProviderNamespace);
    }

    return {
      operation(operation) {
        const container = operation.interface ?? operation.namespace;
        if (
          Realm.realmForType.has(operation) ||
          isTemplateDeclaration(operation) ||
          !container ||
          container.operations.get(operation.name) !== operation ||
          (operation.interface &&
            (isTemplateDeclaration(operation.interface) ||
              operation.interface.namespace?.interfaces.get(operation.interface.name) !==
                operation.interface))
        )
          return;
        const service = getOwner(operation.namespace);
        if (service === undefined) return;

        const models = new Set(modelsByOperation.get(operation));
        // Standalone operations can carry decorators even though registration requires an interface.
        for (const application of operation.decorators) {
          const namespace = application.definition?.namespace;
          if (namespace === undefined) continue;
          const index = modelArguments.get(
            `${getNamespaceFullName(namespace)}.${application.decorator.name}`,
          );
          if (index === undefined) continue;
          const model = application.args[index]?.value;
          if (model?.entityKind === "Type" && model.kind === "Model") models.add(model);
        }
        for (const model of models) {
          if (getArmResource(program, model) === undefined) {
            context.reportDiagnostic({
              target: operation,
              messageId: "unregisteredResource",
              format: { resourceName: model.name },
            });
            return;
          }
        }
        const provider = isProviderOperation(program, operation);
        if (models.size > 0) {
          if (provider)
            context.reportDiagnostic({ target: operation, messageId: "mixedRegistration" });
          return;
        }
        if (provider) return;

        const [httpOperation] = getHttpOperation(program, operation);
        const kind = classifyOperation(httpOperation, roots.get(service));
        if (kind !== undefined) {
          context.reportDiagnostic({
            target: operation,
            messageId: "missingResource",
            format: { kind },
          });
        } else {
          context.reportDiagnostic({ target: operation });
        }
      },
    };

    function getOwner(namespace: Namespace | undefined): Namespace | undefined {
      if (namespace === undefined) return undefined;
      if (owners.has(namespace)) return owners.get(namespace);
      const owner = services.has(namespace)
        ? isArmProviderNamespace(program, namespace)
          ? namespace
          : undefined
        : getOwner(namespace.namespace);
      owners.set(namespace, owner);
      return owner;
    }

    function getResourcePath(
      model: Model,
      service: Namespace,
      defaultProvider: string,
    ): ResourcePath | undefined {
      let servicePaths = paths.get(service);
      if (servicePaths === undefined) paths.set(service, (servicePaths = new Map()));
      if (servicePaths.has(model)) return servicePaths.get(model);
      if (visiting.has(model)) return undefined;
      visiting.add(model);
      const path = buildResourcePath(model, service, defaultProvider);
      visiting.delete(model);
      servicePaths.set(model, path);
      return path;
    }

    function buildResourcePath(
      model: Model,
      service: Namespace,
      defaultProvider: string,
    ): ResourcePath | undefined {
      const resource = getArmResource(program, model);
      const owner = getOwner(model.namespace);
      if ((owner !== undefined && owner !== service) || Realm.realmForType.has(model))
        return undefined;
      const virtual = resource?.collectionName
        ? undefined
        : getArmVirtualResourceDetails(program, model);
      const singleton = getSingletonResourceKey(program, model);
      const key =
        !resource?.collectionName || singleton !== undefined
          ? [...walkPropertiesInherited(model)].find(
              (property) => getKeyName(program, property) !== undefined,
            )
          : undefined;
      const collection =
        resource?.collectionName ?? (virtual && key ? getSegment(program, key) : undefined);
      if (!collection) return undefined;
      const provider = (
        resource?.armProviderNamespace ||
        virtual?.provider ||
        defaultProvider
      ).toLowerCase();
      const parent = getParentResource(program, model);
      const parentPath =
        parent === undefined ? undefined : getResourcePath(parent, service, provider);
      if (parent !== undefined && parentPath === undefined) return undefined;
      let scope: string;
      let node: ResourceNode;
      if (parentPath?.provider === provider) {
        scope = parentPath.scope;
        node = parentPath.node;
      } else {
        const base = resolveResourceBaseType(
          program.stateMap(ArmStateKeys.resourceBaseType).get(model),
        );
        switch (base) {
          case ResourceBaseType.Tenant:
            scope = "";
            break;
          case ResourceBaseType.Subscription:
            scope = "subscriptions/{}";
            break;
          case ResourceBaseType.Extension:
            scope = "*";
            break;
          case ResourceBaseType.Location:
            scope = "subscriptions/{}";
            break;
          default:
            scope = "subscriptions/{}/resourcegroups/{}";
            break;
        }
        let serviceRoots = roots.get(service);
        if (serviceRoots === undefined) roots.set(service, (serviceRoots = new Map()));
        const key = `${provider}|${scope}`;
        let root = serviceRoots.get(key);
        if (root === undefined) serviceRoots.set(key, (root = createNode()));
        node = root;
        if (base === ResourceBaseType.Location) {
          let location = node.children.get("locations");
          if (location === undefined) node.children.set("locations", (location = createNode()));
          node = location;
        }
      }
      const collectionKey = collection.toLowerCase();
      let child = node.children.get(collectionKey);
      if (child === undefined) node.children.set(collectionKey, (child = createNode()));
      if (singleton !== undefined) {
        if (
          key?.type.kind === "Union" &&
          [...key.type.variants.values()].every((variant) => variant.type.kind === "String")
        ) {
          for (const variant of key.type.variants.values()) {
            if (variant.type.kind === "String")
              child.singletonKeys.add(variant.type.value.toLowerCase());
          }
        } else {
          child.singletonKeys.add(singleton.toLowerCase());
        }
      }
      return { provider, scope, node: child };
    }
  },
});

function classifyOperation(
  http: HttpOperation,
  roots: Map<string, ResourceNode> | undefined,
): ArmOperationKind | undefined {
  const parameters = new Set(
    http.parameters.parameters
      .filter((parameter) => parameter.type === "path")
      .map((parameter) => parameter.name),
  );
  const segments = http.path.split("/").filter(Boolean);
  const variable = (segment: string) =>
    /^\{[^{}]+\}$/.test(segment) && parameters.has(segment.slice(1, -1));
  const literal = (segment: string) => !/[{}]/.test(segment);
  const providerIndex = segments.findLastIndex((segment) => segment.toLowerCase() === "providers");
  const provider = segments[providerIndex + 1];
  if (providerIndex < 0 || provider === undefined || !literal(provider)) return undefined;
  const suffix = segments.slice(providerIndex + 2);
  if (suffix.length === 0) return undefined;
  const scope = segments
    .slice(0, providerIndex)
    .map((segment) => (variable(segment) ? "{}" : segment.toLowerCase()))
    .join("/");
  let node =
    roots?.get(`${provider.toLowerCase()}|${scope}`) ?? roots?.get(`${provider.toLowerCase()}|*`);
  const pairs = Math.floor(suffix.length / 2);
  for (let i = 0; i < pairs * 2; i += 2) {
    if (!literal(suffix[i])) return undefined;
    node = node?.children.get(suffix[i].toLowerCase());
    const name = suffix[i + 1];
    if (!variable(name) && (!literal(name) || !node?.singletonKeys.has(name.toLowerCase())))
      return undefined;
  }
  if (suffix.length % 2 !== 0) {
    const terminal = suffix.at(-1)!;
    if (!literal(terminal)) return undefined;
    const isType = node?.children.has(terminal.toLowerCase()) ?? false;
    if (http.verb === "get" && isType) return "list";
    if (http.verb === "post" && pairs > 0 && !isType) return "action";
    return undefined;
  }
  switch (http.verb) {
    case "get":
      return "read";
    case "put":
      return "createOrUpdate";
    case "patch":
      return "update";
    case "delete":
      return "delete";
    case "head":
      return "checkExistence";
    default:
      return undefined;
  }
}
