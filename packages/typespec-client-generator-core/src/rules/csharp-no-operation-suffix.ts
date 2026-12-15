import {
  type Model,
  createRule,
  fileRef,
  getLocationContext,
  isTemplateDeclarationOrInstance,
  listServices,
  paramMessage,
} from "@typespec/compiler";
import { getVersions } from "@typespec/versioning";
import { createTCGCContext } from "../context.js";
import { getAccessOverride } from "../decorators.js";
import type { SdkModelType } from "../interfaces.js";
import {
  clientLocationKey,
  hasExplicitClient,
  listScopedDecoratorData,
} from "../internal-utils.js";
import { getLibraryName, isExactClientName } from "../public-utils.js";
import { getAllModels, handleAllTypes } from "../types.js";

const dataPlaneEmitters = new Set([
  "@typespec/http-client-csharp",
  "@azure-typespec/http-client-csharp",
]);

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
    default: paramMessage`The C# model for '${"name"}' ends in 'Operation', a suffix reserved for operation objects. Choose a name that describes the model's role, check it for collisions in the generated C# namespace, and apply it with a C#-scoped @clientName without changing the wire contract.`,
  },
  create(context) {
    const { program } = context;
    const configuredEmitters = program.compilerOptions.noEmit
      ? (program.compilerOptions.emit ?? []).map((name) => ({
          name,
          options: program.compilerOptions.options?.[name] ?? {},
        }))
      : program.emitters.map(({ metadata, options }) => ({ name: metadata.name, options }));
    const emitter = configuredEmitters.find(
      ({ name, options }) =>
        name !== undefined &&
        dataPlaneEmitters.has(name) &&
        options["api-version"] === undefined &&
        options["sdk-context-options"] === undefined &&
        options["generator-name"] === undefined &&
        options["plugins"] === undefined &&
        options["emitter-extension-path"] === undefined &&
        options["use-client-name-for-friendly-name-source"] === undefined,
    );
    if (!emitter) return {};
    const services = listServices(program);
    if (services.length !== 1 || getVersions(program, services[0].type)[1] !== undefined) return {};

    const tcgc = createTCGCContext(program, emitter.name, { mutateNamespace: false });
    if (hasExplicitClient(tcgc) || listScopedDecoratorData(tcgc, clientLocationKey).size !== 0) {
      return {};
    }
    tcgc.generateConvenienceMethods = emitter.options["generate-convenience-methods"] !== false;
    tcgc.generateProtocolMethods = emitter.options["generate-protocol-methods"] !== false;
    tcgc.enableLegacyHierarchyBuilding = true;
    tcgc.flattenUnionAsEnum = true;
    const keepAll = emitter.options["unreferenced-types-handling"] === "keepAll";
    let models: SdkModelType[] | undefined;

    return {
      model(model: Model) {
        if (
          !model.name ||
          model.baseModel ||
          isTemplateDeclarationOrInstance(model) ||
          getLocationContext(program, model).type !== "project" ||
          !endsWithOperation(getLibraryName(tcgc, model), isExactClientName(tcgc, model))
        ) {
          return;
        }

        const access = getAccessOverride(tcgc, model);
        // Explicit public access is a keep root. With keepAll, a model with no
        // override retains the generator's default public access.
        if (access !== "public" && !(keepAll && access === undefined)) return;

        if (!models) {
          const [, diagnostics] = handleAllTypes(tcgc);
          models = diagnostics.some(({ severity }) => severity === "error")
            ? []
            : getAllModels(tcgc).filter((type) => type.kind === "model");
        }
        const projected = models.find((type) => type.__raw === model);
        if (
          !projected ||
          projected.external ||
          projected.baseModel ||
          projected.isGeneratedName ||
          !endsWithOperation(projected.name, projected.isExactName) ||
          // The emitter can append a number to duplicate model names.
          models.some((other) => other !== projected && other.name === projected.name)
        ) {
          return;
        }
        context.reportDiagnostic({ target: model, format: { name: model.name } });
      },
    };
  },
});
