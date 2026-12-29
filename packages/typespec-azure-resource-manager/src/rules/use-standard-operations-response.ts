import { createHttpRule } from "@azure-tools/typespec-azure-core";
import {
  fileRef,
  getLocationContext,
  getNamespaceFullName,
  isErrorModel,
  type DiagnosticTarget,
  type Operation,
  type Program,
  type Type,
} from "@typespec/compiler";
import { containsStatusCode } from "./http-response-utils.js";

const OPERATIONS_API_PATH_REGEX = /^\/providers\/[^/]+\/operations$/i;

export const useStandardOperationsResponseRule = createHttpRule({
  name: "use-standard-operations-response",
  docs: fileRef.fromPackageRoot("src/rules/use-standard-operations-response.md"),
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-standard-operations-response",
  description:
    "Provider operations endpoints must return the standard Azure.ResourceManager.CommonTypes.OperationListResult model.",
  severity: "warning",
  messages: {
    default:
      "Provider operations endpoints must return `Azure.ResourceManager.CommonTypes.OperationListResult` for 200 responses instead of a custom response model.",
  },
  create(context) {
    const program = context.program;
    const reported = new Set<DiagnosticTarget | Operation["node"]>();

    return {
      httpOperation(httpOperation) {
        if (httpOperation.verb !== "get" || !OPERATIONS_API_PATH_REGEX.test(httpOperation.path)) {
          return;
        }

        const target = getDiagnosticTarget(program, httpOperation.operation);
        const source = "node" in target && target.node ? target.node : target;
        if (reported.has(source)) {
          return;
        }

        const okResponses = httpOperation.responses.filter(
          (response) =>
            containsStatusCode(response.statusCodes, 200) && !isErrorModel(program, response.type),
        );
        const hasValidResponse =
          okResponses.length > 0 &&
          okResponses.every(
            (response) =>
              response.responses.length > 0 &&
              response.responses.every(
                ({ body }) =>
                  body !== undefined &&
                  body.bodyKind === "single" &&
                  isStandardOperationListResult(body.type),
              ),
          );

        if (!hasValidResponse) {
          context.reportDiagnostic({ target });
          reported.add(source);
        }
      },
    };
  },
});

function getDiagnosticTarget(program: Program, operation: Operation): DiagnosticTarget {
  if (getLocationContext(program, operation).type === "project") {
    return operation;
  }
  if (operation.interface && getLocationContext(program, operation.interface).type === "project") {
    return operation.interface;
  }
  return operation;
}

function isStandardOperationListResult(type: Type): boolean {
  return (
    type.kind === "Model" &&
    type.name === "OperationListResult" &&
    type.namespace !== undefined &&
    getNamespaceFullName(type.namespace) === "Azure.ResourceManager.CommonTypes"
  );
}
