---
applyTo: "packages/typespec-go/**/*"
---

# @azure-tools/typespec-go Development

These notes supplement the repo-level `.github/copilot-instructions.md` with conventions specific to `packages/typespec-go`.

## Testing

- Verify Go code-generation changes with Markdown scenario snapshots in `test/unittest/scenarios/*.md`, not custom Vitest `.test.ts` unit tests. Reserve `.test.ts` files for internal non-codegen helpers.
- Keep each `.md` scenario focused on one behavior, ordered input-first (`yaml` emitter options, `tsp` input without `import`/`using` statements, optional `json <path>` inputs) followed by one or more `go <name>` output blocks.
- Run `pnpm test:update` from `packages/typespec-go` to regenerate per-scenario Vitest suites in `test/unittest/scenario-suites/` and refresh `gofmt -s` output snapshots, then review the snapshot diff.
- If you add, remove, or rename a scenario without running `pnpm test:update`, run `pnpm gen:scenario-suites` so `scenario-suites.guard.test.ts` stays in sync.
- Use Spector tests (`test/http-specs/` and `test/azure-http-specs/`) for end-to-end HTTP round-trip behavior, and avoid adding new local Go spec tests under `test/local/`.
