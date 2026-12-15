/**
 * Manually refresh the offline AZC0034 catalog from the repository root with:
 * `node eng/scripts/generate-azc0034-catalog.ts`
 * Optionally pass an upstream ref or commit as the only argument to reproduce a revision.
 * Both source files are fetched at the same resolved commit and validated before writing.
 * Based on the generator in Azure/typespec-azure PR #4910; namespace bans cannot replace
 * the analyzer's exact simple metadata-name membership semantics.
 */
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { format, resolveConfig } from "prettier";

const repository = "Azure/azure-sdk-for-net";
const sourceDirectory = "sdk/tools/Azure.SdkAnalyzers/src";
const sourcePaths = [
  `${sourceDirectory}/reserved-type-names.txt`,
  `${sourceDirectory}/reserved-type-qualified-names.txt`,
] as const;
const outputUrl = new URL(
  "../../packages/typespec-client-generator-core/src/rules/azc0034-reserved-type-names.generated.ts",
  import.meta.url,
);

type CatalogEntry = readonly [name: string, qualifiedName: string, packageName: string];

/** Validate paired upstream rows without silently dropping blanks or losing generic arity. */
export function parseCatalog(namesText: string, qualifiedNamesText: string): CatalogEntry[] {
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

/** Render deterministic compact rows, retaining each exact diagnostic name and package. */
export function generateCatalog(
  commit: string,
  namesText: string,
  qualifiedNamesText: string,
): string {
  if (!/^[a-f0-9]{40}$/.test(commit)) {
    throw new Error("Expected a resolved upstream commit SHA (40 lowercase hexadecimal digits).");
  }
  const entries = parseCatalog(namesText, qualifiedNamesText);
  const scopes = new Map<string, number>();
  const rows = entries.map(([name, qualifiedName, packageName]) => {
    const prefix = qualifiedName.slice(0, qualifiedName.lastIndexOf(".") + 1);
    const scope = `${prefix};${packageName}`;
    if (!scopes.has(scope)) scopes.set(scope, scopes.size);
    return `${name};${scopes.get(scope)}`;
  });
  const template = (text: string) =>
    text.replaceAll("\\", "\\\\").replaceAll("`", "\\`").replaceAll("${", "\\${");
  const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

  return `// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License.

/**
 * Generated offline AZC0034 catalog. Do not edit manually.
 * Refresh from the repository root: node eng/scripts/generate-azc0034-catalog.ts
 * Reproduce: node eng/scripts/generate-azc0034-catalog.ts ${commit}
 * Source: https://github.com/${repository}/tree/${commit}
 * ${sourcePaths[0]}
 * SHA256 (raw UTF-8): ${hash(namesText)}
 * ${sourcePaths[1]}
 * SHA256 (raw UTF-8): ${hash(qualifiedNamesText)}
 * Entries: ${entries.length}. Namespace/package pairs: ${scopes.size}.
 * Exact simple metadata names are reserved, not entire namespaces. Prefix/package
 * dictionary rows avoid repeating namespaces, packages and object keys per name.
 * All lookup data is checked in; importing this module never accesses the network.
 */

// cspell:disable

// namespace prefix (including trailing dot, or empty);package name
const scopes = \`${template([...scopes.keys()].join("\n"))}\`.split("\\n").map((row) => row.split(";"));

// simple metadata name;scope index (generic arity is preserved)
export const reservedTypeNames: ReadonlyMap<
  string,
  readonly [qualifiedName: string, packageName: string]
> = new Map(
  \`${template(rows.join("\n"))}\`.split("\\n").map((row) => {
    const [name, scopeIndex] = row.split(";");
    const [prefix, packageName] = scopes[Number(scopeIndex)];
    return [name, [prefix + name, packageName]] as const;
  }),
);
`;
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
  }
  return response.text();
}

async function main() {
  if (process.argv.length > 3) throw new Error("Expected at most one upstream ref argument.");
  const ref = process.argv[2] ?? "main";
  const { sha } = JSON.parse(
    await fetchText(
      `https://api.github.com/repos/${repository}/commits/${encodeURIComponent(ref)}`,
    ),
  ) as { sha: string };
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Upstream did not return a valid commit SHA.");
  const [namesText, qualifiedNamesText] = await Promise.all(
    sourcePaths.map((path) =>
      fetchText(`https://raw.githubusercontent.com/${repository}/${sha}/${path}`),
    ),
  );
  const source = generateCatalog(sha, namesText, qualifiedNamesText);
  const outputPath = fileURLToPath(outputUrl);
  const content = await format(source, {
    ...(await resolveConfig(outputPath)),
    filepath: outputPath,
    parser: "typescript",
  });
  await writeFile(outputUrl, content, "utf8");
  console.log(`Generated ${parseCatalog(namesText, qualifiedNamesText).length} entries at ${sha}.`);
  console.log(`${outputPath}: ${Buffer.byteLength(content, "utf8")} bytes`);
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
