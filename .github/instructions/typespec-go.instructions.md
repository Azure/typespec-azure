---
applyTo: "packages/typespec-go/**/*"
---

# @azure-tools/typespec-go Development

These notes supplement `.github/copilot-instructions.md` with architecture, setup, build, test, and codegen rules specific to `packages/typespec-go`.

## Architecture

The emitter runs a four-stage pipeline under `src/`:

- `src/tcgcadapter/` — adapts TCGC `SdkPackage` (`clients.ts`, `types.ts`, `metadata.ts`) into the Go code model.
- `src/codemodel/` — pure intermediate representation (IR) of Go types, clients, methods, parameters, results, and examples. Keep wire names, paths, and doc strings raw here; do not pre-escape Go syntax in `codemodel`.
- `src/codegen/` — renders Go source from `codemodel`, split into `src/codegen/core/` (clients, models, serialization, examples, cloud config, `go.mod`, metadata) and `src/codegen/fake/` (HTTP transport fake servers).
- `src/naming/` — Go identifier casing, acronym handling, and reserved-keyword escaping (`getEscapedReservedName`).
- `src/node-runner.ts` / `src/node-runner.browser.ts` — `package.json` maps `./src/node-runner.js` to `./src/node-runner.browser.js` under `"browser"` for playground emit. Keep all `fs`, `child_process`, and native Go CLI calls (`go generate`, `gofmt -s -w .`, `go mod tidy`) inside `src/node-runner.ts` with no-op stubs in `src/node-runner.browser.ts`.

## Setup

- Tool versions (Node >= 22, pnpm, Go) are pinned in root `mise.toml`. In non-interactive shells without mise activated, prefix commands with `mise exec --`.
- The Go toolchain (`go` and `gofmt`) must be on `PATH`. Unit scenario tests format snapshots through `gofmt -s`, and full emit runs `go generate` (when configured), `gofmt -s -w .`, and `go mod tidy`.
- When running a filtered `pnpm install`, include `--filter "./core"` (for example `pnpm install --filter "@azure-tools/typespec-go..." --filter "./core"`). `core/` provides Prettier plugins required by `core/packages/*` during `build:deps`.
- Local `pnpm lint:go` requires `golangci-lint` and `shadow` on `PATH` matching the versions in `.github/workflows/ci-go.yml`.

## Build

- Run `pnpm build:deps` from `packages/typespec-go` (or `pnpm --filter "@azure-tools/typespec-go" run build:deps` from repo root) to build workspace dependencies and `packages/typespec-go` with Turbo. `pnpm build` runs only `tsc -p .` for `packages/typespec-go` and assumes workspace dependencies are already built.
- `pnpm test` runs Vitest directly against TypeScript sources in `src/`, so edits inside `packages/typespec-go/src/` do not require rebuilding `packages/typespec-go` first. Rebuild workspace dependencies with `pnpm build:deps` when you change TCGC or another workspace package.
- `pnpm tspcompile`, `pnpm diff-regen-code`, and `pnpm regen-docs` load compiled `dist/` output and require `pnpm build` (or `pnpm build:deps`) first.

## Test

### Choose the cheapest test tier

1. **Markdown scenario snapshots (`test/unittest/scenarios/*.md`) — default for all codegen changes.** Prefer scenarios over custom Vitest `.test.ts` unit tests or new local specs under `test/tsp/`. Use a scenario for any behavior verifiable by inspecting generated Go (naming, models, serialization, clients, options, requests/responses, polymorphism, fakes, samples, or emitter options). Use focused `.test.ts` files in `test/unittest/` only for non-Go outputs (such as `testdata/_metadata.json`), pure helper/naming functions, or adapter/diagnostic unit assertions.
2. **Spector mock API tests (`test/http-specs/` and `test/azure-http-specs/`) — for end-to-end HTTP runtime verification against shared specs.** Opt specs into `spector.config.http.yaml` or `spector.config.azure.yaml` instead of hard-coding them in `.scripts/tspcompile.js`; follow `.github/skills/typespec-go-add-spector-test/SKILL.md` for the full workflow. If same-named types from different namespaces collide in Go's flat package, add a hand-written `client.tsp` overlay in the module directory (`tspcompile` passes it via `--import`).
3. **Local spec tests (`test/tsp/` -> `test/local/`) — last resort.** Add one only when behavior requires compiling and executing generated Go at runtime and cannot be expressed as a Spector case (for example `gogenerate`, `fakeserver`, `containingmod`).

