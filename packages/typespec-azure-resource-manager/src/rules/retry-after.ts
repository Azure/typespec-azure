// import { getExtensions } from "@typespec/openapi";
import { getLroMetadata } from "@azure-tools/typespec-azure-core";
import { type Operation, type Program, createRule, fileRef } from "@typespec/compiler";
import { getResponsesForOperation } from "@typespec/http";

import { isTemplatedInterfaceOperation } from "./utils.js";

/**
 * verify if retry-after header appears in response body .
 */
export const retryAfterRule = createRule({
  name: "retry-after",
  docs: fileRef.fromPackageRoot("src/rules/retry-after.md"),
  severity: "warning",
  description: "Check if retry-after header appears in response body.",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/retry-after",
  messages: {
    default: `For long-running operations, the Retry-After header indicates how long the client should wait before polling the operation status, please add this header to the 201 or 202 response for this operation.`,
  },
  create(context) {
    return {
      operation: (op: Operation) => {
        if (isTemplatedInterfaceOperation(op)) {
          return;
        }
        const isLRO = getLroMetadata(context.program, op) !== undefined;
        if (isLRO && !hasRetryAfterHeader(context.program, op)) {
          context.reportDiagnostic({
            target: op,
          });
        }
      },
    };
  },
});

function hasRetryAfterHeader(program: Program, op: Operation) {
  return !!getResponsesForOperation(program, op)[0].find((re) =>
    re.responses.find((res) => res.headers?.["Retry-After"]),
  );
}
