import type { AzureResourceManagerBaseTypesDecorators } from "../generated-defs/Azure.ResourceManager.BaseTypes.js";
import type { AzureResourceManagerDecorators } from "../generated-defs/Azure.ResourceManager.js";
import type { AzureResourceManagerLegacyDecorators } from "../generated-defs/Azure.ResourceManager.Legacy.js";
import { $azureBaseType } from "./base-types.js";
import { $armCommonTypesVersion, $externalTypeRef } from "./common-types.js";
import { $nonStandardResourceOperation } from "./legacy.decorators.js";
import { $armLibraryNamespace, $armProviderNamespace, $useLibraryNamespace } from "./namespace.js";
import {
  $armOperationRoute,
  $armResourceAction,
  $armResourceCheckExistence,
  $armResourceCollectionAction,
  $armResourceCreateOrUpdate,
  $armResourceDelete,
  $armResourceList,
  $armResourceRead,
  $armResourceUpdate,
  $providerOperation,
  $renamePathParameter,
} from "./operations.js";
import {
  $armExternalType,
  $armProviderNameValue,
  $armResourceOperations,
  $armVirtualResource,
  $customAzureResource,
  $extensionResource,
  $feature,
  $featureFile,
  $featureFileOptions,
  $featureFiles,
  $featureOptions,
  $features,
  $identifiers,
  $locationResource,
  $nonStandardResource,
  $resourceBaseType,
  $resourceGroupResource,
  $singleton,
  $subscriptionResource,
  $tenantResource,
} from "./resource.js";

export { $lib } from "./lib.js";
export { $provideTypeInfo } from "./type-info.js";

/** @internal */
export const $decorators = {
  "Azure.ResourceManager": {
    providerOperation: $providerOperation,
    armResourceCollectionAction: $armResourceCollectionAction,
    armProviderNameValue: $armProviderNameValue,
    armProviderNamespace: $armProviderNamespace,
    useLibraryNamespace: $useLibraryNamespace,
    armLibraryNamespace: $armLibraryNamespace,
    singleton: $singleton,
    tenantResource: $tenantResource,
    subscriptionResource: $subscriptionResource,
    locationResource: $locationResource,
    resourceGroupResource: $resourceGroupResource,
    extensionResource: $extensionResource,
    armResourceAction: $armResourceAction,
    armResourceCreateOrUpdate: $armResourceCreateOrUpdate,
    armResourceRead: $armResourceRead,
    armResourceUpdate: $armResourceUpdate,
    armResourceDelete: $armResourceDelete,
    armResourceList: $armResourceList,
    armResourceCheckExistence: $armResourceCheckExistence,
    armResourceOperations: $armResourceOperations,
    armCommonTypesVersion: $armCommonTypesVersion,
    armVirtualResource: $armVirtualResource,
    resourceBaseType: $resourceBaseType,
    identifiers: $identifiers,
    featureFile: $featureFile,
    featureFiles: $featureFiles,
    featureFileOptions: $featureFileOptions,
  } satisfies AzureResourceManagerDecorators,
  "Azure.ResourceManager.BaseTypes": {
    azureBaseType: $azureBaseType,
  } satisfies AzureResourceManagerBaseTypesDecorators,
  "Azure.ResourceManager.Legacy": {
    customAzureResource: $customAzureResource,
    nonStandardResource: $nonStandardResource,
    externalTypeRef: $externalTypeRef,
    armOperationRoute: $armOperationRoute,
    armExternalType: $armExternalType,
    nonStandardResourceOperation: $nonStandardResourceOperation,
    renamePathParameter: $renamePathParameter,
    feature: $feature,
    features: $features,
    featureOptions: $featureOptions,
  } satisfies AzureResourceManagerLegacyDecorators,
};
