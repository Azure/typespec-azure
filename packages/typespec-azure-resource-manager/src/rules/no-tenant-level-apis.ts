import { createHttpRule } from "@azure-tools/typespec-azure-core";
import { fileRef, paramMessage } from "@typespec/compiler";
import { getArmProviderNamespace } from "../namespace.js";

export const noTenantLevelApisRule = createHttpRule({
  name: "no-tenant-level-apis",
  docs: fileRef.fromPackageRoot("src/rules/no-tenant-level-apis.md"),
  severity: "warning",
  description:
    "ARM PUT operations whose resolved paths begin with '/providers' are not allowed, except paths ending in '/operations'.",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-tenant-level-apis",
  messages: {
    default: paramMessage`Operation '${"name"}' defines a tenant-level ARM API. Prefer a subscription- or resource-group-level API instead.`,
  },
  create(context) {
    return {
      httpOperation: (httpOperation, service) => {
        if (!getArmProviderNamespace(context.program, service.namespace)) {
          return;
        }

        if (httpOperation.verb === "put" && isTenantLevelPath(httpOperation.path)) {
          context.reportDiagnostic({
            target: httpOperation.operation,
            format: { name: httpOperation.operation.name },
          });
        }
      },
    };
  },
});

function isTenantLevelPath(path: string): boolean {
  return path.startsWith("/providers") && !path.endsWith("/operations");
}
