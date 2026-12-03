import {
  compile,
  formatDiagnostic,
  NodeHost,
  normalizePath,
  resolvePath,
} from "@typespec/compiler";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const emitterRoot = normalizePath(fileURLToPath(new URL("../../", import.meta.url)));
const specRoot = resolvePath(emitterRoot, "../azure-http-specs/specs/azure/example/basic");

it("emits recorder helpers that ignore api-version in generated SDK tests", async () => {
  const output = normalizePath(await mkdtemp(resolvePath(tmpdir(), "typespec-ts-recorder-")));
  try {
    const program = await compile(NodeHost, resolvePath(specRoot, "client.tsp"), {
      emit: [emitterRoot],
      options: {
        "@azure-tools/typespec-ts": {
          "emitter-output-dir": output,
          "examples-dir": resolvePath(specRoot, "examples"),
          "generate-metadata": true,
          "generate-test": true,
          "generate-sample": false,
          "package-details": { name: "@azure/recorder-test" },
        },
      },
    });
    expect(program.hasError(), program.diagnostics.map(formatDiagnostic).join("\n")).toBe(false);

    const generatedDir = resolvePath(output, "test/generated");
    const tests = (await readdir(generatedDir)).filter((file) => file.endsWith(".spec.ts"));
    expect(tests).toHaveLength(1);
    const test = await readFile(resolvePath(generatedDir, tests[0]!), "utf8");
    expect(test).toContain('import { createRecorder } from "./util/recordedClient.js";');
    expect(test).toContain("recorder = await createRecorder(ctx);");

    for (const helper of [
      "test/generated/util/recordedClient.ts",
      "test/public/utils/recordedClient.ts",
    ]) {
      const content = await readFile(resolvePath(output, helper), "utf8");
      expect(content).toMatch(
        /await recorder\.setMatcher\("CustomDefaultMatcher", \{\s*ignoredQueryParameters: \["api-version"\],?\s*\}\);/,
      );
    }
  } finally {
    await rm(output, { recursive: true });
  }
});
