import type { Model, Operation, Program } from "@typespec/compiler";

import type {
  NonStandardResourceOperationDecorator,
  NonStandardResourceOperationOptions,
} from "../generated-defs/Azure.ResourceManager.Legacy.js";
import type {
  ArmLifecycleOperationKind,
  ArmOperationIdentifier,
  ArmResourceOperationsData,
} from "./operations.js";
import { applyLegacyResourceOperation } from "./private.decorators.js";
import { ArmStateKeys } from "./state.js";

export const $nonStandardResourceOperation: NonStandardResourceOperationDecorator = (
  context,
  target,
  resourceType,
  options: NonStandardResourceOperationOptions,
) => {
  removeArmResourceOperation(context.program, target);
  applyLegacyResourceOperation(
    context,
    target,
    resourceType,
    options.operationType,
    options.resourceName,
    options.appendActionSegment ?? false,
  );
};

function removeArmResourceOperation(program: Program, target: Operation): void {
  const operationLists = program.stateMap(ArmStateKeys.resourceOperationList) as Map<
    Model,
    Set<ArmOperationIdentifier>
  >;
  for (const [resourceType, operations] of operationLists) {
    const remaining = new Set(
      [...operations].filter((operation) => operation.operation !== target),
    );
    if (remaining.size !== operations.size) {
      operationLists.set(resourceType, remaining);
    }
  }

  const resourceOperations = program.stateMap(ArmStateKeys.armResourceOperations) as Map<
    Model,
    ArmResourceOperationsData
  >;
  for (const operations of resourceOperations.values()) {
    for (const kind of Object.keys(operations.lifecycle) as ArmLifecycleOperationKind[]) {
      if (operations.lifecycle[kind]?.operation === target) {
        delete operations.lifecycle[kind];
      }
    }
    for (const collection of [operations.lists, operations.actions]) {
      for (const [name, operation] of Object.entries(collection)) {
        if (operation.operation === target) {
          delete collection[name];
        }
      }
    }
  }

  program.stateMap(ArmStateKeys.armResourceOperationData).delete(target);
}
