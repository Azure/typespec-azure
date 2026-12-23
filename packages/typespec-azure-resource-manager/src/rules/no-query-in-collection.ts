import { createHttpRule } from "@azure-tools/typespec-azure-core";
import { fileRef, isList, paramMessage } from "@typespec/compiler";
import { isApiVersionParameterName, isCollectionPath } from "./utils.js";

export const noQueryInCollectionRule = createHttpRule({
  name: "no-query-in-collection",
  docs: fileRef.fromPackageRoot("src/rules/no-query-in-collection.md"),
  description:
    "ARM collection GET and list operations must not declare query parameters beyond api-version and $filter.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-query-in-collection",
  messages: {
    default: paramMessage`Query parameter '${"name"}' should be removed. Collection GET and list operations must not have query parameters other than api-version and $filter.`,
  },
  create(context) {
    const reportedParameters = new Set<object>();

    return {
      httpOperation: (httpOperation) => {
        if (
          !isList(context.program, httpOperation.operation) &&
          (httpOperation.verb !== "get" || !isCollectionPath(httpOperation.path))
        ) {
          return;
        }

        for (const parameter of httpOperation.parameters.properties) {
          const parameterSource = parameter.property.node ?? parameter.property;
          if (
            parameter.kind !== "query" ||
            isAllowedQueryParameter(parameter.options.name) ||
            reportedParameters.has(parameterSource)
          ) {
            continue;
          }
          reportedParameters.add(parameterSource);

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

function isAllowedQueryParameter(name: string): boolean {
  return isApiVersionParameterName(name) || name === "$filter";
}
