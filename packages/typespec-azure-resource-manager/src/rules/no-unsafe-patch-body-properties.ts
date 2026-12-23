import {
  createRule,
  fileRef,
  getLifecycleVisibilityEnum,
  getLocationContext,
  getVisibilityForClass,
  isArrayModelType,
  isNeverType,
  isNullType,
  isRecordModelType,
  isTemplateDeclarationOrInstance,
  isVoidType,
  paramMessage,
  type DiagnosticTarget,
  type Model,
  type ModelProperty,
  type Operation,
  type Program,
  type Type,
} from "@typespec/compiler";
import { $ } from "@typespec/compiler/typekit";
import {
  createMetadataInfo,
  getAllHttpServices,
  getHttpOperation,
  isOrExtendsHttpFile,
  resolveRequestVisibility,
  Visibility,
  type HttpOperation,
  type HttpOperationResponse,
} from "@typespec/http";
import { getResourceOperation } from "@typespec/rest";
import { getArmResource } from "../resource.js";
import {
  containsStatusCode,
  matchesStatusCode,
  selectResponseBody,
  type ResponseBodySelection,
} from "./http-response-utils.js";
import { getSingleNonNullMember, walkJsonProperties } from "./model-utils.js";
import { isInternalTypeSpec, isTemplatedInterfaceOperation } from "./utils.js";

