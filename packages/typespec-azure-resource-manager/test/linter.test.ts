import { expect, it } from "vitest";

import { Tester } from "#test/tester.js";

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
        "model-as-resource",
        "use-provider-operation-verb",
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
  "selects provider verb validation explicitly rather than through ARM all: %s",
  async (explicitlyEnabled) => {
    const providerVerbCode =
      "@azure-tools/typespec-azure-resource-manager/use-provider-operation-verb";
    const [, diagnostics] = await Tester.compileAndDiagnose(
      `
        @armProviderNamespace
        namespace Microsoft.Contoso;

        interface ProviderOperations {
          @put
          checkCapacity is ArmProviderActionSync;
        }
      `,
      {
        compilerOptions: {
          linterRuleSet: {
            extends: ["@azure-tools/typespec-azure-resource-manager/all"],
            enable: explicitlyEnabled ? { [providerVerbCode]: true } : {},
          },
        },
      },
    );
    expect(diagnostics.filter((diagnostic) => diagnostic.code === providerVerbCode)).toHaveLength(
      explicitlyEnabled ? 1 : 0,
    );
  },
);
