import { type LinterRuleTester, createLinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";

import { Tester } from "#test/test-host.js";

import { noNullableRule } from "../../src/rules/no-nullable.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await Tester.createInstance();
  tester = createLinterRuleTester(runner, noNullableRule, "@azure-tools/typespec-azure-core");
});

it("emit warning if using nullable property", async () => {
  await tester.expect(`model Bar { prop: string | null }`).toEmitDiagnostics({
    code: "@azure-tools/typespec-azure-core/no-nullable",
    severity: "warning",
  });
});
