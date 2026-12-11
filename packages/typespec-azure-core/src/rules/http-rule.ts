import {
  createRule,
  type DiagnosticMessages,
  type LinterRuleContext,
  type LinterRuleDefinition,
  type Namespace,
  type Operation,
  type Program,
  type SemanticNodeListener,
} from "@typespec/compiler";
import { getAllHttpServices, type HttpOperation, type HttpService } from "@typespec/http";

export interface HttpRuleNodeListener extends SemanticNodeListener {
  /** Called once for each HTTP service resolved by `getAllHttpServices`. */
  httpService?: (service: HttpService) => void;
  /** Called once for each HTTP operation across all resolved HTTP services. */
  httpOperation?: (httpOperation: HttpOperation, service: HttpService) => void;
}

type HttpRuleDefinitionBase<
  N extends string,
  DM extends DiagnosticMessages,
  Options extends Record<string, unknown> = Record<string, never>,
> = Omit<LinterRuleDefinition<N, DM, Options>, "async" | "create">;

export type HttpRuleDefinition<
  N extends string,
  DM extends DiagnosticMessages,
  Options extends Record<string, unknown> = Record<string, never>,
> =
  | (HttpRuleDefinitionBase<N, DM, Options> & {
      async?: false;
      create(
        context: LinterRuleContext<DM, Options>,
      ): HttpRuleNodeListener & { exit?: (context: Program) => void | undefined };
    })
  | (HttpRuleDefinitionBase<N, DM, Options> & {
      async: true;
      create(
        context: LinterRuleContext<DM, Options>,
      ): HttpRuleNodeListener & { exit?: (context: Program) => Promise<void | undefined> };
    });

const httpServicesCache = new WeakMap<Program, readonly HttpService[]>();

function getCachedHttpServices(program: Program): readonly HttpService[] {
  let services = httpServicesCache.get(program);
  if (services === undefined) {
    [services] = getAllHttpServices(program);
    httpServicesCache.set(program, services);
  }
  return services;
}

function getOwningServiceNamespace(
  operation: Operation,
  serviceNamespaces: ReadonlySet<Namespace>,
): Namespace | undefined {
  let current = operation.interface?.namespace ?? operation.namespace;
  while (current !== undefined) {
    if (serviceNamespaces.has(current)) {
      return current;
    }
    current = current.namespace;
  }
  return undefined;
}

/**
 * Create a linter rule with HTTP service and operation hooks backed by a
 * per-program cached `getAllHttpServices` call, while still supporting standard
 * `SemanticNodeListener` and `exit` callbacks.
 */
export function createHttpRule<
  const N extends string,
  const T extends DiagnosticMessages,
  const Options extends Record<string, unknown> = Record<string, never>,
>(definition: HttpRuleDefinition<N, T, Options>): LinterRuleDefinition<N, T, Options> {
  return createRule({
    ...definition,
    create(context) {
      const { httpService, httpOperation, root, ...rest } = definition.create(context);
      const listener: SemanticNodeListener & {
        exit?: (program: Program) => void | Promise<void | undefined>;
      } = { ...rest };

      if (root || httpService || httpOperation) {
        listener.root = (program) => {
          root?.(program);
          if (httpService || httpOperation) {
            const services = getCachedHttpServices(program);
            const serviceNamespaces = httpOperation
              ? new Set(services.map((service) => service.namespace))
              : undefined;
            const seenOperations = httpOperation ? new Set<Operation>() : undefined;
            for (const service of services) {
              httpService?.(service);
              if (httpOperation && serviceNamespaces && seenOperations) {
                for (const op of service.operations) {
                  if (seenOperations.has(op.operation)) {
                    continue;
                  }
                  const owningNamespace = getOwningServiceNamespace(
                    op.operation,
                    serviceNamespaces,
                  );
                  if (owningNamespace !== undefined && owningNamespace !== service.namespace) {
                    continue;
                  }
                  seenOperations.add(op.operation);
                  httpOperation(op, service);
                }
              }
            }
          }
        };
      }

      return listener;
    },
  } as LinterRuleDefinition<N, T, Options>);
}
