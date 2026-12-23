---
name: sync-test-from-http-client-python
description: "Bump @typespec/http-client-python to the latest published npm version when newer, sync mock API tests, test assets, and shared regeneration helpers from core/packages/http-client-python into packages/typespec-python, reconcile spector.config.yaml opt-ins, and validate the synced tests."
---

# Sync Tests from http-client-python

Check for a newer published `@typespec/http-client-python` version (bumping `pnpm-workspace.yaml` and `pnpm-lock.yaml` when available), sync shared Python emitter test cases and CI helpers from the upstream `core/packages/http-client-python` submodule into `packages/typespec-python`, and validate that every synced test works with the installed `@typespec/http-client-python` package.

> **Local execution only (not Copilot cloud agent):** Run this skill locally for now rather than in GitHub Copilot cloud agent. It is not currently compatible with Copilot cloud agent because:
>
> - It requires the Azure Artifacts CFS feed (`https://pkgs.dev.azure.com/azure-sdk/public/_packaging/azure-sdk-for-js/npm/registry/`), which is not in Copilot cloud agent's default firewall allowlist.
> - `.github/workflows/copilot-setup-steps.yml` does not initialize the `core` submodule or provision Node, `pnpm`, workspace dependencies, or the Python `venv`/`tox` environment needed for regeneration and mock API tests.

## Architecture and Scope

- `@azure-tools/typespec-python` (`packages/typespec-python`) is a wrapper around the published npm package `@typespec/http-client-python` pinned in `pnpm-workspace.yaml` and `pnpm-lock.yaml`.
- Upstream test cases and shared helpers live in the `core/` submodule at `core/packages/http-client-python/`.
- `packages/typespec-python/eng/scripts/sync.ts` (`pnpm sync` / `pnpm sync:check`) mirrors the allow-listed `INCLUDES` paths (`tests/mock_api/`, `tests/data/`, `tests/requirements/`, `eng/scripts/ci/regenerate-common.ts`, shared CI configs and runners, `dev_requirements.txt`, and the fixture block in `.gitignore`) while skipping `EXCLUDED_FILES`.
- **Version lag caveat:** `core/` tracks `microsoft/typespec` `main` and may already contain tests for unreleased `@typespec/http-client-python` features. `packages/typespec-python` tests run against the published npm version of `@typespec/http-client-python`, not against `core/packages/http-client-python`.
- **Opt-in caveat:** `packages/typespec-python/spector.config.yaml` is opt-in. `regenerate.ts` skips any Spector spec not enabled in `spector.config.yaml`, even if `pnpm sync` copies its test file into `tests/mock_api/`.

Do not modify emitter production code, Spector specs, or the `core` submodule pointer while applying this skill.

## Prerequisites

Run commands from the repository root unless a step specifies `packages/typespec-python`. If `mise` is installed, prefix commands with `mise exec --` (and run `mise trust` in a fresh worktree).

1. Verify the `core` submodule is initialized at the repository's pinned commit:

   ```bash
   git submodule status core
   ```

   If `core` is uninitialized, run `git submodule update --init core`. Do not advance or overwrite a locally modified `core` checkout.

2. Install workspace dependencies if `node_modules` is missing:

   ```bash
   pnpm install
   ```

3. Build `@azure-tools/typespec-python`, Spector, and the spec packages:

   ```bash
   pnpm turbo run --filter "@azure-tools/typespec-python..." build
   pnpm turbo run --filter "@typespec/spector..." build
   pnpm --filter "@typespec/http-specs" exec tsc -p ./tsconfig.build.json
   pnpm --filter "@azure-tools/azure-http-specs" exec tsc -p ./tsconfig.build.json
   ```

4. Prepare the Python virtual environment inside `packages/typespec-python` if `packages/typespec-python/venv` is missing:

   ```bash
   pnpm --dir packages/typespec-python run prepare
   ```

## Workflow

### 1. Bump `@typespec/http-client-python` if a Newer Version Is Published

Use the Azure SDK CFS feed `https://pkgs.dev.azure.com/azure-sdk/public/_packaging/azure-sdk-for-js/npm/registry/` for version queries and installation so newly published versions are resolved promptly even behind corporate npm proxies. Do not silently fall back to `npmjs.org` or a lagging proxy feed if the CFS feed is unavailable.

1. Query the CFS feed for the latest published version of `@typespec/http-client-python`:

   ```bash
   npm view @typespec/http-client-python version --registry=https://pkgs.dev.azure.com/azure-sdk/public/_packaging/azure-sdk-for-js/npm/registry/
   ```

