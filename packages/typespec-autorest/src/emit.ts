import { createTCGCContext } from "@azure-tools/typespec-client-generator-core";
import {
  compilerAssert,
  type EmitContext,
  emitFile,
  getDirectoryPath,
  getNamespaceFullName,
  getRelativePathFromDirectory,
  getService,
  interpolatePath,
  listServices,
  NoTarget,
  type Program,
  reportDeprecated,
  resolvePath,
  sanitizePathSegment,
  type Service,
} from "@typespec/compiler";
import {
  unsafe_mutateSubgraphWithNamespace,
  type unsafe_MutatorWithNamespace,
} from "@typespec/compiler/experimental";
import { resolveInfo } from "@typespec/openapi";
import { getVersioningMutators } from "@typespec/versioning";
import { isMap, isSeq, parseDocument, stringify as stringifyYaml } from "yaml";

import { type AutorestEmitterOptions, getTracer, reportDiagnostic } from "./lib.js";
import {
  type AutorestDocumentEmitterOptions,
  createDocumentProxy,
  getOpenAPIForService,
  sortOpenAPIDocument,
} from "./openapi.js";
import type {
  AutorestEmitterResult,
  AutorestServiceRecord,
  AutorestVersionedServiceRecord,
  ServiceYaml,
  ServiceYamlVersion,
} from "./types.js";
import type { AutorestEmitterContext } from "./utils.js";

/**
 * Extended options specific to the emitting of the typespec-autorest emitter
 */
interface ResolvedAutorestEmitterOptions extends AutorestDocumentEmitterOptions {
  readonly azureResourceProviderFolder?: string;

  /**
   * Set the newline character for emitting files.
   * @default lf
   */
  readonly newLine?: "crlf" | "lf";

  readonly outputDir: string;
  readonly outputFile: string;
  readonly version?: string;

  /**
   * Controls emission of a `service.yaml` manifest at the project root.
   * @default "auto"
   */
  readonly serviceYaml?: "auto" | "always" | "never";
}

const defaultOptions = {
  "output-file": "{emitter-output-dir}/{service-name}/{version-status}/{version}/openapi.json",
  "new-line": "lf",
  "include-x-typespec-name": "never",
  "xml-strategy": "xml-service",
} as const;

export async function $onEmit(context: EmitContext<AutorestEmitterOptions>) {
  const tracer = getTracer(context.program);

  const options = resolveAutorestOptions(
    context.program,
    context.emitterOutputDir,
    context.options,
  );
  tracer.trace("options", JSON.stringify(options, null, 2));

  await emitAllServiceAtAllVersions(context.program, options);
}

export function resolveAutorestOptions(
  program: Program,
  emitterOutputDir: string,
  options: AutorestEmitterOptions,
): ResolvedAutorestEmitterOptions {
  const resolvedOptions = {
    ...defaultOptions,
    ...options,
  };
  const armTypesDir = interpolatePath(
    resolvedOptions["arm-types-dir"] ?? "{project-root}/../../common-types/resource-management",
    {
      "project-root": program.projectRoot,
      "emitter-output-dir": emitterOutputDir,
    },
  );

  // eslint-disable-next-line @typescript-eslint/no-deprecated
  if (resolvedOptions["examples-directory"]) {
    reportDeprecated(
      program,
      `examples-directory option is deprecated use examples-dir instead or remove it if examples are located in {project-root}/examples`,
      NoTarget,
    );
  }

  return {
    outputFile: resolvedOptions["output-file"],
    outputDir: emitterOutputDir,
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    azureResourceProviderFolder: resolvedOptions["azure-resource-provider-folder"],
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    examplesDirectory: resolvedOptions["examples-dir"] ?? resolvedOptions["examples-directory"],
    version: resolvedOptions["version"],
    newLine: resolvedOptions["new-line"],
    omitUnreachableTypes: resolvedOptions["omit-unreachable-types"],
    versionEnumStrategy: resolvedOptions["version-enum-strategy"],
    includeXTypeSpecName: resolvedOptions["include-x-typespec-name"],
    armTypesDir,
    useReadOnlyStatusSchema: resolvedOptions["use-read-only-status-schema"],
    emitLroOptions: resolvedOptions["emit-lro-options"],
    emitCommonTypesSchema: resolvedOptions["emit-common-types-schema"],
    xmlStrategy: resolvedOptions["xml-strategy"],
    outputSplitting: resolvedOptions["output-splitting"],
    skipExampleCopying: resolvedOptions["skip-example-copying"],
    typeNameStrategy: resolvedOptions["type-name-strategy"],
    serviceYaml: resolvedOptions["service-yaml"] ?? "auto",
    examplesFormat: resolvedOptions["examples-format"] ?? "auto",
  };
}

