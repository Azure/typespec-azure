import { expect, it } from "vitest";
import { $linter } from "../src/index.js";
import { SimpleTester } from "./tester.js";

it("registers banned-suffix guidance under its renamed rule and C# preset", async () => {
  const name = "csharp-no-banned-suffix";
  expect($linter.rules.filter((rule) => rule.name === name)).toHaveLength(1);
  expect(
    $linter.ruleSets?.["best-practices:csharp"].enable?.[
      `@azure-tools/typespec-client-generator-core/${name}`
    ],
  ).toBe(true);
  for (const otherName of [
    "csharp-model-suffix",
    "csharp-no-operation-suffix",
    "csharp-resource-data-suffix",
    "csharp-no-definition-suffix",
  ]) {
    expect($linter.rules.some((rule) => rule.name === otherName)).toBe(false);
  }
  const diagnostics = await SimpleTester.diagnose(
    `
      model WidgetOperation { id: string; }
      model WidgetDefinition { id: string; }
    `,
    {
      compilerOptions: {
        linterRuleSet: {
          extends: ["@azure-tools/typespec-client-generator-core/best-practices:csharp"],
        },
      },
    },
  );
  expect(diagnostics.map(({ code }) => code)).toEqual([
    "@azure-tools/typespec-client-generator-core/csharp-no-banned-suffix",
    "@azure-tools/typespec-client-generator-core/csharp-no-banned-suffix",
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

it("registers reserved C# type-name guidance only in C# best practices", () => {
  const name = "csharp-no-reserved-names";
  const ruleName = `@azure-tools/typespec-client-generator-core/${name}` as const;
  expect($linter.rules.filter((rule) => rule.name === name)).toHaveLength(1);
  expect($linter.ruleSets?.["best-practices:csharp"].enable?.[ruleName]).toBe(true);
  expect($linter.ruleSets?.all.enable?.[ruleName]).toBe(false);
  expect(
    Object.entries($linter.ruleSets ?? {})
      .filter(([, ruleset]) => ruleset.enable?.[ruleName])
      .map(([name]) => name),
  ).toEqual(["best-practices:csharp"]);
});
