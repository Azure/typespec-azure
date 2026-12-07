# Contributing

## Table of contents

- [Common contributing steps](#common-contributing-steps)
- [Prerequisites](#prerequisites)
- [Adding a new package](#adding-a-new-package)
- [Testing a change in repo azure-rest-api-specs](#testing-a-change-in-repo-azure-rest-api-specs)
- [Breaking changes](#breaking-changes)
- [Working with the core submodule](#working-with-the-core-submodule)
- [Testing, formatting, and linting](#testing-formatting-and-linting)
- [E2E tests](#e2e-tests)
- [Publishing](#publishing)
- [Make a patch release](#make-a-patch-release)
- [Creating release notes](#creating-release-notes)
- [llms.txt](#llmstxt)
- [Labels](#labels)

## Common contributing steps

Most of the steps for working in this repo are the same as those for working
in https://github.com/microsoft/typespec. Refer to
https://github.com/microsoft/typespec/blob/main/CONTRIBUTING.md for most common
day-to-day operations. The rest of this document only covers the things that
are unique to this repo.

## Prerequisites

[mise](https://mise.jdx.dev/getting-started.html) is the recommended way to
install the repository's development tools consistently across platforms.
Install mise and [activate it for your shell](https://mise.jdx.dev/getting-started.html#activate-mise),
then, after [cloning the repository recursively](#cloning-recursively), run:

```bash
mise install
pnpm install
```

`mise install` installs the tool versions recorded in `mise.toml` and
`mise.lock`, including Node.js, pnpm, Python, uv, Go, Java, and Maven. Using
mise is recommended but not required; if you use another version manager,
install the versions declared in `mise.toml` and the pnpm version declared by
the `packageManager` field in `package.json`.

The Python CI setup action uses the Python and uv versions declared in
`mise.toml`. After updating either version, run `pnpm deps fix` to sync the
action. `pnpm deps check` reports version drift as part of the CI consistency
checks.

Java builds in GitHub Actions use the shared `.github/actions/setup-java` action
to select the JDK and Maven versions from mise without changing the job's Node.js
version. Maven dependencies are cached by OS, architecture, tool configuration,
the pinned Java generator sources and patch, and package POMs. CI also runs on
`main` pushes to populate caches that pull requests can restore.

Workspace builds use native TypeScript 7 through the root `typescript-native`
dependency, which provides `tsc` to package scripts. The `typescript` catalog entry
aliases `@typescript/typescript6` for tools that require the JavaScript compiler
API, and provides the separate `tsc6` command. Package manifests keep using
`"typescript": "catalog:"`; no pnpm hook is needed. Tools and editor integrations
that load the `typescript` package see TypeScript 6. A workspace package extension
also gives Alloy's CLI native TypeScript because it resolves `typescript/bin/tsc`
directly.

## Adding a new package

Follow these steps to add a new npm package to this repo and prepare it for publishing.

> [!IMPORTANT]
> Every package under `packages/` that is not marked private is published to npm automatically when its changes merge to `main`. Mark a new package `"private": true` until it is ready for its first public release.

### 1. Create the package

Create a new folder under `packages/` that follows the layout of the existing packages:

| Item                                   | Purpose                                                             |
| -------------------------------------- | ------------------------------------------------------------------- |
| `package.json`                         | Package name, version, scripts, dependencies and the `private` flag |
| `src/`                                 | Source code                                                         |
| `test/`                                | Tests                                                               |
| `scripts/`                             | Package-specific scripts (optional)                                 |
| `tsconfig.json`, `tsconfig.build.json` | TypeScript configuration for development and build                  |
| `vitest.config.ts`                     | Test configuration                                                  |
| `README.md`                            | What the package does and how to use it                             |
| `CHANGELOG.md`                         | Release history, updated by the release tooling                     |
| `LICENSE`                              | MIT license, matching the repo                                      |

Requirements:

- Name the package under the `@azure-tools/` scope.
- Reference other packages in this repo with workspace dependencies (`"workspace:^"`).
- Add `README.md`, `CHANGELOG.md` and `LICENSE` before the first release. They are published with the package and populate its npmjs.com page.

### 2. Mark the package private

Set `private` to `true` in the new package's `package.json`:

```json
{
  "name": "@azure-tools/<package-name>",
  "private": true
}
```

A private package is excluded from publishing. Keep the flag in place until the package is ready for its first public release (see [step 6](#6-publish-the-first-release)).

### 3. Choose a versioning strategy

Decide how the package is versioned:

- **Lockstep**: the package releases on the same schedule and version step as the core Azure libraries. Use this for packages that depend closely on the core libraries or must ship with them.
- **Independent**: the package releases on its own schedule, like an emitter. Use this only when the package has a clear reason to ship separately. Coordinate with the repo maintainers on how version updates are automated for it.

When in doubt, start with lockstep. A package can move to independent versioning later.

### 4. Register the package in the Chronus config

Releases are managed by [Chronus](https://github.com/timotheeguerin/chronus) through [`.chronus/config.yaml`](.chronus/config.yaml).

For a lockstep package, add the package name to the `packages` list of the `typespec-azure` version policy:

```yaml
versionPolicies:
  - name: typespec-azure
    type: lockstep
    step: minor
    packages:
      - "@azure-tools/typespec-autorest"
      - "@azure-tools/typespec-azure-core"
      # ...
      - "@azure-tools/<package-name>"
```

For an independent package, do not add it to the lockstep policy. Its version is driven by its own change entries.

The Chronus config controls how versions are bumped. Publishing is driven by the package version: when a release bumps the version, the publishing pipeline publishes the package.

### 5. Add change entries

Every pull request that changes a package must include a change entry. Run:

```bash
pnpm change add
```

Select the package and the change kind:

| Change kind    | Version bump | Use for                              |
| -------------- | ------------ | ------------------------------------ |
| `internal`     | None         | Changes that are not user facing     |
| `dependencies` | None         | Dependency bumps                     |
| `fix`          | Patch        | Fixes to existing features           |
| `feature`      | Minor        | New features                         |
| `deprecation`  | Minor        | Deprecations that are not breaking   |
| `breaking`     | Major        | Changes that break existing features |

Changes limited to Markdown files (`*.md`) and test files (`*.test.ts`, `*.e2e.ts`) do not require a change entry.

### 6. Publish the first release

Split the work into two pull requests:

1. **Package pull request**: the package code, tests, `README.md`, `CHANGELOG.md`, `LICENSE` and `"private": true`. Merging it publishes nothing.
2. **Release pull request**: remove `"private": true` and add the Chronus config change. Merge it so the first version ships with the intended release.

Coordinate the first release with the current release owner, either in the monthly release or in an out-of-band release.

Packages merged to `main` are also published to the nightly dev feed. A change is available there before it reaches the latest stable release on npm.

After the release, confirm that the package's npmjs.com page shows the expected version, README and license.

### Checklist

- [ ] Package folder created under `packages/` with an `@azure-tools/` name
- [ ] `"private": true` set in `package.json`
- [ ] `README.md`, `CHANGELOG.md` and `LICENSE` added
- [ ] Versioning strategy chosen (lockstep or independent)
- [ ] Package registered in `.chronus/config.yaml` (lockstep only)
- [ ] Change entries included in every pull request
- [ ] `"private": true` removed in the release pull request
- [ ] First release coordinated with the release owner
- [ ] npmjs.com package page verified after publishing

## Testing a change in repo azure-rest-api-specs

If you are proposing a change that is likely to impact existing specs, it's
recommended to test a private of the change before merging.

1. Create a fork of https://github.com/azure/azure-rest-api-specs
   (if you don't already have one)
2. Create a branch from `typespec-next`(Or `main` if that change is a hotfix) you will use to create the test PR
3. A comment from the `pkg-pr-new` bot will include a URL to the preview build of each package. The URL follows this format:

   ```http
   https://pkg.pr.new/Azure/typespec-azure/<pkg-name>@<pr-number>
   ```

4. In your branch of `azure-rest-api-specs`, edit the root `package.json`, and
   replace the version with the URL to your private build(for both `dependencies` and `overrides`), for example:

   ```diff
   - "@azure-tools/typespec-autorest": "next",
   + "@azure-tools/typespec-autorest": "https://pkg.pr.new/Azure/typespec-azure/@azure-tools/typespec-azure-core@<pr-number>"
   ```

5. Also edit `.github/actions/setup-node-npm-ci/action.yaml`, to force install
   your private build:

   ```diff
   - - script: npm ci
   + - script: npm i --no-package-lock --force
   ```

6. Create a draft PR from your fork branch.
7. In a few minutes, view the results of check "TypeSpec Validation - All".
   - If the check is green, it means your change did not impact any specs currently
     in `azure-rest-api-specs/main`.
   - If the check is red, click through to the DevOps log to see why each spec failed
     (e.g. violation of new linter rule, change to generated autorest), and determine
     the course of action.

Example: https://github.com/Azure/azure-rest-api-specs/pull/26684

## Breaking changes

See [docs/breaking-changes.md](docs/breaking-changes.md) for guidelines on rolling out breaking changes across TypeSpec, the spec repo, and SDK repos.

## Working with the core submodule

This repository uses a git
[submodule](https://git-scm.com/book/en/v2/Git-Tools-Submodules) for the
[TypeSpec OSS core](https://github.com/microsoft/typespec).

This section covers some basic everyday tasks for working with it. The steps
below are are really just one possible workflow. There's more than one way
to accomplish these tasks and if you prefer to do it differently, that's
fine too!

### Configuring git to recurse submodules automatically for most commands

Run the following command:

```
git config --global submodule.recurse true
```

This will effectively pass `--recurse-submodules` for you to git commands
that accept it. It should eliminate some of the common pain points around
submodules.

NOTE: git clone is exceptional, see below.

### Cloning recursively

`git clone` does not recurse submodules automatically, even with
submodule.recurse=true as configured above.

Fork the repo, then clone recursively as follows:

```
git clone --recurse-submodules https://github.com/(your_username)/typespec-azure
```

### Updating and initializing the submodule

In some situations, even with the above setting, you may still end up with the core/ folder
being uninitialized and not having a good clone of microsoft/typespec, or with the core/ folder
initialized, but checked out to the wrong commit for the current branch. To fix this, run the
following command to update and initialize the submodule:

```
git submodule update --init
```

### Point the submodule origin remote to your fork

You can change the remotes of the submodule so that `origin` is your fork of
microsoft/typespec rather than microsoft/typespec itself, and microsoft/typespec is
`upstream`:

```
cd [repo_root]
cd core
git remote remove origin
git remote add origin https://github.com/(your_username)/typespec
git remote add upstream https://github.com/microsoft/typespec
```

### Forcing dependabot to send a submodule update PR

Normally, the submodule is updated automatically once per day (except on
weekends) by automated PRs from dependabot. If you would like dependabot to
perform an update right away, you can:

- Go here: https://github.com/Azure/typespec-azure/network/updates
- Click on "Last updated X hours ago" link
- Click on "Check for updates button"

### Making a cross-cutting change across both repos

1. Make matching branches:

```
cd core
git checkout -b featurebranch

cd ..
git checkout -b featurebranch
```

2. Make your changes as needed to both repos.

3. Commit changes to both repos:

```
cd core
git commit -a -m "Core part of my change"

cd ..
git commit -a -m "Azure-specific part of my change"
```

4. Push

```
git push origin featurebranch
```

NOTE: If you configured submodule.recurse=true as shown above, this will
automatically push the submodule typespec branch along with the typespec-azure
branch. If you prefer not to use that, then `cd core` and push that too.

5. Create 2 PRs from the two branches that were pushed to your
   microsoft/typespec and Azure/typespec-azure forks. Start with the microsoft/typespec
   PR, then follow up with the Azure/typespec-azure PR that depends on it.

6. Get approval for both PRs before merging either of them.

7. Merge the microsoft/typespec PR first.

8. Update the submodule to point to the actual commit you merged to microsoft/typespec main:

```
cd core
git fetch --all
git checkout upstream/main

cd ..
git commit -a -m "Update submodule"
git push origin featurebranch
```

9. Merge the typespec-azure PR and you're done.

Note that you only need to do all of the above when your changes span both
repos. If you are only changing one repo or the other, then just work in
each individual repo as you would any other.

## Testing, formatting, and linting

Testing, formatting, and linting run at the repo root via workspace-level tools (vitest, prettier, eslint). Packages that need additional tooling define `:extra` scripts run via turbo.

### Package examples

**Standard package** (vitest only — most packages):

```json
{
  "scripts": {
    "test": "vitest run"
  }
}
```

The package also needs a `vitest.config.ts` — the root vitest workspace config discovers it automatically.

**Package with extra tests** (vitest + another runner):

```json
{
  "scripts": {
    "test": "pnpm test:vitest && pnpm test:extra",
    "test:vitest": "vitest run",
    "test:extra": "dotnet test"
  }
}
```

`test:extra` should only contain fast unit tests. Slow end-to-end tests should use `test:e2e` instead.

**Package with custom formatting**:

```json
{
  "scripts": {
    "format:extra": "my-formatter --write .",
    "format:extra:check": "my-formatter --check ."
  }
}
```

**Package with extra linting**:

```json
{
  "scripts": {
    "lint:extra": "my-linter ."
  }
}
```

### How the top-level commands work

| Command             | What runs                                         |
| ------------------- | ------------------------------------------------- |
| `pnpm test`         | vitest (workspace) + `turbo run test:extra`       |
| `pnpm format`       | prettier (whole repo) + `turbo run format:extra`  |
| `pnpm format:check` | prettier (check) + `turbo run format:extra:check` |
| `pnpm lint`         | eslint (whole repo) + `turbo run lint:extra`      |

Vitest workspace mode runs all vitest-based packages in a single process with relative error paths. Turbo handles the `:extra` tasks in parallel for packages that define them — if no package defines them, the turbo step is a no-op.

## E2E tests

### Run tests same as the ci:

```bash
pnpm e2e-tests
```

### Test with local cadl-ranch repo

```bash
pnpm e2e-tests --local-cadl-ranch=<path> # where path is the absolute path to your local cadl-ranch repo.
# Example
pnpm e2e-tests --local-cadl-ranch=/Users/some/dev/cadl-ranch
```

## Publishing

### Prerequisites

1. Install the GitHub CLI and configure your account. Some of the tools use your GitHub account.
2. Check that validation of the `typespec-next` branch is green:
   1. [azure-rest-api-specs](https://github.com/Azure/azure-rest-api-specs/actions/workflows/typespec-validation-all.yaml)
   2. [azure-rest-api-specs-pr](https://github.com/Azure/azure-rest-api-specs-pr/actions/workflows/typespec-validation-all.yaml)
   3. **Note**: Anytime a new PR is merged during the release process, make sure this validation is green.
3. Verify that the CodeGen nightly [builds](https://dev.azure.com/azure-sdk/public/_dashboards/dashboard/ef641981-29b5-4a67-9e8f-1e4ae2fe4894) are green.
   1. **Note**: Check with codegen owners if a build is red due to a change unrelated to the TypeSpec release.

### Steps

Do the following to publish a new release:

1. Announce to coworkers on Teams in TypeSpec Engineering channel that you will
   be publishing and that they should hold off on merging until the process
   is complete.

2. Make sure the core submodule is up to date and `typespec-next` validations are passing.

3. Make sure your working copy is clean and you are up-to-date and core submodules are both up to date with `upstream/main`.
   1. Can [trigger](https://github.com/Azure/typespec-azure/network/updates/18647270/jobs) dependabot via `Insights > Dependency graph > Dependabot`.

4. Generate release notes for TypeSpec once the full list of changes are in.
   1. In your fork of the core (typespec) repo, run `pnpm exec chronus ai-release-notes --policy typespec-stable --policy typespec-preview > out.md`.
   2. Create a new entry in `./core/website/src/content/docs/docs/release-notes` for this release and paste the contents of `out.md` into the new file. Reorganize the file to have the following sections in order: _Breaking Changes_, _Deprecations_, _Features_, and _Bug Fixes_. Skip the section if there are no entries in it. Also add a blurb above these sections for any especially notable updates.
      Example PR: https://github.com/microsoft/typespec/pull/4102

5. Generate release notes for TypeSpec Azure once the full list of changes are in.
   1. In your fork of the typespec-azure repo, run `pnpm exec chronus changelog --policy typespec-azure > out.md`.
   2. Create a new entry in `./website/src/content/docs/docs/release-notes` for this release and paste the contents of `out.md` into the new file. Reorganize the file to have the following sections in order: _Breaking Changes_, _Deprecations_, _Features_, and _Bug Fixes_. Skip the section if there are no entries in it. Also add a blurb above these sections for any especially notable updates.
      Example PR: https://github.com/Azure/typespec-azure/pull/1306
   3. Merge the TypeSpec and TypeSpec Azure release notes PRs. This is not a blocker for the following steps and can be done at any point after they are opened.

6. Run `pnpm prepare-publish` in TypeSpec-Azure repo to stage the publishing changes.
   - This creates `publish/xxxxxx` branches for TypeSpec-Azure and TypeSpec repos.
   - If it works you'll get a message like this: `Success! Push publish/kvd01q9v branches and send PRs.`

   - Double-check that updated version numbers are correct. Running the tool multiple times will increment the version number multiple times as well.

7. Push and merge TypeSpec (core) PR.

8. Update core submodule to use `main` in TypeSpec-Azure `publish/` branch and push/merge PR.

9. Make sure release pipeline completed and packages are on NPM.
   - [Core Publish Pipeline](https://dev.azure.com/azure-sdk/internal/_build?definitionId=3226)
   - [TypeSpec Azure Publish Pipeline](https://dev.azure.com/azure-sdk/internal/_build?definitionId=1793)

### Followups

1. Upgrade https://github.com/Azure/azure-rest-api-specs to use new versions of TypeSpec.
   1. Example PR: https://github.com/Azure/azure-rest-api-specs/pull/30122
2. Upgrade https://github.com/Azure/azure-rest-api-specs-pr to use new versions of TypeSpec.
   1. Example PR: https://github.com/Azure/azure-rest-api-specs-pr/pull/20878
   2. Merge the `typespec-next` changes into the `RPSaasMaster` branch for the `-pr` repository.
3. Use the [bidirectional specification upgrade prompt](https://github.com/Azure/azure-rest-api-specs/blob/main/.github/prompts/bidirectional-spec-upgrade.prompt.md) to synchronize `main` and `typespec-next`.
4. Send an email to the `TypeSpec Partners` group, with the `TypeSpec Team` in CC, announcing the release and linking to the TypeSpec and TypeSpec Azure release notes. Include highlights when appropriate rather than duplicating the complete release notes.
5. Run `pnpm upgrade --latest -r -i` on each repo and create PRs to update dependencies and vulnerabilities. Update as many dependencies as possible to avoid debt, but defer version upgrades that require substantial changes to separate PRs.
6. After update PRs have been merged, review any remaining reported vulnerabilities in both the Repos' `Security` tabs and initiate a discussion on the `Engineering` channel regarding potential mitigations. `Security` tab links: [typespec](https://github.com/microsoft/typespec/security) and [typespec-azure](https://github.com/Azure/typespec-azure/security).

```md
TypeSpec X.X and Azure libraries Y.Y were just released
[TypeSpec X.X Release Notes](link/to/published/release-notes)
[TypeSpec Azure Y.Y Release Notes](link/to/published/release-notes)

See the release notes for the complete list of changes.
```

**NOTE**: The reason for step 1 to ask for folks to avoid merging while
publishing is in progress is that any changes merged to the repo while the
publish PR would become part of the release, but the release changelogs
would not include their descriptions. For this reason, publish PRs will fail
if this happens and you will have to close them and start over. In the case
where you are in another time zone and unable to coordinate with the rest of
the team, it may be easier to ask on Teams for someone in a closer time zone
to coordinate and perform the publish in the morning.

## Make a patch release

`main` branch always points the latest changes. This means in the case an important bug fix needs to make an earlier release this flow must be followed:

Depending on the package where the fix needs to go do this on the `Microsoft/typespec` repo or this repo `Azure/typespec-azure`

### 1. Make your fix

1. (only have not done for this sprint yet) Find the commit from the last release and make a new branch called `release/<sprint-name>` at that commit. For example `release/october-2022`. Push the branch to `upstream`.
1. Make a new branch with your fix like any other bug fix or new feature
1. Run `pnpm change add` or use the link in the PR comment to make the comment
1. Make a new PR from that branch targeting the `release/xyz` branch
1. Wait for CI & approval, then squash merge

### 2. Release the hot fix

1. Make a new branch in this format `publish/hotfix/<hotfix-name>` against the `release/xyz` branch
1. Run `pnpm chronus version --ignore-policies` to bump the versions, commit push, make PR, wait for CI and squash merge.
1. The package should then get published

### 3. Backmerge

1. A workflow should run automatically and create a branch named `backmerge/release/xyz-YYYY-MM-DD`.
1. Find the backmerge branch [here](https://github.com/Azure/typespec-azure/branches) and click "New pull request".
1. Rebase merge the new backmerge PR into main.

## Creating release notes

Release notes are published at each release in `website/src/content/docs/docs/release-notes/`. They follow the pattern `release-YYYY-MM-DD.mdx`.

Run the following command to generate the changelog:

```bash
pnpm chronus changelog --policy typespec-azure
```

Create a new file `website/src/content/docs/docs/release-notes/release-YYYY-MM-DD.mdx` with this frontmatter and paste the command output below it, removing the `Dependencies` category (dependency updates are not user-facing and should not appear in release notes):

```markdown
---
title: "X.Y.0"
---

import { LinkCard } from "@astrojs/starlight/components";

<LinkCard
  title="TypeSpec Core X.Y"
  description="See changes to the TypeSpec language and core libraries"
  href="https://typespec.io/docs/release-notes/release-YYYY-MM-DD"
/>
```

See existing release notes for examples.

## llms.txt

The website build generates `llms.txt` and `llms-full.txt` files based on 2 factors:

1. Presence of `llms.txt: true` frontmatter. See [example](website/src/content/docs/docs/getstarted/azure-core/step01.md) for an example of this in practice.
1. The source document exists in a defined "topic". See [topic configuration](website/src/utils/llmstxt.ts) for where to define topics. Each topic appears as its own "section" in the root `llms.txt` file, and also generates its own `llms.txt` file at the specified `pathPrefix`.

For libraries, update the `regen-docs` npm script to include the `--llmstxt` flag to opt into llms.txt generation. See [example](packages/typespec-azure-core/package.json) for an example:

> "regen-docs": "tspd doc . --enable-experimental --llmstxt --output-dir ../../website/src/content/docs/docs/libraries/azure-core/reference"

For now the guidance is to prioritize including documentation for TypeSpec users as opposed to including documentation for emitter/library authors.

## Labels

TypeSpec repo use labels to help categorize and manage issues and PRs. The following is a list of labels and their descriptions.

<!-- LABEL GENERATED REF START -->
<!-- DO NOT EDIT: This section is automatically generated by eng/common/scripts/sync-labels.ts, update eng/common/config/labels.ts run pnpm sync-labels to update -->

### Labels reference

#### area

Area of the codebase

| Name                         | Color   | Description                                                                         |
| ---------------------------- | ------- | ----------------------------------------------------------------------------------- |
| `lib:tcgc`                   | #957300 | Issues for @azure-tools/typespec-client-generator-core library                      |
| `lib:azure-core`             | #957300 | Issues for @azure-tools/typespec-azure-core library                                 |
| `lib:azure-resource-manager` | #957300 | Issues for @azure-tools/typespec-azure-core library                                 |
| `lib:azure-http-specs`       | #c7aee6 | For issues/prs related to the @azure-tools/typespec-azure-http-specs package        |
| `emitter:autorest`           | #957300 | Issues for @azure-tools/typespec-autorest emitter                                   |
| `emitter:python`             | #957300 | Issues for @azure-tools/typespec-python emitter                                     |
| `emitter:go`                 | #957300 | Issues for @azure-tools/typespec-go emitter                                         |
| `emitter:typescript`         | #957300 | Issues for @azure-tools/typespec-ts emitter                                         |
| `emitter:java`               | #0096c7 | Issues for @azure-tools/typespec-java emitter                                       |
| `emitter:client:all`         | #957300 | General client emitter issues that do not involve TCGC or typespec-azure-http-specs |
| `eng`                        | #65bfff |                                                                                     |
| `ide`                        | #846da1 | Issues for Azure specific ide features                                              |
| `cli/psh`                    | #9EB120 | Issues for Azure CLI/PSH features                                                   |
| `meta:website`               | #007dc8 | TypeSpec.io updates                                                                 |
| `linter`                     | #65bfff | Issues related to linter rules                                                      |

#### issue_kinds

Issue kinds

| Name      | Color   | Description                                |
| --------- | ------- | ------------------------------------------ |
| `bug`     | #d93f0b | Something isn't working                    |
| `feature` | #cccccc | New feature or request                     |
| `docs`    | #cccccc | Improvements or additions to documentation |
| `epic`    | #cccccc |                                            |

#### breaking-change

Labels around annotating issues and PR if they contain breaking change or deprecation

| Name              | Color   | Description                                                                        |
| ----------------- | ------- | ---------------------------------------------------------------------------------- |
| `breaking-change` | #B60205 | A change that might cause specs or code to break                                   |
| `deprecation`     | #760205 | A previously supported feature will now report a warning and eventually be removed |

#### design-issues

Design issue management

| Name              | Color   | Description                                            |
| ----------------- | ------- | ------------------------------------------------------ |
| `design:accepted` | #1a4421 | Proposal for design has been discussed and accepted.   |
| `design:needed`   | #96c499 | A design request has been raised that needs a proposal |
| `design:proposed` | #56815a | Proposal has been added and ready for discussion       |

#### process

Process labels

| Name           | Color   | Description                                                                       |
| -------------- | ------- | --------------------------------------------------------------------------------- |
| `needs-area`   | #ffffff |                                                                                   |
| `needs-info`   | #ffffff | Mark an issue that needs reply from the author or it will be closed automatically |
| `stale`        | #ffffff | Mark a PR that hasn't been recently updated and will be closed.                   |
| `triaged:core` | #5319e7 |                                                                                   |

#### misc

Misc labels

| Name                 | Color   | Description                                                      |
| -------------------- | ------- | ---------------------------------------------------------------- |
| `good first issue`   | #7057ff | Good for newcomers                                               |
| `int:azure-specs`    | #0e8a16 | Run integration tests against azure-rest-api-specs               |
| `agentic-workflows`  | #000000 | Issues/PR created by github agentic workflows                    |
| `auto-merge`         | #0e8a16 | Automatically merge the pull request after all requirements pass |
| `lintdiff-migration` | #1d76db | Issues for Swagger lintdiff to TypeSpec lint rule migration      |

#### external

External tools

| Name                         | Color   | Description                                  |
| ---------------------------- | ------- | -------------------------------------------- |
| `external:swagger-converter` | #7057ff | Issues related to the swagger-converter tool |
| `external:mgmt`              | #7057ff |                                              |

<!-- LABEL GENERATED REF END -->
