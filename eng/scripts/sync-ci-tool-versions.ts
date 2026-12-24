import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const tools = [
  {
    tool: "python",
    setup: "setup-python",
    action: "actions/setup-python",
    input: "python-version",
  },
  { tool: "uv", setup: "setup-python", action: "astral-sh/setup-uv", input: "version" },
  { tool: "java", setup: "setup-java", action: "actions/setup-java", input: "java-version" },
];

interface ToolVersionMismatch {
  tool: string;
  currentVersion: string;
  expectedVersion: string;
}

export function syncCiToolVersions(root: string, mode: "check" | "fix"): ToolVersionMismatch[] {
  const mise = readFileSync(resolve(root, "mise.toml"), "utf8");
  const toolsSection = mise.match(
    /^\[tools\][ \t]*(?:#.*)?\r?\n([\s\S]*?)(?=^\[|(?![\s\S]))/m,
  )?.[1];
  if (toolsSection === undefined) {
    throw new Error("Missing [tools] section in mise.toml.");
  }

  const actionSteps = new Map<string, string[]>();
  const changedFiles = new Set<string>();
  const mismatches: ToolVersionMismatch[] = [];

  for (const { tool, setup, action, input } of tools) {
    const miseVersion = toolsSection.match(
      new RegExp(`^${tool}[ \\t]*=[ \\t]*(["'])([^"'\\r\\n]+)\\1[ \\t]*(?:#.*)?\\r?$`, "m"),
    )?.[2];
    if (miseVersion === undefined) {
      throw new Error(`Expected a quoted ${tool} version in mise.toml [tools].`);
    }
    // setup-java takes the distribution and version separately.
    const expectedVersion =
      tool === "java" ? miseVersion.match(/^microsoft-(\d.*)$/)?.[1] : miseVersion;
    if (expectedVersion === undefined) {
      throw new Error("Expected a microsoft-prefixed Java version in mise.toml [tools].");
    }

    const actionPath = `.github/actions/${setup}/action.yml`;
    const file = resolve(root, actionPath);
    let steps = actionSteps.get(file);
    if (steps === undefined) {
      // Edit only the matching step's input, preserving action SHAs, comments and formatting.
      steps = readFileSync(file, "utf8").split(/(?=^ *- )/m);
      actionSteps.set(file, steps);
    }

    const matchingSteps = steps
      .map((step, index) => ({ step, index }))
      .filter(({ step }) =>
        new RegExp(`^[ \\t]*(?:- )?uses:[ \\t]*["']?${action}@`, "m").test(step),
      );
    if (matchingSteps.length !== 1) {
      throw new Error(`Expected exactly one ${action} step in ${actionPath}.`);
    }

    const { step, index } = matchingSteps[0];
    const versionPattern = new RegExp(
      `^([ \\t]+${input}:[ \\t]*)(?:"([^"\\r\\n]+)"|'([^'\\r\\n]+)'|([^\\s#]+))([ \\t]*(?:#.*)?\\r?)$`,
      "m",
    );
    const match = step.match(versionPattern);
    if (!match) {
      throw new Error(`Missing or unsupported ${input} input for ${action} in ${actionPath}.`);
    }
    const currentVersion = match[2] ?? match[3] ?? match[4];
    if (currentVersion !== expectedVersion) {
      mismatches.push({ tool, currentVersion, expectedVersion });
      steps[index] = step.replace(
        versionPattern,
        () => `${match[1]}"${expectedVersion}"${match[5]}`,
      );
      changedFiles.add(file);
    }
  }

  if (mode === "fix") {
    for (const [file, steps] of actionSteps) {
      if (changedFiles.has(file)) {
        writeFileSync(file, steps.join(""));
      }
    }
  }
  return mismatches;
}
