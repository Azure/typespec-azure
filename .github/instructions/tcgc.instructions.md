---
applyTo: "packages/typespec-client-generator-core/**/*"
---

# @azure-tools/typespec-client-generator-core Development

These notes supplement the repo-level `.github/copilot-instructions.md` with conventions specific to `@azure-tools/typespec-client-generator-core` (TCGC). Reviewers regularly ask for code that reimplements existing TCGC or compiler mechanisms to be removed, so reuse what is already here.

## Build, test, and docs workflow

- Run `pnpm --filter @azure-tools/typespec-client-generator-core build` before running Vitest (`pnpm --filter @azure-tools/typespec-client-generator-core test` or `pnpm --filter @azure-tools/typespec-client-generator-core exec vitest run <test-file>`). The build runs `gen-extern-signature`, `tsc`, and `lint-typespec-library` (`--warn-as-error`), and `createTester` fixtures load compiled JS from `dist/` rather than `src/`.
- Declare new TypeSpec decorators and functions in `lib/decorators.tsp`, `lib/legacy.tsp`, or `lib/functions.tsp` and register them in `src/tsp-index.ts`; `pnpm gen-extern-signature` regenerates `generated-defs/`. Keep internal helpers out of `src/index.ts` (checked by `test/public-entry-point.test.ts`).
- Run `pnpm --filter @azure-tools/typespec-client-generator-core regen-docs` after changing decorator signatures/JSDoc, emitter options, or linter registrations to update tracked reference docs under `website/src/content/docs/docs/libraries/typespec-client-generator-core/reference/`. Update `website/src/content/docs/docs/libraries/typespec-client-generator-core/guideline.md` when changing public `SdkPackage` or SDK type metadata.
- Keep package design documents under `design-docs/` and record only final design decisions (no discussions, alternatives considered, or open questions).
- `@azure-tools/typespec-azure-playground-website` bundles TCGC for the browser. Do not add unconditional `node:*` imports in `src/`; use browser-safe utilities.

## Decorators and scopes

- Store and read scoped decorator data with `setScopedDecoratorData`, `getScopedDecoratorData`, and `listScopedDecoratorData`. Normalize legacy string and `DecoratorOptions` scope arguments with `normalizeScope`, and use `isClientInitializationOptionsBag` for `@clientInitialization` (where an anonymous `{ scope: ... }` model can be a legacy client parameter rather than an emitter selector). Do not add `useStateMap`, custom scope parsers, declaration arrays, or new scope-resolution logic.
- Let standard scope precedence handle repeated or overlapping declarations instead of adding a decorator-specific duplicate diagnostic.
- Supported TCGC decorator scopes are `csharp`, `java`, `python`, `javascript`, `go`, `rust`, `cpp`, and `autorest`. Use `"javascript"` (not `"typescript"` or `"js"`) for `@azure-tools/typespec-ts`: emitter names normalize `ts`/`typescript` to `javascript`, while decorator scopes match literally.
- When emitters only need filtered decorator metadata on SDK types, keep the decorator implementation a metadata-only no-op and let emitters opt into `DecoratorInfo[]` through `createSdkContext`'s `additionalDecorators`; `getTypeDecorators` filters scopes automatically. Do not pull arbitrary decorator-referenced models into SDK types unless the feature explicitly requires it.
- Prefer backward-compatible metadata additions and keep TCGC changes transparent to downstream emitters. When a behavior change is breaking, expose an opt-out emitter option in `src/lib.ts` (not a separate context-only flag) when per-service mitigation is needed, document it, and mark the Chronus entry `breaking`.

## State, caching, and type-graph pipeline

