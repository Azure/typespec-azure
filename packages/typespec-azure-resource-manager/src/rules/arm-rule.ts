import {
  createRule,
  type DiagnosticMessages,
  type LinterRuleContext,
  type LinterRuleDefinition,
  type Program,
  type SemanticNodeListener,
} from "@typespec/compiler";
import type { ArmResourceOperation } from "../operations.js";
import {
  getArmResources,
  resolveArmResources,
  type ArmResourceDetails,
  type Provider,
  type ResolvedResource,
} from "../resource.js";

export interface ArmRuleNodeListener extends SemanticNodeListener {
  /** Called once for each ARM resource returned by `getArmResources`. */
  armResource?: (resource: ArmResourceDetails, resources: readonly ArmResourceDetails[]) => void;
  /** Called once with the resolved ARM provider returned by `resolveArmResources`. */
  armProvider?: (provider: Provider) => void;
  /** Called once for each resolved ARM resource returned by `resolveArmResources`. */
  resolvedArmResource?: (resource: ResolvedResource, provider: Provider) => void;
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
 * `getArmResources` and `resolveArmResources`, while still supporting standard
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
      const { armResource, armProvider, resolvedArmResource, armProviderOperation, root, ...rest } =
        definition.create(context);
      const listener: SemanticNodeListener & {
        exit?: (program: Program) => void | Promise<void | undefined>;
      } = { ...rest };

      if (root || armResource || armProvider || resolvedArmResource || armProviderOperation) {
        listener.root = (program) => {
          root?.(program);
          if (armResource) {
            const resources = getArmResources(program);
            for (const resource of resources) {
              armResource(resource, resources);
            }
          }
          if (armProvider || resolvedArmResource || armProviderOperation) {
            const provider = resolveArmResources(program);
            armProvider?.(provider);
            if (resolvedArmResource) {
              for (const resource of provider.resources ?? []) {
                resolvedArmResource(resource, provider);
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
