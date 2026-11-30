import { type Type, fileRef, isErrorModel, paramMessage } from "@typespec/compiler";
import { Visibility, createMetadataInfo } from "@typespec/http";
import { createHttpRule } from "./http-rule.js";

export const responseSchemaMultiStatusCodeRule = createHttpRule({
  name: "response-schema-problem",
  docs: fileRef.fromPackageRoot("src/rules/response-schema-problem.md"),
  description: "Warn about operations having multiple non-error response schemas.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/response-schema-problem",
  messages: {
    multipleSuccessSchemas: paramMessage`Operation '${"name"}' has multiple non-error response schemas. Did you forget to add '@error' to one of them?`,
  },
  create(context) {
    const metadataInfo = createMetadataInfo(context.program, {
      canonicalVisibility: Visibility.Read,
    });

    return {
      httpOperation: (httpOp) => {
        const op = httpOp.operation;
        const responses = httpOp.responses.flatMap((x) => x.responses);

        let firstResponse: Type | undefined = undefined;
        for (const resp of responses) {
          const body = resp.body;
          if (body === undefined) continue;
          const bodyType = body.type;

          let currResponse: Type | undefined;
          switch (bodyType.kind) {
            case "Model":
              const effModel = metadataInfo.getEffectivePayloadType(bodyType, Visibility.Read);
              if (isErrorModel(context.program, effModel)) continue;
              currResponse = effModel;
              break;
            default:
              currResponse = bodyType;
              break;
          }
          if (firstResponse === undefined) {
            firstResponse = currResponse;
          } else if (firstResponse !== currResponse) {
            context.reportDiagnostic({
              target: op,
              messageId: "multipleSuccessSchemas",
              format: {
                name: op.name,
              },
            });
            return;
          }
        }
      },
    };
  },
});
