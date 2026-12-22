import type { FunctionContext, ModelProperty, Operation, Type } from "@typespec/compiler";
import { $ } from "@typespec/compiler/typekit";

import { EXACT_NAME_PREFIX, responseOverrideKey } from "./internal-utils.js";
import { reportDiagnostic } from "./lib.js";

// Helper function to clone an operation with new parameters and/or return type
function cloneOperation(
  tk: ReturnType<typeof $>,
  operation: Operation,
  options: {
    parameters?: ModelProperty[];
    returnType?: Type;
  },
): Operation {
  const newOp = tk.operation.create({
    name: operation.name,
    parameters: options.parameters ?? [...operation.parameters.properties.values()],
    returnType: options.returnType ?? operation.returnType,
  });

  // Copy decorators from the original operation
  if (operation.decorators) {
    newOp.decorators = [...operation.decorators];
    // Re-finish the type so the copied decorators are applied
    tk.type.finishType(newOp);
  }

  // Set the source operation for tracing
  newOp.sourceOperation = operation.sourceOperation ?? operation;

  return newOp;
}

// Helper function to clone a model property
function cloneModelProperty(tk: ReturnType<typeof $>, prop: ModelProperty): ModelProperty {
  const clonedProp = tk.modelProperty.create({
    name: prop.name,
    type: prop.type,
    optional: prop.optional,
    defaultValue: prop.defaultValue,
  });
  // Copy decorators from the original property
  if (prop.decorators) {
    clonedProp.decorators = [...prop.decorators];
  }
  // Finish the type so decorators are applied
  tk.type.finishType(clonedProp);
  return clonedProp;
}

/**
 * Replace a parameter in an operation with a new parameter definition.
 *
 * @param context The function context provided by TypeSpec
 * @param operation The operation to transform
 * @param selector The parameter to replace - either a string name or a ModelProperty reference
 * @param replacement The replacement parameter
 * @returns A new operation with the parameter replaced
 */
export function replaceParameter(
  context: FunctionContext,
  operation: Operation,
  selector: string | ModelProperty,
  replacement: ModelProperty,
): Operation {
  const program = context.program;
  const tk = $(program);

  // Find the parameter to replace
  const selectorName = typeof selector === "string" ? selector : selector.name;
  const existingParam = operation.parameters.properties.get(selectorName);

  if (!existingParam) {
    reportDiagnostic(program, {
      code: "replace-parameter-not-found",
      format: { paramName: selectorName, operationName: operation.name },
      target: context.functionCallTarget,
    });
    // Return the original operation unchanged
    return operation;
  }

  // Build the new parameters by cloning properties
  const newProperties: ModelProperty[] = [];

  for (const [name, prop] of operation.parameters.properties) {
    if (name === selectorName) {
      newProperties.push(cloneModelProperty(tk, replacement));
    } else {
      newProperties.push(cloneModelProperty(tk, prop));
    }
  }

  return cloneOperation(tk, operation, { parameters: newProperties });
}

/**
 * Remove a parameter from an operation.
 *
 * @param context The function context provided by TypeSpec
 * @param operation The operation to transform
 * @param selector The parameter to remove - either a string name or a ModelProperty reference
 * @returns A new operation with the parameter removed
 */
export function removeParameter(
  context: FunctionContext,
  operation: Operation,
  selector: string | ModelProperty,
): Operation {
  const program = context.program;
  const tk = $(program);

  // Find the parameter to remove
  const selectorName = typeof selector === "string" ? selector : selector.name;
  const existingParam = operation.parameters.properties.get(selectorName);

  if (!existingParam) {
    reportDiagnostic(program, {
      code: "remove-parameter-not-found",
      format: { paramName: selectorName, operationName: operation.name },
      target: context.functionCallTarget,
    });
    return operation;
  }

  // Build the new parameters, excluding the one to remove
  const newProperties: ModelProperty[] = [];

  for (const [name, prop] of operation.parameters.properties) {
    if (name !== selectorName) {
      newProperties.push(cloneModelProperty(tk, prop));
    }
  }

  return cloneOperation(tk, operation, { parameters: newProperties });
}

/**
 * Add a new parameter to an operation.
 *
 * @param context The function context provided by TypeSpec
 * @param operation The operation to transform
 * @param parameter The parameter to add to the operation
 * @returns A new operation with the parameter added
 */
export function addParameter(
  context: FunctionContext,
  operation: Operation,
  parameter: ModelProperty,
): Operation {
  const program = context.program;
  const tk = $(program);

  // Check if a parameter with the same name already exists
  if (operation.parameters.properties.has(parameter.name)) {
    reportDiagnostic(program, {
      code: "add-parameter-duplicate",
      format: { paramName: parameter.name, operationName: operation.name },
      target: context.functionCallTarget,
    });
    return operation;
  }

  // Clone all existing parameters and add the new one
  const newProperties: ModelProperty[] = [];
  for (const prop of operation.parameters.properties.values()) {
    newProperties.push(cloneModelProperty(tk, prop));
  }
  newProperties.push(cloneModelProperty(tk, parameter));

  return cloneOperation(tk, operation, { parameters: newProperties });
}

