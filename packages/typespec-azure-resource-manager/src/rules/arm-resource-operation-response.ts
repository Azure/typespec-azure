import {
  createRule,
  fileRef,
  getDiscriminator,
  getEffectiveModelType,
  getLocationContext,
  getProperty,
  getTypeName,
  isArrayModelType,
  isVoidType,
  paramMessage,
  type Model,
  type Operation,
  type Program,
  type Type,
} from "@typespec/compiler";
import { createMetadataInfo, resolveRequestVisibility, type HttpOperation } from "@typespec/http";

import { getArmProviderNamespace } from "../namespace.js";
import type { ArmResourceOperation } from "../operations.js";
import { isAzureResource } from "../private.decorators.js";
import { getCustomResourceOptions, resolveArmResources } from "../resource.js";
import { containsStatusCode } from "./http-response-utils.js";
import { isInternalTypeSpec } from "./utils.js";

export const armResourceOperationsRule = createRule({
  name: "arm-resource-operation-response",
  docs: fileRef.fromPackageRoot("src/rules/arm-resource-operation-response.md"),
  severity: "warning",
  description:
    "[RPC 008]: Resource operations must use consistent resource schemas, and ARM PUT success responses must return a resource model.",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-operation-response",
  messages: {
    default: "[RPC 008]: PUT, GET, PATCH & LIST must return the same resource schema.",
    missingRequest: "ARM PUT operations must have a request body.",
    requestMismatch: paramMessage`PUT request body must use resource model ${"resource"}. Found ${"request"}.`,
    nonResourceResponse: "ARM PUT success responses must return a resource model.",
  },
  create(context) {
    const metadata = createMetadataInfo(context.program);
    return {
      exitNamespace(namespace) {
        if (namespace !== context.program.getGlobalNamespaceType()) return;
        const program = context.program;
        const provider = resolveArmResources(program);
        const resources = provider.resources ?? [];
        const responseFailures = new Set<Operation>();
        const checkedRequests = new Map<Operation, Set<Model>>();
        for (const resource of resources) {
          const model = resource.type;
          if (isInternalTypeSpec(program, model)) continue;
          for (const operation of resource.operations.lifecycle.read ?? []) {
            checkResponse(model, operation);
          }
          for (const operation of resource.operations.lifecycle.createOrUpdate ?? []) {
            checkPutRequest(model, operation);
            checkResponse(model, operation);
          }
          for (const operation of resource.operations.lifecycle.update ?? []) {
            checkResponse(model, operation);
          }
          for (const operation of resource.operations.lists) {
            checkResponse(model, operation, true);
          }
        }
        // Canonical comparisons run first so the same response is not diagnosed twice.
        const checkedPuts = new Set<Operation>();
        for (const resource of resources) {
          for (const operations of Object.values(resource.operations.lifecycle)) {
            checkPutResponses(operations);
          }
          checkPutResponses(resource.operations.lists);
          checkPutResponses(resource.operations.actions);
          checkPutResponses(resource.associatedOperations ?? []);
        }
        checkPutResponses(provider.providerOperations ?? []);

        function checkPutRequest(model: Model, { operation, httpOperation }: ArmResourceOperation) {
          if (httpOperation.verb !== "put" || isInternalTypeSpec(program, operation)) {
            return;
          }
          const models = checkedRequests.get(operation) ?? new Set<Model>();
          checkedRequests.set(operation, models);
          if (models.has(model)) return;
          models.add(model);
          const body = httpOperation.parameters.body;
          if (body === undefined || isVoidType(body.type)) {
            context.reportDiagnostic({ target: operation, messageId: "missingRequest" });
          } else if (body.bodyKind === "single") {
            const request = metadata.getEffectivePayloadType(
              body.type,
              resolveRequestVisibility(program, operation, httpOperation.verb),
            );
            if (request !== model) {
              context.reportDiagnostic({
                target: operation,
                messageId: "requestMismatch",
                format: { resource: getTypeName(model), request: getTypeName(request) },
              });
            }
          }
        }

        function checkResponse(
          model: Model,
          { operation, httpOperation }: ArmResourceOperation,
          list = false,
        ) {
          if (isInternalTypeSpec(program, operation)) return;
          if (
            !checkArmResourceOperationReturnType(program, model, httpOperation, list) &&
            !responseFailures.has(operation)
          ) {
            context.reportDiagnostic({ target: operation });
            responseFailures.add(operation);
          }
        }

        function checkPutResponses(operations: readonly ArmResourceOperation[]) {
          for (const { operation, httpOperation } of operations) {
            if (
              httpOperation.verb !== "put" ||
              checkedPuts.has(operation) ||
              responseFailures.has(operation) ||
              getLocationContext(program, operation).type !== "project" ||
              operation.namespace === undefined ||
              getArmProviderNamespace(program, operation.namespace) === undefined
            ) {
              continue;
            }
            checkedPuts.add(operation);
            const bodies = httpOperation.responses
              .filter(
                (response) =>
                  containsStatusCode(response.statusCodes, 200) ||
                  containsStatusCode(response.statusCodes, 201),
              )
              .flatMap((response) =>
                response.responses.flatMap(({ body }) =>
                  body && !isVoidType(body.type) ? [body] : [],
                ),
              );
            if (bodies.some((body) => !hasResourceMarker(program, body.type))) {
              context.reportDiagnostic({ target: operation, messageId: "nonResourceResponse" });
            }
          }
        }
      },
    };
  },
});

function checkArmResourceOperationReturnType(
  program: Program,
  model: Model,
  httpOperation: HttpOperation,
  list = false,
): boolean {
  for (const response of httpOperation.responses) {
    const status = response.statusCodes;
    if (
      status === "*" ||
      (typeof status === "number"
        ? status < 200 || status >= 300
        : status.end < 200 || status.start >= 300)
    ) {
      continue;
    }
    for (const { body } of response.responses) {
      if (body === undefined || isVoidType(body.type)) continue;
      let payload = body.type;
      if (list && payload.kind === "Model") {
        const items = isArrayModelType(payload) ? payload : getProperty(payload, "value")?.type;
        if (items?.kind === "Model" && isArrayModelType(items)) {
          payload = items.indexer.value;
        }
      }
      const candidate =
        payload.kind === "Model" ? getEffectiveModelType(program, payload) : undefined;
      if (
        candidate !== model &&
        (candidate === undefined ||
          (!isDiscriminatedAncestor(model, candidate) &&
            !isDiscriminatedAncestor(candidate, model)))
      ) {
        return false;
      }
    }
  }
  return true;

  function isDiscriminatedAncestor(ancestor: Model, descendant: Model): boolean {
    if (getDiscriminator(program, ancestor) === undefined) return false;
    for (let base = descendant.baseModel; base; base = base.baseModel) {
      if (base === ancestor) return true;
    }
    return false;
  }
}

function hasResourceMarker(program: Program, type: Type): boolean {
  if (type.kind !== "Model") return false;
  for (
    let model: Model | undefined = getEffectiveModelType(program, type);
    model;
    model = model.baseModel
  ) {
    if (
      isAzureResource(program, model) ||
      getCustomResourceOptions(program, model)?.isAzureResource === true
    ) {
      return true;
    }
  }
  return false;
}
