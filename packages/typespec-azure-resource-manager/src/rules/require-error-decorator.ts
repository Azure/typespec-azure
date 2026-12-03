import { createHttpRule } from "@azure-tools/typespec-azure-core";
import { fileRef, isErrorModel, paramMessage } from "@typespec/compiler";
import { matchesStatusCode } from "./http-response-utils.js";

export const requireErrorDecoratorRule = createHttpRule({
  name: "require-error-decorator",
  description: "Require @error on 4xx and 5xx response models, except HEAD 404 responses.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/require-error-decorator",
  docs: fileRef.fromPackageRoot("src/rules/require-error-decorator.md"),
  messages: {
    default: paramMessage`Response status '${"statusCode"}' must use a response model marked with @error.`,
  },
  create(context) {
    return {
      httpOperation(httpOperation) {
        for (const response of httpOperation.responses) {
          const status = response.statusCodes;
          if (
            status === "*" ||
            isErrorModel(context.program, response.type) ||
            (httpOperation.verb === "head" && matchesStatusCode(status, 404))
          ) {
            continue;
          }

          const start = typeof status === "number" ? status : status.start;
          const end = typeof status === "number" ? status : status.end;
          if (start <= 599 && end >= 400) {
            context.reportDiagnostic({
              target: httpOperation.operation,
              format: { statusCode: start === end ? String(start) : `${start}-${end}` },
            });
          }
        }
      },
    };
  },
});
