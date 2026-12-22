import { getAllProperties } from "@azure-tools/typespec-azure-core";
import {
  $tag,
  type ArrayModelType,
  getProperty as compilerGetProperty,
  type DecoratorContext,
  type Enum,
  type EnumMember,
  getKeyName,
  getNamespaceFullName,
  getTags,
  type Interface,
  isArrayModelType,
  isGlobalNamespace,
  isNeverType,
  isTemplateDeclaration,
  isTemplateDeclarationOrInstance,
  isTemplateInstance,
  type Model,
  type ModelProperty,
  type Namespace,
  NoTarget,
  type Operation,
  type Program,
  type Type,
} from "@typespec/compiler";
import { unsafe_mutateSubgraphWithNamespace, unsafe_Realm } from "@typespec/compiler/experimental";
import { useStateMap } from "@typespec/compiler/utils";
import { getHttpOperation, isPathParam } from "@typespec/http";
import { $autoRoute, getParentResource, getSegment } from "@typespec/rest";
import { getAllVersions, getVersioningMutators, type Version } from "@typespec/versioning";
import { camelCase, pascalCase } from "change-case";

import type {
  ArmFeatureFileOptions,
  ArmProviderNameValueDecorator,
  ArmResourceOperationsDecorator,
  ArmVirtualResourceDecorator,
  ExtensionResourceDecorator,
  FeatureFileDecorator,
  FeatureFileOptionsDecorator,
  FeatureFilesDecorator,
  IdentifiersDecorator,
  LocationResourceDecorator,
  ResourceBaseTypeDecorator,
  ResourceGroupResourceDecorator,
  ResourceOperationOptions,
  SingletonDecorator,
  SubscriptionResourceDecorator,
  TenantResourceDecorator,
} from "../generated-defs/Azure.ResourceManager.js";
import type {
  ArmExternalTypeDecorator,
  ArmFeatureOptions,
  CustomAzureResourceDecorator,
  CustomResourceOptions,
  FeatureDecorator,
  FeatureOptionsDecorator,
  FeaturesDecorator,
  NonStandardResourceDecorator,
  NonStandardResourceOptions,
} from "../generated-defs/Azure.ResourceManager.Legacy.js";
import { reportDiagnostic } from "./lib.js";
import {
  getArmProviderNamespace,
  isArmLibraryNamespace,
  isArmProviderNamespace,
  resolveProviderNamespace,
} from "./namespace.js";
import {
  type ArmLifecycleOperationKind,
  type ArmOperationIdentifier,
  type ArmOperationKind,
  type ArmResolvedOperationsForResource,
  type ArmResourceLifecycleOperations,
  type ArmResourceOperation,
  type ArmResourceOperations,
  getArmResourceOperationData,
  getArmResourceOperationList,
  isProviderOperation,
  resolveResourceOperations,
} from "./operations.js";
import {
  getArmResource,
  listArmResources,
  registerArmResource,
  registerNonStandardResource,
} from "./private.decorators.js";
import {
  evaluateResourceNameExpression,
  getResourceNameExpression,
  getResourceNameExpressionModels,
  type ResourceNameExpression,
} from "./resource-name.js";
import { ArmStateKeys } from "./state.js";
import { normalizeArmResourcePath } from "./utils.js";

export type ArmResourceKind =
  | "Tracked"
  | "Proxy"
  | "Extension"
  | "Virtual"
  | "Custom"
  | "BuiltIn"
  | "Generic";

/**
 * The base details for all kinds of resources
 *
 * @interface
 */
export interface ArmResourceDetailsBase {
  /**
   * The name of the resource.
   */
  name: string;
  /** The category of resource */
  kind: ArmResourceKind;
  /** The RP namespace */
  armProviderNamespace: string;
  /** The name parameter for the resource */
  keyName?: string;
  /** The type name / collection name of the resource */
  collectionName?: string;
  /** A reference to the TypeSpec type */
  typespecType: Model;
}

export const [isArmExternalType, setArmExternalType] = useStateMap<Model, boolean>(
  ArmStateKeys.armExternalType,
);

export const $armExternalType: ArmExternalTypeDecorator = (
  context: DecoratorContext,
  entity: Model,
) => {
  const { program } = context;
  if (isTemplateDeclaration(entity)) return;
  setArmExternalType(program, entity, true);
};

/** Details for RP resources */
export interface ArmResourceDetails extends ArmResourceDetailsBase {
  /** The set of lifecycle operations and actions for the resource */
  operations: ArmResourceOperations;
  /** RPaaS-specific value for resource type */
  resourceTypePath?: string;
}

/** Representation of a resource used but not provided by the RP */
export interface ArmVirtualResourceDetails {
  /** The base kind for resources not provided by RPs */
  kind: "Virtual";
  /** The provider namespace for the provider of this resource */
  provider?: string;
}

/** New details for a resolved resource */
export interface ResourceModel {
  /** The model type for the resource */
  type: Model;
  /** The kind of resource (extension | tracked | proxy | custom | virtual | built-in) */
  kind: ArmResourceKind;
  /** The provider namespace */
  providerNamespace: string;
  /** The set of resolved operations for a resource.  For most 
        resources there will be 1 returned record */
  resources?: ResolvedResource[];
}

export interface Provider {
  /** The set of resources in this provider */
  resources?: ResolvedResource[];
  /** Provider operations and registered lists or actions not attached to a resolved resource. */
  providerOperations?: ArmResourceOperation[];
}

/** One ARM service namespace and exact version to resolve. */
export interface ArmServiceVersionSelection {
  /** ARM service namespace to resolve. */
  namespace: Namespace;
  /** Exact version metadata registered for that namespace. */
  version: Version;
}

export interface ResolveArmResourcesSingleServiceOptions {
  /** Exact API version to project before resolving ARM metadata. */
  version?: string;
  /** Mutually exclusive with `version`. */
  serviceVersions?: never;
  /** Optional consumer-owned resolver for logical metadata names. */
  nameResolver?: ArmMetadataNameResolver;
}

export interface ResolveArmResourcesMultiServiceOptions {
  /** Mutually exclusive with `serviceVersions`. */
  version?: never;
  /** ARM service namespace/version selections to resolve into one provider result. */
  serviceVersions: readonly ArmServiceVersionSelection[];
  /** Optional consumer-owned resolver for logical metadata names. */
  nameResolver?: ArmMetadataNameResolver;
}

/**
 * Options for resolving ARM resource metadata.
 *
 * @example Resolve one API version and customize logical names
 *
 * ```ts
 * const provider = resolveArmResources(program, {
 *   version: "2025-01-01",
 *   nameResolver: ({ kind, type }) =>
 *     kind === "resource" || type === undefined ? undefined : getConsumerName(type),
 * });
 * ```
 *
 * @example Resolve independently versioned services into one provider
 *
 * ```ts
 * const provider = resolveArmResources(program, {
 *   serviceVersions: [
 *     { namespace: computeNamespace, version: computeVersion },
 *     { namespace: diskNamespace, version: diskVersion },
 *   ],
 * });
 * ```
 */
export type ResolveArmResourcesOptions =
  | ResolveArmResourcesSingleServiceOptions
  | ResolveArmResourcesMultiServiceOptions;

/**
 * Logical ARM metadata name that can be customized by a consumer.
 *
 * These names are metadata only and do not change HTTP paths, serialized names, or ARM
 * resource-type segments.
 */
export type ArmMetadataNameKind = ArmMetadataNameRequest["kind"];

/**
 * Context supplied when resolving a logical ARM metadata name.
 *
 * `resource-model` resolves the projected TypeSpec model name used inside non-explicit ARM
 * defaults. `resource` resolves the complete occurrence name afterward and has final precedence.
 */
interface ArmMetadataNameRequestBase {
  /** The TypeSpec program being resolved. */
  program: Program;
  /** The selected API version, or undefined for the declaration view. */
  version?: string;
  /** The logical name to customize. */
  defaultName: string;
}

interface ArmResourceNameRequestBase extends ArmMetadataNameRequestBase {
  /** The canonical ARM resource type formatted as `${provider}/${types.join("/")}`. */
  resourceType: string;
  /**
   * The instance path that distinguishes this resolved resource occurrence.
   * Path parameters retain their HTTP metadata names, for example `{subscriptionId}`.
   */
  resourceInstancePath: string;
}

export interface ArmResourceModelNameRequest extends ArmResourceNameRequestBase {
  kind: "resource-model";
  type: Model;
}

export interface ArmResourceNameRequest extends ArmResourceNameRequestBase {
  kind: "resource";
  /** Undefined when the resolved resource is synthetic. */
  type: Model | undefined;
}

interface ArmOperationNameRequestBase extends ArmMetadataNameRequestBase {
  /** The associated resource model when the operation belongs to a resolved resource. */
  resourceModel?: Model;
  resourceType?: string;
  resourceInstancePath?: string;
}

export interface ArmOperationNameRequest extends ArmOperationNameRequestBase {
  kind: "operation";
  type: Operation;
}

export interface ArmOperationGroupNameRequest extends ArmOperationNameRequestBase {
  kind: "operation-group";
  type: Interface;
}

export type ArmMetadataNameRequest =
  | ArmResourceModelNameRequest
  | ArmResourceNameRequest
  | ArmOperationNameRequest
  | ArmOperationGroupNameRequest;

/**
 * Resolves a logical ARM metadata name without changing wire API metadata.
 *
 * Return undefined to preserve the default name. Empty names are rejected with a diagnostic.
 */
export type ArmMetadataNameResolver = (request: ArmMetadataNameRequest) => string | undefined;

export interface ResourcePathInfo {
  /** The resource type (The actual resource type string will be "${provider}/${types.join("/")}) */
  resourceType: ResourceType;
  /** The path to the resource instance, preserving named HTTP path parameters. */
  resourceInstancePath: string;
}

export interface ResolvedResourceInfo {
  /** The resource type (The actual resource type string will be "${provider}/${types.join("/")}) */
  resourceType: ResourceType;
  /** The path to the resource instance, preserving named HTTP path parameters. */
  resourceInstancePath: string;
  /** The name of the resource at this instance path  */
  resourceName: string;
}

