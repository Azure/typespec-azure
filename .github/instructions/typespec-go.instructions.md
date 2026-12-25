---
applyTo: "packages/typespec-go/**/*"
---

# @azure-tools/typespec-go Development

These instructions supplement [`.github/copilot-instructions.md`](../copilot-instructions.md) for `packages/typespec-go`. Read [`docs/development.md`](../../packages/typespec-go/docs/development.md) for prerequisites, sub-package overview, scenario syntax, fixture regeneration, `pnpm diff-regen-code` (including the Windows `MAX_PATH` workaround), debugging (`--debugger`), Go linting, and PR steps; read [`README.md`](../../packages/typespec-go/README.md) for emitter options.

## Architecture

Beyond the four sub-packages in [`docs/development.md`](../../packages/typespec-go/docs/development.md#getting-started), keep these internal boundaries in mind:

- `src/tcgcadapter/` splits adaptation across `clients.ts` (clients, operations, LROs, paging, service configurations, examples), `types.ts` (type adaptation and caching), and `metadata.ts` (`testdata/_metadata.json`).
- `src/codegen/` separates main SDK emission in `src/codegen/core/` from HTTP transport fake servers in `src/codegen/fake/` (`servers.ts`, `encoders.ts`, `uri-template.ts`).
- `src/node-runner.ts` and `src/node-runner.browser.ts` form the playground boundary (`package.json` maps `./src/node-runner.js` to `./src/node-runner.browser.js` under `"browser"`). Keep all `fs`, `child_process`, and native Go CLI calls inside `src/node-runner.ts` with no-op stubs in `src/node-runner.browser.ts`.

## Setup & Build

Follow [`docs/development.md#prerequisites`](../../packages/typespec-go/docs/development.md#prerequisites) and [`docs/development.md#step-2-build-the-code`](../../packages/typespec-go/docs/development.md#step-2-build-the-code), plus these workspace specifics:

- When running a filtered `pnpm install`, include `--filter "./core"` (for example `pnpm install --filter "@azure-tools/typespec-go..." --filter "./core"`) so `core/` Prettier plugins are available during `build:deps`.
- `pnpm test` runs Vitest directly against TypeScript sources in `src/`, so edits inside `packages/typespec-go/src/` do not require rebuilding `packages/typespec-go` first; rebuild workspace dependencies with `pnpm build:deps` when changing TCGC or another workspace package.
- `pnpm tspcompile`, `pnpm diff-regen-code`, and `pnpm regen-docs` load compiled `dist/` output and require `pnpm build` (or `pnpm build:deps`) first.

## Test

Follow [`docs/development.md#step-3-test-your-changes`](../../packages/typespec-go/docs/development.md#step-3-test-your-changes) (default: Markdown scenario snapshots in `test/unittest/scenarios/*.md`) and [`.github/skills/typespec-go-add-spector-test/SKILL.md`](../skills/typespec-go-add-spector-test/SKILL.md) for Spector tests, noting these details:

- Reserve `.test.ts` files in `test/unittest/` for non-Go outputs (such as `testdata/_metadata.json`), pure helper/naming functions, or adapter/diagnostic assertions; use Markdown scenario snapshots for all inspectable Go codegen.
- Scenario compilation, preloaded libraries, ARM auto-detection, and file-name matching live in `test/unittest/scenario-runner.ts`. Pass a suite path to refresh a single scenario (for example `pnpm test:update test/unittest/scenario-suites/models-only.test.ts`).
- Before running Spector e2e tests after a fresh install or spec change, build Spector and the spec packages from repo root: `pnpm turbo run --filter "@typespec/spector..." build`, `pnpm --filter "@typespec/http-specs" exec tsc -p ./tsconfig.build.json`, and `pnpm --filter "@azure-tools/azure-http-specs" exec tsc -p ./tsconfig.build.json`.
- `pnpm tspcompile --filter=<module>` accepts only word characters (`\w+`) matched as a regex against the Go **module name** (for example `--filter=emptygroup`), not a slash-separated spec path.
- `pnpm go-test` and `pnpm lint:go` discover modules by `go.mod`, so specs not yet regenerated with `pnpm tspcompile` are silently skipped.

## Conventions & Gotchas

- **Keep `codemodel` raw and diffs minimal**: Store unescaped wire names, paths, and doc strings in `src/codemodel/`; apply Go lexical escaping only in `src/codegen/` and avoid broad `codemodel` refactors for targeted fixes.
- **Reuse shared codegen helpers**: Escape Go string literals and XML struct tags with `formatGoStringLiteral` and `formatXMLStructTag`, and reuse `emitScalarParsing` in `src/codegen/core/helpers.ts` for transport scalar parsing (text responses and fake text bodies) instead of duplicating conversion switches or changing JSON model serialization.
- **Keep fake servers aligned with client codegen**: Whenever you change client request encoding or response decoding (such as `text/plain` bodies, multipart parts, or URI path/query handling), check and update the matching path in `src/codegen/fake/` (`servers.ts`, `encoders.ts`, `uri-template.ts`).
- **Keep `go.UsageFlags` limited to `Input` and `Output`**: `src/codegen/core/models.ts` uses strict equality (`model.usage === go.UsageFlags.Output` and `model.usage !== go.UsageFlags.Output`) for `REQUIRED`/`CONSTANT` field doc comments. Adding non-I/O flags breaks those comments; put orthogonal metadata on separate model fields.
- **Escape reserved words at codegen without mutating canonical names**: Escape Go keywords for private LRO helpers with `naming.getEscapedReservedName(method.naming.operationMethod, "Operation")` in `src/codegen/core/operations.ts` so public response envelope and options names stay unchanged. For external types (`src/codegen/core/imports.ts`), check for package import-name collisions against standard generated imports (such as `runtime`).
- **Include encoding and literal kind in `TypeAdapter` cache keys**: `TypeAdapter.types` (`src/tcgcadapter/types.ts`) caches `go.Scalar`, `go.Ptr`, and `go.Slice` by string key; keep distinct keys for encoding variants (such as `boolean-string` vs `boolean`) and slice literal element kinds.
- **Use model field metadata for pointer-sensitive examples**: `ClientAdapter.adaptExampleType` (`src/tcgcadapter/clients.ts`) strips `go.Ptr` via `go.unwrapPtr`. In `src/codegen/core/example.ts`, drive pointer-sensitive expressions (such as `azcore.NullValue[T]()` and by-value vs pointer literals) from `goField.type` rather than `example.type`.
- **Separate LRO final-GET extraction from `OperationLocationResultPath`**: `azcore` ignores `OperationLocationResultPath` when an LRO fetches a separate final response (`finalOperationLink`, `finalOperationReference`, `original-uri`, or `location`). Set `goMethod.finalResponseResultPath` for separate final-response LROs and `goMethod.operationLocationResultPath` only for polling-response extraction (`src/tcgcadapter/clients.ts`).
- **Classify `x-ms-meta` and `x-ms-or` headers by modeled type**: Only emit prefix-expanded metadata maps when the adapted header type is `map`; treat scalar string headers with those names as ordinary scalar headers.
- **Do not assume every method parameter has an HTTP operation parameter**: `@@override` can add method-only parameters in `sdkMethod.parameters` that are absent from `sdkMethod.operation.parameters`.
- **Preserve tracked fixtures under `test/`**: Root `.gitignore` ignores generated `zz_*.go`, `go.mod`, `go.sum`, `LICENSE.txt`, and `testdata`, but explicitly tracks `test/local/gogenerate/testdata/generate/transforms.go`, `test/local/containingmod/go.mod`, `test/local/containingmod/go.sum`, hand-written `*_test.go` files, and module `client.tsp` overlays.
- **Existing `go.mod` module discovery**: `$onEmit` walks up from `emitterOutputDir` to adopt an existing `go.mod` `module` directive (preserving `/v2`+ suffixes) and reports a `gomod` error if the discovered major version is behind the requested `module` or `containing-module`.
- **Docs and independent versioning**: Run [`pnpm regen-docs`](../../packages/typespec-go/docs/development.md#step-4-update-emitter-documentation) whenever `GoEmitterOptions` (`src/lib.ts`) changes. `@azure-tools/typespec-go` is outside the lockstep `typespec-azure` policy in `.chronus/config.yaml` and versions independently (`pnpm chronus version --only "@azure-tools/typespec-go"`).