### Unit scenario workflow

- Keep each scenario file focused on one behavior and order fenced blocks input-first: optional `yaml` emitter options, `tsp` input (omit standard `import`/`using` boilerplate; `test/unittest/scenario-runner.ts` preloads common Azure libraries and auto-detects ARM specs), optional `json <path>` extra files (for example `json examples/Foo.json`), and at least one `go <name>` output block (supports subdirectories like `fake/widget_server` and sample files like `widgets_client_example_test`).
- Run `pnpm test:update` in `packages/typespec-go` (requires `gofmt` on `PATH`) to regenerate `test/unittest/scenario-suites/*.test.ts` and update `go` blocks with `gofmt -s` formatting. Pass a suite path to update one scenario (for example `pnpm test:update test/unittest/scenario-suites/models-only.test.ts`). Review the updated snapshots as part of your change.
- If you add, rename, or remove a scenario `.md` file without running `pnpm test:update`, run `pnpm gen:scenario-suites` so `test/unittest/scenario-suites.guard.test.ts` stays in sync.
- Run `pnpm test` (or `pnpm test:ci`) in `packages/typespec-go` to execute all Vitest unit tests, scenario suites, and the scenario-suite guard test.

### Regenerating, diffing, testing, and linting generated Go fixtures

Run these commands from `packages/typespec-go` after building `dist/`:

- Before running Spector e2e for the first time (or after spec changes), build Spector and the spec packages from repo root: `pnpm turbo run --filter "@typespec/spector..." build`, `pnpm --filter "@typespec/http-specs" exec tsc -p ./tsconfig.build.json`, and `pnpm --filter "@azure-tools/azure-http-specs" exec tsc -p ./tsconfig.build.json`.
- Run `pnpm tspcompile` to regenerate `test/local/`, `test/http-specs/`, and `test/azure-http-specs/`. Use `pnpm tspcompile --filter=<module>` to regenerate matching modules; `--filter` accepts word characters (`\w+`) matched as a regex against the Go **module name** (for example `--filter=emptygroup`), not a slash-separated spec path.
- Run `pnpm test:go:e2e` (`pnpm spector --start && pnpm go-test && pnpm spector --stop`) to run `go test` across every generated Go module containing a `go.mod`, or run `go test -v ./...` inside a single module directory while Spector is running.
- Run `pnpm lint:go` to execute `golangci-lint` and `shadow` across all generated Go modules.
- Run `pnpm diff-regen-code` to diff regenerated Go against `main` because generated fixtures are `.gitignore`d (forward module filters via `pnpm diff-regen-code -- -- --filter=<module>`).

## Conventions & Gotchas