export type ArmResourceScope =
  | "Tenant"
  | "Scope"
  | "Subscription"
  | "ResourceGroup"
  | "ManagementGroup"
  | "ServiceGroup"
  | "ExternalResource";

interface ResolvedResourceOperations {
  operations: ArmResolvedOperationsForResource;
  /** Other operations associated with this resource */
  associatedOperations?: ArmResourceOperation[];
  /** The name of the resource at this instance path  */
  resourceName: string;
  resourceNameExpression: ResourceNameExpression;
  resourceNameIsExplicit: boolean;
  /** The resource type (The actual resource type string will be "${provider}/${types.join("/")}) */
  resourceType: ResourceType;
  /** The path to the resource instance, preserving named HTTP path parameters. */
  resourceInstancePath: string;
  /** The parent of this resource */
  parent?: ResolvedResource;
  /** The scope of this resource */
  scope?: ArmResourceScope;
}

type StructuralResourceKind = "Tracked" | "Proxy" | "Extension" | "Other";

export type ResolvedResourceKind = "Tracked" | "Proxy";

/** Resolved operations, including operations for non-arm resources */
export interface ResolvedResource {
  /** The model type for the resource */
  type: Model;
  /** The public kind of resource. Non-tracked resources are presented as proxy resources. */
  kind: ResolvedResourceKind;
  /** The provider namespace */
  providerNamespace: string;
  /** The lifecycle and action operations using this resourceInstancePath (or the parent path) */
  operations: ArmResolvedOperationsForResource;
  /** Other operations associated with this resource */
  associatedOperations?: ArmResourceOperation[];
  /** The name of the resource at this instance path  */
  resourceName: string;
  /** The resource type (The actual resource type string will be "${provider}/${types.join("/")}) */
  resourceType: ResourceType;
  /** The path to the resource instance, preserving named HTTP path parameters. */
  resourceInstancePath: string;
  /** The parent of this resource */
  parent?: ResolvedResource;
  /** The scope of this resource */
  scope?: ArmResourceScope | ResolvedResource;
  /** Singleton resource information, if the resource is a singleton */
  singleton?: SingletonResourceInfo;
}

/** Singleton resource information */
export interface SingletonResourceInfo {
  /** The key value(s) of the singleton resource (e.g. "default"). May be an array of strings if the singleton uses a union of names. */
  keyValue: string | string[];
}

/** Description of the resource type */
export interface ResourceType {
  /** The provider namespace */
  provider: string;
  /** The type of the resource, including all ancestor types (in order) */
  types: string[];
}

/**
 * Marks the given resource as an external resource
 * @param context The decorator context
 * @param entity The resource model
 * @param propertiesType The type of the resource properties
 */
export const $armVirtualResource: ArmVirtualResourceDecorator = (
  context: DecoratorContext,
  entity: Model,
  provider: string | undefined = undefined,
) => {
  const { program } = context;
  if (isTemplateDeclaration(entity)) return;
  const result: ArmVirtualResourceDetails = {
    kind: "Virtual",
    provider,
  };
  program.stateMap(ArmStateKeys.armBuiltInResource).set(entity, result);
  const pathProperty = getProperty(
    entity,
    (p) => isPathParam(program, p) && getSegment(program, p) !== undefined,
  );
  if (pathProperty === undefined) {
    reportDiagnostic(program, {
      code: "resource-without-path-and-segment",
      target: entity,
    });

    return;
  }

  const collectionName = getSegment(program, pathProperty);
  const keyName = getKeyName(program, pathProperty);
  if (collectionName === undefined || keyName === undefined) {
    reportDiagnostic(program, {
      code: "resource-without-path-and-segment",
      target: entity,
    });
    return;
  }

  registerArmResource(context, entity);
};

export const $customAzureResource: CustomAzureResourceDecorator = (
  context: DecoratorContext,
  entity: Model,
  options?: CustomResourceOptions,
) => {
  const { program } = context;
  const optionsValue = options ?? { isAzureResource: false };
  if (isTemplateDeclaration(entity)) return;
  setCustomResource(program, entity, optionsValue);
};

export const $nonStandardResource: NonStandardResourceDecorator = (
  context: DecoratorContext,
  entity: Model,
  options?: NonStandardResourceOptions,
) => {
  registerNonStandardResource(context, entity, options);
};

function getProperty(
  target: Model,
  predicate: (property: ModelProperty) => boolean,
): ModelProperty | undefined {
  for (const prop of getAllProperties(target).values()) {
    if (predicate(prop)) return prop;
  }
  return undefined;
}

/**
 * Determine if the given model is an external resource.
 * @param program The program to process.
 * @param target The model to check.
 * @returns true if the model or any model it extends is marked as a resource, otherwise false.
 */
export function isArmVirtualResource(program: Program, target: Model): boolean {
  return getArmVirtualResourceDetails(program, target) !== undefined;
}

/**
 *
 * @param program The program to process.
 * @param target The model to get details for
 * @returns The resource details if the model is an external resource, otherwise undefined.
 */
export function getArmVirtualResourceDetails(
  program: Program,
  target: Model,
  visited: Set<Model> = new Set<Model>(),
): ArmVirtualResourceDetails | undefined {
  if (visited.has(target)) return undefined;
  visited.add(target);
  if (program.stateMap(ArmStateKeys.armBuiltInResource).has(target)) {
    return program
      .stateMap(ArmStateKeys.armBuiltInResource)
      .get(target) as ArmVirtualResourceDetails;
  }

  if (target.baseModel) {
    const details = getArmVirtualResourceDetails(program, target.baseModel, visited);
    if (details) return details;
  }
  const parent = getParentResource(program, target);
  if (parent) {
    return getArmVirtualResourceDetails(program, parent, visited);
  }
  return undefined;
}

const [getCustomResourceOptions, setCustomResource] = useStateMap<Model, CustomResourceOptions>(
  ArmStateKeys.customAzureResource,
);

export { getCustomResourceOptions };

/**
 * Determine if the given model is a custom resource.
 * @param program The program to process.
 * @param target The model to check.
 * @returns true if the model or any model it extends is marked as a resource, otherwise false.
 */
export function isCustomAzureResource(program: Program, target: Model): boolean {
  const resourceOptions = getCustomResourceOptions(program, target);
  if (resourceOptions) return true;
  if (target.baseModel) return isCustomAzureResource(program, target.baseModel);
  return false;
}

function getArmResourceItemPath(operations: ArmResourceOperations): string | undefined {
  const returnPath =
    operations.lifecycle.read?.path ||
    operations.lifecycle.createOrUpdate?.path ||
    operations.lifecycle.delete?.path;
  if (returnPath !== undefined) return returnPath;
  const actions = Object.values(operations.actions);
  if (actions.length > 0) {
    const longPath = actions[0].path;
    return longPath.substring(0, longPath.lastIndexOf("/"));
  }

  return undefined;
}

function resolveArmResourceDetails(
  program: Program,
  resource: ArmResourceDetailsBase,
): ArmResourceDetails {
  // Combine fully-resolved operation details with the base details we already have
  const operations = resolveResourceOperations(program, resource.typespecType);

  // Calculate the resource type path from the itemPath
  // TODO: This is currently a problem!  We don't have a canonical path to use for the itemPath
  const itemPath = getArmResourceItemPath(operations);
  const baseType = getResourceBaseType(program, resource.typespecType);
  const resourceTypePath = getResourceTypePath(resource, itemPath, baseType);

  return {
    ...resource,
    operations,
    resourceTypePath,
  };
}

function getResourceTypePath(
  resource: ArmResourceDetailsBase,
  itemPath: string | undefined,
  baseType: ResourceBaseType,
): string | undefined {
  if (!itemPath) {
    return undefined;
  }

  // Don't calculate resourceTypePath for tenant-level or extension resources
  if (baseType === ResourceBaseType.Tenant || baseType === ResourceBaseType.Extension) {
    return undefined;
  }

  // For other resources we start with a path that looks like: /subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Contoso/Databases/{DatabaseName}/
  // We want to move to a path that looks like this: /subscriptions/{subscriptionId}/providers/Microsoft.Contoso/Databases/
  // To do so, we need to:
  // 1) Cut out the resource name from the item path
  let temporaryPath;
  if (resource.collectionName) {
    const index = itemPath.indexOf(resource.collectionName);
    if (index !== -1) {
      const truncatedPath = itemPath.slice(0, index + resource.collectionName.length);
      temporaryPath = truncatedPath;
    } else {
      temporaryPath = itemPath;
    }
  } else {
    temporaryPath = itemPath;
  }

  // 2) If the resource is rg-scoped, trim off the resourceGroups segments
  const pattern = /\/resourceGroups\/{[^}]+}/;
  temporaryPath = temporaryPath.replace(pattern, "");

  // 3) Trim off all the other `{}` sections (e.g. {ParentResourceName}), minus the {subscriptionId}
  const pattern1 = /\/{(?!subscriptionId)[^}]+}/; //;
  return temporaryPath.replace(pattern1, "");
}

/**
 *  This function returns fully-resolved details about all ARM resources
 *  registered in the TypeSpec document including operations and their details.
 *
 *  It should only be called after the full TypeSpec document has been compiled
 *  so that operation route details are certain to be present.
 */
export function getArmResources(program: Program): ArmResourceDetails[] {
  // Have we cached the resolved resource details already?
  const cachedResources = program.stateMap(ArmStateKeys.armResourcesCached);
  if (cachedResources.size > 0) {
    // Return the cached resource details
    return Array.from(
      program.stateMap(ArmStateKeys.armResourcesCached).values(),
    ) as ArmResourceDetails[];
  }

  // We haven't generated the full resource details yet
  const resources: ArmResourceDetails[] = [];
  for (const resource of listArmResources(program)) {
    const fullResource = resolveArmResourceDetails(program, resource);
    cachedResources.set(resource.typespecType, fullResource);
    resources.push(fullResource);
  }

  return resources;
}

export const [getResolvedResources, setResolvedResources] = useStateMap<Namespace, Provider>(
  ArmStateKeys.armResolvedResources,
);

export function getPublicResourceKind(
  typespecType: Model,
): "Tracked" | "Proxy" | "Extension" | "Other" | undefined {
  const kind = getArmResourceKind(typespecType);
  if (kind === undefined) return "Other";
  switch (kind) {
    case "Tracked":
      return "Tracked";
    case "Proxy":
      return "Proxy";
    case "Extension":
      return "Extension";
    default:
      return "Other";
  }
}

