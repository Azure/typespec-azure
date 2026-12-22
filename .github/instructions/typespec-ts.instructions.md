---
applyTo: "packages/typespec-ts/**/*"
---

# @azure-tools/typespec-ts Development

These notes supplement the repo-level `.github/copilot-instructions.md` with coding conventions and workflows specific to `packages/typespec-ts`.

## Scope and generation defaults

- **Azure-only scope:** This emitter generates only Azure-branded packages. The `branded` / `flavor` emitter options and `PackageFlavor` type were removed; unbranded emit lives in `@typespec/http-client-js`. Keep all code paths, options, tests, and baselines Azure-only.
- **Collapsed defaults:** Several options were removed because only one mode is supported. Keep generation targeting these defaults without reintroducing removed options or branches:
  - `module-kind` — always **ESM** (no CommonJS output path).
  - `azure-sdk-for-js` — always **Azure SDK for JS monorepo** layout (no standalone-package path).
  - `source-from` — always **TypeSpec** (no `"Swagger"`/`sourceFrom`/`specSource` branches).

## Architecture and coding conventions

### Emitter framework and ts-morph

- **Shared emit contexts:** Read and register per-emit singletons through `contextManager` (`provideContext`, `useContext`, `clearContexts` in `src/context-manager.ts`), which holds `outputProject` (the in-memory `ts-morph` `Project`), `emitContext` (`compilerContext`, `tcgcContext`), `binder`, `sdkTypes`, `dependencies`, `clientTypeMetaTree`, and `symbolMap`. Always release singleton state after emit (`clearContexts()`, `resetSdkTypesState()`).
- **Declarations and imports via `Binder`:** Register emitted declarations with `addDeclaration(sourceFile, declaration, refkey)` (`src/framework/declaration.ts`) using keys from `refkey(...)` (`src/framework/refkey.ts`), and emit cross-file symbol references via `resolveReference(refkey)` (`src/framework/reference.ts`) instead of hand-writing import statements. `binder.resolveAllReferences(...)` (`src/framework/hooks/binder.ts`) runs once after all source and test files are generated to resolve placeholders, external dependencies, and static helper imports in one pass.
- **Batch AST writes:** Wrap loops that emit many declarations or exports in `beginSourceFileBatch()` / `flushSourceFileBatch()` (`src/framework/source-file-batch.ts`) and use `enqueueStatement` (which `addDeclaration` already calls) to avoid O(N²) `ts-morph` reparsing.
- **Index barrels:** Build subpath `index.ts` files through `buildSubpathIndexFile` (`src/modular/build-subpath-index.ts`) and the top-level `src/index.ts` through `buildRootIndex` (`src/modular/build-root-index.ts`).

### Naming and TCGC helpers

- **Preserve `isExactName`:** Pass SDK objects through `normalizeSdkName(sdkName, nameType, options)` (using `options.nameOverride` when deriving a modified base name) or `normalizeSdkPropertyName` in `src/utils/name-utils.ts` so `isExactName` metadata survives. Calling `normalizeName` on a bare string bypasses `isExactName`. Report invalid exact identifiers via `reportInvalidExactName`.
- **Client and method hierarchy traversal:** Traverse clients, subfolders, and operation groups through `getClientHierarchyMap` / `getClientModuleInfo` (`src/utils/client-utils.ts`) and `getMethodHierarchiesMap` (`src/utils/operation-util.ts`) rather than walking `tcgcContext.sdkPackage.clients` ad hoc.

### Module layout

Extend the existing builder modules rather than creating parallel emitters:

- **Models and serialization:** `src/modular/emit-models.ts`, `src/modular/serialization/`, `src/modular/type-expressions/`
- **Operations, options, and client context:** `src/modular/emit-models-options.ts`, `src/modular/build-operations.ts`, `src/modular/build-client-context.ts`, `src/modular/build-restore-poller.ts`
- **Classical clients and operation groups:** `src/modular/build-classical-client.ts`, `src/modular/build-classical-operation-groups.ts`
- **Exports and package metadata:** `src/modular/build-subpath-index.ts`, `src/modular/build-root-index.ts`, `src/modular/build-project-files.ts` (`getModuleExports`), `src/metadata/`

### Generated JSDoc

- Keep JSDoc on emitter-synthesized declarations concise and user-facing, matching the existing single-sentence style in `src/modular/` (describing what the type or member represents rather than internal runtime mechanics).

## Testing

### Test layout

The package is tested through vitest projects (see `vitest.config.ts`):

- `test-next` — `test-next/**` (modern unit tests). Run with `pnpm test-next`.
- `unit-modular` — `test/modular-unit/**` (modular unit tests; Azure). Run with `pnpm unit-test`.
- `integration-azure-modular` — `test/azure-modular-integration/**` (modular Spector e2e). Run with `pnpm integration-test-ci`.

There is intentionally no non-Azure integration project — coverage for those scenarios is a superset within `test/azure-modular-integration`. Test legacy or compatibility emitter flags in `test-next` or `unit-modular` rather than adding duplicate Spector e2e fixtures.

### Scenario snapshots vs. plain unit tests

