import {
  $friendlyName,
  createRule,
  fileRef,
  getFriendlyName,
  getNamespaceFullName,
  ignoreDiagnostics,
  isService,
  navigateProgram,
  paramMessage,
  type DecoratorApplication,
  type Model,
  type Operation,
  type Program,
  type Type,
} from "@typespec/compiler";
import { SyntaxKind } from "@typespec/compiler/ast";
import { hasExactNameMarker, normalizeExactName } from "../functions.js";
import {
  AllScopes,
  clientKey,
  clientNameKey,
  negationScopesKey,
  normalizeScope,
  parseScopes,
} from "../internal-utils.js";

interface ClientNameApplication {
  decorator: DecoratorApplication;
  value: string;
  scope?: string;
}

type ScopedEntry = Record<string | symbol, any>;

const unmentionedScopeSentinel = "__unmentioned_scope__";

function isClientNameDecorator(decorator: DecoratorApplication): boolean {
  const definition = decorator.definition;
  if (!definition || definition.name !== "@clientName") {
    return false;
  }
  return getNamespaceFullName(definition.namespace) === "Azure.ClientGenerator.Core";
}

function appliesToType(program: Program, type: Type, decorator: DecoratorApplication): boolean {
  if (!isClientNameDecorator(decorator)) {
    return false;
  }
  if (type.kind === "Model" || type.kind === "Operation") {
    const node = decorator.node;
    if (node?.kind === SyntaxKind.AugmentDecoratorStatement) {
      const resolved = ignoreDiagnostics(
        (program.checker as any).resolveTypeReference(node.targetType),
      ) as { node?: unknown } | undefined;
      if (resolved?.node !== (type as Model | Operation).node) {
        return false;
      }
    } else if (node?.kind === SyntaxKind.DecoratorExpression) {
      if (node.parent !== (type as Model | Operation).node) {
        return false;
      }
    }
  }
  return true;
}

function getClientNameApplications(
  program: Program,
  type: Type & { decorators?: readonly DecoratorApplication[] },
): ClientNameApplication[] {
  if (!type.decorators) {
    return [];
  }
  const applications: ClientNameApplication[] = [];
  for (const decorator of type.decorators) {
    if (!appliesToType(program, type, decorator)) {
      continue;
    }
    const rawValue = decorator.args[0]?.jsValue;
    if (typeof rawValue !== "string" || rawValue.trim() === "") {
      continue;
    }
    const rawScope = decorator.args[1]?.jsValue;
    const scope = normalizeScope(rawScope as any);
    applications.push({ decorator, value: rawValue, scope });
  }
  return applications;
}

function applyClientNameEntry(
  current: ScopedEntry | undefined,
  value: string,
  scope?: string,
): ScopedEntry | undefined {
  if (!scope) {
    if (current && current[AllScopes]) {
      return { ...current, [AllScopes]: value };
    }
    return current ? { ...current, [AllScopes]: value } : { [AllScopes]: value };
  }

  const [negationScopes, scopes] = parseScopes(scope);
  if (negationScopes !== undefined && negationScopes.length > 0) {
    const next: ScopedEntry =
      scopes !== undefined && scopes.length > 0
        ? Object.fromEntries([AllScopes, ...scopes].map((s) => [s, value]))
        : { [AllScopes]: value };
    next[negationScopesKey] = negationScopes;

    if (current !== undefined) {
      for (const existingScope of Object.getOwnPropertyNames(current)) {
        if (negationScopes.includes(existingScope)) {
          next[existingScope] = current[existingScope];
        }
      }
    }
    return next;
  }

  if (scopes !== undefined && scopes.length > 0) {
    const next = Object.fromEntries(scopes.map((s) => [s, value]));
    return current ? { ...current, ...next } : next;
  }

  return current;
}

function simulateClientNameState(
  applications: readonly ClientNameApplication[],
  excludedIndices?: ReadonlySet<number>,
  extraExcludedIndex?: number,
): ScopedEntry | undefined {
  let state: ScopedEntry | undefined;
  for (let i = 0; i < applications.length; i++) {
    if (i === extraExcludedIndex || excludedIndices?.has(i)) continue;
    state = applyClientNameEntry(state, applications[i].value, applications[i].scope);
  }
  return state;
}

