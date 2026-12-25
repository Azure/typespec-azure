---
applyTo: "packages/typespec-client-generator-core/**/*"
---

# @azure-tools/typespec-client-generator-core Development

These instructions supplement [`.github/copilot-instructions.md`](../copilot-instructions.md) for `packages/typespec-client-generator-core` (TCGC). Reuse existing TCGC and `@typespec/compiler` mechanisms rather than reimplementing them.

## References

Read the relevant existing doc before making changes instead of guessing conventions:

- [`README.md`](../../packages/typespec-client-generator-core/README.md): emitter options and usage.
- [`guideline.md`](../../website/src/content/docs/docs/libraries/typespec-client-generator-core/guideline.md): `SdkPackage` client type graph, `UsageFlags`, `isExactName`, `additionalDecorators`, and exporting `tcgc-output.yaml` for debugging.
- [`design-docs/`](../../packages/typespec-client-generator-core/design-docs/): [`client.md`](../../packages/typespec-client-generator-core/design-docs/client.md), [`multiple-services.md`](../../packages/typespec-client-generator-core/design-docs/multiple-services.md), and [`decorator-options-migration.md`](../../packages/typespec-client-generator-core/design-docs/decorator-options-migration.md) (`DecoratorOptions`, `normalizeScope`, `resolveScopeFromOptions`, options-bag provenance). Keep new design docs focused on final decisions only.
- [`src/rules/unsupported-scope.md`](../../packages/typespec-client-generator-core/src/rules/unsupported-scope.md): supported decorator scopes and syntax.
- [`docs/breaking-changes.md`](../../docs/breaking-changes.md): breaking-change rollout policy.
- [`.github/skills/create-linter-rule/SKILL.md`](../skills/create-linter-rule/SKILL.md): end-to-end linter rule workflow (see the TCGC ruleset exception below).

## Build and Docs

- Include `--filter "./core"` when running a filtered install (for example `pnpm install --filter "@azure-tools/typespec-client-generator-core..." --filter "./core"`) so `core/` plugins are available for `gen-extern-signature`.
- Build before running Vitest: `pnpm --filter @azure-tools/typespec-client-generator-core build` (or `pnpm -r --filter "@azure-tools/typespec-client-generator-core..." build` after changing workspace dependencies). The build runs `gen-extern-signature`, `tsc`, and `lint-typespec-library` (`--warn-as-error`), and `createTester` loads compiled JS from `dist/`.
- Declare new decorators or functions in `lib/decorators.tsp`, `lib/legacy.tsp`, or `lib/functions.tsp` and register them in `src/tsp-index.ts`; `pnpm gen-extern-signature` regenerates `generated-defs/`. Keep internal helpers out of `src/index.ts` (verified by `test/public-entry-point.test.ts`).
- After changing decorator signatures/JSDoc, emitter options, or linter registrations, run `pnpm --filter @azure-tools/typespec-client-generator-core regen-docs` to update `README.md` and tracked pages under `website/src/content/docs/docs/libraries/typespec-client-generator-core/reference/`. Update [`guideline.md`](../../website/src/content/docs/docs/libraries/typespec-client-generator-core/guideline.md) when changing public `SdkPackage` or SDK type metadata.
- Write diagnostic and rule source docs in `src/diagnostics/<code>.md` (via `...doc("<code>")` in `src/lib.ts`) and `src/rules/<name>.md` (via `fileRef.fromPackageRoot(...)`); their generated website pages under `reference/diagnostics/` and `rules/` are gitignored and rebuilt by `build:web`.

## Decorators and Scopes

- Store and read scoped data with `setScopedDecoratorData`, `getScopedDecoratorData`, and `listScopedDecoratorData`; do not add `useStateMap`, custom scope parsers, declaration arrays, or decorator-specific duplicate diagnostics for overlapping scopes.
- Follow [`decorator-options-migration.md`](../../packages/typespec-client-generator-core/design-docs/decorator-options-migration.md) (`normalizeScope`, `resolveScopeFromOptions`, `isClientInitializationOptionsBag`) and [`unsupported-scope.md`](../../packages/typespec-client-generator-core/src/rules/unsupported-scope.md). Note that emitter names normalize `ts`/`typescript` to `javascript`, while decorator scopes match literally—always use `"javascript"` for `@azure-tools/typespec-ts`.
- For decorators that only expose metadata to emitters, keep the implementation a no-op and let emitters opt in via `createSdkContext`'s `additionalDecorators` (see [`guideline.md`](../../website/src/content/docs/docs/libraries/typespec-client-generator-core/guideline.md#common-properties)). Do not pull unrelated decorator-referenced models into SDK types.
- Keep TCGC changes transparent to downstream emitters. When a behavior change is breaking and needs per-service mitigation, add an opt-out emitter option in `src/lib.ts` (not a separate context-only flag) and mark the Chronus entry `breaking`.

