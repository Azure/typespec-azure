import {
  createRule,
  fileRef,
  getLocationContext,
  isNeverType,
  isNullType,
  isVoidType,
  paramMessage,
  type DiagnosticTarget,
  type Model,
  type ModelProperty,
  type Operation,
  type Type,
} from "@typespec/compiler";
import { $ } from "@typespec/compiler/typekit";
import {
  createMetadataInfo,
  getHttpOperation,
  getOperationVerb,
  resolveRequestVisibility,
} from "@typespec/http";
import { getResourceOperation } from "@typespec/rest";
import { getArmResource } from "../resource.js";
import { getSingleNonNullMember, walkJsonProperties } from "./model-utils.js";
import { isInternalTypeSpec } from "./utils.js";

export const patchOperationsRule = createRule({
  name: "arm-resource-patch",
  docs: fileRef.fromPackageRoot("src/rules/arm-resource-patch.md"),
  severity: "warning",
  description: "Validate ARM PATCH operations.",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-patch",
  messages: {
    default: "The request body of a PATCH must be a model with a subset of resource properties",
    missingPatchBody: "The PATCH operation must have a request body.",
    emptyPatchBody: "The PATCH request body must contain at least one updatable property.",
    missingTags: "Resource PATCH must contain the 'tags' property.",
    missingProperty: paramMessage`The property '${"propertyName"}' in the PATCH body must be an updatable property of resource '${"resourceName"}'.`,
    incompatibleProperty: paramMessage`The type of PATCH property '${"propertyName"}' must be compatible with the resource property.`,
  },
  create(context) {
    const metadata = createMetadataInfo(context.program);
    const typekit = $(context.program);
    const reported = new Set<ModelProperty>();
    const checked = new Set<Operation>();
    return {
      interface: (iface) => {
        for (const operation of iface.operations.values()) checkOperation(operation);
      },
      operation: checkOperation,
    };

    function checkOperation(operation: Operation) {
      if (checked.has(operation)) return;
      checked.add(operation);
      const operationTarget =
        getLocationContext(context.program, operation).type === "project"
          ? operation
          : (operation.interface ?? operation);
      if (
        getLocationContext(context.program, operationTarget).type !== "project" ||
        isInternalTypeSpec(context.program, operationTarget)
      )
        return;
      if (getOperationVerb(context.program, operation) !== "patch") return;
      const resource = getResourceOperation(context.program, operation)?.resourceType;
      if (resource === undefined || getArmResource(context.program, resource) === undefined) return;
      const resourceName = resource.name;
      const [httpOperation] = getHttpOperation(context.program, operation);
      const body = httpOperation.parameters.body;
      if (body === undefined || isVoidType(body.type)) {
        context.reportDiagnostic({ target: operationTarget, messageId: "missingPatchBody" });
        return;
      }
      const patch = objectType(body.type);
      if (body.bodyKind !== "single" || patch === undefined) {
        context.reportDiagnostic({ target: operationTarget });
        return;
      }
      const visibility = resolveRequestVisibility(context.program, operation, "patch");
      const isInput = (property: ModelProperty) =>
        metadata.isPayloadProperty(property, visibility, body.isExplicit) &&
        !isNeverType(property.type);
      const inputs = [...walkJsonProperties(context.program, patch)].filter(([, p]) => isInput(p));
      if (inputs.length === 0) {
        context.reportDiagnostic({ target: operationTarget, messageId: "emptyPatchBody" });
        return;
      }
      if (
        [...walkJsonProperties(context.program, resource)].some(([name]) => name === "tags") &&
        !inputs.some(([name]) => name === "tags")
      ) {
        context.reportDiagnostic({ target: operationTarget, messageId: "missingTags" });
      }
      const visited = new Map<Model, Set<Model>>();
      checkModel(patch, resource, operationTarget);

      function checkModel(patchModel: Model, resourceModel: Model, fallback: DiagnosticTarget) {
        const resourceModels = visited.get(patchModel) ?? new Set<Model>();
        if (resourceModels.has(resourceModel)) return;
        resourceModels.add(resourceModel);
        visited.set(patchModel, resourceModels);
        const properties = new Map(walkJsonProperties(context.program, resourceModel));
        for (const [name, property] of walkJsonProperties(context.program, patchModel)) {
          if (!isInput(property)) continue;
          const target =
            getLocationContext(context.program, property).type === "project" ? property : fallback;
          const counterpart = properties.get(name);
          if (counterpart === undefined || !isInput(counterpart)) {
            if (!reported.has(property)) {
              reported.add(property);
              context.reportDiagnostic({
                target,
                messageId: "missingProperty",
                format: { propertyName: name, resourceName },
              });
            }
            continue;
          }
          const patchObject = objectType(property.type);
          const resourceObject = objectType(counterpart.type);
          if (patchObject && resourceObject) {
            checkModel(patchObject, resourceObject, target);
          } else if (!compatibleType(property.type, counterpart.type) && !reported.has(property)) {
            reported.add(property);
            context.reportDiagnostic({
              target,
              messageId: "incompatibleProperty",
              format: { propertyName: name },
            });
          }
        }
      }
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
      // Whole collection-object assignability would require read-only and omitted resource fields.
      if (collection && patch.kind === "Model" && resource.kind === "Model") return true;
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
      return typekit.type.isAssignableTo(patch, resource);
    }
  },
});

function objectType(type: Type): Model | undefined {
  if (type.kind === "Union") {
    const member = getSingleNonNullMember(type);
    return member === undefined ? undefined : objectType(member);
  }
  if (type.kind !== "Model") return undefined;
  for (let model: Model | undefined = type; model; model = model.baseModel) {
    if (model.indexer) return undefined;
  }
  return type;
}
