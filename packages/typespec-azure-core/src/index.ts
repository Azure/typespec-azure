export const namespace = "Azure.Core";

export { $lib } from "./lib.js";
export { $linter } from "./linter.js";

export { diffKinds, isDiffKind, type DiffKind } from "./breaking-change-kinds.js";
export * from "./decorators.js";
export {
  getAzureServiceConfigurations,
  type AzureServiceConfiguration,
  type AzureServiceConfigurations,
} from "./decorators/azure-service-configurations.js";
export * from "./decorators/breaking-change.js";
export { extractLroStates } from "./decorators/lro-status.js";
export {
  getOperationLinks,
  type OperationLink,
  type OperationLinkMetadata,
} from "./decorators/operation-link.js";
export {
  getApiVersionOverride,
  getEffectiveApiVersionOverride,
} from "./decorators/override-api-version.js";
export { isPreviewVersion } from "./decorators/preview-version.js";
export {
  getArmResourceIdentifierConfig,
  type ArmResourceIdentifierConfig,
} from "./decorators/private/arm-resource-identifier-config.js";
export {
  getAsEmbeddingVector,
  type EmbeddingVectorMetadata,
} from "./decorators/private/embedding-vector.js";
export { getParameterizedNextLinkArguments } from "./decorators/private/parameterized-next-link-config.js";
export { getUnionAsEnum, type UnionEnum } from "./helpers/union-enums.js";
export { AzureCoreStateKeys as BreakingChangeStateKeys } from "./lib.js";
export * from "./lro-helpers.js";
export {
  createHttpRule,
  type HttpRuleDefinition,
  type HttpRuleNodeListener,
} from "./rules/http-rule.js";
export * from "./rules/prevent-rest-library.js";
export * from "./rules/use-standard-operations.js";
export { FinalStateValue } from "./state/final-state.js";
export * from "./traits.js";
export * from "./utils.js";
/** @internal */
export { $decorators } from "./tsp-index.js";