## State, Caching, and Pipeline

- Put per-run caches and state on `TCGCContext` (`src/context.ts`) and manage cache lookups inside the resolving helper, checking `.has()` when `undefined` is a valid cached result. Do not add module-level or multi-layer caches.
- Resolve decorator semantics in the existing pass that handles the type (for example `src/types.ts`, `src/lro-metadata.ts`, or `src/http.ts`), cache the effective result on `TCGCContext`, and read that cache in downstream passes (such as `src/methods.ts`) instead of adding another traversal.
- Key versioned or template-derived state on semantic `Type` objects and read `DecoratorApplication.args[].value` rather than AST nodes, because TypeSpec template instances reuse declaration and decorator AST nodes.
- `createSdkContext` mutates the global namespace for `api-version`, whereas `$onValidate` and linter rules call `createTCGCContext(..., { mutateNamespace: false })`. Run `api-version`-dependent checks in `SdkContext`, and filter `listServices(context.program)` with `!unsafe_Realm.realmForType.has(s.type)` before calling APIs that require unmutated service namespaces (such as `resolveArmResources`).
- Route every newly reachable SDK type (LRO `finalResult`/`finalStep`/polling models, SSE `type`/`payloadType`, serialization options) through `updateUsageOrAccess` in `src/types.ts`. Resolve generated SDK names with `getLibraryName`, and reuse `@typespec/compiler` helpers (`walkPropertiesInherited`, `isRecordModelType`, `isArrayModelType`).
- `@azure-tools/typespec-azure-playground-website` bundles TCGC for the browser; do not add unconditional `node:*` imports in `src/`.

## Diagnostics and Linter Rules

- Report structural invalidity as TCGC errors (`src/lib.ts`, `src/validations/`, `createSdkContext`) and extend existing shared validations (such as `duplicate-client-name` or helpers in `src/validations/diagnostics.ts`) before introducing a new code. Keep valid-but-discouraged overrides as suppressible linter warnings in `src/rules/`.
- Reuse TCGC semantic resolvers in linter rules, skip uninstantiated templates in endpoint-focused operation rules, and avoid repeated uncached `getLroMetadata` calls for the same operation (which can duplicate diagnostics).
- When following [`.github/skills/create-linter-rule/SKILL.md`](../skills/create-linter-rule/SKILL.md), register TCGC rules in `src/linter.ts` and `packages/typespec-azure-rulesets/src/rulesets/client-sdk.ts` (not `data-plane.ts`/`resource-manager.ts`), add C#-only rules to `best-practices:csharp`, and cover registration in `test/linter-registration.test.ts` and `packages/typespec-azure-rulesets/test/validate-rules-defined.test.ts`.

## Testing

- Run all tests with `pnpm --filter @azure-tools/typespec-client-generator-core test` or one file with `pnpm --filter @azure-tools/typespec-client-generator-core exec vitest run <test-file>` (after building `dist/`).
- Compile specs with the shared `createTester` fixtures in `test/tester.ts` (`SimpleTester*`, `AzureCoreTester*`, `ArmTester*`, `XmlTester*`, `StreamsTester*`), `createSdkContextForTester`, and `createClientCustomizationInput`. Place tests in the matching `test/` subdirectory and omit redundant tests for standard decorator scope precedence.
- Because `createTester` loads TCGC from `dist/`, integration tests asserting shared caches or state across compiler-loaded decorators/rules and direct calls must reuse the compiler-loaded instance rather than mixing `src/` and `dist/` module instances.
- Test linter rules with `createLinterRuleTester` and `test/tester.ts` fixtures. Do not assert `createSdkContext`-only errors in `createLinterRuleTester` (it runs only the rule), and test `#suppress` behavior with `Tester.diagnose` / `Tester.compileAndDiagnose` + `compilerOptions.linterRuleSet` because `createLinterRuleTester` bypasses suppression filtering.

## Before Committing

- Review the diff and verify each new function, cache, type, or diagnostic is not already provided by TCGC or `@typespec/compiler`. Keep changes minimal and avoid unrelated downstream emitter edits; if unsure about an existing mechanism, note it in the PR description rather than adding a parallel one.



