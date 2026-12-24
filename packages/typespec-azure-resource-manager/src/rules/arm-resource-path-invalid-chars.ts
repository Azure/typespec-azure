import {
  type DiagnosticTarget,
  type Interface,
  type Model,
  type ModelProperty,
  type Namespace,
  type Operation,
  type Program,
  createRule,
  fileRef,
  getLocationContext,
  paramMessage,
} from "@typespec/compiler";
import { getAllHttpServices } from "@typespec/http";
import { getSegment } from "@typespec/rest";
import { resolveArmResources } from "../resource.js";
import { getDecoratorParam, isInternalTypeSpec, isResource, isValidKey } from "./utils.js";

export const armResourcePathInvalidCharsRule = createRule({
  name: "arm-resource-path-segment-invalid-chars",
  docs: fileRef.fromPackageRoot("src/rules/arm-resource-path-segment-invalid-chars.md"),
  severity: "warning",
  description: "Arm resource name must contain only alphanumeric characters.",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-resource-path-segment-invalid-chars",
  messages: {
    default: paramMessage`'${"segment"}' is an invalid path segment. Segments may start with a separator must consist of alphanumeric characters or dashes, starting with a lower case letter.`,
  },
  create(context) {
    return {
      root: () => {
        const program = context.program;
        const reportedModelSegments = new Set<string>();
        const checkedModels = new Set<Model>();

        function checkResourceModel(model: Model) {
          if (checkedModels.has(model) || isInternalTypeSpec(program, model)) {
            return;
          }
          checkedModels.add(model);

          const nameProperty = model.properties.get("name");
          if (nameProperty === undefined) {
            return;
          }

          const segment = getSegment(program, nameProperty);
          if (segment !== undefined && !isValidPathSegment(segment, "/")) {
            const target = resolveSegmentTarget(program, model, nameProperty);
            if (target !== undefined) {
              context.reportDiagnostic({
                format: { segment },
                target,
              });
              reportedModelSegments.add(segment.startsWith("/") ? segment.slice(1) : segment);
            }
          }
        }

        const resolved = resolveArmResources(program);
        for (const resource of resolved.resources ?? []) {
          checkResourceModel(resource.type);
        }

        // Also check resource models without operations or outside resolveArmResources (e.g., standalone models).
        function visitNamespace(namespace: Namespace) {
          if (isInternalTypeSpec(program, namespace)) {
            return;
          }
          for (const model of namespace.models.values()) {
            if (isResource(model)) {
              checkResourceModel(model);
            }
          }
          for (const child of namespace.namespaces.values()) {
            visitNamespace(child);
          }
        }
        visitNamespace(program.getGlobalNamespaceType());

        const [services] = getAllHttpServices(program);
        const reportedOperationSegments = new Map<DiagnosticTarget, Set<string>>();

        for (const service of services) {
          for (const httpOp of service.operations) {
            const target = resolveOperationTarget(program, httpOp.operation);
            if (target === undefined || isInternalTypeSpec(program, target)) {
              continue;
            }

            const segments = httpOp.path.split("/").filter(Boolean);
            for (let i = 0; i < segments.length; i++) {
              const segment = segments[i];
              if (segment.startsWith("{") && segment.endsWith("}")) {
                continue;
              }
              if (i > 0 && segments[i - 1].toLowerCase() === "providers") {
                continue;
              }
              if (reportedModelSegments.has(segment) || isValidKey(segment)) {
                continue;
              }

              let seen = reportedOperationSegments.get(target);
              if (seen === undefined) {
                seen = new Set<string>();
                reportedOperationSegments.set(target, seen);
              }
              if (seen.has(segment)) {
                continue;
              }
              seen.add(segment);

              context.reportDiagnostic({
                format: { segment },
                target,
              });
            }
          }
        }
      },
    };
  },
});

function resolveSegmentTarget(
  program: Program,
  model: Model,
  nameProperty: ModelProperty,
): DiagnosticTarget | undefined {
  const decoratorArg = getDecoratorParam(nameProperty, "segment")?.node;
  if (decoratorArg !== undefined && getLocationContext(program, decoratorArg).type === "project") {
    return decoratorArg;
  }
  if (getLocationContext(program, nameProperty).type === "project") {
    return nameProperty;
  }
  if (getLocationContext(program, model).type === "project") {
    return model;
  }
  return undefined;
}

function resolveOperationTarget(
  program: Program,
  operation: Operation,
): Operation | Interface | undefined {
  if (getLocationContext(program, operation).type === "project") {
    return operation;
  }
  if (
    operation.interface !== undefined &&
    getLocationContext(program, operation.interface).type === "project"
  ) {
    return operation.interface;
  }
  return undefined;
}

function isValidPathSegment(path: string, separator: string): boolean {
  if (path.startsWith(separator)) path = path.replace(separator, "");
  return isValidKey(path);
}
