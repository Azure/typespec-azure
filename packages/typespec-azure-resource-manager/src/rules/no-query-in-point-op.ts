import {
  createRule,
  fileRef,
  isTemplateDeclarationOrInstance,
  paramMessage,
} from "@typespec/compiler";
import { getHttpOperation } from "@typespec/http";
import { isTemplatedInterfaceOperation } from "./utils.js";

const pointOperationVerbs = new Set(["get", "put", "patch", "delete"]);
const providerAndNamespace = "/providers/[^/]+";
const resourceTypeAndResourceName = "(?:/\\w+/default|/\\w+/{[^/]+})";
const queryParameter = "(?:\\?\\w+)";
const pointOperationPathRegExp = new RegExp(
  `${providerAndNamespace}${resourceTypeAndResourceName}+${queryParameter}?$`,
  "i",
);

export const noQueryInPointOpRule = createRule({
  name: "no-query-in-point-op",
  docs: fileRef.fromPackageRoot("src/rules/no-query-in-point-op.md"),
  description: "Point operations must not declare query parameters beyond api-version.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-query-in-point-op",
  messages: {
    default: paramMessage`Query parameter '${"name"}' should be removed. Point operation '${"verb"}' MUST not have query parameters other than api-version.`,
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

        const [httpOperation] = getHttpOperation(context.program, operation);
        if (
          !pointOperationVerbs.has(httpOperation.verb) ||
          !isPointOperationPath(httpOperation.path)
        ) {
          return;
        }

        for (const parameter of httpOperation.parameters.properties) {
          if (
            parameter.kind !== "query" ||
            parameter.options.name.toLowerCase() === "api-version"
          ) {
            continue;
          }

          context.reportDiagnostic({
            target: parameter.property,
            format: {
              name: parameter.options.name,
              verb: httpOperation.verb,
            },
          });
        }
      },
    };
  },
});

/**
 * Returns whether the path targets a specific ARM resource instance after the provider namespace.
 * Each resource type segment must be followed by a resource name parameter or the `default` name.
 */
function isPointOperationPath(path: string): boolean {
  const index = path.lastIndexOf("/providers/");
  return index !== -1 && pointOperationPathRegExp.test(path.slice(index));
}
