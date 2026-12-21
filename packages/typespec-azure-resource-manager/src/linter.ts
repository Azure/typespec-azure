import { defineLinter } from "@typespec/compiler";

import { armAgentBaseTypeChildResourcesRule } from "./rules/arm-agent-base-type-child-resources.js";
import { armAgentBaseTypeLifecycleOperationsRule } from "./rules/arm-agent-base-type-lifecycle-operations.js";
import { armCommonTypesVersionRule } from "./rules/arm-common-types-version.js";
import { armCustomResourceNoKey } from "./rules/arm-custom-resource-no-key.js";
import { armCustomResourceUsageDiscourage } from "./rules/arm-custom-resource-usage-discourage.js";
import { armDeleteResponseCodesRule } from "./rules/arm-delete-response-codes.js";
import { armFeatureFileUsageDiscourage } from "./rules/arm-feature-file-usage-discourage.js";
import { armNoPathCasingConflictsRule } from "./rules/arm-no-path-casing-conflicts.js";
import { armNoRecordRule } from "./rules/arm-no-record.js";
import { armPostResponseCodesRule } from "./rules/arm-post-response-codes.js";
import { armPutResponseCodesRule } from "./rules/arm-put-response-codes.js";
import { armResourceActionAttachmentRule } from "./rules/arm-resource-action-attachment.js";
import { armResourceActionNoSegmentRule } from "./rules/arm-resource-action-no-segment.js";
import { armResourceDuplicatePropertiesRule } from "./rules/arm-resource-duplicate-property.js";
import { interfacesRule } from "./rules/arm-resource-interfaces.js";
import { armResourceInvalidActionVerbRule } from "./rules/arm-resource-invalid-action-verb.js";
import { armResourceEnvelopeProperties } from "./rules/arm-resource-invalid-envelope-property.js";
import { armResourceInvalidVersionFormatRule } from "./rules/arm-resource-invalid-version-format.js";
import { armResourceKeyInvalidCharsRule } from "./rules/arm-resource-key-invalid-chars.js";
import { armResourceNamePatternRule } from "./rules/arm-resource-name-pattern.js";
import { armResourceOperationsRule } from "./rules/arm-resource-operation-response.js";
import { patchOperationsRule } from "./rules/arm-resource-patch.js";
import { armResourcePathInvalidCharsRule } from "./rules/arm-resource-path-invalid-chars.js";
import { armResourceProvisioningStateRule } from "./rules/arm-resource-provisioning-state-rule.js";
import { beyondNestingRule } from "./rules/beyond-nesting-levels.js";
import { envelopePropertiesRules } from "./rules/envelope-properties.js";
import { improperSubscriptionListOperationRule } from "./rules/improper-subscription-list-operation.js";
import { listResponseEnvelopeRule } from "./rules/list-response-envelope.js";
import { lroLocationHeaderRule } from "./rules/lro-location-header.js";
import { lroMissingPollingMetadataRule } from "./rules/lro-missing-polling-metadata.js";
import { lroResponseMismatchRule } from "./rules/lro-response-mismatch.js";
import { missingErrorResponseRule } from "./rules/missing-error-response.js";
import { missingXmsIdentifiersRule } from "./rules/missing-x-ms-identifiers.js";
import { modelAsResourceRule } from "./rules/model-as-resource.js";
import { noEmptyModel } from "./rules/no-empty-model.js";
import { noEmptyPostResponseRule } from "./rules/no-empty-post-response.js";
import { noOverridePropsRule } from "./rules/no-override-props.js";
import { noQueryInCollectionRule } from "./rules/no-query-in-collection.js";
import { noQueryInPointOpRule } from "./rules/no-query-in-point-op.js";
import { noQueryInPostRule } from "./rules/no-query-in-post.js";
import { noRepeatedPathInfoRule } from "./rules/no-repeated-path-info.js";
import { noReservedResourcePropertyRule } from "./rules/no-reserved-resource-property.js";
import { deleteOperationMissingRule } from "./rules/no-resource-delete-operation.js";
import { noResourceDuplicatesRule } from "./rules/no-resource-duplicates.js";
import { noResourceNameConflictRule } from "./rules/no-resource-name-conflict.js";
import { noResponseBodyRule } from "./rules/no-response-body.js";
import { noTagsOnProxyResourceRule } from "./rules/no-tags-on-proxy-resource.js";
import { noTenantLevelApisRule } from "./rules/no-tenant-level-apis.js";
import { noUnsafePatchBodyPropertiesRule } from "./rules/no-unsafe-patch-body-properties.js";
import { operationsInterfaceMissingRule } from "./rules/operations-interface-missing.js";
import { patchEnvelopePropertiesRules } from "./rules/patch-envelope-properties.js";
import { privateEndpointApisMissingRule } from "./rules/private-endpoint-apis-missing.js";
import { privateLinkResourceSchemaRule } from "./rules/private-link-resource-schema.js";
import { providerOrResourceOperationRule } from "./rules/provider-or-resource-operation.js";
import { requireErrorDecoratorRule } from "./rules/require-error-decorator.js";
import { resourceEnvelopeSchemaRule } from "./rules/resource-envelope-schema.js";
import { resourceMissingListRule } from "./rules/resource-missing-list.js";
import { resourceMissingReadRule } from "./rules/resource-missing-read.js";
import { resourceNameRule } from "./rules/resource-name.js";
import { retryAfterRule } from "./rules/retry-after.js";
import { scopePathSegmentCasingRule } from "./rules/scope-path-segment-casing.js";
import { secretProprule } from "./rules/secret-prop.js";
import { trackedResourceRequiredOperationsRule } from "./rules/tracked-resource-required-operations.js";
import { unsupportedTypeRule } from "./rules/unsupported-type.js";
import { useApiVersionRule } from "./rules/use-api-version.js";
import { useApplicationJsonContentTypeRule } from "./rules/use-application-json-content-type.js";
import { useInterfaceRule } from "./rules/use-interface.js";
import { useModelRequestBodyRule } from "./rules/use-model-request-body.js";
import { useOperationDecoratorRule } from "./rules/use-operation-decorator.js";
import { useProviderOperationVerbRule } from "./rules/use-provider-operation-verb.js";
import { useRelationshipRequiredPropertiesRule } from "./rules/use-relationship-required-properties.js";
import { useResourcePathForPutRule } from "./rules/use-resource-path-for-put.js";
import { useScopeForExtensionRoutingRule } from "./rules/use-scope-for-extension-routing.js";
import { useScopePathStandardNameRule } from "./rules/use-scope-path-standard-name.js";
import { useStandardErrorRule } from "./rules/use-standard-error.js";
import { useStandardOperationsResponseRule } from "./rules/use-standard-operations-response.js";
import { useStandardResourcePathRule } from "./rules/use-standard-resource-path.js";
import { useStandardResponseCodesRule } from "./rules/use-standard-response-codes.js";
import { versionProgressionRule } from "./rules/version-progression.js";