function getEmitterContext(
  program: Program,
  service: Service,
  options: ResolvedAutorestEmitterOptions,
  multiService: boolean = false,
  version?: string,
  versions?: readonly string[],
): AutorestEmitterContext {
  const tcgcSdkContext = createTCGCContext(program, "@azure-tools/typespec-autorest");
  tcgcSdkContext.enableLegacyHierarchyBuilding = true;
  return {
    program,
    outputFile: resolveOutputFile(program, service, multiService, options, version),
    service: service,
    tcgcSdkContext,
    proxy: createDocumentProxy(program, service, options, version),
    version: version,
    versions,
    multiService: multiService,
  };
}

export async function getAllServicesAtAllVersions(
  program: Program,
  options: ResolvedAutorestEmitterOptions,
): Promise<AutorestServiceRecord[]> {
  const services = listServices(program);
  if (services.length === 0) {
    services.push({ type: program.getGlobalNamespaceType() });
  }

  const serviceRecords: AutorestServiceRecord[] = [];
  for (const service of services) {
    const versions = getVersioningMutators(program, service.type);

    if (versions === undefined) {
      const context: AutorestEmitterContext = getEmitterContext(
        program,
        service,
        options,
        services.length > 1,
      );

      const results = await getOpenAPIForService(context, options);
      for (const result of results) {
        const newResult = { ...result };
        newResult.outputFile = resolveOutputFile(
          program,
          service,
          services.length > 1,
          options,
          undefined,
          result.feature,
        );
        serviceRecords.push({
          service,
          versioned: false,
          ...newResult,
        });
      }
    } else if (versions.kind === "transient") {
      const context: AutorestEmitterContext = getEmitterContext(
        program,
        service,
        options,
        services.length > 1,
      );

      const results = await getVersionSnapshotDocument(
        context,
        versions.mutator,
        options,
        services.length > 1,
      );
      for (const result of results) {
        const newResult = { ...result };
        newResult.outputFile = resolveOutputFile(
          program,
          service,
          services.length > 1,
          options,
          undefined,
          result.feature,
        );
        serviceRecords.push({
          service,
          versioned: false,
          ...newResult,
        });
      }
    } else {
      const filteredVersions = versions.snapshots.filter(
        (v) => !options.version || options.version === v.version?.value,
      );

      if (filteredVersions.length === 0 && options.version) {
        reportDiagnostic(program, { code: "no-matching-version-found", target: service.type });
      }
      const serviceRecord: AutorestVersionedServiceRecord = {
        service,
        versioned: true,
        versions: [],
      };
      serviceRecords.push(serviceRecord);

      // The full, unfiltered version order is required to resolve unified examples: `since`
      // selection needs every version even when only a single `--version` is being emitted.
      const versionOrder = versions.snapshots
        .map((snapshot) => snapshot.version?.value)
        .filter((value): value is string => typeof value === "string");

      for (const record of filteredVersions) {
        const context: AutorestEmitterContext = getEmitterContext(
          program,
          service,
          options,
          services.length > 1,
          record.version?.value,
          versionOrder,
        );

        const results = await getVersionSnapshotDocument(
          context,
          record.mutator,
          options,
          services.length > 1,
        );
        for (const result of results) {
          const newResult = { ...result };
          newResult.outputFile = resolveOutputFile(
            program,
            service,
            services.length > 1,
            options,
            record.version!.value,
            result.feature,
          );
          serviceRecord.versions.push({
            ...newResult,
            service,
            version: record.version!.value,
          });
        }
      }
    }
  }

  return serviceRecords;
}

