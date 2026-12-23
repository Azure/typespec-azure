import { createRule, fileRef } from "@typespec/compiler";
import { createPatchBodyValidator, patchBodyMessages } from "./patch-body-utils.js";

export const patchOperationsRule = createRule({
  name: "arm-resource-patch",
  docs: fileRef.fromPackageRoot("src/rules/arm-resource-patch.md"),
  severity: "warning",
  description:
    "ARM PATCH operations must use explicitly optional, default-free, updatable resource properties.",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-patch",
  messages: patchBodyMessages,
  create(context) {
    return createPatchBodyValidator(context, "arm");
  },
});
