import type { ResolvedResource } from "@azure-tools/typespec-azure-resource-manager";
import {
  createDiagnosticCollector,
  getNamespaceFullName,
  ignoreDiagnostics,
  listServices,
  type Diagnostic,
  type Namespace,
} from "@typespec/compiler";
import { unsafe_Realm } from "@typespec/compiler/experimental";
import { getAllVersions } from "@typespec/versioning";

import { prepareClientAndOperationCache } from "./cache.js";
import { createSdkClientType } from "./clients.js";
import { listClients } from "./decorators.js";
import type {
  SdkClientType,
  SdkEnumType,
  SdkModelType,
  SdkNamespace,
  SdkNullableType,
  SdkPackage,
  SdkResourceProviderMetadata,
  SdkServiceOperation,
  SdkType,
  SdkUnionType,
  TCGCContext,
} from "./interfaces.js";
import {
  filterApiVersionsWithDecorators,
  getActualClientType,
  getTypeDecorators,
} from "./internal-utils.js";
import { getLicenseInfo } from "./license.js";
import { getCrossLanguagePackageId, getNamespaceFromType } from "./public-utils.js";
import { getAllReferencedTypes, handleAllTypes } from "./types.js";

export async function createSdkPackage<TServiceOperation extends SdkServiceOperation>(
  context: TCGCContext,
): Promise<[SdkPackage<TServiceOperation>, readonly Diagnostic[]]> {
  const diagnostics = createDiagnosticCollector();
  populateApiVersionInformation(context);
  diagnostics.pipe(handleAllTypes(context));
  const crossLanguagePackageId = diagnostics.pipe(getCrossLanguagePackageId(context));
  const allReferencedTypes = getAllReferencedTypes(context);
  const versions = context.getPackageVersions();

  // Create apiVersions map for multiple services
  const apiVersionsMap = new Map<string, string>();
  for (const [namespace, versionList] of versions.entries()) {
    const fullName = getNamespaceFullName(namespace);
    const latestVersion = versionList.at(-1);
    if (latestVersion) {
      // When apiVersion config is "all" for single service, store "all" in the map as well
      const versionValue =
        context.apiVersion === "all" && versions.size === 1 ? "all" : latestVersion;
      apiVersionsMap.set(fullName, versionValue);
    }
  }

  const resourceProviders = await resolveResourceProvidersMetadata(context, apiVersionsMap);

  const sdkPackage: SdkPackage<TServiceOperation> = {
    clients: listClients(context).map((c) => diagnostics.pipe(createSdkClientType(context, c))),
    models: allReferencedTypes.filter((x): x is SdkModelType => x.kind === "model"),
    enums: allReferencedTypes.filter((x): x is SdkEnumType => x.kind === "enum"),
    unions: allReferencedTypes.filter(
      (x): x is SdkUnionType | SdkNullableType => x.kind === "union" || x.kind === "nullable",
    ),
    crossLanguagePackageId,
    crossLanguageVersion: "", // Placeholder, computed after package is fully built
    namespaces: [],
    licenseInfo: getLicenseInfo(context),
    metadata: {
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      apiVersion:
        context.apiVersion === "all" && versions.size === 1
          ? "all"
          : versions.size === 1
            ? [...versions.values()][0].at(-1)
            : undefined,
      apiVersions: apiVersionsMap,
      ...(resourceProviders ? { resourceProviders } : {}),
    },
  };
  organizeNamespaces(context, sdkPackage);

  // Compute cross-language version hash from source files
  sdkPackage.crossLanguageVersion = await computeCrossLanguageVersion(context);

  return diagnostics.wrap(sdkPackage);
}

