import { fileRef, isVoidType, paramMessage } from "@typespec/compiler";
import { createHttpRule } from "./http-rule.js";

export const noRequestBodyRule = createHttpRule({
  name: "no-request-body",
  docs: fileRef.fromPackageRoot("src/rules/no-request-body.md"),
  description: "GET and DELETE operations must not have a request body.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-request-body",
  messages: {
    default: paramMessage`${"verb"} operations must not have a request body. Remove the request body.`,
  },
  create(context) {
    return {
      httpOperation: (httpOperation) => {
        const body = httpOperation.parameters.body;
        if (
          (httpOperation.verb !== "get" && httpOperation.verb !== "delete") ||
          body === undefined ||
          isVoidType(body.type)
        ) {
          return;
        }

        context.reportDiagnostic({
          target: httpOperation.operation,
          format: { verb: httpOperation.verb.toUpperCase() },
        });
      },
    };
  },
});
