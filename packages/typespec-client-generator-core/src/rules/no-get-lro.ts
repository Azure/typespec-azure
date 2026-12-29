import { createHttpRule } from "@azure-tools/typespec-azure-core";
import { fileRef } from "@typespec/compiler";
import { markAsLroKey } from "../internal-utils.js";

export const noGetLroRule = createHttpRule({
  name: "no-get-lro",
  description: "GET SDK operations must not be marked as long-running with Legacy.markAsLro.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/no-get-lro",
  docs: fileRef.fromPackageRoot("src/rules/no-get-lro.md"),
  messages: {
    default: "GET SDK operations must not be marked as long-running with Legacy.markAsLro.",
  },
  create(context) {
    return {
      httpOperation(httpOperation) {
        if (httpOperation.verb !== "get") return;
        const { operation } = httpOperation;
        const marker: Record<string | symbol, unknown> | undefined = context.program
          .stateMap(markAsLroKey)
          .get(operation);
        // Common scope is a symbol; exclusion metadata and empty scope names are not markers.
        if (
          !marker ||
          !Reflect.ownKeys(marker).some((scope) => scope !== "" && marker[scope] === true)
        ) {
          return;
        }
        context.reportDiagnostic({ target: operation });
      },
    };
  },
});
