import {
  createRule,
  fileRef,
  getLocationContext,
  isArrayModelType,
  isNeverType,
  isTemplateDeclarationOrInstance,
  paramMessage,
  resolveEncodedName,
  type Model,
  type ModelProperty,
  type Operation,
  type Type,
} from "@typespec/compiler";
import {
  createMetadataInfo,
  getHttpOperation,
  isVisible,
  Visibility,
  type HttpOperation,
  type HttpPayloadBody,
} from "@typespec/http";
import { getArmProviderNamespace } from "../namespace.js";
import {
  getArmResourceOperationData,
  type ArmOperationKind,
  type ArmResourceOperation,
} from "../operations.js";
import { resolveArmResources } from "../resource.js";
import { containsStatusCode } from "./http-response-utils.js";
import { getSingleNonNullMember } from "./model-utils.js";
import { isInternalTypeSpec } from "./utils.js";

export const modelAsResourceRule = createRule({
  name: "model-as-resource",
  description: "Model resource-shaped ARM operations as resource operations.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/model-as-resource",
  docs: fileRef.fromPackageRoot("src/rules/model-as-resource.md"),
  messages: {
    default: paramMessage`This ${"verb"} operation looks like a resource operation. Use @${"decorator"} or the corresponding standard ARM resource operation template instead of an action or unregistered operation.`,
  },
  create(context) {
    const program = context.program;
    const metadata = createMetadataInfo(program);
    const candidates = new Set<Operation>();

    return {
      operation(operation) {
        if (
          !isTemplateDeclarationOrInstance(operation) &&
          !(operation.interface && isTemplateDeclarationOrInstance(operation.interface)) &&
          !isInternalTypeSpec(program, operation) &&
          getLocationContext(program, operation).type === "project" &&
          operation.namespace !== undefined &&
          getArmProviderNamespace(program, operation.namespace) !== undefined
        ) {
          candidates.add(operation);
        }
      },
      exit() {
        const provider = resolveArmResources(program);
        const operations = new Map<
          Operation,
          { kind: ArmOperationKind; httpOperation: HttpOperation }
        >();
        for (const resource of provider.resources ?? []) {
          collect([
            ...Object.values(resource.operations.lifecycle).flatMap((items) => items ?? []),
            ...resource.operations.lists,
            ...resource.operations.actions,
            ...(resource.associatedOperations ?? []),
          ]);
        }
        collect(provider.providerOperations ?? []);

        // Actions without an identity operation and standalone provider operations can be
        // absent from the resolved resource graph.
        for (const operation of candidates) {
          if (!operations.has(operation)) {
            operations.set(operation, {
              kind: getArmResourceOperationData(program, operation)?.kind ?? "other",
              httpOperation: getHttpOperation(program, operation)[0],
            });
          }
        }
        const putPaths = new Set(
          [...operations.values()]
            .filter(({ httpOperation }) => httpOperation.verb === "put")
            .map(({ httpOperation }) => normalizePath(httpOperation.path)),
        );
        const instancePaths = new Set(
          [...operations.values()]
            .filter(
              ({ httpOperation }) =>
                (httpOperation.verb === "get" || httpOperation.verb === "put") &&
                classifyPath(httpOperation.path) === "instance",
            )
            .map(({ httpOperation }) => normalizePath(httpOperation.path)),
        );
        for (const [operation, { kind, httpOperation }] of operations) {
          if (
            !candidates.has(operation) ||
            isRegisteredResourceKind(kind) ||
            isRegisteredResourceKind(getArmResourceOperationData(program, operation)?.kind)
          ) {
            continue;
          }
          const pathKind = classifyPath(httpOperation.path);
          if (pathKind === undefined) continue;
          let decorator: string;
          switch (httpOperation.verb) {
            case "put":
            case "patch":
            case "delete":
              if (pathKind !== "instance") continue;
              decorator =
                httpOperation.verb === "put"
                  ? "armResourceCreateOrUpdate"
                  : httpOperation.verb === "patch"
                    ? "armResourceUpdate"
                    : "armResourceDelete";
              break;
            case "get": {
              const responses = httpOperation.responses.filter((response) =>
                containsStatusCode(response.statusCodes, 200),
              );
              if (responses.length === 0) continue;
              const shapes = responses.flatMap((response) =>
                response.responses.map(({ body }) =>
                  body === undefined ? undefined : getResponseShape(body, pathKind),
                ),
              );
              const path = normalizePath(httpOperation.path);
              if (
                !shapes.includes("resource") &&
                !(pathKind === "instance" && putPaths.has(path)) &&
                !(
                  pathKind === "collection" &&
                  shapes.includes("untyped") &&
                  instancePaths.has(`${path}/{}`)
                )
              ) {
                continue;
              }
              decorator = pathKind === "instance" ? "armResourceRead" : "armResourceList";
              break;
            }
            default:
              continue;
          }
          context.reportDiagnostic({
            target: operation,
            format: { verb: httpOperation.verb.toUpperCase(), decorator },
          });
        }

        function collect(items: readonly ArmResourceOperation[]) {
          for (const item of items) {
            const existing = operations.get(item.operation);
            if (existing === undefined || !isRegisteredResourceKind(existing.kind)) {
              operations.set(item.operation, item);
            }
          }
        }
      },
    };

    /**
     * `resource` has serialized `id`, `name` and `type`. `untyped` marks collection items with
     * only `id` and `name`, which count only when a sibling instance operation exists.
     */
    function getResponseShape(
      body: HttpPayloadBody,
      pathKind: "instance" | "collection",
    ): "resource" | "untyped" | undefined {
      if (body.bodyKind !== "single") return undefined;
      const isExplicit = body.isExplicit && body.containsMetadataAnnotations;
      let resource = body.type;
      if (pathKind === "collection") {
        const value = getPayloadProperty(resource, "value", isExplicit)?.type;
        const array = value?.kind === "Union" ? getSingleNonNullMember(value) : value;
        if (array?.kind !== "Model" || !isArrayModelType(array)) return undefined;
        resource = array.indexer.value;
      }
      const has = (name: string) => getPayloadProperty(resource, name, isExplicit) !== undefined;
      if (!has("id") || !has("name")) return undefined;
      if (has("type")) return "resource";
      return pathKind === "collection" ? "untyped" : undefined;
    }

    function getPayloadProperty(
      type: Type,
      name: string,
      isExplicit: boolean,
    ): ModelProperty | undefined {
      const model = type.kind === "Union" ? getSingleNonNullMember(type) : type;
      if (model?.kind !== "Model" || isArrayModelType(model)) return undefined;
      for (let current: Model | undefined = model; current; current = current.baseModel) {
        const property = [...current.properties.values()].find(
          (item) => resolveEncodedName(program, item, "application/json") === name,
        );
        if (property === undefined) continue;
        if (isNeverType(property.type) || !isVisible(program, property, Visibility.Read)) {
          return undefined;
        }
        if (metadata.isPayloadProperty(property, Visibility.Read, isExplicit)) return property;
        // A visible override removed only as inapplicable metadata, such as the `@path name`
        // of a standard ARM resource, leaves the inherited serialized property in place.
      }
      return undefined;
    }
  },
});

function isRegisteredResourceKind(kind: ArmOperationKind | undefined): boolean {
  return kind !== undefined && kind !== "action" && kind !== "other";
}

function classifyPath(path: string): "instance" | "collection" | undefined {
  const segments = path.split("?")[0].split("/").filter(Boolean);
  const providerIndex = segments.findLastIndex((segment) => segment.toLowerCase() === "providers");
  if (providerIndex < 0 || !segments[providerIndex + 1]) return undefined;
  if (/[{}]/.test(segments[providerIndex + 1])) return undefined;
  const resourceSegments = segments.slice(providerIndex + 2);
  if (
    resourceSegments.length === 0 ||
    !resourceSegments.every((segment, index) =>
      index % 2 === 0 ? !/[{}]/.test(segment) : /^\{[^{}]+\}$/.test(segment),
    )
  ) {
    return undefined;
  }
  return resourceSegments.length % 2 === 0 ? "instance" : "collection";
}

function normalizePath(path: string): string {
  return path
    .split("?")[0]
    .split("/")
    .filter(Boolean)
    .map((segment) => (/^\{[^{}]+\}$/.test(segment) ? "{}" : segment.toLowerCase()))
    .join("/");
}
