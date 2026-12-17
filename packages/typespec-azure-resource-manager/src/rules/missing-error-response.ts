import { createHttpRule } from "@azure-tools/typespec-azure-core";
import { fileRef, isErrorModel } from "@typespec/compiler";

export const missingErrorResponseRule = createHttpRule({
  name: "missing-error-response",
  docs: fileRef.fromPackageRoot("src/rules/missing-error-response.md"),
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/missing-error-response",
  description:
    "ARM operations must include a generic @error response for otherwise undeclared failure status codes.",
  severity: "warning",
  messages: {
    default:
      "Operation is missing an error response for otherwise undeclared failure status codes. Add `CommonTypes.ErrorResponse` as a response to the operation.",
  },
  create(context) {
    return {
      httpOperation(httpOperation) {
        if (
          !httpOperation.responses.some(
            (response) =>
              response.statusCodes === "*" && isErrorModel(context.program, response.type),
          )
        ) {
          context.reportDiagnostic({ target: httpOperation.operation });
        }
      },
    };
  },
});