export const noUnsafePatchBodyPropertiesRule = createRule({
  name: "no-unsafe-patch-body-properties",
  docs: fileRef.fromPackageRoot("src/rules/no-unsafe-patch-body-properties.md"),
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-unsafe-patch-body-properties",
  description:
    "ARM PATCH request bodies should use partial resource shapes with compatible types, optional fields, no immutable properties, and no defaults.",
  severity: "warning",
  optionSchema: {
    type: "object",
    properties: {
      strictArmPatch: { type: "boolean", default: false },
    },
  },
  messages: {
    missing: paramMessage`The property '${"propertyName"}' in the request body either does not appear in the resource model or is nested at the wrong level.`,
    incompatibleType: paramMessage`The type of PATCH property '${"propertyName"}' must be compatible with the resource property.`,
    immutable: paramMessage`PATCH request body property '${"propertyName"}' is immutable and must be excluded from PATCH input.`,
    required: paramMessage`Properties of a PATCH request body must not be required, property:${"propertyName"}.`,
    default: paramMessage`Properties of a PATCH request body must not have default value, property:${"propertyName"}.`,
    visibility: paramMessage`PATCH request body property '${"propertyName"}' must use default visibility, or explicitly include Lifecycle.Update visibility.`,
    missingBody: "The PATCH operation must have a request body.",
    nonObjectBody:
      "The request body of a PATCH must be a model with a subset of resource properties.",
    emptyBody: "The PATCH request body must contain at least one updatable property.",
  },
  create(context) {
    const { program } = context;
    const options: Readonly<Record<string, unknown>> = context.options;
    const strictArmPatch = options.strictArmPatch === true;
    const metadata = createMetadataInfo(program);
    const typekit = $(program);
    const lifecycle = getLifecycleVisibilityEnum(program);
    const update = lifecycle.members.get("Update")!;
    const modelProperties = new Map<Model, [string, ModelProperty][]>();
    const checked = new Set<Operation>();
    let services: ReturnType<typeof getAllHttpServices>[0] | undefined;

    function* propertiesOf(model: Model, visibility: Visibility, isExplicit: boolean) {
      let candidates = modelProperties.get(model);
      if (candidates === undefined) {
        candidates = [...walkJsonProperties(program, model)];
        modelProperties.set(model, candidates);
      }
      for (const entry of candidates) {
        const [, property] = entry;
        if (
          !isNeverType(property.type) &&
          metadata.isPayloadProperty(property, visibility, isExplicit)
        ) {
          yield entry;
        }
      }
    }

    function comparisonBody(operation: HttpOperation): ComparisonBody | undefined {
      const associated = getResourceOperation(program, operation.operation)?.resourceType;
      if (associated !== undefined) {
        return { type: associated, isExplicit: false };
      }
      const response = responseBody(operation.responses);
      if (response.kind !== "missing") {
        return response.kind === "body" && response.body.bodyKind === "single"
          ? response.body
          : undefined;
      }
      services ??= getAllHttpServices(program)[0];
      const service = services.find((s) =>
        s.operations.some((o) => o.operation === operation.operation),
      );
      if (service === undefined) return undefined;
      const responses = service.operations
        .filter((o) => o.verb === "get" && o.path === operation.path)
        .flatMap((o) => o.responses);
      const read = responseBody(responses);
      return read.kind === "body" && read.body.bodyKind === "single" ? read.body : undefined;
    }

    function compatibleType(patch: Type, resource: Type, collection?: "array" | "record"): boolean {
      if (collection !== "array" && isNullType(patch)) return true;
      if (patch.kind === "Union") {
        return [...patch.variants.values()].every((variant) =>
          compatibleType(variant.type, resource, collection),
        );
      }
      if (resource.kind === "Union") {
        return [...resource.variants.values()].some((variant) =>
          compatibleType(patch, variant.type, collection),
        );
      }
      if (patch.kind === "Scalar") patch = typekit.scalar.getStdBase(patch) ?? patch;
      if (resource.kind === "Scalar") resource = typekit.scalar.getStdBase(resource) ?? resource;
      if (typekit.array.is(patch) && typekit.array.is(resource)) {
        return compatibleType(
          typekit.array.getElementType(patch),
          typekit.array.getElementType(resource),
          "array",
        );
      }
      if (typekit.record.is(patch) && typekit.record.is(resource)) {
        return compatibleType(
          typekit.record.getElementType(patch),
          typekit.record.getElementType(resource),
          "record",
        );
      }
      // Partial object shapes inside collections or unions may omit required/read-only resource fields.
      if (
        plainObjectModel(program, patch) !== undefined &&
        plainObjectModel(program, resource) !== undefined
      ) {
        return true;
      }
      return typekit.type.isAssignableTo(patch, resource);
    }

    function checkOperation(operation: Operation) {
      if (checked.has(operation)) return;
      checked.add(operation);
      if (isTemplateDeclarationOrInstance(operation) || isTemplatedInterfaceOperation(operation)) {
        return;
      }
      const operationTarget =
        getLocationContext(program, operation).type === "project"
          ? operation
          : (operation.interface ?? operation);
      if (
        getLocationContext(program, operationTarget).type !== "project" ||
        isInternalTypeSpec(program, operationTarget) ||
        (operationTarget.kind === "Interface" && isTemplateDeclarationOrInstance(operationTarget))
      ) {
        return;
      }
      const [http] = getHttpOperation(program, operation);
      if (http.verb !== "patch") return;
      const associated = getResourceOperation(program, operation)?.resourceType;
      const isArmResourcePatch =
        associated !== undefined && getArmResource(program, associated) !== undefined;
      const strictArmResourcePatch = strictArmPatch && isArmResourcePatch;
      const patchBody = http.parameters.body;
      if (patchBody === undefined || isVoidType(patchBody.type)) {
        if (isArmResourcePatch) {
          context.reportDiagnostic({ messageId: "missingBody", target: operationTarget });
        }
        return;
      }
      if (patchBody.bodyKind !== "single") {
        if (isArmResourcePatch) {
          context.reportDiagnostic({ messageId: "nonObjectBody", target: operationTarget });
        }
        return;
      }
      const rootPatchModel = plainObjectModel(program, patchBody.type);
      if (isArmResourcePatch && rootPatchModel === undefined) {
        context.reportDiagnostic({ messageId: "nonObjectBody", target: operationTarget });
        return;
      }
      const inExplicitBody = patchBody.isExplicit;
      const rootVisibility = resolveRequestVisibility(program, operation, "patch");
      if (isArmResourcePatch && rootPatchModel !== undefined) {
        let hasUpdatableProperty = false;
        for (const _ of propertiesOf(rootPatchModel, rootVisibility, inExplicitBody)) {
          hasUpdatableProperty = true;
          break;
        }
        if (!hasUpdatableProperty) {
          context.reportDiagnostic({ messageId: "emptyBody", target: operationTarget });
          return;
        }
      }
      const resource = comparisonBody(http);
      const active: TraversalFrame[] = [];

      function report(
        messageId:
          "missing" | "incompatibleType" | "immutable" | "required" | "default" | "visibility",
        target: DiagnosticTarget,
        path: string[],
      ) {
        context.reportDiagnostic({
          messageId,
          target,
          format: { propertyName: path.join(".") },
        });
      }

      function visit(type: Type, state: TraversalState): boolean {
        switch (type.kind) {
          case "Union": {
            const member = getSingleNonNullMember(type);
            return member?.kind === "Model" ? visitModel(member, state) : false;
          }
          case "Model":
            return visitModel(type, state);
          default:
            return false;
        }
      }

      // The active stack, rather than a global visited set, preserves sibling uses.
      function visitModel(model: Model, state: TraversalState): boolean {
        if (isOrExtendsHttpFile(program, model)) return false;
        const counterpart = objectModel(state.resource);
        // An unsupported union is not an absent resource property.
        if (state.resource?.kind === "Union" && counterpart === undefined) {
          state = { ...state, shape: false };
        }
        const role =
          state.path.length === 0
            ? "root"
            : state.path.length === 1 && state.path[0] === "properties"
              ? "properties"
              : "nested";
        if (
          active.some(
            (frame) =>
              frame.model === model &&
              frame.resource === counterpart &&
              frame.shape === state.shape &&
              frame.safety === state.safety &&
              frame.visibility === state.visibility &&
              frame.role === role,
          )
        )
          return false;
        active.push({ ...state, model, resource: counterpart, role });

        if (isArrayModelType(model)) {
          const resourceItem =
            counterpart !== undefined && isArrayModelType(counterpart)
              ? counterpart.indexer.value
              : undefined;
          const path = [...state.path];
          if (path.length === 0) path.push("[]");
          else path[path.length - 1] += "[]";
          visit(model.indexer.value, {
            ...state,
            path,
            visibility: state.visibility | Visibility.Item,
            resource: resourceItem,
            shape: state.shape && resourceItem !== undefined,
          });
          active.pop();
          return false;
        }

        if (
          strictArmResourcePatch &&
          state.safety &&
          !(state.visibility & Visibility.Item) &&
          isRecordModelType(model)
        ) {
          // Extend keyed-value safety without changing collection type/layout compatibility.
          visit(model.indexer.value, {
            ...state,
            path: [...state.path, "*"],
            resource: counterpart?.indexer?.value,
            shape: false,
          });
        }

        const resourceProperties = new Map<string, ModelProperty | undefined>();
        if (counterpart !== undefined) {
          for (const [name, property] of propertiesOf(
            counterpart,
            Visibility.All | (state.visibility & Visibility.Item),
            resource?.isExplicit ?? false,
          )) {
            // Conflicting encoded members do not identify a definite descendant layout.
            resourceProperties.set(name, resourceProperties.has(name) ? undefined : property);
          }
        }
        let hasProperties = false;
        const names = new Set<string>();
        for (const [name, property] of propertiesOf(model, state.visibility, inExplicitBody)) {
          if (names.has(name)) continue;
          names.add(name);
          hasProperties = true;
          const path = [...state.path, name];
          const target =
            getLocationContext(program, property).type === "project" ? property : state.target;
          const safety =
            state.safety && !(state.path.length === 0 && name.toLowerCase() === "identity");
          const hasResourceProperty = resourceProperties.has(name);
          const resourceProperty = resourceProperties.get(name);
          const indexed =
            !hasResourceProperty && counterpart !== undefined && isRecordModelType(counterpart);
          const isImmutable =
            isImmutablePath(path) ||
            (safety &&
              resourceProperty !== undefined &&
              !getVisibilityForClass(program, resourceProperty, lifecycle).has(update));
          if (isImmutable) {
            report("immutable", target, path);
          }
          if (safety) {
            if (
              !(state.visibility & Visibility.Item) &&
              !(strictArmResourcePatch
                ? property.optional
                : metadata.isOptional(property, state.visibility))
            ) {
              report("required", target, path);
            }
            if (property.defaultValue !== undefined) report("default", target, path);
            if (!getVisibilityForClass(program, property, lifecycle).has(update)) {
              report("visibility", target, path);
            }
          }
          if (hasResourceProperty && resourceProperty !== undefined) {
            const patchObject = plainObjectModel(program, property.type);
            const resourceObject = plainObjectModel(program, resourceProperty.type);
            const patchModel = objectModel(property.type);
            const resourceModel = objectModel(resourceProperty.type);
            if (
              patchObject !== undefined &&
              (resourceObject !== undefined ||
                (resourceModel !== undefined && isRecordModelType(resourceModel)))
            ) {
              visitModel(patchObject, {
                path,
                visibility: state.visibility,
                resource: resourceProperty.type,
                shape: state.shape,
                safety,
                target,
              });
            } else if (
              patchModel !== undefined &&
              isArrayModelType(patchModel) &&
              resourceModel !== undefined &&
              isArrayModelType(resourceModel)
            ) {
              visitModel(patchModel, {
                path,
                visibility: state.visibility,
                resource: resourceProperty.type,
                shape: state.shape,
                safety,
                target,
              });
              if (
                state.shape &&
                !isImmutable &&
                !compatibleType(property.type, resourceProperty.type)
              ) {
                report("incompatibleType", target, path);
              }
            } else {
              if (
                state.shape &&
                !isImmutable &&
                !compatibleType(property.type, resourceProperty.type)
              ) {
                report("incompatibleType", target, path);
              }
              visit(property.type, {
                path,
                visibility: state.visibility,
                resource:
                  strictArmResourcePatch &&
                  safety &&
                  !(state.visibility & Visibility.Item) &&
                  patchModel !== undefined &&
                  resourceModel !== undefined &&
                  isRecordModelType(patchModel) &&
                  isRecordModelType(resourceModel)
                    ? resourceProperty.type
                    : undefined,
                shape: false,
                safety,
                target,
              });
            }
          } else if (indexed) {
            if (
              state.shape &&
              !isImmutable &&
              !compatibleType(property.type, counterpart.indexer.value, "record")
            ) {
              report("incompatibleType", target, path);
            }
            visit(property.type, {
              path,
              visibility: state.visibility,
              resource: counterpart.indexer.value,
              shape: false,
              safety,
              target,
            });
          } else {
            const hasChildren = visit(property.type, {
              path,
              visibility: state.visibility,
              resource: undefined,
              shape: state.shape && !hasResourceProperty,
              safety,
              target,
            });
            if (state.shape && !hasResourceProperty && !hasChildren) {
              report("missing", target, path);
            }
          }
        }
        active.pop();
        return hasProperties;
      }

      visit(patchBody.type, {
        path: [],
        visibility: rootVisibility,
        resource: resource?.type,
        shape: resource !== undefined,
        safety: true,
        target: operationTarget,
      });
    }

    return {
      interface: (iface) => {
        if (isTemplateDeclarationOrInstance(iface)) return;
        for (const operation of iface.operations.values()) checkOperation(operation);
      },
      operation: checkOperation,
    };
  },
});