2. Compare that version with the catalog entry in `pnpm-workspace.yaml` (`"@typespec/http-client-python": ">=X.Y.Z <1.0.0"`) and the resolved version in `pnpm-lock.yaml`.
3. If the latest published version is newer than the currently resolved version:
   - Update `"@typespec/http-client-python"` in `pnpm-workspace.yaml` to `">=<latest> <1.0.0"`.
   - Run `pnpm install --config.@typespec:registry=https://pkgs.dev.azure.com/azure-sdk/public/_packaging/azure-sdk-for-js/npm/registry/` from the repository root (scope the CFS feed to `@typespec` rather than setting a global `--registry`, which can downgrade unrelated packages' `sha512` hashes to `sha1` or hit `401` on optional platform bindings). Set `UV_DEFAULT_INDEX` first if behind a corporate PyPI proxy.
   - Inspect `git diff --stat pnpm-lock.yaml` to ensure only `@typespec/http-client-python` (and any of its updated dependencies) changed and no unrelated packages' hashes or internal proxy tarball URLs were rewritten. If unrelated entries were rewritten, revert `pnpm-lock.yaml`, update only `@typespec/http-client-python`'s entries using `npm view @typespec/http-client-python@<latest> dist dependencies peerDependencies --registry=https://pkgs.dev.azure.com/azure-sdk/public/_packaging/azure-sdk-for-js/npm/registry/ --json`, and verify with `pnpm install --frozen-lockfile --config.@typespec:registry=https://pkgs.dev.azure.com/azure-sdk/public/_packaging/azure-sdk-for-js/npm/registry/`.
   - Rebuild `@azure-tools/typespec-python` (`pnpm turbo run --filter "@azure-tools/typespec-python..." build`).

### 2. Inspect Drift and Version Compatibility

1. Check current drift without modifying files:

   ```bash
   pnpm --dir packages/typespec-python run sync:check
   ```

   If `sync:check` reports no drift and no version bump was made, stop and report that `packages/typespec-python` is already up to date.

2. Compare the installed `@typespec/http-client-python` version (after Step 1) with `core/packages/http-client-python/package.json` and `core/packages/http-client-python/CHANGELOG.md`.
3. For each drifted or added test file, inspect the upstream git history in `core/` (for example, `git -C core log -n 5 --oneline -- <path>`) to see whether the test is:
   - Pure test coverage for behavior already supported by the installed `@typespec/http-client-python` version, or
   - Paired with an emitter code change in an unreleased `@typespec/http-client-python` version.

### 3. Run `pnpm sync` and Review Changes

1. Run the sync script:

   ```bash
   pnpm --dir packages/typespec-python run sync
   ```

2. Review `git status --short` and `git diff --stat -- packages/typespec-python`.
3. Categorize all changes:
   - Added or modified `tests/mock_api/azure/...` (Azure flavor only)
   - Added or modified `tests/mock_api/shared/...` (runs on both `azure` and `unbranded` flavors)
   - Added or modified `tests/mock_api/unbranded/...` (unbranded flavor only)
   - Removed local-only files under synced directories
   - Shared helper/config updates (`eng/scripts/ci/regenerate-common.ts`, `eng/scripts/ci/config/*`, `tests/requirements/*`, `dev_requirements.txt`, `.gitignore`)

### 4. Reconcile `spector.config.yaml` and Incompatible Upstream Tests

For every newly added or modified test file under `packages/typespec-python/tests/mock_api/`:

1. Identify its corresponding Spector spec key (for example, `azure/client-generator-core/lro/result`, `versioning/madeOptional`, or `type/union/discriminated/extends`).
2. Check `packages/typespec-python/spector.config.yaml`:
   - If the spec is already `true`, no config change is needed.
   - If the spec is missing or `false` and the installed `@typespec/http-client-python` version supports it, add `"<spec-key>": true` in alphabetical/grouped order in `packages/typespec-python/spector.config.yaml`.
   - If the spec requires an **unreleased** `@typespec/http-client-python` version (or fails generation/tests with the installed emitter), **do not** opt it in yet. Revert or delete the incompatible test files (both the sync file and its matching `asynctests/*_async.py` counterpart) so CI stays green. Record each deferred test and the upstream PR/version it depends on.
3. For `eng/scripts/ci/regenerate-common.ts` and other non-test synced files:
   - Keep them in sync when they remain compatible with the installed `@typespec/compiler` and `@typespec/http-client-python` versions.
   - Revert only specific hunks that break regeneration or CI with the currently installed versions, and note the reason in the final report.
4. Some files under upstream `tests/mock_api/` are generator unit tests, not Spector tests. If they import `pygen` or load templates from the upstream `generator/` source tree, exclude them through `EXCLUDED_FILES` in `eng/scripts/sync.ts`: the wrapper has neither that source tree nor an installed `pygen` module. For example, `tests/mock_api/azure/test_polling_template.py` is upstream-only. Do not copy generator sources into the wrapper or weaken the test.

Never weaken test assertions or edit synced upstream tests just to force them to pass.

### 5. Regenerate Affected Specs and Validate

Run targeted regeneration and tests from `packages/typespec-python` rather than regenerating every spec:

1. Regenerate each affected spec using `--name <lowercase-pattern>` (pass flags directly without `--`; `regenerate-common.ts` matches `mainTspRelativePath.toLowerCase().includes(flags.name)`, so `<lowercase-pattern>` must be lowercase, e.g. `madeoptional` rather than `madeOptional`):

   ```bash
   pnpm --dir packages/typespec-python run regenerate --flavor azure --name <lowercase-pattern>
   ```

   If `tests/mock_api/shared/` or `tests/mock_api/unbranded/` changed, omit `--flavor` (or also run `--flavor unbranded`) so both flavors are regenerated.

   Note: `regenerate` cleans `tests/generated/` at the start of every invocation. When validating multiple specs without running a full regeneration, test each spec immediately after regenerating it.

2. Verify hand-authored generated fixtures remain intact:

   ```bash
   pnpm --dir packages/typespec-python run check-unstaged
   ```

3. Run targeted mock API tests for every synced test file:
   - If you regenerated only a subset of specs (so other specs under `tests/generated/` are absent), create the tox environment once (`tox -c tox.ini -e test-<flavor> --notest`), install only the generated package(s) into `.tox/test-<flavor>`, and invoke pytest on the specific synced test files:

     ```bash
     # From packages/typespec-python/tests (Windows paths shown; use bin/ on Linux/macOS)
     ../venv/Scripts/python.exe -m tox -c tox.ini -e test-azure --notest
     ../venv/Scripts/uv.exe pip install --no-deps --python .tox/test-azure/Scripts/python.exe ./generated/azure/<generated-pkg-dir>
     FLAVOR=azure .tox/test-azure/Scripts/pytest.exe mock_api/azure/<test_file>.py mock_api/azure/asynctests/<test_file>_async.py -v
     ```

     Repeat with `test-unbranded` and `FLAVOR=unbranded` when `tests/mock_api/shared/` or `tests/mock_api/unbranded/` changed.

   - If you ran a full regeneration (all enabled specs exist under `tests/generated/`), you can use `test:python:e2e` directly (pass `--flavor` / `-f` and `--name` / `-n` without `--`):

     ```bash
     pnpm --dir packages/typespec-python run test:python:e2e --flavor azure --name "<k-pattern>"
     pnpm --dir packages/typespec-python run test:python:e2e --flavor unbranded --name "<k-pattern>"
     ```

   Note: `tests/conftest.py` starts and gracefully stops `tsp-spector` on port `3000` automatically. On machines behind a corporate PyPI proxy where `uv` fails TLS handshakes against `files.pythonhosted.org`, set `UV_DEFAULT_INDEX` to your PyPI proxy URL before running `prepare`, `regenerate`, or `tox`.

4. If any synced test fails during regeneration or pytest:
   - Confirm whether its spec is enabled in `spector.config.yaml` and was regenerated.
   - Confirm whether it depends on an unreleased `@typespec/http-client-python` change. If so, remove/revert the incompatible test pair (and any newly added `spector.config.yaml` opt-in for it) and re-run validation for the remaining synced tests.

### 6. Format, Lint, and Add Chronus Change File

1. Run repository formatting and linting from the repository root:

   ```bash
   pnpm format
   pnpm lint
   ```

2. Run Python extra lint and format checks when Python files changed:

   ```bash
   pnpm --dir packages/typespec-python run lint:extra
   pnpm --dir packages/typespec-python run format:extra:check
   ```

3. Add a Chronus change file for `@azure-tools/typespec-python` when creating a PR:
   - If `@typespec/http-client-python` was bumped, use `changeKind: dependencies`:

     ```bash
     pnpm change add @azure-tools/typespec-python --kind dependencies --message "Bump \`@typespec/http-client-python\` to <version> and sync mock API tests."
     ```

   - If only tests/helpers were synced with no dependency bump, use `changeKind: internal`:

     ```bash
     pnpm change add @azure-tools/typespec-python --kind internal --message "Sync mock API tests and shared test helpers from \`@typespec/http-client-python\`."
     ```

   If `pnpm change add` does not create a file because changes are uncommitted, create a uniquely named `.md` file under `.chronus/changes/` with the matching `changeKind` and `packages: ["@azure-tools/typespec-python"]`, then verify with `pnpm change verify`.

4. Check `git status --short` and `git diff --check`. Confirm `core` is unmodified, and that `pnpm-workspace.yaml` / `pnpm-lock.yaml` are only modified when `@typespec/http-client-python` was bumped.

### 7. Report

Report clearly:

- Whether `@typespec/http-client-python` was bumped (old version -> new version) vs `core/` commit and version.
- Synced files (added, modified, removed) and any `spector.config.yaml` changes.
- Any deferred/reverted tests and the exact reason (including upstream PR/version dependency).
- Validation commands executed and their outcomes.

## Post-Process Review

1. After the sync (and PR, if applicable) is completed, review the full run: commands executed, command output, manual interventions, validation results, changed files, and any environment quirks.
2. Update this skill only when the completed run provides concrete evidence and a strong reason for the change, such as:
   - A documented step failed or produced an incorrect result.
   - The agent needed an undocumented manual correction to complete the sync or validation.
   - A step was ambiguous enough to create a real risk or delay.
   - A command was unnecessary or could be replaced by a demonstrably safer or more reliable command.
3. Do not change the skill based on preference, speculation, or an unobserved edge case. For every update, record the observed evidence and explain why the edit improves future runs.
4. Keep any skill update minimal, validate its formatting and spelling (`prettier`, `cspell`), and keep it separate from unrelated PRs unless the user explicitly asks to include it there.
5. If the review finds no evidence-backed improvement, leave the skill unchanged and state that no update was warranted.