function resolveScopedValue<T>(
  entry: ScopedEntry | undefined,
  scope: string | typeof AllScopes,
): T | undefined {
  if (!entry) return undefined;
  if (scope === AllScopes) {
    return entry[AllScopes] as T | undefined;
  }
  if (scope in entry) {
    return entry[scope] as T | undefined;
  }
  const negationScopes = entry[negationScopesKey] as string[] | undefined;
  if (negationScopes !== undefined && negationScopes.includes(scope)) {
    return undefined;
  }
  return entry[AllScopes] as T | undefined;
}

interface FriendlyNameContext {
  baseFriendlyName: string | undefined;
  format?: string;
  source?: Type;
  sourceClientNameEntry?: ScopedEntry;
}

function getFriendlyNameContext(program: Program, type: Type): FriendlyNameContext {
  const baseFriendlyName = getFriendlyName(program, type);
  if (!baseFriendlyName || !("decorators" in type)) {
    return { baseFriendlyName };
  }
  const application = type.decorators.findLast((dec) => {
    if (dec.decorator !== $friendlyName) return false;
    if (type.kind === "Model" || type.kind === "Operation") {
      const node = dec.node;
      if (node?.kind === SyntaxKind.DecoratorExpression && node.parent !== type.node) return false;
      if (node?.kind === SyntaxKind.AugmentDecoratorStatement) {
        const resolved = ignoreDiagnostics(
          (program.checker as any).resolveTypeReference(node.targetType),
        ) as { node?: unknown } | undefined;
        if (resolved?.node !== type.node) return false;
      }
    }
    return true;
  });
  const format = application?.args[0]?.jsValue;
  const source = application?.args[1]?.value;
  if (
    typeof format !== "string" ||
    !format.includes("{name}") ||
    source?.entityKind !== "Type" ||
    !("name" in source)
  ) {
    return { baseFriendlyName };
  }
  return {
    baseFriendlyName,
    format,
    source,
    sourceClientNameEntry: program.stateMap(clientNameKey).get(source) as ScopedEntry | undefined,
  };
}

interface DependentFriendlyName {
  type: Type;
  friendlyCtx: FriendlyNameContext;
}

function collectDependentFriendlyNames(
  program: Program,
  clientNameMap: Map<Type, any>,
): Map<Type, DependentFriendlyName[]> {
  const result = new Map<Type, DependentFriendlyName[]>();
  const visited = new Set<Type>();

  const visit = (type: Type) => {
    if (visited.has(type)) return;
    visited.add(type);
    const friendlyCtx = getFriendlyNameContext(program, type);
    if (!friendlyCtx.source || !clientNameMap.has(friendlyCtx.source)) {
      return;
    }
    let list = result.get(friendlyCtx.source);
    if (!list) {
      list = [];
      result.set(friendlyCtx.source, list);
    }
    list.push({ type, friendlyCtx });
  };

  navigateProgram(program, {
    namespace: visit,
    interface: visit,
    model: visit,
    modelProperty: visit,
    operation: visit,
    enum: visit,
    enumMember: visit,
    union: visit,
    unionVariant: visit,
    scalar: visit,
  });

  return result;
}

function resolveClientFriendlyName(
  friendlyCtx: FriendlyNameContext,
  scope: string | typeof AllScopes,
  useClientNameForFriendlyNameSource: boolean,
): string | undefined {
  if (!friendlyCtx.baseFriendlyName) return undefined;
  if (!useClientNameForFriendlyNameSource || !friendlyCtx.format || !friendlyCtx.source) {
    return friendlyCtx.baseFriendlyName;
  }
  const sourceClientName = resolveScopedValue<string>(friendlyCtx.sourceClientNameEntry, scope);
  if (!sourceClientName) return friendlyCtx.baseFriendlyName;
  return friendlyCtx.format.replace(/{(\w+)}/g, (_, property: string) =>
    property === "name"
      ? normalizeExactName(sourceClientName).name
      : String(Reflect.get(friendlyCtx.source!, property)),
  );
}

function hasExplicitClientInScope(
  clientMap: Map<Type, any>,
  scope: string | typeof AllScopes,
): boolean {
  for (const entry of clientMap.values()) {
    if (resolveScopedValue(entry as ScopedEntry | undefined, scope) !== undefined) {
      return true;
    }
  }
  return false;
}