const rules = [
  armAgentBaseTypeChildResourcesRule,
  armAgentBaseTypeLifecycleOperationsRule,
  useRelationshipRequiredPropertiesRule,
  armNoRecordRule,
  armNoPathCasingConflictsRule,
  scopePathSegmentCasingRule,
  noOverridePropsRule,
  armCommonTypesVersionRule,
  armDeleteResponseCodesRule,
  armPutResponseCodesRule,
  armPostResponseCodesRule,
  lroResponseMismatchRule,
  missingErrorResponseRule,
  useStandardErrorRule,
  useStandardOperationsResponseRule,
  armResourceActionAttachmentRule,
  armResourceActionNoSegmentRule,
  armResourceDuplicatePropertiesRule,
  armResourceEnvelopeProperties,
  armResourceInvalidVersionFormatRule,
  armResourceKeyInvalidCharsRule,
  armResourceNamePatternRule,
  armResourceOperationsRule,
  useApiVersionRule,
  useApplicationJsonContentTypeRule,
  useOperationDecoratorRule,
  useProviderOperationVerbRule,
  armResourcePathInvalidCharsRule,
  armResourceProvisioningStateRule,
  versionProgressionRule,
  armCustomResourceNoKey,
  armCustomResourceUsageDiscourage,
  armFeatureFileUsageDiscourage,
  beyondNestingRule,
  listResponseEnvelopeRule,
  noQueryInCollectionRule,
  useInterfaceRule,
  deleteOperationMissingRule,
  envelopePropertiesRules,
  interfacesRule,
  armResourceInvalidActionVerbRule,
  improperSubscriptionListOperationRule,
  lroLocationHeaderRule,
  lroMissingPollingMetadataRule,
  missingXmsIdentifiersRule,
  noResponseBodyRule,
  noQueryInPostRule,
  noRepeatedPathInfoRule,
  operationsInterfaceMissingRule,
  noUnsafePatchBodyPropertiesRule,
  patchEnvelopePropertiesRules,
  patchOperationsRule,
  privateEndpointApisMissingRule,
  privateLinkResourceSchemaRule,
  resourceNameRule,
  resourceEnvelopeSchemaRule,
  resourceMissingReadRule,
  retryAfterRule,
  unsupportedTypeRule,
  useModelRequestBodyRule,
  useStandardResponseCodesRule,
  secretProprule,
  noEmptyModel,
  noEmptyPostResponseRule,
  noReservedResourcePropertyRule,
  noTagsOnProxyResourceRule,
  noTenantLevelApisRule,
  noQueryInPointOpRule,
  useResourcePathForPutRule,
  useStandardResourcePathRule,
  useScopeForExtensionRoutingRule,
  useScopePathStandardNameRule,
  noResourceNameConflictRule,
  noResourceDuplicatesRule,
  requireErrorDecoratorRule,
  trackedResourceRequiredOperationsRule,
  resourceMissingListRule,
  modelAsResourceRule,
  providerOrResourceOperationRule,
];

export const $linter = defineLinter({
  rules,
  ruleSets: {
    all: {
      enable: Object.fromEntries(
        rules.map((rule) => [
          `@azure-tools/typespec-azure-resource-manager/${rule.name}`,
          rule !== useScopeForExtensionRoutingRule &&
            rule !== useStandardResourcePathRule &&
            rule !== trackedResourceRequiredOperationsRule &&
            rule !== resourceMissingListRule &&
            rule !== modelAsResourceRule &&
            rule !== useProviderOperationVerbRule,
        ]),
      ),
    },
  },
});
