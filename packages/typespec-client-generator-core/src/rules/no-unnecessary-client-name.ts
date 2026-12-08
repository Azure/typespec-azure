import {
  $friendlyName,
  createRule,
  fileRef,
  getFriendlyName,
  getNamespaceFullName,
  ignoreDiagnostics,
  isService,
  navigateProgram,
  navigateType,
  paramMessage,
  type DecoratorApplication,
  type Model,
  type Namespace,
  type Operation,
  type Program,
  type Type,
} from "@typespec/compiler";
import { SyntaxKind } from "@typespec/compiler/ast";
import { $ } from "@typespec/compiler/typekit";
import { getAddedOnVersions, getRemovedOnVersions, getRenamedFrom } from "@typespec/versioning";
import { hasExactNameMarker, normalizeExactName } from "../functions.js";
import {
  AllScopes,
  applyScopedDecoratorData,
  clientExplicitNameKey,
  clientKey,
  clientNameKey,
  negationScopesKey,
  normalizeScope,
  parseScopes,
  resolveScopedDecoratorData,
  type ScopedDecoratorData,
} from "../internal-utils.js";

interface ClientNameApplication {
  decorator: DecoratorApplication;
  value: string;
  scope?: string;
}

const unmentionedScopeSentinel = "__unmentioned_scope__";

// Matches `NameType.Method` entries in `packages/typespec-ts/src/utils/name-utils.ts`.
// In typespec-ts, an explicit `@clientName` override suppresses reserved-word disambiguation
// (e.g. `delete` -> `deleteConversation`) and `@fixme` generation for these operation names.
const jsReservedMethodNames = new Set([
  "arguments",
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "import",
  "in",
  "instanceof",
  "let",
  "new",
  "null",
  "public",
  "require",
  "return",
  "static",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
]);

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

function simulateClientNameState(
  applications: readonly ClientNameApplication[],
  excludedIndices?: ReadonlySet<number>,
  extraExcludedIndex?: number,
): ScopedDecoratorData | undefined {
  let state: ScopedDecoratorData | undefined;
  for (let i = 0; i < applications.length; i++) {
    if (i === extraExcludedIndex || excludedIndices?.has(i)) continue;
    state = applyScopedDecoratorData(state, applications[i].value, applications[i].scope);
  }
  return state;
}

function getCandidateTypeNames(program: Program, type: Type & { name: string }): string[] {
  const names = new Set<string>([type.name]);
  const renamedFrom = getRenamedFrom(program, type);
  if (renamedFrom) {
    for (const entry of renamedFrom) {
      if (entry.oldName) {
        names.add(entry.oldName);
      }
    }
  }
  return [...names];
}

interface FriendlyNameContext {
  baseFriendlyName: string | undefined;
  format?: string;
  source?: Type;
  sourceClientNameEntry?: ScopedDecoratorData;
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
    sourceClientNameEntry: program.stateMap(clientNameKey).get(source) as
      ScopedDecoratorData | undefined,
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
    if (friendlyCtx.source && clientNameMap.has(friendlyCtx.source)) {
      let list = result.get(friendlyCtx.source);
      if (!list) {
        list = [];
        result.set(friendlyCtx.source, list);
      }
      list.push({ type, friendlyCtx });
    }
    if ("decorators" in type) {
      for (const dec of type.decorators) {
        for (const arg of dec.args) {
          if (arg.value?.entityKind === "Type" && !visited.has(arg.value)) {
            navigateType(arg.value, listeners, {});
          }
        }
      }
    }
  };

  const listeners = {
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
  };

  navigateProgram(program, listeners);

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
  const sourceClientName = resolveScopedDecoratorData<string>(
    friendlyCtx.sourceClientNameEntry,
    scope,
  );
  if (!sourceClientName) return friendlyCtx.baseFriendlyName;
  return friendlyCtx.format.replace(/{(\w+)}/g, (_, property: string) =>
    property === "name"
      ? normalizeExactName(sourceClientName).name
      : String(Reflect.get(friendlyCtx.source!, property)),
  );
}

