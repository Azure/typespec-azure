import { existsSync, readFileSync, writeFileSync } from "fs";
import { resolve } from "path";
import pc from "picocolors";
import { parseArgs } from "util";
import {
  CommandFailedError,
  run,
  type RunOptions,
} from "../../core/packages/internal-build-utils/dist/src/common.js";
import { checkForChangedFiles, coreRepoRoot, repoRoot } from "./helpers.js";

type Repository = "typespec" | "typespec-azure";

const args = parseArgs({
  options: {
    noCommit: { type: "boolean" },
    onlyBumpVersions: { type: "boolean" }, // Only bump version, skip any extra steps like updating the docs and regenerating samples
    aiReleaseNotes: { type: "boolean" }, // Generate core AI notes and the Azure changelog before consuming changesets
    skipUpToDateCheck: { type: "boolean" }, // Skip the pre-publish state check (clean repo, changelogs present)
  },
  args: process.argv.slice(2),
});

const shouldCommit = !args.values.noCommit;
const branch = `publish/${Date.now().toString(36)}`;

if (!shouldCommit) {
  console.log(pc.yellow("--noCommit: files will be updated without creating branches or commits."));
}

if (shouldCommit && !args.values.skipUpToDateCheck) {
  await checkPrePublishState();
}

if (shouldCommit) {
  logStep(`Creating ${branch} in both repositories`);
  await runInRepo("typespec", "git", ["checkout", "-b", branch]);
  await runInRepo("typespec-azure", "git", ["checkout", "-b", branch]);
}

logStep("Updating TypeSpec core submodule");
await runInRepo("typespec", "git", ["fetch", "https://github.com/microsoft/typespec", "main"]);
if (shouldCommit) {
  await runInRepo("typespec", "git", ["merge", "--ff-only", "FETCH_HEAD"]);
} else {
  console.log(
    "Skipping core merge (--noCommit); preparing the currently checked-out core revision.",
  );
}

if (args.values.aiReleaseNotes) {
  await generateReleaseNotes();
}

logStep("Preparing TypeSpec core versions");
await runInRepo("typespec", "pnpm", ["change", "version", "--exclude", "standalone"]);
if (!args.values.onlyBumpVersions) {
  await runInRepo("typespec", "pnpm", ["update-playground-versions"]);
}
await runInRepo("typespec", "pnpm", ["install"], { retries: 3 });

if (await checkForChangedFiles(coreRepoRoot, undefined, { silent: true })) {
  if (shouldCommit) {
    await runInRepo("typespec", "git", ["add", "-A"]);
    await runInRepo("typespec", "git", ["commit", "-m", "Prepare typespec publish"]);
  }
} else {
  console.log("No changes to TypeSpec core.");
}

if (shouldCommit && (await checkForChangedFiles(repoRoot, undefined, { silent: true }))) {
  await runInRepo("typespec-azure", "git", ["commit", "-a", "-m", "Update core submodule"]);
}

logStep("Preparing TypeSpec Azure versions and cross-submodule dependencies");
await runInRepo("typespec-azure", "pnpm", ["change", "version"]);
if (!args.values.onlyBumpVersions) {
  await runInRepo("typespec-azure", "pnpm", ["update-playground-versions"]);
}
if (await checkForChangedFiles(repoRoot, undefined, { silent: true })) {
  if (shouldCommit) {
    await runInRepo("typespec-azure", "git", ["add", "-A"]);
    await runInRepo("typespec-azure", "git", ["commit", "-m", "Prepare typespec-azure publish"]);
  }
} else {
  console.log("No changes to TypeSpec Azure.");
}

await rebuildAndRegenSamplesToBumpTemplateVersions();

console.log();
if (shouldCommit) {
  logSuccess(`Success! Push ${branch} branches and send PRs.`);
} else {
  logSuccess("Success! Release preparation finished. Changes are uncommitted (--noCommit).");
}

