/**
 * Manually refresh the offline AZC0034 catalog from the repository root with:
 * `node eng/scripts/generate-azc0034-catalog.ts`
 * Optionally pass an upstream ref or commit to reproduce a revision, then `--check`
 * to compare with the checked-in catalog without writing it.
 * Both source files are fetched at the same resolved commit and validated before writing.
 * This is a maintainer-only refresh tool, not a build, lint, or package-install dependency.
 * Review and commit the generated diff here; normal compilation uses only the checked-in data.
 * Based on the generator in Azure/typespec-azure PR #4910; namespace bans cannot replace
 * the analyzer's exact simple metadata-name membership semantics.
 */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const repository = "Azure/azure-sdk-for-net";
const sourceDirectory = "sdk/tools/Azure.SdkAnalyzers/src";
const sourcePaths = [
  `${sourceDirectory}/reserved-type-names.txt`,
  `${sourceDirectory}/reserved-type-qualified-names.txt`,
] as const;
const outputUrl = new URL(
  "../../packages/typespec-client-generator-core/src/rules/azc0034-reserved-type-names.generated.json",
  import.meta.url,
);

type CatalogEntry = readonly [name: string, qualifiedName: string, packageName: string];

/** Validate paired upstream rows without silently dropping blanks or losing generic arity. */
function parseCatalog(namesText: string, qualifiedNamesText: string): CatalogEntry[] {
  const lines = (text: string) => text.replaceAll("\r\n", "\n").replace(/\n$/, "").split("\n");
  const names = lines(namesText);
  const qualifiedNames = lines(qualifiedNamesText);
  if (names.length !== qualifiedNames.length) {
    throw new Error("Catalog files must have the same line count.");
  }

  // Metadata names, not C# display names: preserve suffixes such as Response`1.
  const metadataName = /^[_\p{L}][_\p{L}\p{N}]*(?:`[1-9]\d*)?$/u;
  const seen = new Set<string>();
  return names.map((name, index) => {
    const qualifiedRow = qualifiedNames[index];
    const line = index + 1;
    if (!name.trim() || !qualifiedRow.trim()) {
      throw new Error(`Catalog line ${line} must be nonblank in both files.`);
    }
    if (!metadataName.test(name)) {
      throw new Error(`Invalid simple metadata name at line ${line}: ${name}`);
    }
    if (seen.has(name)) {
      throw new Error(`Duplicate metadata name at line ${line}: ${name}`);
    }
    if (index > 0 && names[index - 1] > name) {
      throw new Error(`Metadata names must be sorted (ordinal order), at line ${line}.`);
    }
    seen.add(name);

    const fields = qualifiedRow.split(";");
    const [qualifiedName, packageName] = fields;
    if (
      fields.length !== 2 ||
      !qualifiedName.split(".").every((part) => metadataName.test(part)) ||
      !/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(packageName ?? "")
    ) {
      throw new Error(`Qualified catalog line ${line} must use "qualifiedName;packageName".`);
    }
    if (qualifiedName.slice(qualifiedName.lastIndexOf(".") + 1) !== name) {
      throw new Error(`Catalog line ${line} mismatch: ${name} does not match ${qualifiedName}.`);
    }
    return [name, qualifiedName, packageName];
  });
}

/** Retain exact metadata names and diagnostic information, with one JSON line per entry. */
function generateCatalog(commit: string, namesText: string, qualifiedNamesText: string): string {
  if (!/^[a-f0-9]{40}$/.test(commit)) {
    throw new Error("Expected a resolved upstream commit SHA (40 lowercase hexadecimal digits).");
  }
  const entries = parseCatalog(namesText, qualifiedNamesText);
  const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
  const metadata = {
    $comment:
      "Generated offline AZC0034 catalog. Do not edit manually. Exact simple metadata names are reserved, not entire namespaces.",
    source: {
      repository: `https://github.com/${repository}`,
      commit,
      files: [
        { path: sourcePaths[0], sha256: hash(namesText) },
        { path: sourcePaths[1], sha256: hash(qualifiedNamesText) },
      ],
    },
    reproduce: `node eng/scripts/generate-azc0034-catalog.ts ${commit}`,
  };
  const reservedTypeNames = entries
    .map(([name, qualifiedName, packageName]) => {
      const entry = {
        ...(qualifiedName === `${packageName}.${name}` ? {} : { fqn: qualifiedName }),
        packageName,
      };
      return `    ${JSON.stringify(name)}: ${JSON.stringify(entry)}`;
    })
    .join(",\n");

  return `${JSON.stringify(metadata, null, 2).slice(0, -2)},\n  "reservedTypeNames": {\n${reservedTypeNames}\n  }\n}\n`;
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
  }
  return response.text();
}

async function main() {
  const args = process.argv.slice(2);
  const check = args.at(-1) === "--check";
  if (check) args.pop();
  if (args.length > 1 || args[0]?.startsWith("--")) {
    throw new Error("Usage: node eng/scripts/generate-azc0034-catalog.ts [upstream-ref] [--check]");
  }
  const ref = args[0] ?? "main";
  const sha = /^[a-f0-9]{40}$/.test(ref)
    ? ref
    : (
        JSON.parse(
          await fetchText(
            `https://api.github.com/repos/${repository}/commits/${encodeURIComponent(ref)}`,
          ),
        ) as { sha: string }
      ).sha;
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Upstream did not return a valid commit SHA.");
  const [namesText, qualifiedNamesText] = await Promise.all(
    sourcePaths.map((path) =>
      fetchText(`https://raw.githubusercontent.com/${repository}/${sha}/${path}`),
    ),
  );
  const content = generateCatalog(sha, namesText, qualifiedNamesText);
  const outputPath = fileURLToPath(outputUrl);
  if (check) {
    if ((await readFile(outputUrl, "utf8")) !== content) {
      throw new Error(
        `Catalog is out of date. Regenerate with: node eng/scripts/generate-azc0034-catalog.ts ${sha}`,
      );
    }
    console.log(
      `Catalog matches ${parseCatalog(namesText, qualifiedNamesText).length} entries at ${sha}.`,
    );
  } else {
    await writeFile(outputUrl, content, "utf8");
    console.log(
      `Generated ${parseCatalog(namesText, qualifiedNamesText).length} entries at ${sha}.`,
    );
  }
  console.log(`${outputPath}: ${Buffer.byteLength(content, "utf8")} bytes`);
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