function getCandidateFriendlyNameContexts(
  program: Program,
  friendlyCtx: FriendlyNameContext,
): FriendlyNameContext[] {
  if (!friendlyCtx.baseFriendlyName || !friendlyCtx.format || !friendlyCtx.source) {
    return [friendlyCtx];
  }
  const source = friendlyCtx.source;
  if (!("name" in source) || typeof source.name !== "string" || source.name.length === 0) {
    return [friendlyCtx];
  }
  const renamedFrom = getRenamedFrom(program, source);
  if (!renamedFrom || renamedFrom.length === 0) {
    return [friendlyCtx];
  }
  const baseNames = new Set<string>([friendlyCtx.baseFriendlyName]);
  for (const entry of renamedFrom) {
    if (entry.oldName) {
      baseNames.add(
        friendlyCtx.format.replace(/{(\w+)}/g, (_, property: string) =>
          property === "name" ? entry.oldName : String(Reflect.get(source, property)),
        ),
      );
    }
  }
  return [...baseNames].map((baseFriendlyName) => ({
    ...friendlyCtx,
    baseFriendlyName,
  }));
}

function isProjectOwnedExplicitClient(program: Program, clientType: Type): boolean {
  const owningNamespace =
    clientType.kind === "Namespace"
      ? clientType
      : clientType.kind === "Interface"
        ? clientType.namespace
        : undefined;
  return owningNamespace !== undefined && $(program).type.isUserDefined(owningNamespace);
}