function mapResourceKind(kind: ArmResourceKind, hasOperations: boolean): StructuralResourceKind {
  switch (kind) {
    case "Tracked":
      return "Tracked";
    case "Proxy":
      return "Proxy";
    case "Extension":
      return "Extension";
    case "Generic":
      return "Other";
    default:
      return hasOperations ? "Tracked" : "Other";
  }
}

function getResolvedResourceKind(kind: StructuralResourceKind): ResolvedResourceKind {
  return kind === "Tracked" ? "Tracked" : "Proxy";
}

interface ArmResourceResolutionContext {
  program: Program;
  providerNamespace: Namespace;
  realm?: unsafe_Realm;
}

interface ArmResourceVersionSnapshot {
  providerNamespace: Namespace;
  realm: unsafe_Realm;
}

const armResourceVersionSnapshots = new WeakMap<
  Program,
  Map<Namespace, Map<string, ArmResourceVersionSnapshot>>
>();
interface StructuralResolvedResource extends Omit<ResolvedResource, "kind" | "parent" | "scope"> {
  kind: StructuralResourceKind;
  resourceNameExpression: ResourceNameExpression;
  resourceNameIsExplicit: boolean;
  parent?: StructuralResolvedResource;
  scope?: ArmResourceScope | StructuralResolvedResource;
}

interface StructuralProvider {
  resources: StructuralResolvedResource[];
  providerOperations: ArmResourceOperation[];
}

interface FinalizedProvider extends Provider {
  resources: ResolvedResource[];
  providerOperations: ArmResourceOperation[];
}

const structuralProviders = new WeakMap<Program, Map<Namespace, StructuralProvider>>();
const syntheticResources = new WeakSet<StructuralResolvedResource>();

/**
 * Resolves ARM resources and operations.
 *
 * With no options, this returns the multi-version declaration view and preserves the original
 * resolver behavior. A single exact API version or several service namespace/version selections
 * project the returned TypeSpec references with `@typespec/versioning` to reflect availability,
 * renames, and type changes.
 */
export function resolveArmResources(
  program: Program,
  options: ResolveArmResourcesOptions = {},
): Provider {
  if (options.serviceVersions !== undefined) {
    if (options.version !== undefined) {
      reportDiagnostic(program, {
        code: "arm-resource-service-options-conflict",
        target: NoTarget,
      });
      return {};
    }
    return resolveArmResourcesForServiceVersions(program, options);
  }

  const providerNamespace = resolveProviderNamespace(program);
  if (providerNamespace === undefined) return {};
  const context =
    options.version === undefined
      ? { program, providerNamespace }
      : resolveArmResourceVersionContext(program, providerNamespace, options.version);
  if (context === undefined) return {};
  return resolveArmResourcesForResolvedContext(context, options);
}

function resolveArmResourcesForServiceVersions(
  program: Program,
  options: ResolveArmResourcesMultiServiceOptions,
): Provider {
  const selections = validateArmServiceVersionSelections(program, options.serviceVersions);
  if (selections === undefined) return {};

  const contexts: { context: ArmResourceResolutionContext; version: Version }[] = [];
  for (const selection of selections) {
    const context = resolveArmResourceVersionContext(
      program,
      selection.namespace,
      selection.version,
    );
    if (context === undefined) return {};
    contexts.push({ context, version: selection.version });
  }

  const providers = contexts.map(({ context, version }) =>
    resolveArmResourcesForResolvedContext(context, {
      version: version.value,
      nameResolver: options.nameResolver,
    }),
  );
  return {
    resources: providers.flatMap((provider) => provider.resources),
    providerOperations: providers.flatMap((provider) => provider.providerOperations),
  };
}

function validateArmServiceVersionSelections(
  program: Program,
  selections: readonly ArmServiceVersionSelection[],
): readonly ArmServiceVersionSelection[] | undefined {
  if (selections.length === 0) {
    reportDiagnostic(program, {
      code: "arm-resource-service-versions-empty",
      target: NoTarget,
    });
    return undefined;
  }

  const namespaces = new Set<Namespace>();
  for (const selection of selections) {
    const namespaceName = getNamespaceFullName(selection.namespace);
    if (namespaces.has(selection.namespace)) {
      reportDiagnostic(program, {
        code: "arm-resource-service-duplicate",
        format: { namespace: namespaceName },
        target: selection.namespace,
      });
      return undefined;
    }
    namespaces.add(selection.namespace);

    if (!isArmProviderNamespace(program, selection.namespace)) {
      reportDiagnostic(program, {
        code: "arm-resource-service-not-arm",
        format: { namespace: namespaceName },
        target: selection.namespace,
      });
      return undefined;
    }

    if (selection.version.namespace !== selection.namespace) {
      reportDiagnostic(program, {
        code: "arm-resource-service-version-mismatch",
        format: {
          version: selection.version.value,
          versionNamespace: getNamespaceFullName(selection.version.namespace),
          selectedNamespace: namespaceName,
        },
        target: selection.version.enumMember,
      });
      return undefined;
    }

    const registeredVersions = getAllVersions(program, selection.namespace);
    if (registeredVersions?.includes(selection.version) !== true) {
      reportDiagnostic(program, {
        code: "arm-resource-service-version-invalid",
        format: {
          version: selection.version.value,
          namespace: namespaceName,
        },
        target: selection.namespace,
      });
      return undefined;
    }
  }

  return selections;
}

interface ArmResourcePresentationOptions {
  version?: string;
  nameResolver?: ArmMetadataNameResolver;
}

function resolveArmResourcesForResolvedContext(
  context: ArmResourceResolutionContext,
  options: ArmResourcePresentationOptions,
): FinalizedProvider {
  const { program } = context;
  const source = resolveArmResourcesForContext(context);
  if (options.nameResolver === undefined) {
    const cached = getResolvedResources(program, context.providerNamespace);
    if (cached !== undefined) return cached as FinalizedProvider;
    const provider = finalizeArmProvider(program, source, options);
    setResolvedResources(program, context.providerNamespace, provider);
    return provider;
  }
  return finalizeArmProvider(program, source, options);
}

function resolveArmResourceVersionContext(
  program: Program,
  providerNamespace: Namespace,
  version: string | Version,
): ArmResourceResolutionContext | undefined {
  const versionValue = typeof version === "string" ? version : version.value;
  let providerSnapshots = armResourceVersionSnapshots.get(program);
  if (providerSnapshots === undefined) {
    providerSnapshots = new Map();
    armResourceVersionSnapshots.set(program, providerSnapshots);
  }
  let versionSnapshots = providerSnapshots.get(providerNamespace);
  if (versionSnapshots === undefined) {
    versionSnapshots = new Map();
    providerSnapshots.set(providerNamespace, versionSnapshots);
  }
  const cached = versionSnapshots.get(versionValue);
  if (cached !== undefined) {
    return { program, ...cached };
  }

  const versioning = getVersioningMutators(program, providerNamespace);
  if (versioning === undefined) {
    reportDiagnostic(program, {
      code: "arm-resource-version-not-supported",
      format: { version: versionValue },
      target: providerNamespace,
    });
    return undefined;
  }
  if (versioning.kind === "transient") {
    reportDiagnostic(program, {
      code: "arm-resource-version-transient",
      format: { version: versionValue },
      target: providerNamespace,
    });
    return undefined;
  }

  const snapshot = versioning.snapshots.find((x) =>
    typeof version === "string" ? x.version.value === version : x.version === version,
  );
  if (snapshot === undefined) {
    reportDiagnostic(program, {
      code: "arm-resource-version-not-found",
      format: {
        version: versionValue,
        availableVersions: versioning.snapshots.map((x) => x.version.value).join(", "),
      },
      target: providerNamespace,
    });
    return undefined;
  }

  const projection = unsafe_mutateSubgraphWithNamespace(
    program,
    [snapshot.mutator],
    providerNamespace,
  );
  if (projection.realm === null || projection.type.kind !== "Namespace") {
    reportDiagnostic(program, {
      code: "arm-resource-version-projection-failed",
      format: { version: versionValue },
      target: providerNamespace,
    });
    return undefined;
  }

  const resolvedSnapshot = {
    providerNamespace: projection.type,
    realm: projection.realm,
  };
  versionSnapshots.set(versionValue, resolvedSnapshot);
  return { program, ...resolvedSnapshot };
}

function resolveArmResourcesForContext(context: ArmResourceResolutionContext): StructuralProvider {
  const { program, providerNamespace, realm } = context;
  let programProviders = structuralProviders.get(program);
  if (programProviders === undefined) {
    programProviders = new Map();
    structuralProviders.set(program, programProviders);
  }
  const cached = programProviders.get(providerNamespace);
  if (cached !== undefined) return cached;

  // We haven't generated the full resource details yet
  const resources: StructuralResolvedResource[] = [];
  const fallbackOperations = new Map<Operation, ArmResourceOperation>();
  for (const resource of listArmResources(program, realm)) {
    if (
      realm !== undefined &&
      !isTypeDeclaredInNamespace(resource.typespecType, providerNamespace)
    ) {
      continue;
    }
    const { resources: operations, unmatchedOperations } = resolveResourceOperationCandidates(
      program,
      resource.typespecType,
    );
    for (const operation of unmatchedOperations) {
      if (isTypeDeclaredInNamespace(operation.operation, providerNamespace)) {
        fallbackOperations.set(operation.operation, operation);
      }
    }
    const singletonKeyValues = getSingletonKeyValues(program, resource.typespecType);
    for (const op of operations) {
      const fullResource: StructuralResolvedResource = {
        ...op,
        parent: undefined,
        scope: undefined,
        type: resource.typespecType,
        kind:
          getPublicResourceKind(resource.typespecType) ??
          mapResourceKind(resource.kind, operations.length > 0),
        providerNamespace: resource.armProviderNamespace,
        ...(singletonKeyValues !== undefined
          ? { singleton: { keyValue: singletonKeyValues } }
          : {}),
      };
      resources.push(fullResource);
    }
  }
  const toProcess = resources.slice();
  while (toProcess.length > 0) {
    const resource = toProcess.shift()!;
    resource.parent = getResourceParent(resources, resource, toProcess);
    resource.scope = getResourceScope(resources, resource, toProcess);
  }

  const attachedOperations = getAttachedOperations(resources);
  const resolved: StructuralProvider = {
    resources: resources,
    providerOperations: dedupeProviderOperations([
      ...getUnassociatedOperationsForContainer(
        program,
        providerNamespace,
        attachedOperations,
      ).filter((operation) => !fallbackOperations.has(operation.operation)),
      ...[...fallbackOperations.values()].filter(
        (operation) => !attachedOperations.has(operation.operation),
      ),
    ]),
  };

  programProviders.set(providerNamespace, resolved);
  return resolved;
}

