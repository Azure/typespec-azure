import { getLroMetadata } from "@azure-tools/typespec-azure-core";
import {
  createRule,
  fileRef,
  isTemplateDeclarationOrInstance,
  isVoidType,
} from "@typespec/compiler";
import { getHttpOperation } from "@typespec/http";
import { getArmProviderNamespace } from "../namespace.js";

export const noEmptyPostResponseRule = createRule({
  name: "no-empty-post-response",
  docs: fileRef.fromPackageRoot("src/rules/no-empty-post-response.md"),
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-empty-post-response",
  description:
    "Synchronous ARM resource and provider-action POST responses with status 200 must have a body.",
  severity: "warning",
  messages: {
    default: "A synchronous POST 200 response must have a body. Use 204 for an empty response.",
  },
  create(context) {
    return {
      operation(operation) {
        const namespace = operation.interface?.namespace ?? operation.namespace;
        if (
          isTemplateDeclarationOrInstance(operation) ||
          (operation.interface !== undefined &&
            isTemplateDeclarationOrInstance(operation.interface)) ||
          namespace === undefined ||
          getArmProviderNamespace(context.program, namespace) === undefined
        ) {
          return;
        }

        const [httpOperation] = getHttpOperation(context.program, operation);
        if (
          httpOperation.verb !== "post" ||
          getLroMetadata(context.program, operation) !== undefined
        ) {
          return;
        }

        if (
          httpOperation.responses.some(
            (response) =>
              response.statusCodes === 200 &&
              response.responses.some(
                (variant) => variant.body === undefined || isVoidType(variant.body.type),
              ),
          )
        ) {
          context.reportDiagnostic({ target: operation });
        }
      },
    };
  },
});