function hasUnconditionalExplicitClientInScope(
  program: Program,
  clientMap: Map<Type, any>,
  scope: string | typeof AllScopes,
): boolean {
  for (const [clientType, entry] of clientMap.entries()) {
    if (!isProjectOwnedExplicitClient(program, clientType)) {
      continue;
    }
    if (resolveScopedDecoratorData(entry as ScopedDecoratorData | undefined, scope) === undefined) {
      continue;
    }
    const addedVersions = getAddedOnVersions(program, clientType);
    const removedVersions = getRemovedOnVersions(program, clientType);
    if (
      (addedVersions === undefined || addedVersions.length === 0) &&
      (removedVersions === undefined || removedVersions.length === 0)
    ) {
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
    !hasUnconditionalExplicitClientInScope(program, clientMap, scope)
  );
}

function isSchemaType(type: Type): type is Type & { namespace?: Namespace } {
  return (
    type.kind === "Model" || type.kind === "Enum" || type.kind === "Union" || type.kind === "Scalar"
  );
}

function hasAutoRestNamespacePrefix(program: Program, type: Type): boolean {
  if (!isSchemaType(type)) {
    return false;
  }
  if (getFriendlyName(program, type)) {
    return false;
  }
  return (
    type.namespace !== undefined &&
    getNamespaceFullName(type.namespace, {
      namespaceFilter: (ns) => !isService(program, ns),
    }) !== ""
  );
}

function usesAutoRestRawNameFallback(type: Type): boolean {
  return (
    type.kind === "Operation" ||
    type.kind === "Interface" ||
    type.kind === "Namespace" ||
    type.kind === "Enum" ||
    type.kind === "Union" ||
    type.kind === "ModelProperty" ||
    type.kind === "EnumMember" ||
    type.kind === "UnionVariant"
  );
}

function getAutoRestRawName(
  entry: ScopedDecoratorData | undefined,
  typeName: string,
): { name: string; isExactName: boolean } {
  const override = resolveScopedDecoratorData<string>(entry, "autorest");
  if (override) {
    return normalizeExactName(override);
  }
  return { name: typeName, isExactName: false };
}

function getEffectiveSdkName(
  entry: ScopedDecoratorData | undefined,
  typeName: string,
  currentTypeName: string,
  friendlyCtx: FriendlyNameContext,
  clientEntry: ScopedDecoratorData | undefined,
  clientExplicitNameEntry: ScopedDecoratorData | undefined,
  implicitServiceClient: boolean,
  scope: string | typeof AllScopes,
  useClientNameForFriendlyNameSource: boolean,
  overridePrecedesFriendlyName = false,
): { name: string; isExactName: boolean } {
  const override = resolveScopedDecoratorData<string>(entry, scope);
  if (override) {
    if (overridePrecedesFriendlyName || override !== typeName) {
      return normalizeExactName(override);
    }
    const friendlyName = resolveClientFriendlyName(
      friendlyCtx,
      scope,
      useClientNameForFriendlyNameSource,
    );
    return { name: friendlyName ?? typeName, isExactName: false };
  }
  const explicitClient = resolveScopedDecoratorData<{ name?: string }>(clientEntry, scope);
  if (explicitClient?.name) {
    const hasExplicitClientName =
      resolveScopedDecoratorData<boolean>(clientExplicitNameEntry, scope) === true;
    const effectiveClientName =
      !hasExplicitClientName && typeName !== currentTypeName ? typeName : explicitClient.name;
    return { name: effectiveClientName, isExactName: false };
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
  entry: ScopedDecoratorData | undefined,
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
  clientEntry: ScopedDecoratorData | undefined,
  clientMap: Map<Type, any>,
  clientNameMap: Map<Type, any>,
  dependents: readonly DependentFriendlyName[],
): (string | typeof AllScopes)[] {
  const scopes = new Set<string | typeof AllScopes>([
    AllScopes,
    unmentionedScopeSentinel,
    "autorest",
  ]);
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
    for (const [clientType, entry] of clientMap.entries()) {
      if (isProjectOwnedExplicitClient(program, clientType)) {
        addEntryScopes(scopes, entry as ScopedDecoratorData | undefined);
      }
    }
  }
  for (const dep of dependents) {
    addEntryScopes(scopes, clientNameMap.get(dep.type) as ScopedDecoratorData | undefined);
    addEntryScopes(scopes, clientMap.get(dep.type) as ScopedDecoratorData | undefined);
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
    return {
      root(program) {
        const clientNameMap = program.stateMap(clientNameKey);
        if (clientNameMap.size === 0) {
          return;
        }
        const clientMap = program.stateMap(clientKey);
        const clientExplicitNameMap = program.stateMap(clientExplicitNameKey);
        const dependentFriendlyNamesBySource = collectDependentFriendlyNames(
          program,
          clientNameMap,
        );
        const necessaryNodes = new Set<NonNullable<DecoratorApplication["node"]>>();
        interface TypeCheckEntry {
          type: Type & { name: string };
          typeName: string;
          applications: ClientNameApplication[];
          candidateTypeNames: string[];
          friendlyCtx: FriendlyNameContext;
          candidateFriendlyContexts: FriendlyNameContext[];
          clientEntry: ScopedDecoratorData | undefined;
          clientExplicitNameEntry: ScopedDecoratorData | undefined;
          dependents: DependentFriendlyName[];
          scopes: (string | typeof AllScopes)[];
        }
        const entries: TypeCheckEntry[] = [];

        for (const type of clientNameMap.keys()) {
          if (!("name" in type) || typeof type.name !== "string" || type.name.length === 0) {
            for (const app of getClientNameApplications(program, type)) {
              if (app.decorator.node) {
                necessaryNodes.add(app.decorator.node);
              }
            }
            continue;
          }
          const applications = getClientNameApplications(program, type);
          if (applications.length === 0) {
            continue;
          }

          const typedTarget = type as Type & { name: string };
          const typeName = typedTarget.name;
          const candidateTypeNames = getCandidateTypeNames(program, typedTarget);
          const friendlyCtx = getFriendlyNameContext(program, type);
          const candidateFriendlyContexts = getCandidateFriendlyNameContexts(program, friendlyCtx);
          const clientEntry = clientMap.get(type) as ScopedDecoratorData | undefined;
          const clientExplicitNameEntry = clientExplicitNameMap.get(type) as
            ScopedDecoratorData | undefined;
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
          entries.push({
            type: typedTarget,
            typeName,
            applications,
            candidateTypeNames,
            friendlyCtx,
            candidateFriendlyContexts,
            clientEntry,
            clientExplicitNameEntry,
            dependents,
            scopes,
          });
        }

        let removableByNode = new Map<
          NonNullable<DecoratorApplication["node"]>,
          { target: NonNullable<DecoratorApplication["node"]>; name: string }
        >();
        let nodelessDiagnostics: Array<{ target: Type; name: string }> = [];

        let changed = true;
        while (changed) {
          changed = false;
          removableByNode = new Map();
          nodelessDiagnostics = [];

          for (const entry of entries) {
            const {
              type,
              typeName,
              applications,
              candidateTypeNames,
              friendlyCtx,
              candidateFriendlyContexts,
              clientEntry,
              clientExplicitNameEntry,
              dependents,
              scopes,
            } = entry;
            const removedIndices = new Set<number>();

            for (let i = 0; i < applications.length; i++) {
              const app = applications[i];
              const targetNode = app.decorator.node;
              if (targetNode && necessaryNodes.has(targetNode)) {
                continue;
              }
              const markNecessary = () => {
                if (targetNode && !necessaryNodes.has(targetNode)) {
                  necessaryNodes.add(targetNode);
                  changed = true;
                }
              };
              if (hasExactNameMarker(app.value)) {
                markNecessary();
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
                  const explicitClient = resolveScopedDecoratorData<{ name?: string }>(
                    clientEntry,
                    scope,
                  );
                  return explicitClient?.name !== undefined && app.value === explicitClient.name;
                });
              if (!matchesExistingName) {
                markNecessary();
                continue;
              }

              const currentState = simulateClientNameState(applications, removedIndices);
              const stateWithout = simulateClientNameState(applications, removedIndices, i);
              const changesAutoRestRawName =
                usesAutoRestRawNameFallback(type) &&
                candidateTypeNames.some((candidateName) => {
                  const before = getAutoRestRawName(currentState, candidateName);
                  const after = getAutoRestRawName(stateWithout, candidateName);
                  return before.name !== after.name || before.isExactName !== after.isExactName;
                });
              const changesOwnSdkName =
                changesAutoRestRawName ||
                scopes.some((scope) => {
                  const implicitServiceClient = isImplicitServiceClient(
                    program,
                    type,
                    clientMap,
                    scope,
                  );
                  const overridePrecedenceModes = scope === "autorest" ? [false, true] : [false];
                  return candidateTypeNames.some((candidateName) =>
                    candidateFriendlyContexts.some((candidateFriendlyCtx) =>
                      [true, false].some((useClientNameForFriendlyNameSource) =>
                        overridePrecedenceModes.some((overridePrecedesFriendlyName) => {
                          const before = getEffectiveSdkName(
                            currentState,
                            candidateName,
                            typeName,
                            candidateFriendlyCtx,
                            clientEntry,
                            clientExplicitNameEntry,
                            implicitServiceClient,
                            scope,
                            useClientNameForFriendlyNameSource,
                            overridePrecedesFriendlyName,
                          );
                          const after = getEffectiveSdkName(
                            stateWithout,
                            candidateName,
                            typeName,
                            candidateFriendlyCtx,
                            clientEntry,
                            clientExplicitNameEntry,
                            implicitServiceClient,
                            scope,
                            useClientNameForFriendlyNameSource,
                            overridePrecedesFriendlyName,
                          );
                          return (
                            before.name !== after.name || before.isExactName !== after.isExactName
                          );
                        }),
                      ),
                    ),
                  );
                });

              if (changesOwnSdkName) {
                markNecessary();
                continue;
              }

              const changesJsReservedDisambiguation =
                type.kind === "Operation" &&
                resolveScopedDecoratorData<string>(currentState, "javascript") !== undefined &&
                resolveScopedDecoratorData<string>(stateWithout, "javascript") === undefined &&
                (candidateTypeNames.some((n) => jsReservedMethodNames.has(n.toLowerCase())) ||
                  candidateFriendlyContexts.some((candidateFriendlyCtx) =>
                    [true, false].some((useClientNameForFriendlyNameSource) => {
                      const resolvedFriendlyName = resolveClientFriendlyName(
                        candidateFriendlyCtx,
                        "javascript",
                        useClientNameForFriendlyNameSource,
                      );
                      return (
                        resolvedFriendlyName !== undefined &&
                        jsReservedMethodNames.has(resolvedFriendlyName.toLowerCase())
                      );
                    }),
                  ) ||
                  candidateTypeNames.some((candidateName) =>
                    candidateFriendlyContexts.some((candidateFriendlyCtx) =>
                      [true, false].some((useClientNameForFriendlyNameSource) => {
                        const before = getEffectiveSdkName(
                          currentState,
                          candidateName,
                          typeName,
                          candidateFriendlyCtx,
                          clientEntry,
                          clientExplicitNameEntry,
                          false,
                          "javascript",
                          useClientNameForFriendlyNameSource,
                        );
                        const after = getEffectiveSdkName(
                          stateWithout,
                          candidateName,
                          typeName,
                          candidateFriendlyCtx,
                          clientEntry,
                          clientExplicitNameEntry,
                          false,
                          "javascript",
                          useClientNameForFriendlyNameSource,
                        );
                        return (
                          jsReservedMethodNames.has(before.name.toLowerCase()) ||
                          jsReservedMethodNames.has(after.name.toLowerCase())
                        );
                      }),
                    ),
                  ));

              if (changesJsReservedDisambiguation) {
                markNecessary();
                continue;
              }

              const changesAutoRestNamespacedFallback =
                hasAutoRestNamespacePrefix(program, type) &&
                resolveScopedDecoratorData<string>(currentState, "autorest") !== undefined &&
                resolveScopedDecoratorData<string>(stateWithout, "autorest") === undefined;

              if (changesAutoRestNamespacedFallback) {
                markNecessary();
                continue;
              }

              const changesDependentSdkName = dependents.some((dep) => {
                const depCurrentName =
                  "name" in dep.type &&
                  typeof dep.type.name === "string" &&
                  dep.type.name.length > 0
                    ? dep.type.name
                    : "";
                const depCandidateNames = depCurrentName
                  ? getCandidateTypeNames(program, dep.type as Type & { name: string })
                  : [""];
                const depClientEntry = clientMap.get(dep.type) as ScopedDecoratorData | undefined;
                const depClientExplicitNameEntry = clientExplicitNameMap.get(dep.type) as
                  ScopedDecoratorData | undefined;
                const depCandidateFriendlyContexts = getCandidateFriendlyNameContexts(
                  program,
                  dep.friendlyCtx,
                );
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
                      : (clientNameMap.get(dep.type) as ScopedDecoratorData | undefined);
                  const depEntryAfter =
                    dep.type === type
                      ? stateWithout
                      : (clientNameMap.get(dep.type) as ScopedDecoratorData | undefined);
                  return depCandidateNames.some((depName) =>
                    depCandidateFriendlyContexts.some((depCandidateFriendlyCtx) => {
                      const depFriendlyCtxBefore: FriendlyNameContext = {
                        ...depCandidateFriendlyCtx,
                        sourceClientNameEntry: currentState,
                      };
                      const depFriendlyCtxAfter: FriendlyNameContext = {
                        ...depCandidateFriendlyCtx,
                        sourceClientNameEntry: stateWithout,
                      };
                      const before = getEffectiveSdkName(
                        depEntryBefore,
                        depName,
                        depCurrentName,
                        depFriendlyCtxBefore,
                        depClientEntry,
                        depClientExplicitNameEntry,
                        depImplicitServiceClient,
                        scope,
                        true,
                      );
                      const after = getEffectiveSdkName(
                        depEntryAfter,
                        depName,
                        depCurrentName,
                        depFriendlyCtxAfter,
                        depClientEntry,
                        depClientExplicitNameEntry,
                        depImplicitServiceClient,
                        scope,
                        true,
                      );
                      return before.name !== after.name || before.isExactName !== after.isExactName;
                    }),
                  );
                });
              });

              if (changesDependentSdkName) {
                markNecessary();
                continue;
              }

              removedIndices.add(i);
              if (targetNode) {
                if (!removableByNode.has(targetNode)) {
                  removableByNode.set(targetNode, { target: targetNode, name: app.value });
                }
              } else {
                nodelessDiagnostics.push({ target: type, name: app.value });
              }
            }
          }
        }

        for (const [node, diag] of removableByNode) {
          if (necessaryNodes.has(node)) {
            continue;
          }
          context.reportDiagnostic({
            target: diag.target,
            format: { name: diag.name },
          });
        }
        for (const diag of nodelessDiagnostics) {
          context.reportDiagnostic({
            target: diag.target,
            format: { name: diag.name },
          });
        }
      },
    };
  },
});
