import { fileRef } from "@typespec/compiler";
import { createHttpRule } from "./http-rule.js";

export const noQueryExplodeRule = createHttpRule({
  name: "no-query-explode",
  docs: fileRef.fromPackageRoot("src/rules/no-query-explode.md"),
  description: "It is recommended to serialize query parameter without explode: true",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-query-explode",
  messages: {
    default: `It is preferred to not use explode: true for query parameters`,
  },
  create(context) {
    return {
      httpOperation: (httpOperation) => {
        for (const prop of httpOperation.parameters.properties.filter((x) => x.kind === "query")) {
          if (prop.options.explode === true) {
            context.reportDiagnostic({
              target: prop.property,
            });
          }
        }
      },
    };
  },
});
