import {
  createRule,
  type DiagnosticMessages,
  type LinterRuleContext,
  type LinterRuleDefinition,
  type Program,
  type SemanticNodeListener,
} from "@typespec/compiler";
import type { ArmResourceOperation } from "../operations.js";
import { resolveArmResources, type Provider, type ResolvedResource } from "../resource.js";

export interface ArmRuleNodeListener extends SemanticNodeListener {
  /** Called once with the resolved ARM provider returned by `resolveArmResources`. */
  armProvider?: (provider: Provider) => void;
  /** Called once for each resolved ARM resource returned by `resolveArmResources`. */
  armResource?: (resource: ResolvedResource, provider: Provider) => void;
  /** Called for each lifecycle, list, action, or associated operation of each resolved resource. */
  armResourceOperation?: (operation: ArmResourceOperation, resource: ResolvedResource) => void;
  /** Called once for each provider-level operation returned by `resolveArmResources`. */
  armProviderOperation?: (operation: ArmResourceOperation, provider: Provider) => void;
}

type ArmRuleDefinitionBase<
  N extends string,
  DM extends DiagnosticMessages,
  Options extends Record<string, unknown> = Record<string, never>,
> = Omit<LinterRuleDefinition<N, DM, Options>, "async" | "create">;

export type ArmRuleDefinition<
  N extends string,
  DM extends DiagnosticMessages,
  Options extends Record<string, unknown> = Record<string, never>,
> =
  | (ArmRuleDefinitionBase<N, DM, Options> & {
      async?: false;
      create(
        context: LinterRuleContext<DM, Options>,
      ): ArmRuleNodeListener & { exit?: (context: Program) => void | undefined };
    })
  | (ArmRuleDefinitionBase<N, DM, Options> & {
      async: true;
      create(
        context: LinterRuleContext<DM, Options>,
      ): ArmRuleNodeListener & { exit?: (context: Program) => Promise<void | undefined> };
    });

/**
 * Create a linter rule with ARM resource and provider hooks backed by
 * `resolveArmResources`, while still supporting standard
 * `SemanticNodeListener` and `exit` callbacks.
 */
export function createArmRule<
  const N extends string,
  const T extends DiagnosticMessages,
  const Options extends Record<string, unknown> = Record<string, never>,
>(definition: ArmRuleDefinition<N, T, Options>): LinterRuleDefinition<N, T, Options> {
  return createRule({
    ...definition,
    create(context) {
      const {
        armProvider,
        armResource,
        armResourceOperation,
        armProviderOperation,
        root,
        ...rest
      } = definition.create(context);
      const listener: SemanticNodeListener & {
        exit?: (program: Program) => void | Promise<void | undefined>;
      } = { ...rest };

      if (root || armProvider || armResource || armResourceOperation || armProviderOperation) {
        listener.root = (program) => {
          root?.(program);
          if (armProvider || armResource || armResourceOperation || armProviderOperation) {
            const provider = resolveArmResources(program);
            armProvider?.(provider);
            if (armResource || armResourceOperation) {
              for (const resource of provider.resources ?? []) {
                armResource?.(resource, provider);
                if (armResourceOperation) {
                  const operations = [
                    ...Object.values(resource.operations.lifecycle).flatMap((items) => items ?? []),
                    ...resource.operations.lists,
                    ...resource.operations.actions,
                    ...(resource.associatedOperations ?? []),
                  ];
                  for (const operation of operations) {
                    armResourceOperation(operation, resource);
                  }
                }
              }
            }
            if (armProviderOperation) {
              for (const operation of provider.providerOperations ?? []) {
                armProviderOperation(operation, provider);
              }
            }
          }
        };
      }

      return listener;
    },
  } as LinterRuleDefinition<N, T, Options>);
}
