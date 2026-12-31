import { getLroMetadata } from "@azure-tools/typespec-azure-core";
import {
  createRule,
  fileRef,
  paramMessage,
  type Operation,
  type Program,
} from "@typespec/compiler";
import {
  getAllHttpServices,
  type HttpOperation,
  type HttpOperationResponse,
  type HttpStatusCodeRange,
} from "@typespec/http";
import { getArmProviderNamespace } from "../namespace.js";
import { matchesStatusCode } from "./http-response-utils.js";

interface ResponsePolicy {
  readonly messageId:
    | "get"
    | "syncPatch"
    | "lroPatch"
    | "deleteSync"
    | "deleteAsync"
    | "put"
    | "postSync"
    | "postAsync";
  /** Message used instead of `messageId` when the operation declares no responses. */
  readonly emptyMessageId?: "emptyGet" | "emptyPatch";
  /** Matches any alternative, requiring every `required` code and allowing only `required` and `optional` codes. */
  readonly allowed: readonly {
    readonly required: readonly number[];
    readonly optional?: readonly number[];
  }[];
  /** Whether every variant of a declared response with the given code must (`true`) or must not (`false`) have a body. */
  readonly body?: Readonly<Partial<Record<number, boolean>>>;
  /** Independent bodyless-response diagnostic emitted alongside status-code checks (used by LRO PATCH). */
  readonly bodylessResponse?: {
    readonly statusCode: number;
    readonly messageId: "patchAcceptedBody";
  };
}

/** Policies applied to operations inside a service namespace, keyed by HTTP verb. */
const responsePolicies: Partial<
  Record<HttpOperation["verb"], { policy: ResponsePolicy; lro?: ResponsePolicy }>
> = {
  get: {
    policy: {
      messageId: "get",
      emptyMessageId: "emptyGet",
      allowed: [{ required: [200], optional: [202] }],
    },
  },
  delete: {
    policy: { messageId: "deleteSync", allowed: [{ required: [200, 204] }] },
    lro: {
      messageId: "deleteAsync",
      allowed: [{ required: [202, 204] }],
      body: { 202: false },
    },
  },
  put: {
    policy: { messageId: "put", allowed: [{ required: [200, 201] }] },
  },
  post: {
    policy: { messageId: "postSync", allowed: [{ required: [200] }, { required: [204] }] },
    lro: {
      messageId: "postAsync",
      allowed: [{ required: [202], optional: [200] }],
      body: { 200: true, 202: false },
    },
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
    "Use standard ARM response codes for GET, DELETE, PUT, POST, ARM PATCH, and other HTTP operations.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-standard-response-codes",
  messages: {
    default: paramMessage`Operation '${"operationName"}' defines disallowed response status '${"statusCode"}'. Use only 200, 201, 202, or 204 success responses.`,
    get: "GET operations must include a 200 response and may only use 202 as an additional success response code.",
    emptyGet: "GET operations must declare at least one response and include a 200 response.",
    syncPatch: "Synchronous PATCH operations must use 200 and no other numeric response codes.",
    lroPatch:
      "Long-running PATCH operations must use 200 and 202 and no other numeric response codes.",
    emptyPatch: "PATCH operations must have at least one response.",
    patchAcceptedBody: "The 202 response of a long-running PATCH operation must not have a body.",
    deleteSync: `Synchronous delete operations must have 200 and 204 responses. They must not have any other response codes. Consider using the 'ArmResourceDeleteSync' template.`,
    deleteAsync: `Long-running delete operations must have a 202 response without a body and a 204 response. They must not have any other response codes. Consider using the 'ArmResourceDeleteWithoutOkAsync' template.`,
    put: `Put operations must have 200 and 201 responses. They must not have any other response codes.`,
    postSync: `Synchronous post operations must have either a 200 or 204 response. They must not have any other response codes.`,
    postAsync: `Long-running post operations must have a 202 response without a body and may have a 200 response with a body. They must not have any other response codes.`,
  },
  create(context) {
    return {
      root: (program) => {
        const [services] = getAllHttpServices(program);
        const visitedOperations = new Set<Operation>();
        for (const service of services) {
          for (const httpOperation of service.operations) {
            const { operation, responses } = httpOperation;
            if (visitedOperations.has(operation)) continue;
            visitedOperations.add(operation);

            const policy = getResponsePolicy(program, operation, httpOperation);
            if (policy) {
              if (!matchesPolicy(responses, policy)) {
                context.reportDiagnostic({
                  target: operation,
                  messageId: (responses.length === 0 && policy.emptyMessageId) || policy.messageId,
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
                context.reportDiagnostic({
                  target: operation,
                  messageId: bodylessResponse.messageId,
                });
              }
              continue;
            }

            for (const response of responses) {
              if (response.statusCodes === "*") continue;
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

  const entry = responsePolicies[httpOperation.verb];
  if (!entry) return undefined;
  return entry.lro && getLroMetadata(program, operation) ? entry.lro : entry.policy;
}

function matchesPolicy(
  responses: readonly HttpOperationResponse[],
  policy: ResponsePolicy,
): boolean {
  const codes = new Set<number>();
  for (const response of responses) {
    if (response.statusCodes === "*") continue;
    const code = getStatusCode(response.statusCodes);
    if (code === undefined) return false;
    codes.add(code);
    const bodyRequired = policy.body?.[code];
    if (
      bodyRequired !== undefined &&
      response.responses.some((r) => (r.body !== undefined) !== bodyRequired)
    ) {
      return false;
    }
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
