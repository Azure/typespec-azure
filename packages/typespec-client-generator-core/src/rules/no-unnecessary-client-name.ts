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
    // A single @clientName AST node can be shared across cloned or spread properties
    // (e.g. `model Base { @clientName("value", "python") value: string }` + `model Derived is Base`
    // with `@@clientName(Derived.value, "derivedValue")`). Collect candidates during traversal and
    // report in `exit()` only if no copy needs the decorator.
    type DecoratorNode = NonNullable<DecoratorApplication["node"]>;
    const necessaryNodes = new Set<DecoratorNode>();
    const candidateDiagnostics = new Map<DecoratorNode, string>();

    return {
      // Scoped to ModelProperty (model properties and operation parameters) to match the original
      // XmsClientName Swagger validator without expanding to models, operations, enums, or unions.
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

        // Conservatively retain overrides on @renamedFrom properties: e.g.
        // `@renamedFrom(Versions.v2, "oldName") @clientName("name") name: string` keeps the v1
        // SDK name as `name` instead of falling back to `oldName`.
        if (getRenamedFrom(context.program, property)?.some((r) => r.oldName !== property.name)) {
          for (const app of applications) {
            if (app.decorator.node) {
              necessaryNodes.add(app.decorator.node);
            }
          }
          return;
        }

        // Track competing renames on the same property so restoring overrides are not flagged:
        // - `hasOtherRename`: any other rename (e.g. `@clientName("widgetName")` or
        //   `@clientName("widgetName", "!java")`) that a scoped `@clientName("name", "python")`
        //   may be overriding back to the original name.
        // - `hasOtherBroaderRename`: an unscoped or negated rename that an unscoped
        //   `@clientName("name")` may be overriding back to the original name.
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
          const targetNode = app.decorator.node;
          // Preserve real renames, case-only renames (e.g. "Foo" on `foo`), and `exact("foo")`.
          if (hasExactNameMarker(app.value) || app.value !== property.name) {
            if (targetNode) {
              necessaryNodes.add(targetNode);
            }
            continue;
          }
          // Skip decorators copied onto a differently named synthesized property, such as ARM
          // `@key("updateRunName") name: string` with `@@clientName(UpdateRun.name, "updateRunName")`,
          // where the generated `updateRunName` path parameter inherits `UpdateRun.name`'s decorator.
          if (targetNode?.kind === SyntaxKind.AugmentDecoratorStatement) {
            const resolved = ignoreDiagnostics(
              (context.program.checker as any).resolveTypeReference(targetNode.targetType),
            ) as { kind?: string; name?: string } | undefined;
            if (resolved?.kind === "ModelProperty" && resolved.name !== property.name) {
              necessaryNodes.add(targetNode);
              continue;
            }
          } else if (
            targetNode?.kind === SyntaxKind.DecoratorExpression &&
            targetNode.parent?.kind === SyntaxKind.ModelProperty &&
            targetNode.parent.id.sv !== property.name
          ) {
            necessaryNodes.add(targetNode);
            continue;
          }
          // Conservatively keep overrides that may restore the original name over a competing rename.
          if (app.scope ? hasOtherRename : hasOtherBroaderRename) {
            if (targetNode) {
              necessaryNodes.add(targetNode);
            }
            continue;
          }

          if (targetNode) {
            if (!candidateDiagnostics.has(targetNode)) {
              candidateDiagnostics.set(targetNode, app.value);
            }
          } else {
            context.reportDiagnostic({
              target: property,
              format: { name: app.value },
            });
          }
        }
      },
      exit() {
        for (const [node, name] of candidateDiagnostics) {
          if (!necessaryNodes.has(node)) {
            context.reportDiagnostic({
              target: node,
              format: { name },
            });
          }
        }
      },
    };
  },
});
