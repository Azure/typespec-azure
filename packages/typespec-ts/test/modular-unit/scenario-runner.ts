import { afterAll, assert, describe, it } from "vitest";

import { readdirSync, readFileSync, statSync, writeFileSync } from "fs";
import path from "path";
import { format } from "prettier";
import { fileURLToPath } from "url";
import { parse as loadYaml } from "yaml";
import { prettierTypeScriptOptions } from "../../src/lib.js";
import {
  emitModularClientContextFromTypeSpec,
  emitModularClientFromTypeSpec,
  emitModularModelsFromTypeSpec,
  emitModularOperationsFromTypeSpec,
  emitRootIndexFromTypeSpec,
  emitSamplesFromTypeSpec,
  emitTestsFromTypeSpec,
} from "../util/emit-util.js";
import { assertEqualContent, clearCompileCache, ExampleJson } from "../util/test-util.js";

// Anchor scenario paths to the package root (derived from this module's URL)
// rather than process.cwd(). This keeps the modular-unit suite working both when
// run from this package (cwd = packages/typespec-ts) and when it is picked up by
// the repo-wide vitest run (cwd = repo root). This file lives at
// `<package>/test/modular-unit/scenario-runner.ts`, so the package root is two
// directories up.
export const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export const SCENARIOS_LOCATION = path.resolve(PACKAGE_ROOT, "test/modular-unit/scenarios");

const SCENARIOS_UPDATE = process.env["SCENARIOS_UPDATE"] === "true";

type EmitterFunction = (
  tsp: string,
  namedStringArgs: Record<string, string>,
  namedUnknownArgs?: Record<string, unknown>,
) => Promise<string>;

/**
 * Mapping of different snapshot types to how to get them.
 * Snapshot types can take single-word string arguments templated in curly braces {} and are otherwise regex
 */
