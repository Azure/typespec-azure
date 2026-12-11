---
applyTo: "packages/typespec-go/**/*"
---

# @azure-tools/typespec-go Development

These notes supplement the repo-level `.github/copilot-instructions.md` with conventions specific to the `packages/typespec-go` emitter.

## Testing codegen changes

- Verify code generation changes with Markdown scenario snapshots under `test/unittest/scenarios/*.md` rather than writing custom Vitest `.test.ts` unit tests or adding local spec tests under `test/tsp/`. Use a scenario for any behavior verifiable by inspecting generated Go (naming, models, serialization, clients, options, requests/responses, polymorphism, samples, or emitter options).
- Keep each scenario file focused on one behavior and order fenced blocks input-first: optional `yaml` emitter options, `tsp` input (omit standard `import`/`using` boilerplate; common Azure libraries are preloaded and ARM specs are auto-detected), optional `json <path>` extra files, and at least one `go <name>` output block.
- Run `pnpm test:update` in `packages/typespec-go` (requires `gofmt` on `PATH`) to populate or refresh `go` output blocks with `gofmt -s` formatting and regenerate `test/unittest/scenario-suites/*.test.ts`. Review the updated snapshots as part of your change.
- If you add, rename, or remove a scenario `.md` file without running `pnpm test:update`, run `pnpm gen:scenario-suites` so `test/unittest/scenario-suites.guard.test.ts` stays in sync.
- Run `pnpm test` in `packages/typespec-go` to execute all Vitest unit tests, scenario suites, and the scenario-suite guard test. See `packages/typespec-go/docs/development.md` for full scenario syntax and Spector/Go end-to-end test workflows.