function isImplicitServiceClient(
  program: Program,
  type: Type,
  clientMap: Map<Type, any>,
  scope: string | typeof AllScopes,
): boolean {
  return (
    type.kind === "Namespace" &&
    isService(program, type) &&
    !hasExplicitClientInScope(clientMap, scope)
  );
}

function getEffectiveSdkName(
  entry: ScopedEntry | undefined,
  typeName: string,
  friendlyCtx: FriendlyNameContext,
  clientEntry: ScopedEntry | undefined,
  implicitServiceClient: boolean,
  scope: string | typeof AllScopes,
  useClientNameForFriendlyNameSource: boolean,
): { name: string; isExactName: boolean } {
  const override = resolveScopedValue<string>(entry, scope);
  if (override) {
    if (override !== typeName) {
      return normalizeExactName(override);
    }
    const friendlyName = resolveClientFriendlyName(
      friendlyCtx,
      scope,
      useClientNameForFriendlyNameSource,
    );
    return { name: friendlyName ?? typeName, isExactName: false };
  }
  const explicitClient = resolveScopedValue<{ name?: string }>(clientEntry, scope);
  if (explicitClient?.name) {
    return { name: explicitClient.name, isExactName: false };
  }
  if (implicitServiceClient) {
    return {
      name: typeName.endsWith("Client") ? typeName : `${typeName}Client`,
      isExactName: false,
    };
  }
  const friendlyName = resolveClientFriendlyName(
    friendlyCtx,
    scope,
    useClientNameForFriendlyNameSource,
  );
  return { name: friendlyName ?? typeName, isExactName: false };
}

function addEntryScopes(
  scopes: Set<string | typeof AllScopes>,
  entry: ScopedEntry | undefined,
): void {
  if (!entry) return;
  for (const key of Object.getOwnPropertyNames(entry)) {
    scopes.add(key);
  }
  const negations = entry[negationScopesKey] as string[] | undefined;
  if (negations) {
    for (const s of negations) {
      scopes.add(s);
    }
  }
}

function collectRelevantScopes(
  program: Program,
  type: Type,
  applications: readonly ClientNameApplication[],
  friendlyCtx: FriendlyNameContext,
  clientEntry: ScopedEntry | undefined,
  clientMap: Map<Type, any>,
  clientNameMap: Map<Type, any>,
  dependents: readonly DependentFriendlyName[],
): (string | typeof AllScopes)[] {
  const scopes = new Set<string | typeof AllScopes>([AllScopes, unmentionedScopeSentinel]);
  for (const app of applications) {
    if (!app.scope) continue;
    const [negations = [], positives = []] = parseScopes(app.scope);
    for (const s of negations) {
      scopes.add(s);
    }
    for (const s of positives) {
      scopes.add(s);
    }
  }
  addEntryScopes(scopes, friendlyCtx.sourceClientNameEntry);
  addEntryScopes(scopes, clientEntry);
  if (type.kind === "Namespace" && isService(program, type)) {
    for (const entry of clientMap.values()) {
      addEntryScopes(scopes, entry as ScopedEntry | undefined);
    }
  }
  for (const dep of dependents) {
    addEntryScopes(scopes, clientNameMap.get(dep.type) as ScopedEntry | undefined);
    addEntryScopes(scopes, clientMap.get(dep.type) as ScopedEntry | undefined);
  }
  return [...scopes];
}

