import type {
  LegacyResourceOperationDecorator,
  LegacyResourceOperationOptions,
} from "../generated-defs/Azure.ResourceManager.Legacy.js";
import { applyLegacyResourceOperation } from "./private.decorators.js";

export const $legacyResourceOperation: LegacyResourceOperationDecorator = (
  context,
  target,
  resourceType,
  operationType,
  options?: LegacyResourceOperationOptions,
) => {
  applyLegacyResourceOperation(
    context,
    target,
    resourceType,
    operationType,
    options?.resourceName,
    options?.appendActionSegment ?? false,
  );
};