- **Keep changes minimal and scoped**: Avoid broad `codemodel` or cross-cutting codegen refactors for targeted fixes, and keep Go lexical escaping in `src/codegen/` rather than `src/codemodel/`.
- **Reuse shared codegen helpers**: Escape Go string literals and XML struct tags with `formatGoStringLiteral` and `formatXMLStructTag`, and reuse `emitScalarParsing` in `src/codegen/core/helpers.ts` for transport scalar parsing (text responses and fake text bodies) instead of duplicating conversion switches or altering JSON model serialization.
- **Keep fake servers aligned with client codegen**: Whenever you change client request encoding or response decoding (such as `text/plain` bodies, multipart parts, or URI path/query handling), check the matching path in `src/codegen/fake/` (`servers.ts`, `encoders.ts`, `uri-template.ts`).
- **Keep `go.UsageFlags` limited to `Input` and `Output`**: `src/codegen/core/models.ts` uses strict equality (`model.usage === go.UsageFlags.Output` and `model.usage !== go.UsageFlags.Output`) to emit `REQUIRED`/`CONSTANT` field doc comments. Adding non-I/O flags to `go.UsageFlags` breaks those doc comments across scenarios; store orthogonal metadata on dedicated model fields instead.
- **Escape reserved words at codegen without mutating canonical names**: Escape Go keywords for private LRO helpers at code generation time with `naming.getEscapedReservedName(method.naming.operationMethod, "Operation")` in `src/codegen/core/operations.ts`. Keep canonical operation names unchanged during adaptation so public response envelope and options type names stay stable. For external types (`src/codegen/core/imports.ts`), check for package import-name collisions against standard generated imports (such as `runtime`).
- **Include encoding and literal kind in `TypeAdapter` cache keys**: `TypeAdapter.types` (`src/tcgcadapter/types.ts`) caches `go.Scalar`, `go.Ptr`, and `go.Slice` by string key. Keep distinct keys for encoding variants (for example `boolean-string` vs `boolean`) and slice literal element kinds so earlier types are not wrongly reused.
- **Use model field metadata for pointer-sensitive example code**: `ClientAdapter.adaptExampleType` (`src/tcgcadapter/clients.ts`) strips `go.Ptr` via `go.unwrapPtr`. In `src/codegen/core/example.ts`, drive pointer-sensitive expressions (such as `azcore.NullValue[T]()` and by-value vs pointer literals) from the owning `goField.type` rather than `example.type`.
- **Separate LRO final-GET extraction from `OperationLocationResultPath`**: `azcore` ignores `OperationLocationResultPath` when an LRO fetches a separate final response (`finalOperationLink`, `finalOperationReference`, `original-uri`, or `location`). Set `goMethod.finalResponseResultPath` for separate final-response LROs and `goMethod.operationLocationResultPath` only for polling-response extraction (`src/tcgcadapter/clients.ts`).
- **Classify `x-ms-meta` and `x-ms-or` headers by modeled type**: Only treat `x-ms-meta` / `x-ms-or` headers as prefix-expanded metadata maps when the adapted header type is `map`; scalar string headers with those names must use normal scalar header handling.
- **Do not assume every method parameter has an HTTP operation parameter**: `@@override` can add method-only parameters in `sdkMethod.parameters` that do not exist in `sdkMethod.operation.parameters`.
- **Preserve tracked fixtures under `test/`**: Root `.gitignore` ignores `packages/typespec-go/test/**/zz_*.go`, `go.mod`, `go.sum`, `LICENSE.txt`, and `testdata`, but explicitly tracks `test/local/gogenerate/testdata/generate/transforms.go`, `test/local/containingmod/go.mod`, `test/local/containingmod/go.sum`, hand-written `*_test.go` files, and module `client.tsp` overlays.
- **Existing `go.mod` module discovery**: `$onEmit` walks up from `emitterOutputDir` for an existing `go.mod` and adopts its `module` directive (preserving `/v2`+ suffixes), reporting a `gomod` error if the discovered major version is behind the requested `module` or `containing-module`.
- **Windows `MAX_PATH` (260-char) limit**: Post-emit `go generate`, `gofmt`, and `go mod tidy` fail on Windows when the output path exceeds 260 characters (especially under `%TEMP%` during `pnpm diff-regen-code`). Set `TMP` and `TEMP` to a short directory such as `C:\t` before running `pnpm diff-regen-code` on Windows.
- **Docs and independent versioning**: Run `pnpm regen-docs` in `packages/typespec-go` whenever `GoEmitterOptions` (`src/lib.ts`) changes and commit the updated files under `website/src/content/docs/docs/emitters/clients/typespec-go/reference`. `@azure-tools/typespec-go` is outside the lockstep `typespec-azure` release group in `.chronus/config.yaml` and versions independently (`pnpm chronus version --only "@azure-tools/typespec-go"`).

See `packages/typespec-go/docs/development.md` for full debugging (`--debugger`), scenario syntax, and Go linter installation steps.