const OUTPUT_CODE_BLOCK_TYPES: Record<string, EmitterFunction> = {
  // Snapshot of a particular interface named {name} in the models file
  "(ts|typescript) models interface {name}": async (tsp, { name }, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const result = await emitModularModelsFromTypeSpec(tsp, configs);
    return result!.getInterfaceOrThrow(name ?? "No name specified!").getFullText();
  },

  // Snapshot of a particular class named {name} in the models file
  "(ts|typescript) models alias {name}": async (tsp, { name }, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const result = await emitModularModelsFromTypeSpec(tsp, configs);
    return result!.getTypeAlias(name ?? "No name specified!")!.getFullText();
  },

  // Snapshot of a particular enum named {name} in the models file
  "(ts|typescript) models enum {name}": async (tsp, { name }, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const result = await emitModularModelsFromTypeSpec(tsp, configs);
    if (result === undefined) {
      return "// (file was not generated)";
    }
    return result!.getEnum(name ?? "No name specified!")!.getFullText();
  },

  // Snapshot of a particular function named {name} in the models file
  "(ts|typescript) models function {name}": async (tsp, { name }, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const result = await emitModularModelsFromTypeSpec(tsp, configs);

    if (result === undefined) {
      return "// (file was not generated)";
    }

    return result.getFunctionOrThrow(name ?? "No name specified!").getText();
  },

  // Snapshot of the entire models file
  "(ts|typescript) models": async (tsp, _, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const result = await emitModularModelsFromTypeSpec(tsp, configs);

    if (result === undefined) {
      return "// (file was not generated)";
    }
    const modelFiles = result
      .getProject()
      .getSourceFiles()
      .filter((file) => file.getBaseName() === "models.ts");
    if (modelFiles.length === 1) {
      return modelFiles[0]!.getFullText();
    }
    return modelFiles
      .toSorted((a, b) => a.getFilePath().localeCompare(b.getFilePath()))
      .map((file) => `/** This file path is ${file.getFilePath()} */\n\n${file.getFullText()}`)
      .join("\n");
  },

  // Snapshot of the top-level index file
  "(ts|typescript) root index": async (tsp, _, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const result = await emitRootIndexFromTypeSpec(tsp, configs);

    if (result === undefined) {
      return "// (file was not generated)";
    }

    return result.getFullText();
  },

  // Snapshot of the options
  "(ts|typescript) models:withOptions interface {name}": async (
    tsp,
    { name },
    namedUnknownArgs,
  ) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const result = await emitModularModelsFromTypeSpec(tsp, {
      needOptions: true,
      ...configs,
    });

    if (result === undefined) {
      return "// (file was not generated)";
    }

    return result.getInterfaceOrThrow(name ?? "No name specified!").getText();
  },

  // Snapshot of the entire models file
  "(ts|typescript) models:withOptions": async (tsp, _, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const result = await emitModularModelsFromTypeSpec(tsp, {
      needOptions: true,
      ...configs,
    });

    if (result === undefined) {
      return "// (file was not generated)";
    }

    return result.getFullText();
  },

  // Snapshot of the entire operations file for when there is only one operation group
  // If there is more than one operations group, currently we throw
  "(ts|typescript) operations": async (tsp, _, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const result = await emitModularOperationsFromTypeSpec(tsp, configs);
    assert.equal(result?.length, 1, "Expected exactly 1 source file");
    return result![0]!.getFullText();
  },

  // Snapshot of a specific function in the operations definitions
  // Throws if more than one operations group generated
  "(ts|typescript) operations function {name}": async (tsp, { name }, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const result = await emitModularOperationsFromTypeSpec(tsp, configs);
    assert.equal(result?.length, 1, "Expected exactly 1 source file");
    return result![0]!.getFunctionOrThrow(name!).getText();
  },

  "(ts|typescript) restorePoller": async (tsp, _, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const result = await emitModularOperationsFromTypeSpec(tsp, {
      ...configs,
      withRestorePoller: true,
    });
    const restorePoller = result?.[0]?.getProject().getSourceFileOrThrow("restorePollerHelpers.ts");
    return restorePoller!.getFunctionOrThrow("restorePoller").getText();
  },

  "(ts|typescript) restorePoller deserializeMap": async (tsp, _, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const result = await emitModularOperationsFromTypeSpec(tsp, {
      ...configs,
      withRestorePoller: true,
    });
    const restorePoller = result?.[0]?.getProject().getSourceFileOrThrow("restorePollerHelpers.ts");
    return restorePoller!
      .getVariableDeclarationOrThrow("deserializeMap")
      .getVariableStatementOrThrow()
      .getText();
  },

  "(ts|typescript) samples": async (tsp, _, namedUnknownArgs) => {
    if (!namedUnknownArgs || !namedUnknownArgs["examples"]) {
      throw new Error(`Expected 'examples' to be passed in as an argument`);
    }
    const configs = namedUnknownArgs["configs"] as Record<string, string>;
    const examples = namedUnknownArgs["examples"] as ExampleJson[];
    const result = await emitSamplesFromTypeSpec(tsp, examples, configs);
    const text = result
      .map((x) => `/** This file path is ${x.getFilePath()} */\n ${x.getFullText()}`)
      .join("\n");
    return text;
  },

  //Snapshot of the clientContext file for a given typespec
  "(ts|typescript) clientContext": async (tsp, _, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const result = await emitModularClientContextFromTypeSpec(tsp, configs);
    return result!.getFullText()!;
  },

  //Snapshot of the classicClient file for a given typespec
  "(ts|typescript) classicClient": async (tsp, _, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const clients = await emitModularClientFromTypeSpec(tsp, configs);
    if (clients.length === 1) {
      return clients[0]!.getFullText();
    }
    return clients
      .toSorted((a, b) => a.getFilePath().localeCompare(b.getFilePath()))
      .map((file) => `/** This file path is ${file.getFilePath()} */\n\n${file.getFullText()}`)
      .join("\n");
  },

  // Snapshot of a named classic client when the TypeSpec defines multiple services
  "(ts|typescript) classicClient {name}": async (tsp, { name }, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const clients = await emitModularClientFromTypeSpec(tsp, configs);
    const sourceFile = clients.find(
      (file) => file.getClass(name ?? "No name specified!") !== undefined,
    );
    return sourceFile?.getFullText() ?? "";
  },

  "(ts|typescript) classicOperations interface {name}": async (tsp, { name }, namedUnknownArgs) => {
    const configs = namedUnknownArgs ? (namedUnknownArgs["configs"] as Record<string, string>) : {};
    const clients = await emitModularClientFromTypeSpec(tsp, configs);
    for (const sourceFile of clients[0]?.getProject().getSourceFiles() ?? []) {
      const operationGroup = sourceFile.getInterface(name ?? "No name specified!");
      if (operationGroup) {
        return operationGroup.getFullText();
      }
    }
    throw new Error(`Classic operations interface '${name}' was not generated`);
  },

  // Pattern for a specific test file - look it up by file name
  "(ts|typescript) tests {fileName}": async (tsp, { fileName }, namedUnknownArgs) => {
    if (!namedUnknownArgs || !namedUnknownArgs["examples"]) {
      throw new Error(`Expected 'examples' to be passed in as an argument`);
    }
    const configs = namedUnknownArgs["configs"] as Record<string, string>;
    const examples = namedUnknownArgs["examples"] as ExampleJson[];
    const result = await emitTestsFromTypeSpec(tsp, examples, configs);

    // Normalize fileName to handle both "backupTest" and "backupTest.spec.ts" patterns
    const normalizedFileName = fileName?.replace(/\.spec\.ts$/, "") || "";

    // Find the specific file by name
    const targetFile = result.find((x) => x.getFilePath().includes(normalizedFileName));
    if (!targetFile) {
      throw new Error(
        `File with name containing '${normalizedFileName}' not found in generated tests`,
      );
    }

    return `/** This file path is ${targetFile.getFilePath()} */\n\n${targetFile.getFullText()}`;
  },

  // Pattern for single test file - returns the first generated test file
  "(ts|typescript) tests": async (tsp, _, namedUnknownArgs) => {
    if (!namedUnknownArgs || !namedUnknownArgs["examples"]) {
      throw new Error(`Expected 'examples' to be passed in as an argument`);
    }
    const configs = namedUnknownArgs["configs"] as Record<string, string>;
    const examples = namedUnknownArgs["examples"] as ExampleJson[];
    const result = await emitTestsFromTypeSpec(tsp, examples, configs);

    if (result.length === 0) {
      return "// (file was not generated)";
    }

    const file = result[0]!;
    return `/** This file path is ${file.getFilePath()} */\n\n${file.getFullText()}`;
  },
};