- **Prefer `.md` scenario snapshots for generated code:** Verify codegen changes (models, serializers, operations, client context, classical clients, root index, samples, tests) with Markdown scenario files under `test/modular-unit/scenarios/`.
- **Updating and registering scenarios:** Refresh snapshots with `SCENARIOS_UPDATE=true` (e.g., `SCENARIOS_UPDATE=true pnpm unit-test` or targeting one suite file) and review the diff. Whenever adding, renaming, or removing a leaf scenario directory, run `pnpm gen:scenario-suites` so `test/modular-unit/scenario-suites/` stays in sync with `scenario-suites.guard.test.ts`.
- **Plain `.test.ts` files:** Add `.test.ts` files in `test/modular-unit/` or `test-next/` only for assertions scenarios cannot express (for example, `package.json` subpath exports in `module-exports.test.ts`, compiler diagnostics in `diagnostics.test.ts`, static runtime helpers, or internal utility functions).

### Modular unit test compilation

`unit-modular` tests compile through `test/util/test-util.ts` (`rlcEmitterFor`, `compileTypeSpecFor`, wrapped by `emit-util.ts`'s `emitModular*FromTypeSpec`). Follow these conventions to keep the suite fast:

- **One shared `createTester`, not `createTestHost`:** A module-level `createTester` loads TypeSpec libraries once and clones an in-memory filesystem per compile. Compile new tests through the helpers (or `compileTypeSpecFor` for raw inline content, as in `diagnostics.test.ts`) instead of reintroducing `createTestHost` / `*TestLibrary` objects.
- **Trimmed import/`using` prefix per scenario:** The helpers inject only the libraries a scenario references (regex usage detectors near the top of `test-util.ts`). Keep detectors deliberately over-inclusive — a false positive only keeps an unused import, while a false negative fails compilation loudly.
- **Per-scenario `compileCache`:** Identical repeat compilations within a scenario are memoized and cleared in the scenario runner's `afterAll` (`clearCompileCache`) to bound retained programs. Run new scenario suites through the scenario runner so cleanup stays wired up.
- **Focused scenario directives:** Keep `test/modular-unit/scenario-runner.ts` code-block directives narrowly scoped to the specific declaration or artifact under test instead of bundling unrelated generated helpers into the same block.

## Spector e2e generation pipeline

Integration (Spector) tests generate real clients from specs, then assert on the output:

1. `pnpm copy:typespec` (`test/commands/copy-typespec.ts`, cross-platform Node script) assembles `./temp/specs` from `@typespec/http-specs`, `@azure-tools/azure-http-specs`, and the shared custom specs in `test/integration/typespec/` (keep this shared `typespec/` directory), and copies assets to `./temp/assets`.
2. `test/commands/gen-spector.js` resolves enabled specs from `spector.config.yaml` (via `@azure-tools/spector-runner`) and runs `test/commands/run.ts` into `test/azure-modular-integration/generated/<outputPath>`. Generation runs in two phases via `--phase` (default `all` runs both):
   - `--phase=client` emits `src/*.ts` by invoking the TypeSpec CLI in a separate Node process, passing `--config` only if the fixture has a `tspconfig.yaml` (otherwise letting TypeSpec discover the source scenario's config and passing the emitter, output path, and optional `packageName` as CLI flags).
   - `--phase=declarations` emits the tracked `src/index.d.ts` baseline (tsc `.d.ts` + api-extractor rollup). `generate-and-run` runs the vitest suite in parallel with declaration regen to keep api-extractor off the test critical path.
3. The vitest `integration-azure-modular` project runs the `*.test.ts` assertions.

Run `pnpm regen-test-baselines` (alias of `generate-tsp-only`, running both phases) to regenerate all Azure baselines.

- **Keep fixture `tspconfig.yaml` files minimal:** Add a `tspconfig.yaml` under a generated Spector fixture only when the scenario needs non-default emitter options that cannot be inferred from `spector.config.yaml`. Omit default or removed options, and keep fixture configs non-project so the compiler inherits project-level features from the source scenario's entrypoint config.
- **Only `src/index.d.ts` is tracked per generated package:** Each generated package's `.gitignore` ignores everything except `src/index.d.ts`, `.gitignore`, and `tspconfig.yaml`. Because `--phase=client` rewrites `src/` and removes `src/index.d.ts` while `--phase=declarations` restores it, both phases must run before `check:tree`.
- **CI `e2e-test` (`check:tree`):** `.github/workflows/ci-typescript.yml` runs `copy:typespec` → `spector-test` → `pnpm check:tree` (`test/commands/check-clean-tree.ts`), which fails if regeneration leaves the git tree dirty. Any changed, missing, or added `src/index.d.ts` breaks CI even when tests pass.

## Gotchas

- **Command scripts run on `node`, not `tsx`:** Scripts in `test/commands/*` (`copy:typespec`, `gen-spector.js`, `check:tree`, `gen:scenario-suites`) execute directly on `node` using native TypeScript stripping (**Node >= 22.18**). Import sibling `.ts` files with explicit `.ts` specifiers, and use `import type` for type-only names from CommonJS deps such as `typescript` (`CompilerOptions`) and `@microsoft/api-extractor` (`IExtractorConfigPrepareOptions`) so Node does not try to load them as runtime exports.
- **Stage baseline changes explicitly (never `git add -A`):** Concurrent `gen-spector` workers share an api-extractor temp workspace per package and can intermittently fail to rewrite `src/index.d.ts` for a few specs, leaving tracked rollups missing on disk. Review `git status` for unexpected deletions/additions, restore accidentally deleted baselines from the previous commit, and stage baseline updates by explicit path.
