import {
  type Model,
  type SemanticNodeListener,
  createRule,
  fileRef,
  getProperty,
} from "@typespec/compiler";
import * as http from "@typespec/http";

import { getArmResources } from "../resource.js";

/**
 * The resource 'name' field should be marked with an @path decorator.
 */
export const resourceNameRule = createRule({
  name: "resource-name",
  docs: fileRef.fromPackageRoot("src/rules/resource-name.md"),
  severity: "warning",
  description: "Check the resource name.",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/resource-name",
  messages: {
    default: `The resource 'name' field should be marked with an @path decorator.`,
    nameInvalid: "Arm resource name must contain only alphanumeric characters.",
  },
  create(context): SemanticNodeListener {
    return {
      model: (model: Model) => {
        const resources = getArmResources(context.program);
        const armResource = resources.find((re) => re.typespecType === model);

        if (armResource) {
          if (!checkResourceModelName(model.name)) {
            context.reportDiagnostic({
              messageId: "nameInvalid",
              target: model,
            });
          }
          const name = getProperty(model, "name");
          if (name && !http.isPathParam(context.program, name)) {
            context.reportDiagnostic({
              target: name,
            });
          }
        }

        function checkResourceModelName(name: string): boolean {
          const matches = name.match(/^[A-Z][0-9A-Za-z]+$/);
          return matches !== null && matches.length === 1;
        }
      },
    };
  },
});
