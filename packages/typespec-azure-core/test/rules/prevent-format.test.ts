import { type LinterRuleTester, createLinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";

import { Tester } from "#test/test-host.js";

import { preventFormatRule } from "../../src/rules/prevent-format.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await Tester.createInstance();
  tester = createLinterRuleTester(runner, preventFormatRule, "@azure-tools/typespec-azure-core");
});

it("emits a warning diagnostic for string properties that use `@format`", async () => {
  await tester
    .expect(
      `
        model Widget {
          @format("abc123")
          name: string;
        }
        `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-core/no-format",
        message: "Azure services should not use the `@format` decorator.",
      },
    ]);
});

it("emits a warning diagnostic for string models that use `@format`", async () => {
  await tester
    .expect(
      `
        @format("abc123")
        scalar CoolString extends string;
        `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-core/no-format",
        message: "Azure services should not use the `@format` decorator.",
      },
    ]);
});
