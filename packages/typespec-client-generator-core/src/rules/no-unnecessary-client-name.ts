import {
  createRule,
  fileRef,
  getNamespaceFullName,
  paramMessage,
  type DecoratorApplication,
} from "@typespec/compiler";
import { getRenamedFrom } from "@typespec/versioning";
import { hasExactNameMarker } from "../functions.js";
import { normalizeScope, parseScopes } from "../internal-utils.js";

function isClientNameDecorator(decorator: DecoratorApplication): boolean {
  const definition = decorator.definition;
  if (!definition || definition.name !== "@clientName") {
    return false;
  }
  return getNamespaceFullName(definition.namespace) === "Azure.ClientGenerator.Core";
}

export const noUnnecessaryClientNameRule = createRule({
  name: "no-unnecessary-client-name",
  description:
    "Do not use @clientName on a property or parameter when it matches the existing TypeSpec name.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/no-unnecessary-client-name",
  docs: fileRef.fromPackageRoot("src/rules/no-unnecessary-client-name.md"),
  messages: {
    default: paramMessage`The '@clientName("${"name"}")' decorator is unnecessary because it matches the existing name '${"name"}'.`,
  },
  create(context) {
    const reportedNodes = new Set<NonNullable<DecoratorApplication["node"]>>();

    return {
      modelProperty(property) {
        const applications = property.decorators
          .filter(isClientNameDecorator)
          .map((decorator) => ({
            decorator,
            value: decorator.args[0]?.jsValue,
            scope: normalizeScope(decorator.args[1]?.jsValue as any),
          }))
          .filter(
            (
              app,
            ): app is {
              decorator: DecoratorApplication;
              value: string;
              scope: string | undefined;
            } => typeof app.value === "string" && app.value.trim() !== "",
          );

        if (applications.length === 0) {
          return;
        }

        // Conservatively retain overrides on properties renamed across API versions.
        if (getRenamedFrom(context.program, property)?.some((r) => r.oldName !== property.name)) {
          return;
        }

        const broaderRenames = applications
          .filter((app) => app.value !== property.name)
          .map((app) => {
            if (!app.scope) {
              return { negations: [] as string[], isBroader: true };
            }
            const [negations = []] = parseScopes(app.scope);
            return { negations, isBroader: negations.length > 0 };
          })
          .filter((entry) => entry.isBroader);

        for (const app of applications) {
          if (hasExactNameMarker(app.value) || app.value !== property.name) {
            continue;
          }
          // Keep language-scoped overrides that restore the original name over an unscoped or negated rename.
          if (app.scope && broaderRenames.length > 0) {
            const [appNegations = [], appPositives = []] = parseScopes(app.scope);
            if (
              appNegations.length === 0 &&
              appPositives.some((lang) =>
                broaderRenames.some((rename) => !rename.negations.includes(lang)),
              )
            ) {
              continue;
            }
          }

          const targetNode = app.decorator.node;
          if (targetNode) {
            if (reportedNodes.has(targetNode)) {
              continue;
            }
            reportedNodes.add(targetNode);
          }

          context.reportDiagnostic({
            target: targetNode ?? property,
            format: { name: app.value },
          });
        }
      },
    };
  },
});