async function getVersionSnapshotDocument(
  context: AutorestEmitterContext,
  mutator: unsafe_MutatorWithNamespace,
  options: ResolvedAutorestEmitterOptions,
  multiService: boolean = false,
) {
  const subgraph = unsafe_mutateSubgraphWithNamespace(
    context.program,
    [mutator],
    context.service.type,
  );

  compilerAssert(subgraph.type.kind === "Namespace", "Should not have mutated to another type");
  const service = getService(context.program, subgraph.type) ?? { type: subgraph.type };
  const newContext: AutorestEmitterContext = getEmitterContext(
    context.program,
    service,
    options,
    multiService,
    context.version,
    context.versions,
  );
  const document = await getOpenAPIForService(newContext, options);

  return document;
}

async function emitAllServiceAtAllVersions(
  program: Program,
  options: ResolvedAutorestEmitterOptions,
) {
  const services = await getAllServicesAtAllVersions(program, options);
  if (program.compilerOptions.dryRun || program.hasError()) {
    return;
  }
  for (const serviceRecord of services) {
    if (serviceRecord.versioned) {
      for (const documentRecord of serviceRecord.versions) {
        await emitOutput(program, documentRecord, options);
      }
    } else {
      await emitOutput(program, serviceRecord, options);
    }
  }

  await emitServiceYaml(program, services, options);
}

/**
 * Emits a `service.yaml` manifest at the project root (next to `tspconfig.yaml`) describing
 * the service's API versions. Whether the file is written depends on the `service-yaml` option:
 * `"auto"` (default) only writes when the file already exists, `"always"` always writes, and
 * `"never"` disables emission.
 *
 * When an existing `service.yaml` is present, its content is updated in place so that comments
 * and any unrelated keys are preserved (see {@link updateServiceYamlDocument}).
 */
async function emitServiceYaml(
  program: Program,
  services: AutorestServiceRecord[],
  options: ResolvedAutorestEmitterOptions,
) {
  const mode = options.serviceYaml ?? "auto";
  if (mode === "never" || services.length === 0) {
    return;
  }

  const path = resolvePath(program.projectRoot, "service.yaml");
  const existingContent = await readFileIfExists(program, path);

  if (mode === "auto" && existingContent === undefined) {
    return;
  }

  if (services.length > 1) {
    reportDiagnostic(program, {
      code: "service-yaml-multiple-services",
      target: NoTarget,
    });
  }

  const manifest = buildServiceYaml(program, services[0]);
  const content =
    existingContent === undefined
      ? stringifyYaml(manifest)
      : updateServiceYamlDocument(existingContent, manifest);

  await emitFile(program, {
    path,
    content,
    newLine: options.newLine,
  });
}

/**
 * Updates the `versions` list of an existing `service.yaml` document while preserving the rest
 * of the file: document-level comments, comments on unrelated keys, and per-version comments.
 *
 * Existing entries are merged rather than replaced:
 * - versions the emitter regenerated are updated in place (keeping their comments/position),
 * - versions the emitter no longer produces but that are *not* TypeSpec-sourced (for example
 *   legacy swagger-only versions that predate the TypeSpec migration) are preserved in place so
 *   hand-authored or migrated history is not lost,
 * - versions marked `source: typespec` that the emitter no longer produces are removed, since a
 *   stale TypeSpec entry would otherwise linger after the version is dropped from the spec, and
 * - versions the emitter produced that are not yet present are appended in the generated order.
 */
function updateServiceYamlDocument(existing: string, manifest: ServiceYaml): string {
  const doc = parseDocument(existing);
  const seq = doc.get("versions");

  if (!isSeq(seq)) {
    doc.set("versions", manifest.versions);
    return doc.toString();
  }

  const manifestByVersion = new Map<string, ServiceYamlVersion>();
  for (const version of manifest.versions) {
    manifestByVersion.set(version.version, version);
  }

  const seen = new Set<string>();
  const merged: (typeof seq.items)[number][] = [];

  for (const item of seq.items) {
    if (isMap(item)) {
      const version = item.get("version");
      if (typeof version === "string") {
        const regenerated = manifestByVersion.get(version);
        if (regenerated !== undefined) {
          // Update regenerated versions in place, keeping their comments and position.
          seen.add(version);
          item.set("source", regenerated.source);
          item.set("swagger-files", regenerated["swagger-files"]);
        } else if (item.get("source") === "typespec") {
          // This version claims to be TypeSpec-generated but the emitter no longer produces it,
          // so it is stale and must be dropped.
          continue;
        }
        // Any other existing entry (e.g. a legacy swagger-only version) is preserved as-is.
      }
    }
    merged.push(item);
  }

  // Append versions produced by the emitter that were not already present.
  for (const version of manifest.versions) {
    if (!seen.has(version.version)) {
      merged.push(doc.createNode(version));
    }
  }

  seq.items = merged;
  return doc.toString();
}

