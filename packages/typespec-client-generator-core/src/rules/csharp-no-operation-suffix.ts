import {
  type Model,
  createRule,
  fileRef,
  getLocationContext,
  isTemplateDeclarationOrInstance,
  paramMessage,
} from "@typespec/compiler";
import { createTCGCContext } from "../context.js";
import { getAccessOverride, getAlternateType } from "../decorators.js";
import { getLibraryName, isExactClientName } from "../public-utils.js";

function endsWithOperation(name: string, exact: boolean): boolean {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return false;
  if (exact) return name.endsWith("Operation");
  // ToIdentifierName uppercases the first character and removes underscores,
  // starting a new word after each. Acronym and Request/Response rewrites do not
  // affect the resulting Operation suffix.
  return name
    .replace(/(?:^|_+)([a-z])/g, (_, letter: string) => letter.toUpperCase())
    .replace(/_/g, "")
    .endsWith("Operation");
}

export const csharpNoOperationSuffixRule = createRule({
  name: "csharp-no-operation-suffix",
  description: "Reserve the Operation suffix for C# operation types.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/csharp-no-operation-suffix",
  docs: fileRef.fromPackageRoot("src/rules/csharp-no-operation-suffix.md"),
  messages: {
    default: paramMessage`The C# model name '${"name"}' ends in 'Operation', a suffix reserved for operation objects, not DTOs. Choose a name that describes the model's role and use @clientName("<chosen name>", "csharp") if needed.`,
  },
  create(context) {
    const { program } = context;
    const tcgc = createTCGCContext(program, "@typespec/http-client-csharp", {
      mutateNamespace: false,
    });

    return {
      model(model: Model) {
        if (
          !model.name ||
          isTemplateDeclarationOrInstance(model) ||
          getLocationContext(program, model).type !== "project" ||
          getAccessOverride(tcgc, model) === "internal" ||
          getAlternateType(tcgc, model)
        ) {
          return;
        }

        const name = getLibraryName(tcgc, model);
        if (endsWithOperation(name, isExactClientName(tcgc, model))) {
          context.reportDiagnostic({ target: model, format: { name } });
        }
      },
    };
  },
});