function isTypeDeclaredInNamespace(type: Model | Operation, namespace: Namespace): boolean {
  let current = type.namespace;
  while (current !== undefined) {
    if (current === namespace) return true;
    current = current.namespace;
  }
  return false;
}

function finalizeArmProvider(
  program: Program,
  provider: StructuralProvider,
  options: ArmResourcePresentationOptions,
): FinalizedProvider {
  const nameResolver = options.nameResolver;
  const resourceCopies = new Map<StructuralResolvedResource, ResolvedResource>();
  const resources = provider.resources.map((resource) => {
    const { kind, resourceNameExpression, resourceNameIsExplicit, ...resourceMetadata } = resource;
    const copy: ResolvedResource = {
      ...resourceMetadata,
      kind: getResolvedResourceKind(kind),
      operations: { lifecycle: {}, lists: [], actions: [] },
      associatedOperations: undefined,
      parent: undefined,
      scope: undefined,
    };
    resourceCopies.set(resource, copy);
    return copy;
  });

  for (let i = 0; i < provider.resources.length; i++) {
    const source = provider.resources[i];
    const target = resources[i];
    const requestContext = {
      program,
      version: options.version,
      resourceType: formatResourceType(source.resourceType),
      resourceInstancePath: source.resourceInstancePath,
    };
    const modelNames = new Map<Model, string>();
    for (const model of getResourceNameExpressionModels(source.resourceNameExpression)) {
      modelNames.set(
        model,
        resolveArmMetadataName(program, nameResolver, {
          ...requestContext,
          kind: "resource-model",
          defaultName: model.name,
          type: model,
        }),
      );
    }
    const defaultName = evaluateResourceNameExpression(
      source.resourceNameExpression,
      source.resourceInstancePath,
      (model) => modelNames.get(model)!,
    );
    target.resourceName = resolveArmMetadataName(program, nameResolver, {
      ...requestContext,
      kind: "resource",
      defaultName,
      type: syntheticResources.has(source) ? undefined : source.type,
    });
    target.operations = copyResolvedOperations(
      program,
      nameResolver,
      source.operations,
      target,
      target.resourceName,
      options.version,
    );
    target.associatedOperations = source.associatedOperations?.map((operation) =>
      copyArmResourceOperation(
        program,
        nameResolver,
        operation,
        target,
        target.resourceName,
        options.version,
      ),
    );
    target.parent = source.parent === undefined ? undefined : resourceCopies.get(source.parent);
    target.scope =
      typeof source.scope === "object" ? resourceCopies.get(source.scope) : source.scope;
  }

  return {
    resources,
    providerOperations: provider.providerOperations.map((operation) =>
      copyArmResourceOperation(
        program,
        nameResolver,
        operation,
        undefined,
        undefined,
        options.version,
      ),
    ),
  };
}

function copyResolvedOperations(
  program: Program,
  nameResolver: ArmMetadataNameResolver | undefined,
  operations: ArmResolvedOperationsForResource,
  resource: ResolvedResource,
  resourceName: string,
  version: string | undefined,
): ArmResolvedOperationsForResource {
  const lifecycle: ArmResourceLifecycleOperations = {};
  const lifecycleKinds: ArmLifecycleOperationKind[] = [
    "read",
    "createOrUpdate",
    "update",
    "delete",
    "checkExistence",
  ];
  for (const kind of lifecycleKinds) {
    const operationList = operations.lifecycle[kind];
    if (operationList !== undefined) {
      lifecycle[kind] = operationList.map((operation) =>
        copyArmResourceOperation(program, nameResolver, operation, resource, resourceName, version),
      );
    }
  }

  return {
    lifecycle,
    lists: operations.lists.map((operation) =>
      copyArmResourceOperation(program, nameResolver, operation, resource, resourceName, version),
    ),
    actions: operations.actions.map((operation) =>
      copyArmResourceOperation(program, nameResolver, operation, resource, resourceName, version),
    ),
  };
}

function copyArmResourceOperation(
  program: Program,
  nameResolver: ArmMetadataNameResolver | undefined,
  operation: ArmResourceOperation,
  resource: ResolvedResource | undefined,
  resourceName: string | undefined,
  version: string | undefined,
): ArmResourceOperation {
  const requestContext = {
    program,
    version,
    resourceModel: resource?.type,
    resourceType: resource === undefined ? undefined : formatResourceType(resource.resourceType),
    resourceInstancePath: resource?.resourceInstancePath,
  };
  const name = resolveArmMetadataName(program, nameResolver, {
    ...requestContext,
    kind: "operation",
    defaultName: operation.name,
    type: operation.operation,
  });
  const operationGroup =
    operation.operation.interface === undefined
      ? operation.operationGroup
      : resolveArmMetadataName(program, nameResolver, {
          ...requestContext,
          kind: "operation-group",
          defaultName: operation.operationGroup,
          type: operation.operation.interface,
        });
  return {
    ...operation,
    name,
    operationGroup,
    ...(resourceName === undefined
      ? {}
      : {
          resourceName,
          resourceModelName: resourceName,
        }),
  };
}

function resolveArmMetadataName(
  program: Program,
  nameResolver: ArmMetadataNameResolver | undefined,
  request: ArmMetadataNameRequest,
): string {
  if (nameResolver === undefined) return request.defaultName;
  const name = nameResolver(request);
  if (name === undefined) return request.defaultName;
  if (name.length > 0) return name;
  reportDiagnostic(program, {
    code: "arm-resource-invalid-metadata-name",
    format: { kind: request.kind, name: request.defaultName },
    target: request.type ?? NoTarget,
  });
  return request.defaultName;
}

function formatResourceType(resourceType: ResourceType): string {
  return `${resourceType.provider}/${resourceType.types.join("/")}`;
}

function getResourceParent(
  knownResources: StructuralResolvedResource[],
  child: StructuralResolvedResource,
  resourcesToProcess: StructuralResolvedResource[],
): StructuralResolvedResource | undefined {
  if (child.resourceType.types.length < 2) return undefined;
  const parentPath = `/${child.resourceInstancePath
    .split("/")
    .filter((s) => s.length > 0)
    .slice(0, -2)
    .join("/")}`;
  const normalizedParentPath = normalizeArmResourcePath(parentPath);
  for (const resource of knownResources) {
    if (
      resource.resourceType.types.length + 1 === child.resourceType.types.length &&
      resource.resourceType.provider === child.resourceType.provider &&
      resource.resourceType.types.join("/") === child.resourceType.types.slice(0, -1).join("/") &&
      normalizeArmResourcePath(resource.resourceInstancePath) === normalizedParentPath
    ) {
      return resource;
    }
  }
  const resourceName = getParentName(child.resourceType.types[child.resourceType.types.length - 2]);
  const parent: StructuralResolvedResource = {
    type: child.type,
    kind: "Other",
    providerNamespace: child.providerNamespace,
    resourceType: {
      provider: child.resourceType.provider,
      types: child.resourceType.types.slice(0, -1),
    },
    resourceName,
    resourceNameExpression: { kind: "literal", value: resourceName },
    resourceNameIsExplicit: false,
    resourceInstancePath: parentPath,
    operations: { lifecycle: {}, actions: [], lists: [] },
  };
  syntheticResources.add(parent);
  knownResources.push(parent);
  resourcesToProcess.push(parent);
  return parent;
}

function getParentName(typeName: string): string {
  if (typeName.endsWith("s")) {
    typeName = typeName.slice(0, -1);
  }
  return pascalCase(typeName);
}

function getResourceScope(
  knownResources: StructuralResolvedResource[],
  resource: StructuralResolvedResource,
  resourcesToProcess: StructuralResolvedResource[],
): StructuralResolvedResource | ArmResourceScope | undefined {
  if (resource.scope !== undefined) return resource.scope;
  if (resource.parent !== undefined)
    return getResourceScope(knownResources, resource.parent, resourcesToProcess);
  const partsIndex = getLastProviderIndex(resource.resourceInstancePath);
  if (partsIndex === 0) return "Tenant";

  const segments = resource.resourceInstancePath
    .slice(0, partsIndex)
    .split("/")
    .filter((s) => s.length > 0);
  if (segments.length === 1 && isVariableSegment(segments[0])) return "Scope";
  if (
    segments.length === 2 &&
    isVariableSegment(segments[1]) &&
    segments[0].toLowerCase() === "subscriptions"
  )
    return "Subscription";
  if (
    segments.length === 4 &&
    isVariableSegment(segments[3]) &&
    segments[0].toLowerCase() === "subscriptions" &&
    segments[2].toLowerCase() === "resourcegroups"
  )
    return "ResourceGroup";
  if (
    segments.length === 4 &&
    isVariableSegment(segments[3]) &&
    segments[0].toLowerCase() === "providers" &&
    segments[1].toLowerCase() === "microsoft.management" &&
    segments[2].toLowerCase() === "managementgroups"
  )
    return "ManagementGroup";
  if (
    segments.length === 4 &&
    isVariableSegment(segments[3]) &&
    segments[0].toLowerCase() === "providers" &&
    segments[1].toLowerCase() === "microsoft.management" &&
    segments[2].toLowerCase() === "servicegroups"
  )
    return "ServiceGroup";
  if (segments.some((s) => s.toLowerCase() === "providers")) {
    const parentProviderIndex = segments.findLastIndex((s) => s.toLowerCase() === "providers");
    if (segments.length < parentProviderIndex + 2) {
      return "ExternalResource";
    }
    const provider = segments[parentProviderIndex + 1];
    if (isVariableSegment(provider)) {
      return "ExternalResource";
    }
    const typeSegments: string[] = segments.slice(parentProviderIndex + 2);
    if (typeSegments.length % 2 !== 0) {
      return "ExternalResource";
    }
    const types: string[] = [];
    for (let i = 0; i < typeSegments.length; i++) {
      if (i % 2 === 0) {
        if (isVariableSegment(typeSegments[i])) {
          return "ExternalResource";
        }
        types.push(typeSegments[i]);
      } else if (!isVariableSegment(typeSegments[i])) {
        return "ExternalResource";
      }
    }
    const resourceName = getParentName(types[types.length - 1]);
    const parent: StructuralResolvedResource = {
      type: resource.type,
      kind: "Other",
      providerNamespace: provider,
      resourceType: {
        provider: provider,
        types: types,
      },
      resourceName,
      resourceNameExpression: { kind: "literal", value: resourceName },
      resourceNameIsExplicit: false,
      resourceInstancePath: `/${segments.join("/")}`,
      operations: { lifecycle: {}, actions: [], lists: [] },
    };
    syntheticResources.add(parent);
    for (const knownResource of knownResources) {
      if (
        parent.resourceType.provider.toLowerCase() ===
          knownResource.resourceType.provider.toLowerCase() &&
        parent.resourceType.types.flatMap((r) => r.toLowerCase()).join("/") ===
          knownResource.resourceType.types.flatMap((k) => k.toLowerCase()).join("/")
      ) {
        return knownResource;
      }
    }
    knownResources.push(parent);
    resourcesToProcess.push(parent);
    return parent;
  }
  return undefined;
}

