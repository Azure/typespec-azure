import { fileRef, isList } from "@typespec/compiler";
import { createHttpRule } from "./http-rule.js";

export const listOperationMissing200ResponseRule = createHttpRule({
  name: "list-operation-missing-200-response",
  description: "List operations must define a 200 response.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/list-operation-missing-200-response",
  docs: fileRef.fromPackageRoot("src/rules/list-operation-missing-200-response.md"),
  messages: {
    default: "List operations must define a 200 response.",
  },
  create(context) {
    return {
      httpOperation: (httpOperation) => {
        if (!isList(context.program, httpOperation.operation)) {
          return;
        }

        if (!httpOperation.responses.some((response) => response.statusCodes === 200)) {
          context.reportDiagnostic({ target: httpOperation.operation });
        }
      },
    };
  },
});
