import {
  createRule,
  fileRef,
  isTemplateInstance,
  paramMessage,
  type Operation,
  type Program,
} from "@typespec/compiler";
import { getOperationVerb } from "@typespec/http";
import { getResourceTypeForKeyParam, getSegment } from "@typespec/rest";
import { getArmResourceOperationData, isArmCollectionAction } from "../operations.js";
import { isInternalTypeSpec, isTemplatedInterfaceOperation } from "./utils.js";

export const useProviderOperationVerbRule = createRule({
  name: "use-provider-operation-verb",
  description: "Require GET or POST for ARM provider operations.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/use-provider-operation-verb",
  docs: fileRef.fromPackageRoot("src/rules/use-provider-operation-verb.md"),
  messages: {
    default: paramMessage`Provider ${"verb"} operation must use GET or POST.`,
  },
  create(context) {
    const { program } = context;
    return {
      operation(operation) {
        if (
          isInternalTypeSpec(program, operation) ||
          isTemplateInstance(operation) ||
          isTemplatedInterfaceOperation(operation)
        ) {
          return;
        }

        const verb = getOperationVerb(program, operation);
        if (
          verb &&
          verb !== "get" &&
          verb !== "post" &&
          isArmProviderOperation(program, operation)
        ) {
          context.reportDiagnostic({
            target: operation,
            format: { verb: verb.toUpperCase() },
          });
        }
      },
    };
  },
});

function isArmProviderOperation(program: Program, operation: Operation): boolean {
  const parameters = [...operation.parameters.properties.values()];
  if (
    getArmResourceOperationData(program, operation) !== undefined ||
    parameters.some((parameter) => getResourceTypeForKeyParam(program, parameter) !== undefined)
  ) {
    return false;
  }

  // The provider decorator ships separately from this rule.
  if (
    isArmCollectionAction(program, operation) ||
    operation.decorators.some(({ decorator }) => decorator.name === "$providerOperation")
  ) {
    return true;
  }

  let hasProviderNamespace = false;
  for (const parameter of parameters) {
    const segment = getSegment(program, parameter);
    if (segment === "providers") {
      hasProviderNamespace = true;
    } else if (hasProviderNamespace && segment !== undefined && segment !== "locations") {
      return false;
    }
  }
  return hasProviderNamespace;
}