function isVariableSegment(segment: string): boolean {
  return segment.startsWith("{") && segment.endsWith("}");
}

function getLastProviderIndex(path: string): number {
  return [...path.matchAll(/\/providers(?=\/|$)/gi)].at(-1)?.index ?? -1;
}

/**
 * Extracts the scope prefix from a resource instance path.
 * The scope prefix is the portion of the path before the last `/providers/` occurrence.
 * For example:
 *   - `/subscriptions/{id}/providers/Microsoft.Foo/bars/{name}` → `/subscriptions/{id}`
 *   - `/providers/Microsoft.Foo/bars/{name}` → `` (empty)
 */
function getScopePrefix(resourceInstancePath: string): string {
  const lastProviders = getLastProviderIndex(resourceInstancePath);
  if (lastProviders <= 0) return "";
  return resourceInstancePath.slice(0, lastProviders);
}

function isPrimaryResourceIdentityOperation(kind: ArmOperationKind): boolean {
  return kind === "read" || kind === "createOrUpdate";
}

function isResourceIdentityOperation(kind: ArmOperationKind): boolean {
  return isPrimaryResourceIdentityOperation(kind) || kind === "update" || kind === "delete";
}

function isInstanceLifecycleOperation(kind: ArmOperationKind): boolean {
  switch (kind) {
    case "read":
    case "createOrUpdate":
    case "update":
    case "delete":
    case "checkExistence":
      return true;
    default:
      return false;
  }
}

function getResourceInfo(operation: ArmResourceOperation): ResolvedResourceInfo | undefined {
  const pathInfo = parseArmResourceInstancePath(operation.httpOperation.path);
  if (pathInfo === undefined) return undefined;
  return {
    ...pathInfo,
    resourceName: operation.resourceName ?? operation.operationGroup,
  };
}

export function parseArmResourceInstancePath(path: string): ResourcePathInfo | undefined {
  const segments = path.split("/").filter((s) => s.length > 0);
  const providerIndex = segments.findLastIndex((s) => s.toLowerCase() === "providers");

  if (providerIndex === -1) {
    return parseKnownProviderlessResourcePath(path, segments);
  }

  if (providerIndex === segments.length - 1) return undefined;
  const provider = segments[providerIndex + 1];
  if (isVariableSegment(provider)) return undefined;

  const resourceSegments = segments.slice(providerIndex + 2);
  if (resourceSegments.length === 0 || resourceSegments.length % 2 !== 0) return undefined;

  const typeSegments: string[] = [];
  const instanceSegments: string[] = segments.slice(0, providerIndex + 2);

  for (let i = 0; i < resourceSegments.length; i += 2) {
    const typeSegment = resourceSegments[i];
    const nameSegment = resourceSegments[i + 1];
    if (typeSegment === undefined || nameSegment === undefined) return undefined;
    if (isVariableSegment(typeSegment)) return undefined;

    typeSegments.push(typeSegment);
    instanceSegments.push(typeSegment);
    instanceSegments.push(nameSegment);
  }

  return {
    resourceType: {
      provider: provider,
      types: typeSegments,
    },
    resourceInstancePath: `/${instanceSegments.join("/")}`,
  };
}

function parseKnownProviderlessResourcePath(
  path: string,
  segments: string[],
): ResourcePathInfo | undefined {
  if (segments.length === 0) {
    return {
      resourceType: {
        provider: "Microsoft.Resources",
        types: ["tenants"],
      },
      resourceInstancePath: "/",
    };
  }

  if (
    segments.length === 2 &&
    segments[0].toLowerCase() === "subscriptions" &&
    isVariableSegment(segments[1])
  ) {
    return {
      resourceType: {
        provider: "Microsoft.Resources",
        types: ["subscriptions"],
      },
      resourceInstancePath: `/${segments.join("/")}`,
    };
  }

  if (
    segments.length === 4 &&
    segments[0].toLowerCase() === "subscriptions" &&
    isVariableSegment(segments[1]) &&
    segments[2].toLowerCase() === "resourcegroups" &&
    isVariableSegment(segments[3])
  ) {
    return {
      resourceType: {
        provider: "Microsoft.Resources",
        types: ["resourceGroups"],
      },
      resourceInstancePath: `/${segments.join("/")}`,
    };
  }

  if (segments.length === 1 && isVariableSegment(segments[0])) {
    return {
      resourceType: {
        provider: "",
        types: [],
      },
      resourceInstancePath: path,
    };
  }

  return undefined;
}

function isListOperationMatch(
  candidate: ArmResourceOperationCandidate,
  resource: ResolvedResourceOperations,
  isTracked: boolean,
): boolean {
  if (candidate.resourceNameIsExplicit) {
    return (
      candidate.armOperation.resourceName?.toLowerCase() === resource.resourceName.toLowerCase()
    );
  }

  const operationPath = normalizeArmResourcePath(candidate.armOperation.path);
  const resourcePath = normalizeArmResourcePath(resource.resourceInstancePath);
  const collectionPath = resourcePath.slice(0, resourcePath.lastIndexOf("/"));
  if (operationPath === collectionPath) return true;

  const resourceGroupScope = "/subscriptions/{}/resourcegroups/{}";
  return (
    isTracked &&
    getScopePrefix(resourcePath) === resourceGroupScope &&
    operationPath === collectionPath.replace(resourceGroupScope, "/subscriptions/{}")
  );
}

function isActionOperationMatch(
  operation: ArmResourceOperation,
  resource: ResolvedResourceOperations,
): boolean {
  const operationPath = normalizeArmResourcePath(operation.httpOperation.path);
  const instancePath = normalizeArmResourcePath(resource.resourceInstancePath);
  return operationPath.startsWith(`${instancePath}/`);
}

function tryAddOperationToResolvedResource(
  candidate: ArmResourceOperationCandidate,
  target: ResolvedResourceOperations,
): void {
  const { armOperation, resourceInfo } = candidate;
  if (isInstanceLifecycleOperation(armOperation.kind)) {
    if (resourceInfo !== undefined && isResourceIdentityMatch(resourceInfo, target)) {
      tryAddLifecycleOperation(target.resourceType, armOperation, target);
    }
    return;
  }

  if (armOperation.kind === "other") {
    addAssociatedOperation(armOperation, target);
  }
}

function tryAddLifecycleOperation(
  resourceType: ResourceType,
  sourceOperation: ArmResourceOperation,
  targetResource: ResolvedResourceOperations,
): boolean {
  const opType = sourceOperation.kind;
  const operations = targetResource.operations;
  switch (opType) {
    case "read":
      operations.lifecycle.read ??= [];
      addUniqueOperation(sourceOperation, operations.lifecycle.read);
      return true;
    case "createOrUpdate":
      operations.lifecycle.createOrUpdate ??= [];
      addUniqueOperation(sourceOperation, operations.lifecycle.createOrUpdate);
      return true;
    case "update":
      operations.lifecycle.update ??= [];
      addUniqueOperation(sourceOperation, operations.lifecycle.update);
      return true;
    case "delete":
      operations.lifecycle.delete ??= [];
      addUniqueOperation(sourceOperation, operations.lifecycle.delete);
      return true;
    case "list":
      operations.lists ??= [];
      addUniqueOperation(sourceOperation, operations.lists);
      return true;
    case "action":
      operations.actions ??= [];
      addUniqueOperation(sourceOperation, operations.actions);
      return true;
    case "checkExistence":
      operations.lifecycle.checkExistence ??= [];
      addUniqueOperation(sourceOperation, operations.lifecycle.checkExistence);
      return true;
    case "other":
      targetResource.associatedOperations ??= [];
      addUniqueOperation(sourceOperation, targetResource.associatedOperations);
      return true;
  }
  return false;
}

function addAssociatedOperation(
  sourceOperation: ArmResourceOperation,
  targetOperation: ResolvedResourceOperations,
): void {
  targetOperation.associatedOperations ??= [];
  addUniqueOperation(sourceOperation, targetOperation.associatedOperations);
}

