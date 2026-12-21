import { relative } from "node:path";
import { fileURLToPath } from "node:url";

import { NodeHost, resolvePath, type EmitContext, type Program } from "@typespec/compiler";
import { expectDiagnosticEmpty } from "@typespec/compiler/testing";
import { afterEach, expect, it } from "vitest";

import { $onEmit } from "../../src/index.js";
import { clearCompileCache, compileTypeSpecFor } from "../../test/util/test-util.js";

const packageRoot = fileURLToPath(new URL("../../", import.meta.url));
const knownEmitterWarningMessages = new Set(
  ["generate-convenience-methods", "generate-protocol-methods"].map(
    (option) =>
      `The option "${option}" is only applicable to Java and C# emitters and has no effect for "@azure-tools/typespec-ts".`,
  ),
);

afterEach(() => clearCompileCache());

it("emits recorder helpers that ignore api-version in generated SDK tests", async () => {
  const { program: compiledProgram } = await compileTypeSpecFor(
    `
      @route("/widgets/{name}")
      @get op getWidget(@path name: string): { name: string };
      `,
    [
      {
        filename: "getWidget",
        rawContent: JSON.stringify({
          title: "Get a widget",
          operationId: "getWidget",
          parameters: { name: "example" },
          responses: { 200: { body: { name: "example" } } },
        }),
      },
    ],
  );
  expectDiagnosticEmpty(compiledProgram.diagnostics);

  const emitterOutputDir = resolvePath(packageRoot, "test-output");
  const assetDir = resolvePath(packageRoot, "static");
  const outputs: Record<string, string> = {};
  const compilerHost = compiledProgram.host;
  const host: typeof compilerHost = {
    ...compilerHost,
    readFile: (path) =>
      path.startsWith(assetDir) ? NodeHost.readFile(path) : compilerHost.readFile(path),
    readDir: (path) =>
      path.startsWith(assetDir) ? NodeHost.readDir(path) : compilerHost.readDir(path),
    stat: (path) => (path.startsWith(assetDir) ? NodeHost.stat(path) : compilerHost.stat(path)),
    writeFile: async (path, content) => {
      outputs[relative(emitterOutputDir, path).replaceAll("\\", "/")] = content;
      await compilerHost.writeFile(path, content);
    },
  };
  const program: Program = {
    ...compiledProgram,
    host,
    compilerOptions: { ...compiledProgram.compilerOptions, noEmit: false },
    emitters: [
      {
        // The emitter uses this path only to find its package root and static assets.
        main: resolvePath(packageRoot, "__test_emitter__/src/index.js"),
        metadata: { name: "@azure-tools/typespec-ts" },
      } as Program["emitters"][number],
    ],
  };
  const context = {
    program,
    emitterOutputDir,
    options: {
      "examples-dir": "./examples",
      "generate-metadata": true,
      "generate-test": true,
      "generate-sample": false,
      "package-details": { name: "@azure/recorder-test" },
    },
    perf: {
      startTimer: () => ({ end: () => 0 }),
      time: (_, callback) => callback(),
      timeAsync: (_, callback) => callback(),
      report: () => {},
      measures: {},
    },
  } satisfies EmitContext;
  await $onEmit(context);
  expectDiagnosticEmpty(
    program.diagnostics.filter(
      (diagnostic) =>
        !(
          diagnostic.severity === "warning" &&
          diagnostic.code ===
            "@azure-tools/typespec-client-generator-core/unnecessary-emitter-option" &&
          knownEmitterWarningMessages.has(diagnostic.message)
        ),
    ),
  );

  const tests = Object.entries(outputs).filter(([path]) =>
    /^test\/generated\/[^/]+\.spec\.ts$/.test(path),
  );
  expect(tests).toHaveLength(1);
  const test = tests[0]![1];
  expect(test).toContain('import { createRecorder } from "./util/recordedClient.js";');
  expect(test).toContain("recorder = await createRecorder(ctx);");
  expect(test).not.toContain("__PLACEHOLDER_");

  for (const helper of [
    "test/generated/util/recordedClient.ts",
    "test/public/utils/recordedClient.ts",
  ]) {
    expect(outputs[helper]).toMatch(
      /await recorder\.start\(recorderEnvSetup\);\s*await recorder\.setMatcher\("CustomDefaultMatcher", \{\s*ignoredQueryParameters: \["api-version"\],?\s*\}\);\s*return recorder;/,
    );
  }
}, 60_000);
