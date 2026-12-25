---
applyTo: "packages/typespec-go/**/*"
---

# @azure-tools/typespec-go Development

These instructions supplement [`.github/copilot-instructions.md`](../copilot-instructions.md) for `packages/typespec-go`. Read [`docs/development.md`](../../packages/typespec-go/docs/development.md) for prerequisites, sub-package overview, scenario syntax, fixture regeneration, `pnpm diff-regen-code` (including the Windows `MAX_PATH` workaround), debugging (`--debugger`), Go linting, `pnpm regen-docs`, and PR steps; read [`README.md`](../../packages/typespec-go/README.md) for emitter options.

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
- **Reuse shared codegen helpers**: Use `formatGoStringLiteral`, `formatXMLStructTag`, and `emitScalarParsing` in `src/codegen/core/helpers.ts` instead of duplicating escaping or scalar-parsing switches.
- **Keep fake servers aligned with client codegen**: When changing client request encoding or response decoding, check and update the matching path in `src/codegen/fake/` (`servers.ts`, `encoders.ts`, `uri-template.ts`).
- **Keep `go.UsageFlags` limited to `Input` and `Output`**: `src/codegen/core/models.ts` checks strict equality against `go.UsageFlags.Output` for field doc comments, so adding non-I/O flags breaks generated comments; store other metadata on separate model fields.
- **Preserve canonical names when escaping reserved keywords**: Escape Go keywords in `src/codegen/` (for example via `naming.getEscapedReservedName`) rather than mutating canonical operation names in `src/tcgcadapter/` that also derive public options and response type names.
- **Keep `TypeAdapter` cache keys distinct**: `TypeAdapter.types` (`src/tcgcadapter/types.ts`) caches adapted types by string key; include encoding variants and literal element kinds so distinct Go types are not reused across entries.
- **Preserve tracked fixtures under `test/`**: Root `.gitignore` ignores generated `zz_*.go`, `go.mod`, `go.sum`, `LICENSE.txt`, and `testdata`, but explicitly tracks `test/local/gogenerate/testdata/generate/transforms.go`, `test/local/containingmod/go.mod`, `test/local/containingmod/go.sum`, hand-written `*_test.go` files, and module `client.tsp` overlays.
