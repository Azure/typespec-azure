import { createHttpRule } from "@azure-tools/typespec-azure-core";
import { fileRef, paramMessage } from "@typespec/compiler";
import { createTCGCContext } from "../context.js";
import { AllScopes } from "../internal-utils.js";
import { getLibraryName } from "../public-utils.js";

const verbPrefixes = { put: "create", patch: "update", delete: "delete" };

export const useCorrectVerbRule = createHttpRule({
  name: "use-correct-verb",
  description:
    "PUT, PATCH, and DELETE SDK method names should start with 'create', 'update', and 'delete', respectively.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/use-correct-verb",
  docs: fileRef.fromPackageRoot("src/rules/use-correct-verb.md"),
  messages: {
    default: paramMessage`${"verb"} SDK method name '${"operationName"}' should start with '${"prefix"}'. Note: If you have already shipped an SDK on top of this spec, fixing this warning may introduce a breaking change.`,
  },
  create(context) {
    const tcgcContext = createTCGCContext(
      context.program,
      "@azure-tools/typespec-client-generator-core",
      { mutateNamespace: false },
    );

    return {
      httpOperation: ({ operation, verb }) => {
        if (verb !== "put" && verb !== "patch" && verb !== "delete") return;
        const prefix = verbPrefixes[verb];
        const operationName = getLibraryName(tcgcContext, operation, AllScopes);
        if (!operationName.toLowerCase().startsWith(prefix)) {
          context.reportDiagnostic({
            target: operation,
            format: { verb: verb.toUpperCase(), operationName, prefix },
          });
        }
      },
    };
  },
});
