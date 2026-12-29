import { Tester } from "#test/tester.js";
import { getSourceLocation } from "@typespec/compiler";
import { t } from "@typespec/compiler/testing";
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

it.each(["enabled", "disabled", "suppressed"] as const)(
  "uses the authored interface for registered standard-error validation: %s",
  async (profile) => {
    const standardErrorCode = "@azure-tools/typespec-azure-resource-manager/use-standard-error";
    const [result, diagnostics] = await Tester.compileAndDiagnose(
      t.code`
        @service
        @armProviderNamespace
        @armCommonTypesVersion(CommonTypes.Versions.v5)
        namespace Microsoft.Contoso;

        @error model LegacyError { code: string; message: string; }
        ${profile === "suppressed" ? `#suppress "${standardErrorCode}" "Preserve the existing API error contract."` : ""}
        interface ${t.interface("Operations")} extends Azure.ResourceManager.Legacy.Operations<
          ArmResponse<CommonTypes.OperationListResult>, LegacyError
        > {}
      `,
      {
        compilerOptions: {
          linterRuleSet: {
            enable: { [standardErrorCode]: profile !== "disabled" },
          },
        },
      },
    );
    expect(diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
    const findings = diagnostics.filter((diagnostic) => diagnostic.code === standardErrorCode);
    expect(findings).toHaveLength(profile === "enabled" ? 1 : 0);
    if (profile === "enabled") {
      expect(getSourceLocation(findings[0].target)).toEqual(getSourceLocation(result.Operations));
    }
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
