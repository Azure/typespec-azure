import { fileRef } from "@typespec/compiler";
import { createHttpRule } from "./http-rule.js";
import { isAzureSubNamespace, isExcludedCoreType } from "./utils.js";

export const noErrorStatusCodesRule = createHttpRule({
  name: "no-error-status-codes",
  docs: fileRef.fromPackageRoot("src/rules/no-error-status-codes.md"),
  description: "Recommend using the error response defined by Azure REST API guidelines.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-error-status-codes",
  messages: {
    default:
      "Azure REST API guidelines recommend using 'default' error response for all error cases. Avoid defining custom 4xx or 5xx error cases.",
  },
  create(context) {
    return {
      httpOperation: (httpOperation) => {
        const operation = httpOperation.operation;
        if (isExcludedCoreType(context.program, operation)) return;
        if (!isAzureSubNamespace(context.program, operation.namespace)) return;

        if (httpOperation.responses !== undefined) {
          for (const response of httpOperation.responses) {
            const statusCode = response.statusCodes;
            if (typeof statusCode === "number" && statusCode >= 400 && statusCode < 600) {
              context.reportDiagnostic({
                target: operation,
              });
            }
          }
        }
      },
    };
  },
});