/**
 * Reorder parameters of an operation according to the specified order.
 *
 * @param context The function context provided by TypeSpec
 * @param operation The operation to transform
 * @param order An array of parameter names specifying the desired order
 * @returns A new operation with parameters reordered
 */
export function reorderParameters(
  context: FunctionContext,
  operation: Operation,
  order: readonly string[],
): Operation {
  const program = context.program;
  const tk = $(program);

  const paramMap = new Map<string, ModelProperty>();
  for (const prop of operation.parameters.properties.values()) {
    paramMap.set(prop.name, prop);
  }

  // Build a Set from order to detect duplicates and enable O(1) lookups
  const orderSet = new Set<string>();
  for (const paramName of order) {
    if (orderSet.has(paramName)) {
      reportDiagnostic(program, {
        code: "reorder-parameter-duplicate",
        format: { paramName, operationName: operation.name },
        target: context.functionCallTarget,
      });
      return operation;
    }
    orderSet.add(paramName);
  }

  // Validate that all parameters in the order list exist in the operation
  for (const paramName of orderSet) {
    if (!paramMap.has(paramName)) {
      reportDiagnostic(program, {
        code: "reorder-parameter-not-found",
        format: { paramName, operationName: operation.name },
        target: context.functionCallTarget,
      });
      return operation;
    }
  }

  // Validate that all parameters in the operation are in the order list
  for (const paramName of paramMap.keys()) {
    if (!orderSet.has(paramName)) {
      reportDiagnostic(program, {
        code: "reorder-parameter-missing",
        format: { paramName, operationName: operation.name },
        target: context.functionCallTarget,
      });
      return operation;
    }
  }

  // Build parameters in the specified order
  const newProperties: ModelProperty[] = [];
  for (const paramName of order) {
    const prop = paramMap.get(paramName)!;
    newProperties.push(cloneModelProperty(tk, prop));
  }

  return cloneOperation(tk, operation, { parameters: newProperties });
}

/**
 * Replace the method response type of an operation with `void`.
 *
 * The operation's HTTP response metadata is preserved; only the client method
 * return type is changed when the operation is used with `@override`.
 *
 * @param context The function context provided by TypeSpec
 * @param operation The operation to transform
 * @returns A new operation whose method response type is `void`
 */
export function replaceResponseWithVoid(context: FunctionContext, operation: Operation): Operation {
  const tk = $(context.program);
  const replacement = cloneOperation(tk, operation, {
    returnType: tk.intrinsic.void,
  });
  context.program.stateMap(responseOverrideKey).set(replacement, true);
  return replacement;
}

/**
 * Replace the method response type of an operation with the raw bytes of the HTTP response body.
 *
 * The operation's HTTP response metadata is preserved; only the client method
 * return type is changed when the operation is used with `@override`.
 *
 * @param context The function context provided by TypeSpec
 * @param operation The operation to transform
 * @returns A new operation whose method response type is `bytes`
 */
export function replaceResponseWithBytes(
  context: FunctionContext,
  operation: Operation,
): Operation {
  const tk = $(context.program);
  const replacement = cloneOperation(tk, operation, {
    returnType: tk.builtin.bytes,
  });
  context.program.stateMap(responseOverrideKey).set(replacement, true);
  return replacement;
}

/**
 * Mark a client name as exact, preventing language emitters from applying
 * their usual casing transformations.
 *
 * @param context The function context provided by TypeSpec
 * @param name The exact name to preserve
 * @returns The name prefixed with an internal marker
 */
export function exact(context: FunctionContext, name: string): string {
  return `${EXACT_NAME_PREFIX}${name}`;
}

/**
 * Check whether a name string carries the exact-name marker.
 *
 * @param name The name to check
 * @returns true if the name was produced by the `exact()` function
 */
export function hasExactNameMarker(name: string): boolean {
  return name.startsWith(EXACT_NAME_PREFIX);
}

/**
 * Strip the exact-name marker from a name string and return both
 * the clean name and whether the marker was present.
 *
 * @param name The name to normalize
 * @returns An object with the clean name and whether it was marked as exact
 */
export function normalizeExactName(name: string): {
  name: string;
  isExactName: boolean;
} {
  if (name.startsWith(EXACT_NAME_PREFIX)) {
    return { name: name.slice(EXACT_NAME_PREFIX.length), isExactName: true };
  }
  return { name, isExactName: false };
}
