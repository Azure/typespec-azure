import {
  type DecoratorApplication,
  type DecoratorArgument,
  getNamespaceFullName,
  type Interface,
  isTemplateDeclaration,
  type Model,
  type ModelProperty,
  type Namespace,
  type Operation,
  type Program,
} from "@typespec/compiler";
import { type Node, SyntaxKind } from "@typespec/compiler/ast";
import {
  type HttpOperation,
  type HttpOperationResponse,
  type MetadataInfo,
  resolveRequestVisibility,
  Visibility,
} from "@typespec/http";
import { getResourceOperation } from "@typespec/rest";
import type { ArmResourceOperation } from "../operations.js";
import { type ArmResourceDetails, getArmResourceKind } from "../resource.js";
import { walkJsonProperties } from "./model-utils.js";

/**
 *
 *@param target
 *@returns true if the operation is defined on a templated interface which hasn't had args filled in
 */
export function isTemplatedInterfaceOperation(target: Operation) {
  return (
    target.node?.kind === SyntaxKind.OperationStatement &&
    target.interface &&
    isTemplateDeclaration(target.interface)
  );
}

export function isTrackedResource(resourceType: Model) {
  const resultKind = getArmResourceKind(resourceType);
  return resultKind === "Tracked";
}

/** Uses the Swagger lint definition of tracked: a JSON `location` in the GET or PUT payload. */
export function isTrackedResourceOperation(
  program: Program,
  operation: HttpOperation,
  metadata: MetadataInfo,
): boolean {
  const { verb } = operation;
  if (verb !== "get" && verb !== "put") return false;

  const body =
    verb === "put"
      ? operation.parameters.body
      : getFirstSuccessfulResponse(operation.responses)?.responses.findLast(
          (content) => content.body !== undefined,
        )?.body;
  if (body?.bodyKind !== "single" || body.type.kind !== "Model") return false;

  const visibility =
    verb === "put" ? resolveRequestVisibility(program, operation.operation, verb) : Visibility.Read;
  for (const [name, property] of walkJsonProperties(program, body.type)) {
    if (name === "location" && metadata.isPayloadProperty(property, visibility, body.isExplicit)) {
      return true;
    }
  }
  return false;
}

function getFirstSuccessfulResponse(responses: HttpOperationResponse[]) {
  const numeric = responses
    .filter(
      (response) =>
        typeof response.statusCodes === "number" &&
        response.statusCodes >= 200 &&
        response.statusCodes < 300,
    )
    .sort((a, b) => Number(a.statusCodes) - Number(b.statusCodes));
  return (
    numeric[0] ??
    responses.find(
      (response) =>
        typeof response.statusCodes === "object" &&
        response.statusCodes.start <= 299 &&
        response.statusCodes.end >= 200,
    )
  );
}

export function isResource(resourceType: Model) {
  const resultKind = getArmResourceKind(resourceType);
  return !!resultKind;
}

export function isResourceOperation(program: Program, op: Operation) {
  return !!getResourceOperation(program, op);
}

export function isApiVersionParameterName(name: string): boolean {
  return name === "api-version";
}

export function isCollectionPath(
  path: string,
  options: {
    excludeTerminalPathParameter?: boolean;
    excludeDefaultSegment?: boolean;
  } = {},
): boolean {
  if (
    !path.includes(".") ||
    (options.excludeTerminalPathParameter && path.endsWith("}")) ||
    (options.excludeDefaultSegment && path.endsWith("/default"))
  ) {
    return false;
  }

  const providerTail = path.split(".").at(-1);
  return (
    providerTail !== undefined &&
    providerTail.includes("/") &&
    providerTail.split("/").length % 2 === 0
  );
}

export function getProperties(model: Model) {
  let properties: ModelProperty[] = Array.from(model.properties.values());
  while (model.baseModel) {
    properties = properties.concat(Array.from(model.baseModel.properties.values()));
    model = model.baseModel;
  }
  return properties;
}

export function getInterface(res: ArmResourceDetails) {
  if (res.operations.lifecycle) {
    for (const op of Object.values(res.operations.lifecycle)) {
      const armOperation = op as ArmResourceOperation;
      if (armOperation && armOperation.operation.interface) {
        return armOperation.operation.interface;
      }
    }
  }
  return undefined;
}

export function getSourceModel(property: ModelProperty): Model | undefined {
  let currProperty = property;
  while (currProperty.sourceProperty !== undefined) {
    currProperty = currProperty.sourceProperty;
  }

  return currProperty?.model;
}

export function getSourceProperty(property: ModelProperty): ModelProperty {
  let currProperty = property;
  while (currProperty.sourceProperty !== undefined) {
    currProperty = currProperty.sourceProperty;
  }

  return currProperty ?? property;
}

export function hasSuppression(node: Node | undefined, code: string): boolean {
  let current = node;
  while (current !== undefined) {
    for (const directive of current.directives ?? []) {
      const firstArgument = directive.arguments[0];
      if (
        directive.target.sv === "suppress" &&
        firstArgument !== undefined &&
        ((firstArgument.kind === SyntaxKind.StringLiteral && firstArgument.value === code) ||
          (firstArgument.kind === SyntaxKind.Identifier && firstArgument.sv === code))
      ) {
        return true;
      }
    }
    current = current.parent;
  }
  return false;
}

export function isInternalTypeSpec(
  program: Program,
  type: Model | Operation | ModelProperty | Interface | Namespace,
): boolean {
  const namespace = getNamespaceName(program, type);
  return (
    namespace.startsWith("TypeSpec") ||
    namespace.startsWith("Azure.ResourceManager") ||
    namespace.startsWith("Azure.Core")
  );
}

export function isSourceOperationResourceManagerInternal(
  operation: Operation | undefined,
): boolean {
  if (!operation?.sourceOperation?.namespace) {
    return false;
  }

  const namespace = getNamespaceFullName(operation.sourceOperation.namespace);
  return namespace.startsWith("Azure.ResourceManager");
}

export function getNamespaceName(
  program: Program,
  type: Model | Operation | ModelProperty | Interface | Namespace | undefined,
): string {
  if (type === undefined) return "";
  if (type.kind === "ModelProperty") return type.model ? getNamespaceName(program, type.model) : "";
  if (type.kind !== "Namespace") type = type.namespace;
  if (type === undefined) return "";
  return getNamespaceFullName(type);
}

export function isValidKey(key: string): boolean {
  const match = key.match(/^[a-z][a-zA-Z0-9-]+$/);
  return match !== undefined && match !== null && match.length === 1;
}

function getDecorator(type: Model | ModelProperty, name: string): DecoratorApplication | undefined {
  const decorator = type.decorators.filter((d) => `$${"name"}` === d.decorator.name);
  if (decorator && decorator.length === 1) return decorator[0];
  return undefined;
}

export function getDecoratorParam(
  type: Model | ModelProperty,
  name: string,
): DecoratorArgument | undefined {
  const call = getDecorator(type, name);
  if (call === undefined) return undefined;
  if (call.args && call.args.length > 2) return call.args[2];
  return undefined;
}
