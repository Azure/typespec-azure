import { fileRef } from "@typespec/compiler";

import { createArmRule } from "./arm-rule.js";

/**
 * Verify that a put operation has the correct response codes.
 */
export const armPutResponseCodesRule = createArmRule({
  name: "arm-put-operation-response-codes",
  docs: fileRef.fromPackageRoot("src/rules/arm-put-operation-response-codes.md"),
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-put-operation-response-codes",
  description: "Ensure put operations have the appropriate status codes.",
  messages: {
    default: `Put operations must have 200, 201 and default responses. They must not have any other responses.`,
  },
  create(context) {
    const expected = new Set(["200", "201", "*"]);
    return {
      armResource: (resource) => {
        const operations = [
          resource.operations.lifecycle.createOrUpdate,
          resource.operations.lifecycle.update,
          ...Object.values(resource.operations.actions),
        ];
        for (const op of operations) {
          if (op === undefined) {
            continue;
          }
          if (op.httpOperation.verb === "put") {
            const statusCodes = new Set([
              ...op.httpOperation.responses.map((r) => r.statusCodes.toString()),
            ]);
            if (
              statusCodes.size !== expected.size ||
              ![...statusCodes].every((v) => expected.has(v))
            ) {
              context.reportDiagnostic({
                target: op.operation,
              });
            }
          }
        }
      },
    };
  },
});