function compareOrdinal(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function hasResourceOperations(resource: ResolvedResource): boolean {
  const { lifecycle, lists, actions } = resource.operations;
  return Boolean(
    Object.values(lifecycle).some((ops) => ops && ops.length > 0) ||
    lists.length > 0 ||
    actions.length > 0 ||
    (resource.associatedOperations && resource.associatedOperations.length > 0),
  );
}

async function resolveResourceProvidersMetadata(
  context: TCGCContext,
  apiVersionsMap: Map<string, string>,
): Promise<SdkResourceProviderMetadata[] | undefined> {
  if (!context.arm) {
    return undefined;
  }

  let armLib: typeof import("@azure-tools/typespec-azure-resource-manager");
  try {
    armLib = await import("@azure-tools/typespec-azure-resource-manager");
  } catch {
    return undefined;
  }

  // resolveArmResources requires unmutated service namespaces and their original Version objects.
  const originalServicesByFullName = new Map<string, Namespace>();
  for (const service of listServices(context.program)) {
    if (!unsafe_Realm.realmForType.has(service.type)) {
      originalServicesByFullName.set(getNamespaceFullName(service.type), service.type);
    }
  }

  const grouped = new Map<
    string,
    { providerNamespace: string; apiVersion?: string; resourceTypes: Set<string> }
  >();

  const ensureGroup = (providerNamespace: string, apiVersion?: string) => {
    const key = `${providerNamespace}\0${apiVersion ?? ""}`;
    let entry = grouped.get(key);
    if (!entry) {
      entry = { providerNamespace, apiVersion, resourceTypes: new Set<string>() };
      grouped.set(key, entry);
    }
    return entry;
  };

  for (const serviceNs of context.getPackageVersions().keys()) {
    const fullName = getNamespaceFullName(serviceNs);
    const originalNs = !unsafe_Realm.realmForType.has(serviceNs)
      ? serviceNs
      : originalServicesByFullName.get(fullName);
    if (!originalNs || !armLib.isArmProviderNamespace(context.program, originalNs)) {
      continue;
    }

    const providerNamespace = armLib.getArmProviderNamespace(context.program, originalNs);
    if (!providerNamespace) {
      continue;
    }

    const apiVersion = apiVersionsMap.get(fullName);
    ensureGroup(providerNamespace, apiVersion);

    let provider;
    if (apiVersion !== undefined && apiVersion !== "all") {
      const exactVersion = getAllVersions(context.program, originalNs)?.find(
        (v) => v.value === apiVersion,
      );
      if (exactVersion) {
        provider = armLib.resolveArmResources(context.program, {
          serviceVersions: [{ namespace: originalNs, version: exactVersion }],
        });
      }
    } else if (armLib.resolveProviderNamespace(context.program) === originalNs) {
      provider = armLib.resolveArmResources(context.program);
    }

    for (const resource of provider?.resources ?? []) {
      if (!hasResourceOperations(resource)) {
        continue;
      }
      const resourceProvider = resource.resourceType.provider || providerNamespace;
      const resourceType = resource.resourceType.types.join("/");
      if (!resourceProvider || !resourceType) {
        continue;
      }
      ensureGroup(resourceProvider, apiVersion).resourceTypes.add(resourceType);
    }
  }

  if (grouped.size === 0) {
    return undefined;
  }

  return [...grouped.values()]
    .sort(
      (a, b) =>
        compareOrdinal(a.providerNamespace, b.providerNamespace) ||
        compareOrdinal(a.apiVersion ?? "", b.apiVersion ?? ""),
    )
    .map(({ providerNamespace, apiVersion, resourceTypes }) => ({
      providerNamespace,
      ...(apiVersion !== undefined ? { apiVersion } : {}),
      resourceTypes: [...resourceTypes].sort(compareOrdinal),
    }));
}

function organizeNamespaces<TServiceOperation extends SdkServiceOperation>(
  context: TCGCContext,
  sdkPackage: SdkPackage<TServiceOperation>,
) {
  const clients = [...sdkPackage.clients];
  let clientIdx = 0;
  while (clientIdx < clients.length) {
    const client = clients[clientIdx++];
    getSdkNamespace(context, sdkPackage, client).clients.push(client);
    if (client.children && client.children.length > 0) {
      clients.push(...client.children);
    }
  }
  for (const model of sdkPackage.models) {
    getSdkNamespace(context, sdkPackage, model).models.push(model);
  }
  for (const enumType of sdkPackage.enums) {
    getSdkNamespace(context, sdkPackage, enumType).enums.push(enumType);
  }
  for (const unionType of sdkPackage.unions) {
    getSdkNamespace(context, sdkPackage, unionType).unions.push(unionType);
  }
}

function getSdkNamespace<TServiceOperation extends SdkServiceOperation>(
  context: TCGCContext,
  sdkPackage: SdkPackage<TServiceOperation>,
  type: SdkType | SdkClientType<TServiceOperation>,
) {
  if (!("namespace" in type)) {
    return sdkPackage;
  }

  const namespace = type.namespace;
  const segments = namespace.split(".");
  let current: SdkPackage<TServiceOperation> | SdkNamespace<TServiceOperation> = sdkPackage;
  let fullName = "";
  for (const segment of segments) {
    fullName = fullName === "" ? segment : `${fullName}.${segment}`;
    const ns: SdkNamespace<TServiceOperation> | undefined = current.namespaces.find(
      (ns) => ns.name === segment,
    );
    if (ns === undefined) {
      const rawNamespace = getNamespaceFromType(type.__raw);
      const newNs = {
        __raw: rawNamespace,
        name: segment,
        fullName,
        clients: [],
        models: [],
        enums: [],
        unions: [],
        namespaces: [],
        decorators: rawNamespace ? ignoreDiagnostics(getTypeDecorators(context, rawNamespace)) : [],
      };
      current.namespaces.push(newNs);
      current = newNs;
    } else {
      current = ns;
    }
  }
  return current;
}

function populateApiVersionInformation(context: TCGCContext): void {
  if (context.__rawClientsCache === undefined) {
    prepareClientAndOperationCache(context);
  }

  // Get the package versions map once (this handles both single and multi-service scenarios)
  const packageVersions = context.getPackageVersions();

  for (const client of context.__rawClientsCache!.values()) {
    const clientType = getActualClientType(client);

    // Multiple service case. Set empty result.
    if (client.services.length > 1) {
      context.setApiVersionsForType(clientType, []);
      context.__clientApiVersionDefaultValueCache.set(client, undefined);
    } else {
      const versions = filterApiVersionsWithDecorators(
        context,
        clientType,
        packageVersions.get(client.services[0]) || [],
      );
      context.setApiVersionsForType(clientType, versions);

      context.__clientApiVersionDefaultValueCache.set(client, versions[versions.length - 1]);
    }
  }
}

/**
 * Computes a cross-language version hash from all API-affecting elements in the package.
 * The hash is a SHA256 digest truncated to 12 hex characters.
 *
 * Creates a normalized API snapshot capturing:
 * - Clients, methods, and parameters (with optionality and types)
 * - Models and properties (with optionality and types)
 * - Enums and their values
 * - Unions
 * - HTTP operation details (verb, path, parameter locations)
 */
async function computeCrossLanguageVersion(context: TCGCContext): Promise<string> {
  // Concatenate all source file contents
  const content = [...context.program.sourceFiles.values()]
    .filter((script) => {
      const locationContext = context.program.getSourceFileLocationContext(script.file);
      return locationContext.type === "project";
    })
    .map((script) => script.file.text)
    .join("");

  // Hash the combined content using Web Crypto API (browser-compatible)
  const encoded = new TextEncoder().encode(content);
  const hashBuffer = await globalThis.crypto.subtle.digest("SHA-256", encoded);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hex = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex.substring(0, 12);
}
