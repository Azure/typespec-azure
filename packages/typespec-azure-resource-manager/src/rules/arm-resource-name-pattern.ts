import {
  type DiagnosticTarget,
  type ModelProperty,
  type Program,
  createAddDecoratorCodeFix,
  fileRef,
  getPattern,
} from "@typespec/compiler";

import { createArmRule } from "./arm-rule.js";

function createPatternCodeFix(diagnosticTarget: DiagnosticTarget) {
  return createAddDecoratorCodeFix(diagnosticTarget, "pattern", ['"^[a-zA-Z0-9-]{3,24}$"']);
}

/**
 * Verify that a delete operation only
 */
export const armResourceNamePatternRule = createArmRule({
  name: "arm-resource-name-pattern",
  docs: fileRef.fromPackageRoot("src/rules/arm-resource-name-pattern.md"),
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-name-pattern",
  description: "The resource name parameter should be defined with a 'pattern' restriction.",
  messages: {
    default: `The resource name parameter should be defined with a 'pattern' restriction.  Please use 'ResourceNameParameter' to specify the name parameter with options to override default pattern RegEx expression.`,
  },
  create(context) {
    return {
      armResource: (resource) => {
        // find the name property
        const nameProperty = resource.typespecType.properties.get("name");
        if (nameProperty !== undefined) {
          if (!hasPattern(context.program, nameProperty)) {
            context.reportDiagnostic({
              target: nameProperty,
              codefixes: [createPatternCodeFix(nameProperty)],
            });
          }
        }
      },
    };
  },
});

function hasPattern(program: Program, property: ModelProperty): boolean {
  const pattern = getPattern(program, property);
  if (pattern !== undefined) {
    return true;
  }

  if (property.type.kind === "Scalar") {
    const pattern = getPattern(program, property.type);
    if (pattern !== undefined) {
      return true;
    }
  }
  return false;
}
