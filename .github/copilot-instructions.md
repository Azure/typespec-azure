# Copilot Instructions

This document serves as an index to task-specific instructions for GitHub Copilot. Each task has its own detailed instructions file in the `.github/prompts` directory.

## Development Environment (mise)

This repo pins its development tools with [mise](https://mise.jdx.dev) via `mise.toml` and `mise.lock`: Node.js, pnpm, Python, uv, Go, Java, and Maven.

- Check for mise first (`mise --version`). If it is installed, prefer the mise-managed tools over whatever happens to be on `PATH` — a globally installed `node`/`pnpm`/`python` is often the wrong version or misconfigured.
- A fresh clone or git worktree is untrusted, so mise refuses to load its config. If you see `Config files in ... are not trusted`, run `mise trust` from the repo root, then continue.
- Run `mise install` from the repo root to install the pinned versions. It is a fast no-op (`mise all tools are installed`) when everything is already present, so it is safe to run before other setup.
- Non-interactive shells (including the ones agents run commands in) usually do not have mise activated, so the pinned tools are not on `PATH`. Prefix commands with `mise exec --` (for example `mise exec -- pnpm install`, `mise exec -- pnpm build`, `mise exec -- python --version`). Without it, commands can fail with confusing errors such as `The packageManager dependency "pnpm@..." in pnpm-lock.yaml must use a registry package path`.
- Use `mise ls --current` to confirm which tool versions are active for this repo.
- If mise is not installed, fall back to the tools on `PATH`, but match the versions in `mise.toml` and the `packageManager` field in `package.json`.

## Install and Build

- Packages are located in the `packages` folder
- Use `pnpm` as the package manager (prefix with `mise exec --` when mise is installed but not activated in the shell)
- Use `pnpm install` to install dependencies
- Use `pnpm build` to build every package
- Use `pnpm -r --filter "<pkgName>..." build` to build to a specific package `<pkgName>`
- Use `pnpm format` to format all files

## Tests

- Add tests only for meaningful observable behavior, realistic regressions, or important edge cases. Before adding a test, identify the behavioral failure it would catch and check whether existing coverage already catches it.
- Do not add tests that merely assert source content or implementation details, duplicate existing coverage, or check things already caught by the build or type checker.
- For mechanical changes such as updating an import path without changing runtime behavior, validate with the relevant build or type check instead of adding tests. If a change needs no additional behavioral coverage, do not add tests.

## Commit Rules

- Always run `pnpm format && pnpm lint` before committing.
- Always describe changes (see "Describing changes" section below).
- Do not commit the file `core` or `pnpm-lock.yaml` unless your change specifically requires updating them (e.g., the nightly bot updates the `core` submodule dependency). If these appear in your staged changes unintentionally, unstage them before committing.

## Describing changes

- Repo use `@chronus/chronus` for changelogs
- Use `pnpm change add` to add a change description for the touched packages
- Types of changes are described in `.chronus/config.yaml`
- In change descriptions, wrap every code identifier in backticks: decorators (`@clientName`), functions (`getLroMetadata`), types and models (`SdkModelType`), properties, diagnostic codes, emitter options and package names. Keep the description to a few sentences about the user-visible change, not the implementation steps.

## Branch and PR Workflow

- When creating worktrees or branches for new work, base them off the main Azure fork's `main` branch (Azure/typespec-azure). Depending on the user's local git remote setup, this may be called `upstream` or `origin`.
- When creating worktrees (which clone the repo), always clone recursively with `--recurse-submodules` and run `git submodule update --init` if the `core/` submodule is missing or not at the correct commit. See [CONTRIBUTING.md - Cloning recursively](https://github.com/Azure/typespec-azure/blob/main/CONTRIBUTING.md#cloning-recursively) for details.
- A new clone or worktree also needs `mise trust` (and `mise install` if tools are missing) before `pnpm` and other tools will work — see [Development Environment (mise)](#development-environment-mise).
- When pushing changes and creating pull requests, push to your personal fork and open PRs against the main Azure fork's `main` branch.

## Reuse Existing Code

- Before adding a helper, cache, traversal, diagnostic or piece of state, search the package for how existing features already do it and follow that pattern. Extend existing code rather than writing a parallel implementation.
- Keep diffs minimal: no unrelated edits, renames or refactors in files you only need to touch lightly.
- Don't export internal helpers that are only used in one file, wrap a single call in a new helper, or pass helper functions in as parameters when the function can be imported directly.
- Follow the format of neighboring files (for example other diagnostic docs). When editing an existing Markdown file, follow its existing formatting and line-wrapping style; don't hard-wrap lines in new Markdown docs.
- See [TCGC instructions](./instructions/tcgc.instructions.md) for TCGC-specific conventions.

## Available Task Instructions

- [Testserver Generation](./prompts/testserver-generation.md): Instructions for generating TypeSpec HTTP spec test servers