export function isResourceOperationMatch(
  source: {
    resourceType: ResourceType;
    resourceInstancePath: string;
    resourceName?: string;
    resourceNameIsExplicit?: boolean;
  },
  target: {
    resourceType: ResourceType;
    resourceInstancePath: string;
    resourceName?: string;
    resourceNameIsExplicit?: boolean;
  },
): boolean {
  if (
    source.resourceName &&
    target.resourceName &&
    source.resourceName.toLowerCase() !== target.resourceName.toLowerCase()
  )
    return false;
  if (source.resourceType.provider.toLowerCase() !== target.resourceType.provider.toLowerCase())
    return false;
  if (source.resourceType.types.length !== target.resourceType.types.length) return false;
  for (let i = 0; i < source.resourceType.types.length; i++) {
    if (source.resourceType.types[i].toLowerCase() !== target.resourceType.types[i].toLowerCase())
      return false;
  }

  // When neither resource has an explicitly provided resource name, also compare
  // the scope prefix of the instance path to prevent merging cross-scope operations
  if (!source.resourceNameIsExplicit && !target.resourceNameIsExplicit) {
    const sourceScope = getScopePrefix(source.resourceInstancePath);
    const targetScope = getScopePrefix(target.resourceInstancePath);
    if (normalizeArmResourcePath(sourceScope) !== normalizeArmResourcePath(targetScope))
      return false;
  }

  return true;
}

function isResourceIdentityMatch(
  source: {
    resourceType: ResourceType;
    resourceInstancePath: string;
    resourceName?: string;
  },
  target: {
    resourceType: ResourceType;
    resourceInstancePath: string;
    resourceName?: string;
  },
): boolean {
  if (
    source.resourceName &&
    target.resourceName &&
    source.resourceName.toLowerCase() !== target.resourceName.toLowerCase()
  )
    return false;
  if (source.resourceType.provider.toLowerCase() !== target.resourceType.provider.toLowerCase())
    return false;
  if (source.resourceType.types.length !== target.resourceType.types.length) return false;
  for (let i = 0; i < source.resourceType.types.length; i++) {
    if (source.resourceType.types[i].toLowerCase() !== target.resourceType.types[i].toLowerCase())
      return false;
  }

  return (
    normalizeArmResourcePath(source.resourceInstancePath) ===
    normalizeArmResourcePath(target.resourceInstancePath)
  );
}

export function getUnassociatedOperations(program: Program): ArmResourceOperation[] {
  const providerNamespace = resolveProviderNamespace(program);
  if (providerNamespace === undefined) return [];
  return getUnassociatedOperationsForContainer(program, providerNamespace);
}

function getUnassociatedOperationsForContainer(
  program: Program,
  container: Namespace | Interface,
  attachedOperations?: Set<Operation>,
): ArmResourceOperation[] {
  return getAllOperations(program, container, attachedOperations)
    .map((op) => getResourceOperation(program, op) ?? getNamespaceProviderOperation(program, op))
    .filter((op) => op !== undefined) as ArmResourceOperation[];
}

function getNamespaceProviderOperation(
  program: Program,
  operation: Operation,
): ArmResourceOperation | undefined {
  if (operation.interface !== undefined || operation.namespace === undefined) return undefined;
  if (!isProviderOperation(program, operation)) return undefined;
  const [httpOp, _] = getHttpOperation(program, operation);
  return {
    path: httpOp.path,
    httpOperation: httpOp,
    name: operation.name,
    kind: "other",
    operation: operation,
    operationGroup: operation.namespace.name,
    resourceModelName: "",
  };
}

function getAttachedOperations(resources: StructuralResolvedResource[]): Set<Operation> {
  const attached = new Set<Operation>();
  for (const resource of resources) {
    const { lifecycle, lists, actions } = resource.operations;
    for (const operation of [
      ...Object.values(lifecycle).flat(),
      ...lists,
      ...actions,
      ...(resource.associatedOperations ?? []),
    ]) {
      if (operation !== undefined) attached.add(operation.operation);
    }
  }
  return attached;
}

