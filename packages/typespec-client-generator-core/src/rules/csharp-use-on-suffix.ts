import { createRule, fileRef, paramMessage, type ModelProperty } from "@typespec/compiler";
import { createTCGCContext } from "../context.js";
import type { SdkModelPropertyTypeBase } from "../interfaces.js";
import { createSdkPackage } from "../package.js";

export const csharpUseOnSuffixRule = createRule({
  name: "csharp-use-on-suffix",
  description:
    "Timestamp properties and parameters should end with 'On' (or 'At' for AI libraries) for C# SDKs.",
  severity: "warning",
  async: true,
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/csharp-use-on-suffix",
  docs: fileRef.fromPackageRoot("src/rules/csharp-use-on-suffix.md"),
  defaultOptions: { suffix: "On" as "On" | "At" },
  optionSchema: {
    type: "object",
    properties: {
      suffix: {
        type: "string",
        enum: ["On", "At"],
        description: "The required timestamp suffix. Use At for .NET SDK libraries under sdk/ai.",
      },
    },
    additionalProperties: false,
  },
  messages: {
    default: paramMessage`Timestamp property or parameter '${"propertyName"}' should end with '${"suffix"}' for C#. Choose a meaningful name such as 'Created${"suffix"}', 'Updated${"suffix"}', 'Started${"suffix"}', or 'Expires${"suffix"}'. Use a C#-scoped @clientName override to preserve the wire name.`,
  },
  create(context) {
    const { suffix } = context.options;
    const tcgcContext = createTCGCContext(context.program, "@azure-tools/typespec-csharp", {
      mutateNamespace: false,
    });
    const reportedNames = new Map<ModelProperty["node"], Set<string>>();

    function checkProperty(property: SdkModelPropertyTypeBase) {
      const target = property.__raw;
      if (!target?.node || property.access !== "public") return;

      const type = property.type.kind === "nullable" ? property.type.type : property.type;
      if (
        type.external ||
        (type.kind !== "utcDateTime" && type.kind !== "offsetDateTime") ||
        property.name.endsWith(suffix)
      ) {
        return;
      }

      // Spread, inheritance, and parameter copies can share the same source declaration.
      const names = reportedNames.get(target.node) ?? new Set<string>();
      if (names.has(property.name)) return;
      names.add(property.name);
      reportedNames.set(target.node, names);

      context.reportDiagnostic({
        target,
        format: { propertyName: property.name, suffix },
      });
    }

    return {
      async exit() {
        // Use the effective C# SDK surface, including access, scope, and alternate types.
        // SDK-generation diagnostics are not diagnostics of this naming rule.
        const [sdkPackage] = await createSdkPackage(tcgcContext);
        for (const model of sdkPackage.models) {
          if (model.access !== "public" || model.external) continue;
          for (const property of model.properties) checkProperty(property);
        }

        const clients = [...sdkPackage.clients];
        for (let i = 0; i < clients.length; i++) {
          const client = clients[i];
          clients.push(...(client.children ?? []));
          for (const parameter of client.clientInitialization.parameters) checkProperty(parameter);
          for (const method of client.methods) {
            if (method.access !== "public" || !method.generateConvenient) {
              continue;
            }
            for (const parameter of method.parameters) checkProperty(parameter);
          }
        }
      },
    };
  },
});
