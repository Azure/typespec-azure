import {
  createRule,
  fileRef,
  isTemplateDeclarationOrInstance,
  paramMessage,
} from "@typespec/compiler";
import { getHttpOperation } from "@typespec/http";
import { isArmProviderNamespace } from "../namespace.js";
import { isApiVersionParameterName, isTemplatedInterfaceOperation } from "./utils.js";

export const noQueryInPostRule = createRule({
  name: "no-query-in-post",
  docs: fileRef.fromPackageRoot("src/rules/no-query-in-post.md"),
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-query-in-post",
  description: "ARM POST operations must not declare query parameters other than api-version.",
  messages: {
    default: paramMessage`Query parameter '${"name"}' should be moved into the POST request body. POST operations must not contain query parameters other than api-version.`,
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

        const namespace = operation.interface?.namespace ?? operation.namespace;
        if (!isArmProviderNamespace(context.program, namespace)) {
          return;
        }

        const [httpOperation] = getHttpOperation(context.program, operation);
        if (httpOperation.verb !== "post") {
          return;
        }

        for (const parameter of httpOperation.parameters.properties) {
          if (parameter.kind !== "query" || isApiVersionParameterName(parameter.options.name)) {
            continue;
          }

          context.reportDiagnostic({
            target: parameter.property,
            format: {
              name: parameter.options.name,
            },
          });
        }
      },
    };
  },
});