async function generateReleaseNotes() {
  logStep("Generating release notes before consuming changesets");
  const coreContext = await getReleaseNotesContext("typespec", ["--package", "@typespec/compiler"]);
  const coreSlug = `typespec-${coreContext.version.replaceAll(".", "-")}`;
  const coreOutputPath = resolve(
    coreRepoRoot,
    `website/src/content/docs/release-notes/${coreSlug}.mdx`,
  );
  const azureContext = await getReleaseNotesContext("typespec-azure", [
    "--policy",
    "typespec-azure",
  ]);
  const azureOutputPath = resolve(
    repoRoot,
    `website/src/content/docs/docs/release-notes/release-${azureContext.releaseDate}.mdx`,
  );
  for (const outputPath of [coreOutputPath, azureOutputPath]) {
    if (existsSync(outputPath)) {
      throw new Error(`Release notes already exist at ${outputPath}; refusing to overwrite them.`);
    }
  }

  logStep("Generating TypeSpec core release notes with Copilot");
  await runInRepo("typespec", "pnpm", [
    "exec",
    "chronus",
    "ai-release-notes",
    "--tool",
    "copilot",
    "--policy",
    "typespec-stable",
    "--policy",
    "typespec-preview",
    "--output",
    coreOutputPath,
  ]);
  const coreNotes = readFileSync(coreOutputPath, "utf-8");
  if (!coreNotes.trim()) {
    throw new Error("Chronus generated empty TypeSpec release notes.");
  }
  writeFileSync(
    coreOutputPath,
    `---\nslug: release-notes/${coreSlug}\ntitle: "${coreContext.version}"\nreleaseDate: ${coreContext.releaseDate}\nversion: "${coreContext.version}"\n---\n\n${coreNotes}`,
  );
  logSuccess(`TypeSpec core release notes written to ${coreOutputPath}`);

  logStep("Generating the TypeSpec Azure changelog with Chronus");
  const { stdout: azureNotes } = await runInRepo(
    "typespec-azure",
    "pnpm",
    ["exec", "chronus", "changelog", "--policy", "typespec-azure"],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  if (!azureNotes.trim()) {
    throw new Error("Chronus generated an empty TypeSpec Azure changelog.");
  }
  writeFileSync(azureOutputPath, `---\ntitle: "${azureContext.version}"\n---\n\n${azureNotes}`, {
    flag: "wx",
  });
  logSuccess(`TypeSpec Azure release notes written to ${azureOutputPath}`);
}

async function checkPrePublishState() {
  logStep("Checking repository state and changesets");
  if (await checkForChangedFiles()) {
    console.error("ERROR: Cannot prepare publish because files above were modified.");
    process.exit(1);
  }

  try {
    await runInRepo("typespec", "pnpm", ["change", "status"]);
    await runInRepo("typespec-azure", "pnpm", ["change", "status"]);
  } catch (e) {
    if (e instanceof CommandFailedError) {
      console.error("ERROR: Cannot prepare publish because changelogs are missing.");
      process.exit(1);
    }
    throw e;
  }

  logSuccess("Repositories are clean and changeset checks passed");
}

async function getReleaseNotesContext(repo: Repository, scope: string[]) {
  const contextResult = await runInRepo(
    repo,
    "pnpm",
    ["exec", "chronus", "ai-release-notes", "--context-only", "--format", "json", ...scope],
    {
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  const context: unknown = JSON.parse(contextResult.stdout);
  if (
    typeof context !== "object" ||
    context === null ||
    !("version" in context) ||
    typeof context.version !== "string" ||
    !context.version.trim() ||
    !("releaseDate" in context) ||
    typeof context.releaseDate !== "string" ||
    !context.releaseDate.trim()
  ) {
    throw new Error(`Chronus did not return a release version and date for ${repo}.`);
  }
  return { version: context.version, releaseDate: context.releaseDate };
}

async function runInRepo(
  repo: Repository,
  command: string,
  args: string[],
  { retries = 0, ...options }: RunOptions & { retries?: number } = {},
) {
  for (let attempt = 0; ; attempt++) {
    const progress = retries > 0 ? ` (attempt ${attempt + 1}/${retries + 1})` : "";
    console.log(pc.gray(`\n[${repo}] > ${command} ${args.join(" ")}${progress}`));
    try {
      return await run(command, args, {
        ...options,
        cwd: repo === "typespec" ? coreRepoRoot : repoRoot,
        silent: true,
      });
    } catch (error) {
      if (!(error instanceof CommandFailedError) || attempt >= retries) {
        throw error;
      }
      console.error(pc.yellow(`[${repo}] ${error.message}; retrying.`));
    }
  }
}

async function rebuildAndRegenSamplesToBumpTemplateVersions() {
  logStep("Installing TypeSpec Azure dependencies and building without the website");
  await runInRepo("typespec-azure", "pnpm", ["install"], { retries: 3 });
  await runInRepo("typespec-azure", "pnpm", ["build"], {
    env: { ...process.env, TYPESPEC_SKIP_WEBSITE_BUILD: "true" },
  });
  if (!args.values.onlyBumpVersions) {
    logStep("Building all packages and regenerating samples");
    await runInRepo("typespec-azure", "pnpm", ["build"]);
    await runInRepo("typespec-azure", "pnpm", ["regen-samples"]);
  } else {
    console.log("Skipping playground updates and sample regeneration (--onlyBumpVersions).");
  }

  if (shouldCommit && (await checkForChangedFiles(coreRepoRoot, undefined, { silent: true }))) {
    await runInRepo("typespec", "git", ["add", "-A"]);
    await runInRepo("typespec", "git", [
      "commit",
      "-m",
      "Rebuild and regen samples to bump template versions",
    ]);
  }
  if (shouldCommit && (await checkForChangedFiles(repoRoot, undefined, { silent: true }))) {
    await runInRepo("typespec-azure", "git", ["add", "-A"]);
    await runInRepo("typespec-azure", "git", [
      "commit",
      "-m",
      "Rebuild and regen samples to bump template versions",
    ]);
  }
}

function logStep(message: string) {
  console.log(pc.bold(pc.cyan(`\n==> ${message}`)));
}

function logSuccess(message: string) {
  console.log(pc.green(`✓ ${message}`));
}