function dedupeProviderOperations(operations: ArmResourceOperation[]): ArmResourceOperation[] {
  const seen = new Set<string>();
  return operations.filter((operation) => {
    const key = `${operation.httpOperation.verb} ${operation.path} ${operation.name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function getResourceOperation(
  program: Program,
  operation: Operation,
): ArmResourceOperation | undefined {
  if (operation.kind !== "Operation") return undefined;
  if (operation.isFinished === false) return undefined;
  if (isTemplateDeclarationOrInstance(operation) && !isTemplateInstance(operation))
    return undefined;
  if (operation.interface === undefined || operation.interface.name === undefined) return undefined;
  const [httpOp, _] = getHttpOperation(program, operation);
  return {
    path: httpOp.path,
    httpOperation: httpOp,
    name: operation.name,
    kind: "other",
    operation: operation,
    operationGroup: operation.interface.name,
    resourceModelName: "",
  };
}

function isArmResourceOperation(program: Program, operation: Operation): boolean {
  if (operation.kind !== "Operation") return false;
  if (operation.isFinished === false) return false;
  if (isTemplateDeclarationOrInstance(operation) && !isTemplateInstance(operation)) return false;
  return getArmResourceOperationData(program, operation) !== undefined;
}

function getAllOperations(
  program: Program,
  container: Namespace | Interface,
  attachedOperations?: Set<Operation>,
): Operation[] {
  const operations: Operation[] = [];
  for (const op of container.operations.values()) {
    if (
      op.kind === "Operation" &&
      op.isFinished &&
      (!isTemplateDeclarationOrInstance(op) || isTemplateInstance(op)) &&
      (!isArmResourceOperation(program, op) ||
        // A provider operation that is also a resource operation stays with its resource,
        // unless that resource is not registered.
        (attachedOperations !== undefined &&
          isProviderOperation(program, op) &&
          !attachedOperations.has(op)))
    ) {
      operations.push(op);
    }
  }
  if (container.kind === "Namespace") {
    for (const child of container.namespaces.values()) {
      operations.push(...getAllOperations(program, child, attachedOperations));
    }
    for (const iface of container.interfaces.values()) {
      operations.push(...getAllOperations(program, iface, attachedOperations));
    }
  }
  return operations;
}

function addUniqueOperation(operation: ArmResourceOperation, operations: ArmResourceOperation[]) {
  if (
    !operations.some(
      (op) =>
        op.name.toLowerCase() === operation.name.toLowerCase() &&
        op.operationGroup.toLowerCase() === operation.operationGroup.toLowerCase(),
    )
  ) {
    operations.push(operation);
  }
}

export function resolveArmResourceOperations(
  program: Program,
  resourceType: Model,
): ResolvedResourceOperations[] {
  return resolveResourceOperationCandidates(program, resourceType).resources;
}

function resolveResourceOperationCandidates(
  program: Program,
  resourceType: Model,
): { resources: ResolvedResourceOperations[]; unmatchedOperations: ArmResourceOperation[] } {
  const resolvedOperations: Set<ResolvedResourceOperations> = new Set<ResolvedResourceOperations>();
  const unmatchedOperations: ArmResourceOperation[] = [];
  const isTracked = getArmResource(program, resourceType)?.kind === "Tracked";
  const candidates = [...getArmResourceOperationList(program, resourceType)]
    .map((operation) => resolveArmResourceOperationCandidate(program, resourceType, operation))
    .filter((operation) => operation !== undefined);

  // Keep the canonical path and naming metadata of existing READ/PUT identities.
  const identityCandidates = candidates
    .filter(({ armOperation }) => isResourceIdentityOperation(armOperation.kind))
    .toSorted(
      (a, b) =>
        Number(isPrimaryResourceIdentityOperation(b.armOperation.kind)) -
        Number(isPrimaryResourceIdentityOperation(a.armOperation.kind)),
    );
  for (const {
    armOperation,
    resourceInfo,
    resourceNameExpression,
    resourceNameIsExplicit,
  } of identityCandidates) {
    if (resourceInfo === undefined) continue;
    let matched = false;
    for (const resolvedOp of resolvedOperations) {
      if (isResourceIdentityMatch(resourceInfo, resolvedOp)) {
        matched = true;
        const { read, createOrUpdate } = resolvedOp.operations.lifecycle;
        if (
          resourceNameIsExplicit &&
          (isPrimaryResourceIdentityOperation(armOperation.kind) ||
            (read === undefined && createOrUpdate === undefined))
        ) {
          resolvedOp.resourceNameIsExplicit = true;
          resolvedOp.resourceNameExpression = resourceNameExpression;
        }
        tryAddLifecycleOperation(resourceInfo.resourceType, armOperation, resolvedOp);
        continue;
      }
    }

    if (matched) continue;
    const newResource = createResolvedResourceOperations(
      resourceInfo,
      resourceNameExpression,
      resourceNameIsExplicit,
    );
    tryAddLifecycleOperation(resourceInfo.resourceType, armOperation, newResource);
    resolvedOperations.add(newResource);
  }

  for (const candidate of candidates) {
    const { armOperation } = candidate;
    if (isResourceIdentityOperation(armOperation.kind)) continue;
    if (armOperation.kind === "list" || armOperation.kind === "action") {
      let matched = false;
      for (const target of resolvedOperations) {
        const matches =
          armOperation.kind === "list"
            ? isListOperationMatch(candidate, target, isTracked)
            : isActionOperationMatch(armOperation, target);
        if (matches) {
          tryAddLifecycleOperation(target.resourceType, armOperation, target);
          matched = true;
        }
      }
      if (!matched) unmatchedOperations.push(armOperation);
      continue;
    }
    for (const resolvedOp of resolvedOperations) {
      tryAddOperationToResolvedResource(candidate, resolvedOp);
    }
  }

  const resources = [...resolvedOperations.values()].toSorted((a, b) => {
    // Sort by provider, type, then instance path
    if (a.resourceType.types.length < b.resourceType.types.length) return -1;
    if (a.resourceType.types.length > b.resourceType.types.length) return 1;
    const aSegments = a.resourceInstancePath.split("/");
    const bSegments = b.resourceInstancePath.split("/");
    if (aSegments.length < bSegments.length) return -1;
    if (aSegments.length > bSegments.length) return 1;
    if (a.resourceInstancePath.toLowerCase() < b.resourceInstancePath.toLowerCase()) return -1;
    if (a.resourceInstancePath.toLowerCase() > b.resourceInstancePath.toLowerCase()) return 1;
    return 0;
  });
  return { resources, unmatchedOperations };
}

interface ArmResourceOperationCandidate {
  armOperation: ArmResourceOperation;
  resourceInfo?: ResolvedResourceInfo;
  resourceNameExpression: ResourceNameExpression;
  resourceNameIsExplicit: boolean;
}

function resolveArmResourceOperationCandidate(
  program: Program,
  resourceType: Model,
  operation: ArmOperationIdentifier,
): ArmResourceOperationCandidate | undefined {
  const armOperation: ArmResourceOperation | undefined = getResourceOperation(
    program,
    operation.operation,
  );

  if (armOperation === undefined) return undefined;
  armOperation.kind = operation.kind;
  armOperation.resourceModelName = operation.resource?.name ?? resourceType.name;

  const resourceInfo = getResourceInfo(armOperation);
  if (resourceInfo === undefined && isInstanceLifecycleOperation(armOperation.kind))
    return undefined;

  armOperation.name = operation.name;
  armOperation.resourceKind = operation.resourceKind;
  const resourceNameExpression =
    getResourceNameExpression(program, operation.operation) ??
    (operation.resourceName !== undefined && operation.resourceName.length > 0
      ? { kind: "explicit", value: operation.resourceName }
      : operation.resourceKind === "legacy-extension"
        ? { kind: "legacy-extension", model: operation.resource ?? resourceType }
        : operation.resourceKind === "legacy"
          ? { kind: "legacy-resource", model: operation.resource ?? resourceType }
          : { kind: "model", model: operation.resource ?? resourceType });
  const resourceNameIsExplicit = resourceNameExpression.kind === "explicit";
  if (resourceInfo !== undefined) {
    resourceInfo.resourceName = evaluateResourceNameExpression(
      resourceNameExpression,
      resourceInfo.resourceInstancePath,
    );
    armOperation.resourceName = resourceInfo.resourceName;
  } else {
    armOperation.resourceName = evaluateResourceNameExpression(
      resourceNameExpression,
      armOperation.path,
    );
  }

  return { armOperation, resourceInfo, resourceNameExpression, resourceNameIsExplicit };
}

function createResolvedResourceOperations(
  resourceInfo: ResolvedResourceInfo,
  resourceNameExpression: ResourceNameExpression,
  resourceNameIsExplicit: boolean,
): ResolvedResourceOperations {
  return {
    resourceType: resourceInfo.resourceType,
    resourceInstancePath: resourceInfo.resourceInstancePath,
    resourceName: resourceInfo.resourceName,
    resourceNameExpression,
    resourceNameIsExplicit: resourceNameIsExplicit,
    operations: {
      lifecycle: {
        read: undefined,
        createOrUpdate: undefined,
        update: undefined,
        delete: undefined,
        checkExistence: undefined,
      },
      actions: [],
      lists: [],
    },
    associatedOperations: [],
  };
}

export { getArmResource } from "./private.decorators.js";

export function getArmResourceInfo(
  program: Program,
  resourceType: Model,
): ArmResourceDetails | undefined {
  const resourceInfo = getArmResource(program, resourceType);

  if (
    !resourceInfo &&
    resourceType.namespace !== undefined &&
    !isArmLibraryNamespace(program, resourceType.namespace)
  ) {
    reportDiagnostic(program, {
      code: "arm-resource-missing",
      format: { type: resourceType.name },
      target: resourceType,
    });
  }

  return resourceInfo;
}

export function getArmResourceKind(resourceType: Model): ArmResourceKind | undefined {
  if (resourceType.baseModel) {
    const coreType = resourceType.baseModel;
    const coreTypeNamespace = coreType.namespace ? getNamespaceFullName(coreType.namespace) : "";
    if (
      coreType.name.startsWith("TrackedResource") ||
      coreType.name.startsWith("LegacyTrackedResource") ||
      (coreTypeNamespace.startsWith("Azure.ResourceManager") &&
        resourceType.properties.has("location") &&
        resourceType.properties.has("tags"))
    ) {
      return "Tracked";
    } else if (coreType.name.startsWith("ProxyResource")) {
      return "Proxy";
    } else if (coreType.name.startsWith("ExtensionResource")) {
      return "Extension";
    } else if (coreTypeNamespace === "Azure.ResourceManager.CommonTypes") {
      return "BuiltIn";
    }
  }

  return undefined;
}

function getResourceOperationOptions(
  type: ResourceOperationOptions | unknown,
): ResourceOperationOptions {
  const defaultOptions: ResourceOperationOptions = {
    allowStaticRoutes: false,
    omitTags: false,
  };

  const options = type as ResourceOperationOptions;
  if (options === undefined || typeof options !== "object") {
    return defaultOptions;
  }
  return options;
}

/**
 * This decorator is used to identify interfaces containing resource operations.
 * When applied, it marks the interface with the `@autoRoute` decorator so that
 * all of its contained operations will have their routes generated
 * automatically.
 *
 * It also adds a `@tag` decorator bearing the name of the interface so that all
 * of the operations will be grouped based on the interface name in generated
 * clients.
 */
export const $armResourceOperations: ArmResourceOperationsDecorator = (
  context: DecoratorContext,
  interfaceType: Interface,
  resourceOperationsOptions?: ResourceOperationOptions | unknown,
) => {
  const { program } = context;
  const options = getResourceOperationOptions(resourceOperationsOptions);

  if (!options.allowStaticRoutes) {
    // All resource interfaces should use @autoRoute
    context.call($autoRoute, interfaceType);
  }

  if (!options.omitTags) {
    // If no tag is given for the interface, tag it with the interface name
    if (getTags(program, interfaceType).length === 0) {
      context.call($tag, interfaceType, interfaceType.name);
    }
  }
};

/**
 * This decorator is used to mark a resource type as a "singleton", a type with
 * only one instance.  The standard set of resource operations can be applied to
 * such a resource type, they will generate the correct routes and parameter
 * lists.
 */
export const $singleton: SingletonDecorator = (
  context: DecoratorContext,
  resourceType: Model,
  keyValue: string = "default",
) => {
  context.program.stateMap(ArmStateKeys.armSingletonResources).set(resourceType, keyValue);
};

export function isSingletonResource(program: Program, resourceType: Model): boolean {
  return program.stateMap(ArmStateKeys.armSingletonResources).has(resourceType);
}

export function getSingletonResourceKey(program: Program, resourceType: Model): string | undefined {
  return program.stateMap(ArmStateKeys.armSingletonResources).get(resourceType);
}

/**
 * Gets the singleton key value(s) for a resource. For resources with a union name type,
 * returns an array of the string literal values in the union. For simple singletons,
 * returns the key string from the @singleton decorator.
 */
function getSingletonKeyValues(
  program: Program,
  resourceType: Model,
): string | string[] | undefined {
  const singletonKey = getSingletonResourceKey(program, resourceType);
  if (singletonKey === undefined) return undefined;

  // Check the name property for union types
  for (const [, prop] of resourceType.properties) {
    if (getKeyName(program, prop) !== undefined) {
      if (prop.type.kind === "Union") {
        const values: string[] = [];
        for (const variant of prop.type.variants.values()) {
          if (variant.type.kind === "String") {
            values.push(variant.type.value);
          }
        }
        if (values.length > 0) {
          return values;
        }
      }
      break;
    }
  }

  return singletonKey;
}

export enum ResourceBaseType {
  Tenant = "Tenant",
  Subscription = "Subscription",
  Location = "Location",
  ResourceGroup = "ResourceGroup",
  Extension = "Extension",
  BuiltIn = "BuiltIn",
  BuiltInSubscription = "BuiltInSubscription",
  BuiltInResourceGroup = "BuiltInResourceGroup",
}

export const $resourceBaseType: ResourceBaseTypeDecorator = (
  context: DecoratorContext,
  entity: Model,
  baseType: Type,
) => {
  let baseTypeString: string = "";
  if (isNeverType(baseType)) return;
  if (baseType?.kind === "String") baseTypeString = baseType.value;
  setResourceBaseType(context.program, entity, baseTypeString);
};

export const $tenantResource: TenantResourceDecorator = (
  context: DecoratorContext,
  entity: Model,
) => {
  setResourceBaseType(context.program, entity, "Tenant");
};

export const $subscriptionResource: SubscriptionResourceDecorator = (
  context: DecoratorContext,
  entity: Model,
) => {
  setResourceBaseType(context.program, entity, "Subscription");
};

export const $locationResource: LocationResourceDecorator = (
  context: DecoratorContext,
  entity: Model,
) => {
  setResourceBaseType(context.program, entity, "Location");
};

export const $resourceGroupResource: ResourceGroupResourceDecorator = (
  context: DecoratorContext,
  entity: Model,
) => {
  setResourceBaseType(context.program, entity, "ResourceGroup");
};

export const $extensionResource: ExtensionResourceDecorator = (
  context: DecoratorContext,
  entity: Model,
) => {
  setResourceBaseType(context.program, entity, "Extension");
};

export const $armProviderNameValue: ArmProviderNameValueDecorator = (
  context: DecoratorContext,
  entity: Operation,
) => {
  const armProvider = getServiceNamespace(context.program, entity);
  if (armProvider === undefined) return;
  for (const [_, property] of entity.parameters.properties) {
    const segment = getSegment(context.program, property);
    if (segment === "providers" && property.type.kind === "String")
      property.type.value = armProvider;
  }
};

export const $identifiers: IdentifiersDecorator = (
  context: DecoratorContext,
  entity: ModelProperty | Type,
  properties: readonly string[],
) => {
  const { program } = context;
  const type = entity.kind === "ModelProperty" ? entity.type : entity;
  if (type.kind !== "Model" || !isArrayModelType(type) || type.indexer.value.kind !== "Model") {
    reportDiagnostic(program, {
      code: "decorator-param-wrong-type",
      messageId: "armIdentifiersIncorrectEntity",
      target: entity,
    });
    return;
  }

  context.program.stateMap(ArmStateKeys.armIdentifiers).set(entity, properties);
};

/**
 * This function returns identifiers using the '@identifiers' decorator
 *
 * @param program The program to process.
 * @param entity The array model type to check.
 * @returns returns list of arm identifiers for the given array model type if any or undefined.
 */
export function getArmIdentifiers(
  program: Program,
  entity: ModelProperty | Model,
): string[] | undefined {
  return program.stateMap(ArmStateKeys.armIdentifiers).get(entity);
}

/**
 * This function returns identifiers using the '@key' decorator.
 *
 * @param program The program to process.
 * @param entity The array model type to check.
 * @returns returns list of arm identifiers for the given array model type if any or undefined.
 */
export function getArmKeyIdentifiers(
  program: Program,
  entity: ArrayModelType,
): string[] | undefined {
  const value = entity.indexer.value;
  const result: string[] = [];
  if (value.kind === "Model") {
    for (const property of value.properties.values()) {
      const pathToKey = getPathToKey(program, property);
      if (pathToKey !== undefined && !pathToKey.endsWith("/id") && !pathToKey.endsWith("/name")) {
        result.push(property.name + pathToKey);
      } else if (getKeyName(program, property) && !["id", "name"].includes(property.name)) {
        result.push(property.name);
      }
    }

    if (!result.includes("id") && compilerGetProperty(value, "id") !== undefined) {
      result.push("id");
    }
  }

  return result.length > 0 ? result : undefined;
}

function getPathToKey(
  program: Program,
  entity: ModelProperty,
  visited = new Set<ModelProperty>(),
): string | undefined {
  if (entity.type.kind !== "Model") {
    return undefined;
  }
  if (visited.has(entity)) {
    return undefined;
  }
  visited.add(entity);

  for (const property of entity.type.properties.values()) {
    if (property.type.kind !== "Model" && getKeyName(program, property)) {
      return "/" + property.name;
    }
    if (property.type.kind === "Model") {
      const path = getPathToKey(program, property, visited);
      if (path !== undefined) {
        return "/" + property.name + path;
      }
    }
  }
  return undefined;
}

function getServiceNamespace(program: Program, type: Type | undefined): string | undefined {
  if (type === undefined) return undefined;
  switch (type.kind) {
    case "Operation":
      return (
        getServiceNamespace(program, type.namespace) ?? getServiceNamespace(program, type.interface)
      );
    case "Interface":
      return getServiceNamespace(program, type.namespace);
    case "Namespace":
      return (
        getArmProviderNamespace(program, type) ??
        (isGlobalNamespace(program, type)
          ? undefined
          : getServiceNamespace(program, type.namespace))
      );
    default:
      return undefined;
  }
}

export function setResourceBaseType(program: Program, resource: Model, type: string) {
  if (program.stateMap(ArmStateKeys.resourceBaseType).has(resource)) {
    reportDiagnostic(program, {
      code: "arm-resource-duplicate-base-parameter",
      target: resource,
    });
  }

  program.stateMap(ArmStateKeys.resourceBaseType).set(resource, type);
}

export function getResourceBaseType(program: Program, resource: Model): ResourceBaseType {
  const parentTracker = new Set<Model>();
  let parent = getParentResource(program, resource);
  while (parent !== undefined) {
    if (parentTracker.has(parent))
      reportDiagnostic(program, { code: "arm-resource-circular-ancestry", target: resource });
    parentTracker.add(parent);
    resource = parent;
    parent = getParentResource(program, resource);
  }
  const keyValue: string | undefined = program
    .stateMap(ArmStateKeys.resourceBaseType)
    .get(resource);
  return resolveResourceBaseType(keyValue);
}

export function resolveResourceBaseType(type?: string | undefined): ResourceBaseType {
  let resolvedType: ResourceBaseType = ResourceBaseType.ResourceGroup;
  if (type !== undefined) {
    switch (type) {
      case "Tenant":
        resolvedType = ResourceBaseType.Tenant;
        break;
      case "Subscription":
        resolvedType = ResourceBaseType.Subscription;
        break;
      case "Location":
        resolvedType = ResourceBaseType.Location;
        break;
      case "ResourceGroup":
        resolvedType = ResourceBaseType.ResourceGroup;
        break;
      case "Extension":
        resolvedType = ResourceBaseType.Extension;
        break;
      case "BuiltIn":
        resolvedType = ResourceBaseType.BuiltIn;
        break;
      case "BuiltInSubscription":
        resolvedType = ResourceBaseType.BuiltInSubscription;
        break;
      case "BuiltInResourceGroup":
        resolvedType = ResourceBaseType.BuiltInResourceGroup;
        break;
    }
  }
  return resolvedType;
}

export const [getResourceFeature, setResourceFeature] = useStateMap<
  Model | Operation | Interface | Namespace,
  EnumMember
>(ArmStateKeys.armFeature);

export const [getResourceFeatureSet, setResourceFeatureSet] = useStateMap<
  Namespace,
  Map<string, ArmFeatureFileOptions>
>(ArmStateKeys.armFeatureSet);

/**
 * Gets the enum configured by `@featureFiles`, or `undefined` when feature files are not configured.
 */
export const [getFeatureFileSet, setFeatureFileSet] = useStateMap<Namespace, Enum>(
  ArmStateKeys.armFeatureFileSet,
);

export const [getResourceFeatureOptions, setResourceFeatureOptions] = useStateMap<
  EnumMember,
  ArmFeatureFileOptions
>(ArmStateKeys.armFeatureOptions);

const commonFeatureOptions: ArmFeatureFileOptions = {
  featureName: "Common",
  fileName: "common",
  description: "",
};
export function getFeatureOptions(program: Program, feature: EnumMember): ArmFeatureFileOptions {
  const defaultFeatureName: string = (feature.value ?? feature.name) as string;
  const defaultOptions: ArmFeatureFileOptions = {
    featureName: defaultFeatureName,
    fileName: camelCase(defaultFeatureName),
    description: "",
  };
  return program.stateMap(ArmStateKeys.armFeatureOptions).get(feature) ?? defaultOptions;
}

/**
 * Get the FeatureOptions for a given type, these could be inherited from the namespace or parent type
 * @param program - The program to process.
 * @param entity - The type entity to get feature options for.
 * @returns The feature file options if found, otherwise the common feature options.
 */
export function getFeature(program: Program, entity: Type): ArmFeatureFileOptions {
  switch (entity.kind) {
    case "Namespace": {
      const feature = getResourceFeature(program, entity);
      if (feature === undefined) return commonFeatureOptions;
      const options = getFeatureOptions(program, feature);
      return options;
    }
    case "Interface": {
      let feature = getResourceFeature(program, entity);
      if (feature !== undefined) return getFeatureOptions(program, feature);
      const namespace = entity.namespace;
      if (namespace === undefined) return commonFeatureOptions;
      feature = getResourceFeature(program, namespace);
      if (feature === undefined) return commonFeatureOptions;
      return getFeatureOptions(program, feature);
    }
    case "Model": {
      let feature = getResourceFeature(program, entity);
      if (feature !== undefined) return getFeatureOptions(program, feature);
      if (isTemplateInstance(entity)) {
        for (const arg of entity.templateMapper.args) {
          if (arg.entityKind === "Type" && arg.kind === "Model") {
            const options = getFeature(program, arg);
            if (options !== commonFeatureOptions) return options;
          }
        }
      }
      const namespace = entity.namespace;
      if (namespace === undefined) return commonFeatureOptions;
      feature = getResourceFeature(program, namespace);
      if (feature === undefined) return commonFeatureOptions;
      return getFeatureOptions(program, feature);
    }
    case "Operation": {
      const opFeature = getResourceFeature(program, entity);
      if (opFeature !== undefined) return getFeatureOptions(program, opFeature);
      const opInterface = entity.interface;
      if (opInterface !== undefined) {
        return getFeature(program, opInterface);
      }
      const namespace = entity.namespace;
      if (namespace === undefined) return commonFeatureOptions;
      const feature = getResourceFeature(program, namespace);
      if (feature === undefined) return commonFeatureOptions;
      return getFeatureOptions(program, feature);
    }
    case "EnumMember": {
      return getFeature(program, entity.enum);
    }
    case "UnionVariant": {
      return getFeature(program, entity.union);
    }
    case "ModelProperty": {
      if (entity.model === undefined) return commonFeatureOptions;
      return getFeature(program, entity.model);
    }
    case "Enum":
    case "Union":
    case "Scalar": {
      const namespace = entity.namespace;
      if (namespace === undefined) return commonFeatureOptions;
      const feature = getResourceFeature(program, namespace);
      if (feature === undefined) return commonFeatureOptions;
      return getFeatureOptions(program, feature);
    }

    default:
      return commonFeatureOptions;
  }
}

export const $feature: FeatureDecorator = (
  context: DecoratorContext,
  entity: Model | Operation | Interface | Namespace,
  featureName: EnumMember,
) => {
  const { program } = context;
  setResourceFeature(program, entity, featureName);
};

export const $features: FeaturesDecorator = (
  context: DecoratorContext,
  entity: Namespace,
  features: Enum,
) => {
  const { program } = context;
  let featureMap: Map<string, ArmFeatureFileOptions> | undefined = getResourceFeatureSet(
    program,
    entity,
  );
  if (featureMap !== undefined) {
    return;
  }
  featureMap = new Map<string, ArmFeatureFileOptions>();

  for (const member of features.members.values()) {
    const options = getFeatureOptions(program, member); // Ensure defaults are created
    featureMap.set(options.featureName, options);
  }
  const common = [...featureMap.keys()].some((k) => k.toLowerCase() === "common");
  if (!common) {
    featureMap.set("Common", commonFeatureOptions);
  }
  setResourceFeatureSet(program, entity, featureMap);
};

export const $featureOptions: FeatureOptionsDecorator = (
  context: DecoratorContext,
  entity: EnumMember,
  options: ArmFeatureOptions,
) => {
  setResourceFeatureOptions(context.program, entity, options);
};

// New Azure.ResourceManager namespace decorators
export const $featureFile: FeatureFileDecorator = (
  context: DecoratorContext,
  entity: Model | Operation | Interface | Namespace,
  featureName: EnumMember,
) => {
  setResourceFeature(context.program, entity, featureName);
};
export const $featureFiles: FeatureFilesDecorator = (
  context: DecoratorContext,
  entity: Namespace,
  features: Enum,
) => {
  setFeatureFileSet(context.program, entity, features);
  $features(context, entity, features);
};
export const $featureFileOptions: FeatureFileOptionsDecorator = (
  context: DecoratorContext,
  entity: EnumMember,
  options: ArmFeatureFileOptions,
) => {
  if (options.version !== undefined && options.version.trim().length === 0) {
    reportDiagnostic(context.program, {
      code: "invalid-feature-file-version",
      target: entity,
    });
    return;
  }
  setResourceFeatureOptions(context.program, entity, options);
};
