import { expect, it } from "vitest";
import { $linter } from "../src/index.js";
import { SimpleTester } from "./tester.js";

it("keeps suffix guidance in the existing rule and C# preset", async () => {
  const name = "csharp-model-suffix";
  expect($linter.rules.filter((rule) => rule.name === name)).toHaveLength(1);
  expect(
    $linter.ruleSets?.["best-practices:csharp"].enable?.[
      `@azure-tools/typespec-client-generator-core/${name}`
    ],
  ).toBe(true);
  for (const separateName of ["csharp-no-operation-suffix", "csharp-resource-data-suffix"]) {
    expect($linter.rules.some((rule) => rule.name === separateName)).toBe(false);
  }
  const diagnostics = await SimpleTester.diagnose(`model WidgetOperation { id: string; }`, {
    compilerOptions: {
      linterRuleSet: {
        extends: ["@azure-tools/typespec-client-generator-core/best-practices:csharp"],
      },
    },
  });
  expect(diagnostics.map(({ code }) => code)).toEqual([
    "@azure-tools/typespec-client-generator-core/csharp-model-suffix",
  ]);
});

it("registers only the combined verb rule without enabling it for C#", () => {
  const names = $linter.rules.map((rule) => rule.name);
  expect(names.filter((name) => name === "use-correct-verb")).toHaveLength(1);
  for (const oldName of ["use-create-for-put", "use-update-for-patch", "use-delete-for-delete"]) {
    expect(names).not.toContain(oldName);
    expect(
      $linter.ruleSets?.["best-practices:csharp"].enable?.[
        `@azure-tools/typespec-client-generator-core/${oldName}`
      ],
    ).toBeUndefined();
  }
  expect(
    $linter.ruleSets?.["best-practices:csharp"].enable?.[
      "@azure-tools/typespec-client-generator-core/use-correct-verb"
    ],
  ).toBeUndefined();
});

it("registers repeated client-name guidance without enabling it for C#", () => {
  const name = "no-repeated-client-name";
  expect($linter.rules.filter((rule) => rule.name === name)).toHaveLength(1);
  expect(
    $linter.ruleSets?.["best-practices:csharp"].enable?.[
      `@azure-tools/typespec-client-generator-core/${name}`
    ],
  ).toBeUndefined();
});