/**
 * Register all scenario `.md` files directly inside `location` (non-recursive).
 *
 * Each leaf scenario directory gets its own generated test file (see
 * `scenario-suites/`) so that vitest distributes scenario execution across
 * worker processes. Registration is shallow because nested directories are
 * themselves leaf directories with their own generated test files.
 */
export function describeScenarioDir(location: string): void {
  // `location` is package-root-relative (as emitted by gen:scenario-suites);
  // resolve it against the package root so it is independent of process.cwd().
  const resolved = path.resolve(PACKAGE_ROOT, location);
  for (const child of readdirSync(resolved)) {
    const fullPath = path.join(resolved, child);
    if (statSync(fullPath).isFile() && child.endsWith(".md")) {
      describeScenarioFile(fullPath);
    }
  }
}

/**
 * Discover every "leaf" scenario directory under `root` — i.e. every directory
 * that directly contains at least one `.md` scenario file — returned as paths
 * relative to `root`, sorted. Used by the scenario-suite generator and the
 * coverage guard test to guarantee every scenario file is registered exactly
 * once.
 */
export function getLeafScenarioDirs(root: string = SCENARIOS_LOCATION): string[] {
  const result: string[] = [];
  function walk(dir: string): void {
    let hasMd = false;
    for (const child of readdirSync(dir)) {
      const fullPath = path.join(dir, child);
      const stat = statSync(fullPath);
      if (stat.isDirectory()) {
        walk(fullPath);
      } else if (child.endsWith(".md")) {
        hasMd = true;
      }
    }
    if (hasMd) {
      result.push(path.relative(root, dir));
    }
  }
  walk(root);
  return result.sort();
}

