import type { SdkNullableType } from "@azure-tools/typespec-client-generator-core";

import { resolveReference } from "../../framework/reference.js";
import type { SdkContext } from "../../utils/interfaces.js";
import { type EmitTypeOptions, getTypeExpression } from "./get-type-expression.js";
import { shouldEmitInline } from "./utils.js";

export function getNullableExpression(
  context: SdkContext,
  type: SdkNullableType,
  options: EmitTypeOptions = {},
): string {
  if (shouldEmitInline(type, options)) {
    // Check if we should ignore null for optional properties
    const ignoreNullableOnOptional = context.emitterOptions?.ignoreNullableOnOptional ?? false;
    const isOptional = options.isOptional ?? false;

    const nonNullableType = getTypeExpression(context, type.type, options);
    // If the property is optional and we should ignore nullable, just return the non-nullable type
    if (ignoreNullableOnOptional && isOptional) {
      return nonNullableType;
    }
    return `(${nonNullableType}) | null`;
  } else {
    return resolveReference(type);
  }
}
