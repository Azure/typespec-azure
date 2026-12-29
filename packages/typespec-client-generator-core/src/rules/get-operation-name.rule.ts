import { createHttpRule } from "@azure-tools/typespec-azure-core";
import { fileRef, paramMessage } from "@typespec/compiler";
import { createTCGCContext } from "../context.js";
import { AllScopes } from "../internal-utils.js";
import { getLibraryName } from "../public-utils.js";

const validGetOperationName = /^(?:get|list)/i;

export const getOperationNameRule = createHttpRule({
  name: "get-operation-name",
  docs: fileRef.fromPackageRoot("src/rules/get-operation-name.md"),
  description: "GET SDK method names should use 'Get' or 'List' as the verb prefix.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/get-operation-name",
  messages: {
    default: paramMessage`GET SDK method name '${"operationName"}' should start with 'get' or 'list'.`,
  },
  create(context) {
    const tcgcContext = createTCGCContext(
      context.program,
      "@azure-tools/typespec-client-generator-core",
      { mutateNamespace: false },
    );

    return {
      httpOperation: (httpOperation) => {
        if (httpOperation.verb !== "get") {
          return;
        }

        // Validate the common SDK name while leaving emitter-specific overrides to emitter rules.
        const operationName = getLibraryName(tcgcContext, httpOperation.operation, AllScopes);
        if (operationName.length === 0 || validGetOperationName.test(operationName)) {
          return;
        }

        context.reportDiagnostic({
          target: httpOperation.operation,
          format: { operationName },
        });
      },
    };
  },
});