function describeScenarioFile(scenarioFile: string): void {
  describe(path.basename(scenarioFile), function () {
    const scenarios = readScenarios(readFileSync(scenarioFile, "utf-8"));
    for (const scenario of scenarios) {
      if (scenario.skip) {
        describe.skip(scenario.heading, function () {});
        continue;
      }
      (scenario.only ? describe.only : describe)(scenario.heading, function () {
        // Reuse compiles within a scenario, then drop them so retained
        // programs don't accumulate across scenarios in a worker.
        afterAll(clearCompileCache);
        const codeBlocks = scenario.parts.filter((x) => x.kind === "code");
        const tspBlocks = codeBlocks.filter(
          (x) => x.heading.startsWith("tsp") || x.heading.startsWith("typespec"),
        );
        const jsonBlocks = codeBlocks.filter((x) => x.heading.startsWith("json"));
        const allExamples: ExampleJson[] = [];
        for (const block of jsonBlocks) {
          allExamples.push({
            filename: block.heading.trim().replace(/ /g, "_"),
            rawContent: block.content,
          });
        }
        const yamlConfigs = codeBlocks.filter((x) => x.heading.startsWith("yaml"));
        const configs = parseYaml(yamlConfigs.map((x) => x.content));
        const outputCodeBlocks = codeBlocks.filter(
          (x) => !tspBlocks.includes(x) && !jsonBlocks.includes(x) && !yamlConfigs.includes(x),
        );

        const inputTsp = tspBlocks.map((x) => x.content).join("\n");

        const testCases: {
          block: CodeScenarioPart;
          fn: (examples?: ExampleJson[]) => Promise<string>;
        }[] = outputCodeBlocks
          .map((x) => {
            for (const [template, fn] of Object.entries(OUTPUT_CODE_BLOCK_TYPES)) {
              const templateRegex = new RegExp(
                "^" + template.replace(/\{(\w+)\}/g, "(?<$1>\\w+)") + "$",
              );

              const match = x.heading.replace(/(\r\n|\n|\r)/gm, "").match(templateRegex);
              if (match !== null) {
                return {
                  block: x,
                  fn: (examples?: ExampleJson[]) =>
                    fn(inputTsp, match.groups! ?? {}, {
                      examples,
                      configs,
                    }),
                };
              }
            }

            return undefined;
          })
          .filter((x) => x !== undefined);

        let index = 0;
        for (const testCase of testCases) {
          it(testCase.block.heading, async () => {
            const examples =
              Object.entries(allExamples).length === testCases.length
                ? [allExamples[index++]!]
                : allExamples;
            const result = await testCase.fn!(examples);

            if (SCENARIOS_UPDATE && !scenario.skip) {
              // Update the content; this makes the tests pass
              // This update also updates the `scenarios` object
              testCase.block.content = await format(result, prettierTypeScriptOptions);
              // Also update the file in the test
              writeFileSync(scenarioFile, writeScenarios(scenarios));
            }

            await assertEqualContent(
              result,
              testCase.block.content,
              (configs["ignoreWeirdLine"] as any) === false ? false : true,
            );
          });
        }
      });
    }
  });
}

type ScenarioFile = Scenario[];

interface Scenario {
  only: boolean;
  heading: string;
  skip: boolean;
  parts: ScenarioPart[];
}

interface TextScenarioPart {
  kind: "text";
  text: string;
}

interface CodeScenarioPart {
  kind: "code";
  content: string;
  heading: string;
}

type ScenarioPart = TextScenarioPart | CodeScenarioPart;

function readScenarios(fileContent: string): ScenarioFile {
  // Ignore first part of split since this is before the first h1
  const [, ...rawParts] = fileContent.split(/^# /gm);

  const scenarios: Scenario[] = [];

  for (const part of rawParts) {
    const [rawHeading, ...lines] = part.split("\n");
    const isOnly = rawHeading!.startsWith("only: ");
    const isSkip = rawHeading!.startsWith("skip: ");

    const heading = isOnly ? rawHeading!.substring("only: ".length) : rawHeading!;
    const content = lines.join("\n");

    const partStrings = content.split(/^```/gm);
    let inCodeBlock = false;
    const parts: ScenarioPart[] = [];
    for (const contentPart of partStrings) {
      if (inCodeBlock) {
        const [codeBlockHeading, ...lines] = contentPart.split("\n");
        parts.push({
          kind: "code",
          heading: codeBlockHeading ?? "",
          content: lines?.join("\n"),
        });
      } else {
        parts.push({
          kind: "text",
          text: contentPart,
        });
      }

      inCodeBlock = !inCodeBlock;
    }

    scenarios.push({
      only: Boolean(isOnly),
      skip: Boolean(isSkip),
      heading,
      parts,
    });
  }

  return scenarios;
}

function writeScenarios(file: ScenarioFile): string {
  let output = "";
  for (const scenario of file) {
    output += `# ${scenario.only ? "only: " : ""}${scenario.heading}\n`;
    for (const part of scenario.parts) {
      if (part.kind === "text") {
        output += part.text;
      } else {
        output += `\`\`\`${part.heading}\n${part.content}\`\`\``;
      }
    }
  }

  return output;
}

function parseYaml(yamlConfigs: string[]): Record<string, any> {
  // This is a simple yaml parser that assumes that there are no nested objects.
  let record: Record<string, any> = {};
  for (const yaml of yamlConfigs) {
    const each = loadYaml(yaml) as Record<string, any>;
    record = { ...record, ...each };
  }
  return record;
}
