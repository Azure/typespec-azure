import { fileRef, getProperty } from "@typespec/compiler";

import { createArmRule } from "./arm-rule.js";
import { getProperties } from "./utils.js";

/**
 * verify the 'identity' property should be present in the update resource properties.
 */
export const envelopePropertiesRules = createArmRule({
  name: "empty-updateable-properties",
  docs: fileRef.fromPackageRoot("src/rules/empty-updateable-properties.md"),
  severity: "warning",
  description: "Should have updateable properties.",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/empty-updateable-properties",
  messages: {
    default: `The RP-specific properties of the Resource (as defined in the 'properties' property) should have at least one updateable property.  Properties are updateable if they do not have a '@visibility' decorator, or if they include 'update' in the '@visibility' decorator arguments.`,
  },
  create(context) {
    return {
      armResource: (armResource) => {
        const model = armResource.typespecType;
        if (
          armResource.operations.lifecycle.update &&
          armResource.operations.lifecycle.createOrUpdate
        ) {
          const updateOperationProperties =
            armResource.operations.lifecycle.update.httpOperation.parameters.body?.type;
          if (updateOperationProperties?.kind === "Model") {
            if (getProperties(updateOperationProperties).length < 1) {
              context.reportDiagnostic({
                target: model,
              });
            }
            const updateablePropertiesBag = getProperty(updateOperationProperties, "properties");
            if (
              updateablePropertiesBag?.type.kind === "Model" &&
              getProperties(updateablePropertiesBag.type).length === 0
            ) {
              context.reportDiagnostic({
                target: model.properties.get("properties")?.type ?? model,
              });
            }
          }
        }
      },
    };
  },
});
