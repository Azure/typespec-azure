import {
  createRule,
  fileRef,
  getNamespaceFullName,
  ignoreDiagnostics,
  paramMessage,
  type DecoratorApplication,
} from "@typespec/compiler";
import { SyntaxKind } from "@typespec/compiler/ast";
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

        const hasOtherRename = applications.some((app) => app.value !== property.name);
        const hasOtherBroaderRename = applications.some((app) => {
          if (app.value === property.name) {
            return false;
          }
          if (!app.scope) {
            return true;
          }
          const [negations = []] = parseScopes(app.scope);
          return negations.length > 0;
        });

        for (const app of applications) {
          if (hasExactNameMarker(app.value) || app.value !== property.name) {
            continue;
          }
          // Skip decorators copied from a differently named property (e.g. ARM @key path
          // parameters) so they are checked only against their original property name.
          const targetNode = app.decorator.node;
          if (targetNode?.kind === SyntaxKind.AugmentDecoratorStatement) {
            const resolved = ignoreDiagnostics(
              (context.program.checker as any).resolveTypeReference(targetNode.targetType),
            ) as { kind?: string; name?: string } | undefined;
            if (resolved?.kind === "ModelProperty" && resolved.name !== property.name) {
              continue;
            }
          } else if (
            targetNode?.kind === SyntaxKind.DecoratorExpression &&
            targetNode.parent?.kind === SyntaxKind.ModelProperty &&
            targetNode.parent.id.sv !== property.name
          ) {
            continue;
          }
          // Conservatively keep overrides that may restore the original name over another rename.
          if (app.scope ? hasOtherRename : hasOtherBroaderRename) {
            continue;
          }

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