interface TraversalState {
  path: string[];
  visibility: Visibility;
  resource: Type | undefined;
  shape: boolean;
  safety: boolean;
  target: DiagnosticTarget;
}

interface TraversalFrame extends TraversalState {
  model: Model;
  resource: Model | undefined;
  role: "root" | "properties" | "nested";
}

function isImmutablePath(path: string[]): boolean {
  return (
    (path.length === 1 && ["id", "name", "type", "location"].includes(path[0])) ||
    (path.length === 2 && path[0] === "properties" && path[1] === "provisioningState")
  );
}

function objectModel(type: Type | undefined): Model | undefined {
  if (type?.kind === "Model") return type;
  if (type?.kind !== "Union") return undefined;
  const member = getSingleNonNullMember(type);
  return member?.kind === "Model" ? member : undefined;
}

function plainObjectModel(program: Program, type: Type | undefined): Model | undefined {
  if (type === undefined) return undefined;
  if (type.kind === "Union") {
    const member = getSingleNonNullMember(type);
    return member === undefined ? undefined : plainObjectModel(program, member);
  }
  if (type.kind !== "Model" || isOrExtendsHttpFile(program, type)) return undefined;
  for (let model: Model | undefined = type; model; model = model.baseModel) {
    if (model.indexer) return undefined;
  }
  return type;
}

function responseBody(responses: HttpOperationResponse[]): ResponseBodySelection {
  for (const status of [200, 201]) {
    const exact = responses.filter((r) => matchesStatusCode(r.statusCodes, status));
    const preferred =
      exact.length > 0 ? exact : responses.filter((r) => containsStatusCode(r.statusCodes, status));
    const selection = selectResponseBody(
      preferred.flatMap((r) =>
        r.responses.flatMap(({ body }) => (body === undefined ? [] : [body])),
      ),
    );
    if (selection.kind !== "missing") return selection;
  }
  return { kind: "missing" };
}

interface ComparisonBody {
  type: Type;
  isExplicit: boolean;
}