function buildServiceYaml(program: Program, serviceRecord: AutorestServiceRecord): ServiceYaml {
  const versions = new Map<string, ServiceYamlVersion>();

  const addFile = (version: string, outputFile: string) => {
    const absoluteOutput = resolvePath(program.projectRoot, outputFile);
    const relativePath = getRelativePathFromDirectory(program.projectRoot, absoluteOutput, false);
    let entry = versions.get(version);
    if (entry === undefined) {
      entry = { version, source: "typespec", "swagger-files": [] };
      versions.set(version, entry);
    }
    if (!entry["swagger-files"].includes(relativePath)) {
      entry["swagger-files"].push(relativePath);
    }
  };

  if (serviceRecord.versioned) {
    for (const documentRecord of serviceRecord.versions) {
      addFile(documentRecord.version, documentRecord.outputFile);
    }
  } else {
    const version = resolveInfo(program, serviceRecord.service.type)?.version;
    if (version !== undefined) {
      addFile(version, serviceRecord.outputFile);
    }
  }

  return { versions: [...versions.values()] };
}

async function readFileIfExists(program: Program, path: string): Promise<string | undefined> {
  try {
    const file = await program.host.readFile(path);
    return file.text;
  } catch {
    return undefined;
  }
}

async function emitOutput(
  program: Program,
  result: AutorestEmitterResult,
  options: ResolvedAutorestEmitterOptions,
) {
  const currentFeature = result.feature;
  if (currentFeature !== undefined && result.context.proxy !== undefined)
    result.context.proxy.setCurrentFeature(currentFeature);
  const sortedDocument = sortOpenAPIDocument(result.document);

  // Write out the OpenAPI document to the output path
  await emitFile(program, {
    path: result.outputFile,
    content: prettierOutput(JSON.stringify(sortedDocument, null, 2)),
    newLine: options.newLine,
  });

  // Copy examples to the output directory. Examples materialized from the unified `examples.yaml`
  // format are always written, since there is no on-disk source file to reference instead.
  if (
    result.operationExamples.length > 0 &&
    (!options.skipExampleCopying || result.examplesGenerated)
  ) {
    const examplesPath = resolvePath(getDirectoryPath(result.outputFile), "examples");
    await program.host.mkdirp(examplesPath);
    for (const { examples } of result.operationExamples) {
      if (examples) {
        for (const { relativePath, file } of Object.values(examples)) {
          await emitFile(program, {
            path: resolvePath(examplesPath, relativePath),
            content: file.text,
            newLine: options.newLine,
          });
        }
      }
    }
  }
}
function prettierOutput(output: string) {
  return output + "\n";
}

export function resolveOutputFile(
  program: Program,
  service: Service,
  multipleServices: boolean,
  options: ResolvedAutorestEmitterOptions,
  version?: string,
  feature?: string,
): string {
  const azureResourceProviderFolder = options.azureResourceProviderFolder;
  const info = resolveInfo(program, service.type);
  version = version ?? info?.version;
  const interpolated = interpolatePath(options.outputFile, {
    "azure-resource-provider-folder": azureResourceProviderFolder,
    "service-name":
      multipleServices || azureResourceProviderFolder
        ? sanitizePathSegment(getNamespaceFullName(service.type))
        : undefined,
    "version-status": version && (version.includes("preview") ? "preview" : "stable"),
    version: version && sanitizePathSegment(version),
    feature,
  });

  return resolvePath(options.outputDir, interpolated);
}
