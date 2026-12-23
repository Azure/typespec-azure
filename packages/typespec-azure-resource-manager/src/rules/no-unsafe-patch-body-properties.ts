import { createRule, fileRef } from "@typespec/compiler";
import { createPatchBodyValidator, patchBodyMessages } from "./patch-body-utils.js";

export const noUnsafePatchBodyPropertiesRule = createRule({
  name: "no-unsafe-patch-body-properties",
  docs: fileRef.fromPackageRoot("src/rules/no-unsafe-patch-body-properties.md"),
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/no-unsafe-patch-body-properties",
  description:
    "ARM PATCH request bodies should use partial resource shapes with compatible types, optional fields, no immutable properties, and no defaults.",
  severity: "warning",
  messages: patchBodyMessages,
  create(context) {
    return createPatchBodyValidator(context, "legacy");
  },
});