- Put all caches and per-run state on `TCGCContext` (initialized in `createTCGCContext` in `src/context.ts`) and manage cache lookups/writes inside the resolving helper. Check `.has()` when `undefined` is a valid cached result so resolution and diagnostics do not run twice. Do not add module-level or multi-layer caches.
- Resolve decorator semantics in the existing pass that already handles the relevant type (for example in `src/types.ts`, `src/lro-metadata.ts`, or `src/http.ts`), cache the effective result on `TCGCContext`, and let downstream consumers (such as `src/methods.ts`) read that cache rather than adding another loop over methods or properties.
- Key versioned or template-derived state on semantic `Type` objects and read `DecoratorApplication.args[].value` rather than AST nodes, because TypeSpec template instances reuse declaration and decorator AST nodes.
- `createSdkContext` mutates the global namespace for the configured `api-version`, while `$onValidate` and linter rules call `createTCGCContext(..., { mutateNamespace: false })`. Run checks that depend on an emitter's selected `api-version` inside the configured `SdkContext`, not in `$onValidate` or linter rules. When calling APIs that require unmutated service namespaces (such as `resolveArmResources`), filter `listServices(context.program)` with `!unsafe_Realm.realmForType.has(s.type)` so projected realm namespaces do not leak into TCGC.
- Propagate `UsageFlags` and `Access` through `updateUsageOrAccess` in `src/types.ts` for every newly reachable SDK type (including LRO `finalResult`, `finalStep`, polling models, SSE event `type`/`payloadType`, and serialization options).
- Resolve generated SDK names with `getLibraryName` (preserving `isExactName` / `exact()` markers), and reuse `@typespec/compiler` helpers such as `walkPropertiesInherited`, `isRecordModelType`, and `isArrayModelType` instead of hand-written walks.

## Diagnostics, validations, and linter rules

- Report structural invalidity as TCGC validation errors (`src/lib.ts`, `src/validations/`, or `createSdkContext` passes) and keep valid-but-discouraged authoring or compatibility overrides as suppressible linter warnings under `src/rules/`.
- Do not add a feature-specific diagnostic when a shared validation already covers the case (for example `duplicate-client-name` or helpers in `src/validations/diagnostics.ts`). If the shared check misses a case, extend it.
- Reuse TCGC semantic resolvers inside linter rules, and skip uninstantiated operation or interface templates (for example with `isTemplateDeclarationOrInstance` or `isTemplateDeclaration`) in endpoint-focused operation rules. Avoid repeated uncached `getLroMetadata` calls for the same operation, because `getLroMetadata` can report diagnostics on each call.
- Register every new linter rule in `src/linter.ts`, add it to `packages/typespec-azure-rulesets/src/rulesets/client-sdk.ts` (and `best-practices:csharp` only for C#-specific rules), and add registration tests in `test/linter-registration.test.ts` and `packages/typespec-azure-rulesets/test/validate-rules-defined.test.ts`.
- Source docs for diagnostics and rules live in `src/diagnostics/<code>.md` (wired via `...doc("<code>")` in `src/lib.ts`) and `src/rules/<name>.md` (wired via `fileRef.fromPackageRoot(...)`). Their generated website pages are gitignored and rebuilt by `build:web`. Match neighboring doc files and do not hard-wrap Markdown lines.

## Testing

- Compile test specs with the shared `createTester` fixtures in `test/tester.ts` (`SimpleTester`, `SimpleTesterWithService`, `SimpleTesterWithVersionedService`, `AzureCoreTester*`, `ArmTester*`, `XmlTester*`, `StreamsTester*`) together with `createSdkContextForTester` and `createClientCustomizationInput`. Do not introduce ad-hoc test hosts.
- Because `createTester` loads TCGC from `dist/`, integration tests that assert shared caches or state across compiler-loaded decorators/rules and direct calls must reuse the compiler-loaded instance instead of mixing separate `src/` and `dist/` module instances.
- Test linter rules with `createLinterRuleTester` using the fixtures in `test/tester.ts`. Do not assert `createSdkContext`-only errors in `createLinterRuleTester` because it runs only the rule. Because `createLinterRuleTester` bypasses `#suppress` filtering, test `#suppress` behavior with `Tester.diagnose` / `Tester.compileAndDiagnose` and `compilerOptions.linterRuleSet`.
- Omit redundant tests for standard decorator scope precedence already covered by `setScopedDecoratorData`/`getScopedDecoratorData`, and place new tests in the matching existing test suite (`test/decorators/`, `test/types/`, `test/methods/`, `test/public-utils/`, `test/rules/`, `test/validations/`).

## Before committing

- Review the diff and ask, for each new function, cache, type, or diagnostic: does TCGC or `@typespec/compiler` already provide this? Keep changes minimal, avoid unrelated edits to downstream emitters, and if you are unsure about an existing mechanism, say so in the PR description rather than introducing a new one.