export const noUnnecessaryClientNameRule = createRule({
  name: "no-unnecessary-client-name",
  description:
    "Do not use @clientName when it matches the existing name and removing it would not change the generated SDK name.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/typespec-client-generator-core/rules/no-unnecessary-client-name",
  docs: fileRef.fromPackageRoot("src/rules/no-unnecessary-client-name.md"),
  messages: {
    default: paramMessage`The '@clientName("${"name"}")' decorator is unnecessary because it matches the existing name and removing it does not change the generated SDK name.`,
  },
  create(context) {
    const reportedNodes = new Set<NonNullable<DecoratorApplication["node"]>>();

    return {
      root(program) {
        const clientNameMap = program.stateMap(clientNameKey);
        if (clientNameMap.size === 0) {
          return;
        }
        const clientMap = program.stateMap(clientKey);
        const dependentFriendlyNamesBySource = collectDependentFriendlyNames(
          program,
          clientNameMap,
        );
        for (const type of clientNameMap.keys()) {
          if (!("name" in type) || typeof type.name !== "string" || type.name.length === 0) {
            continue;
          }
          const applications = getClientNameApplications(program, type);
          if (applications.length === 0) {
            continue;
          }

          const typeName = type.name;
          const friendlyCtx = getFriendlyNameContext(program, type);
          const clientEntry = clientMap.get(type) as ScopedEntry | undefined;
          const dependents = dependentFriendlyNamesBySource.get(type) ?? [];
          const scopes = collectRelevantScopes(
            program,
            type,
            applications,
            friendlyCtx,
            clientEntry,
            clientMap,
            clientNameMap,
            dependents,
          );
          const removedIndices = new Set<number>();

          for (let i = 0; i < applications.length; i++) {
            const app = applications[i];
            if (hasExactNameMarker(app.value)) {
              continue;
            }
            const matchesExistingName =
              app.value === typeName ||
              (friendlyCtx.baseFriendlyName !== undefined &&
                app.value === friendlyCtx.baseFriendlyName) ||
              scopes.some((scope) => {
                const friendlyName = resolveClientFriendlyName(friendlyCtx, scope, true);
                if (friendlyName !== undefined && app.value === friendlyName) {
                  return true;
                }
                const explicitClient = resolveScopedValue<{ name?: string }>(clientEntry, scope);
                return explicitClient?.name !== undefined && app.value === explicitClient.name;
              });
            if (!matchesExistingName) {
              continue;
            }

            const currentState = simulateClientNameState(applications, removedIndices);
            const stateWithout = simulateClientNameState(applications, removedIndices, i);
            const changesOwnSdkName = scopes.some((scope) => {
              const implicitServiceClient = isImplicitServiceClient(
                program,
                type,
                clientMap,
                scope,
              );
              return [true, false].some((useClientNameForFriendlyNameSource) => {
                const before = getEffectiveSdkName(
                  currentState,
                  typeName,
                  friendlyCtx,
                  clientEntry,
                  implicitServiceClient,
                  scope,
                  useClientNameForFriendlyNameSource,
                );
                const after = getEffectiveSdkName(
                  stateWithout,
                  typeName,
                  friendlyCtx,
                  clientEntry,
                  implicitServiceClient,
                  scope,
                  useClientNameForFriendlyNameSource,
                );
                return before.name !== after.name || before.isExactName !== after.isExactName;
              });
            });

            if (changesOwnSdkName) {
              continue;
            }

            const changesDependentSdkName = dependents.some((dep) => {
              const depName =
                "name" in dep.type && typeof dep.type.name === "string" ? dep.type.name : "";
              const depClientEntry = clientMap.get(dep.type) as ScopedEntry | undefined;
              const depFriendlyCtxBefore: FriendlyNameContext = {
                ...dep.friendlyCtx,
                sourceClientNameEntry: currentState,
              };
              const depFriendlyCtxAfter: FriendlyNameContext = {
                ...dep.friendlyCtx,
                sourceClientNameEntry: stateWithout,
              };
              return scopes.some((scope) => {
                const depImplicitServiceClient = isImplicitServiceClient(
                  program,
                  dep.type,
                  clientMap,
                  scope,
                );
                const depEntryBefore =
                  dep.type === type
                    ? currentState
                    : (clientNameMap.get(dep.type) as ScopedEntry | undefined);
                const depEntryAfter =
                  dep.type === type
                    ? stateWithout
                    : (clientNameMap.get(dep.type) as ScopedEntry | undefined);
                const before = getEffectiveSdkName(
                  depEntryBefore,
                  depName,
                  depFriendlyCtxBefore,
                  depClientEntry,
                  depImplicitServiceClient,
                  scope,
                  true,
                );
                const after = getEffectiveSdkName(
                  depEntryAfter,
                  depName,
                  depFriendlyCtxAfter,
                  depClientEntry,
                  depImplicitServiceClient,
                  scope,
                  true,
                );
                return before.name !== after.name || before.isExactName !== after.isExactName;
              });
            });

            if (changesDependentSdkName) {
              continue;
            }

            removedIndices.add(i);
            const targetNode = app.decorator.node;
            if (targetNode) {
              if (reportedNodes.has(targetNode)) {
                continue;
              }
              reportedNodes.add(targetNode);
            }

            context.reportDiagnostic({
              target: targetNode ?? type,
              format: { name: app.value },
            });
          }
        }
      },
    };
  },
});
