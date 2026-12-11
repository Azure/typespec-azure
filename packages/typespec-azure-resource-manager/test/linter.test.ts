import { Tester } from "#test/tester.js";
import { expect, it } from "vitest";
import { $linter } from "../src/linter.js";

const code = "@azure-tools/typespec-azure-resource-manager/use-scope-for-extension-routing";
const source = `
  @get
  @route("/providers/Microsoft.Parent/parents/{parentName}/providers/Microsoft.Test/bindings/{bindingName}")
  op read(@path parentName: string, @path bindingName: string): void;
`;

it("keeps opt-in rules outside the general ARM all ruleset", () => {
  for (const rule of $linter.rules) {
    expect(
      $linter.ruleSets?.all.enable?.[`@azure-tools/typespec-azure-resource-manager/${rule.name}`],
    ).toBe(
      ![
        "use-scope-for-extension-routing",
        "use-standard-resource-path",
        "tracked-resource-required-operations",
        "resource-missing-list",
        "use-operation-decorator",
      ].includes(rule.name),
    );
  }
});

it.each([false, true])(
  "selects RPaaS routing explicitly rather than through ARM all: %s",
  async (explicitlyEnabled) => {
    const [, diagnostics] = await Tester.compileAndDiagnose(source, {
      compilerOptions: {
        linterRuleSet: {
          extends: ["@azure-tools/typespec-azure-resource-manager/all"],
          enable: explicitlyEnabled ? { [code]: true } : {},
        },
      },
    });
    expect(diagnostics.filter((diagnostic) => diagnostic.code === code)).toHaveLength(
      explicitlyEnabled ? 1 : 0,
    );
  },
);

it.each([false, true])(
  "selects operation decorator validation explicitly rather than through ARM all: %s",
  async (explicitlyEnabled) => {
    const operationDecoratorCode =
      "@azure-tools/typespec-azure-resource-manager/use-operation-decorator";
    const [, diagnostics] = await Tester.compileAndDiagnose(
      `
        interface CustomOperations {
          @get
          @route("/custom")
          read(): string;
        }
      `,
      {
        compilerOptions: {
          linterRuleSet: {
            extends: ["@azure-tools/typespec-azure-resource-manager/all"],
            enable: explicitlyEnabled ? { [operationDecoratorCode]: true } : {},
          },
        },
      },
    );
    expect(
      diagnostics.filter((diagnostic) => diagnostic.code === operationDecoratorCode),
    ).toHaveLength(explicitlyEnabled ? 1 : 0);
  },
);
