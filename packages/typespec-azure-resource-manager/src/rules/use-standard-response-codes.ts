import { getLroMetadata } from "@azure-tools/typespec-azure-core";
import {
  createRule,
  fileRef,
  getService,
  isTemplateDeclarationOrInstance,
  paramMessage,
  type Operation,
  type Program,
} from "@typespec/compiler";
import {
  getHttpOperation,
  type HttpOperation,
  type HttpOperationResponse,
  type HttpStatusCodeRange,
} from "@typespec/http";
import { getArmProviderNamespace } from "../namespace.js";
import { matchesStatusCode } from "./http-response-utils.js";
import { isTemplatedInterfaceOperation } from "./utils.js";

interface ResponsePolicy {
  readonly messageId: "get" | "syncPatch" | "lroPatch";
  readonly emptyMessageId: "emptyGet" | "emptyPatch";
  /** Matches any alternative, requiring every `required` code and allowing only `required` and `optional` codes. */
  readonly allowed: readonly {
    readonly required: readonly number[];
    readonly optional?: readonly number[];
  }[];
  readonly bodylessResponse?: {
    readonly statusCode: number;
    readonly messageId: "patchAcceptedBody";
  };
}

const servicePolicies: Partial<Record<HttpOperation["verb"], ResponsePolicy>> = {
  get: {
    messageId: "get",
    emptyMessageId: "emptyGet",
    allowed: [{ required: [200], optional: [202] }],
  },
};

const patchPolicies: Record<"sync" | "lro", ResponsePolicy> = {
  sync: {
    messageId: "syncPatch",
    emptyMessageId: "emptyPatch",
    allowed: [{ required: [200] }],
  },
  lro: {
    messageId: "lroPatch",
    emptyMessageId: "emptyPatch",
    allowed: [{ required: [200, 202] }],
    bodylessResponse: { statusCode: 202, messageId: "patchAcceptedBody" },
  },
};

const allowedStatusCodes = new Set([200, 201, 202, 204]);

export const useStandardResponseCodesRule = createRule({
  name: "use-standard-response-codes",
  docs: fileRef.fromPackageRoot("src/rules/use-standard-response-codes.md"),
  description:
    "Use standard ARM response codes, including method-specific requirements for service GET and ARM PATCH operations.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-standard-response-codes",
  messages: {
    default: paramMessage`Operation '${"operationName"}' defines disallowed response status '${"statusCode"}'. Use only 200, 201, 202, 204, or default responses.`,
    get: "GET operations must include a 200 response and may only use 202 and default as additional response codes.",
    emptyGet: "GET operations must declare at least one response and include a 200 response.",
    syncPatch: "Synchronous PATCH operations must use 200 and no other numeric response codes.",
    lroPatch:
      "Long-running PATCH operations must use 200 and 202 and no other numeric response codes.",
    emptyPatch: "PATCH operations must have at least one response.",
    patchAcceptedBody: "The 202 response of a long-running PATCH operation must not have a body.",
  },
  create(context) {
    return {
      operation: (operation) => {
        if (
          isTemplateDeclarationOrInstance(operation) ||
          isTemplatedInterfaceOperation(operation)
        ) {
          return;
        }

        const [httpOperation] = getHttpOperation(context.program, operation);
        const { responses } = httpOperation;
        const policy = getResponsePolicy(context.program, operation, httpOperation);
        if (policy) {
          if (!matchesPolicy(responses, policy)) {
            context.reportDiagnostic({
              target: operation,
              messageId: responses.length === 0 ? policy.emptyMessageId : policy.messageId,
            });
          }
          const { bodylessResponse } = policy;
          if (
            bodylessResponse &&
            responses.some(
              ({ statusCodes, responses: variants }) =>
                matchesStatusCode(statusCodes, bodylessResponse.statusCode) &&
                variants.some(({ body }) => body !== undefined),
            )
          ) {
            context.reportDiagnostic({ target: operation, messageId: bodylessResponse.messageId });
          }
          return;
        }

        for (const response of responses) {
          if (typeof response.statusCodes === "string") continue;
          const code = getStatusCode(response.statusCodes);
          if (code === undefined || !allowedStatusCodes.has(code)) {
            context.reportDiagnostic({
              target: operation,
              format: {
                operationName: operation.name,
                statusCode: formatStatusCode(response.statusCodes),
              },
            });
          }
        }
      },
    };
  },
});

function getResponsePolicy(
  program: Program,
  operation: Operation,
  httpOperation: HttpOperation,
): ResponsePolicy | undefined {
  if (
    httpOperation.verb === "patch" &&
    operation.namespace &&
    getArmProviderNamespace(program, operation.namespace)
  ) {
    return getLroMetadata(program, operation) ? patchPolicies.lro : patchPolicies.sync;
  }

  const policy = servicePolicies[httpOperation.verb];
  if (!policy) return undefined;
  for (let ns = operation.namespace; ns; ns = ns.namespace) {
    if (getService(program, ns)) return policy;
  }
  return undefined;
}

function matchesPolicy(
  responses: readonly HttpOperationResponse[],
  policy: ResponsePolicy,
): boolean {
  const codes = new Set<number>();
  for (const response of responses) {
    if (typeof response.statusCodes === "string") continue;
    const code = getStatusCode(response.statusCodes);
    if (code === undefined) return false;
    codes.add(code);
  }
  return policy.allowed.some(
    ({ required, optional = [] }) =>
      required.every((code) => codes.has(code)) &&
      [...codes].every((code) => required.includes(code) || optional.includes(code)),
  );
}

/** Returns the single status code, or `undefined` for a range that covers several codes. */
function getStatusCode(statusCode: number | HttpStatusCodeRange): number | undefined {
  if (typeof statusCode === "number") return statusCode;
  return statusCode.start === statusCode.end ? statusCode.start : undefined;
}

function formatStatusCode(statusCode: number | HttpStatusCodeRange): string {
  if (typeof statusCode === "number") {
    return String(statusCode);
  }
  return statusCode.start === statusCode.end
    ? String(statusCode.start)
    : `${statusCode.start}-${statusCode.end}`;
}
