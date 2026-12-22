import { type LinterRuleTester, createLinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";

import { Tester } from "#test/test-host.js";

import { badRecordTypeRule } from "../../src/rules/bad-record-type.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await Tester.createInstance();
  tester = createLinterRuleTester(runner, badRecordTypeRule, "@azure-tools/typespec-azure-core");
});

describe("model is Record<T>", () => {
  it("valid for string with no properties", async () => {
    await tester.expect(`model Foo is Record<string>;`).toBeValid();
  });

  it("emit warning if unknown", async () => {
    await tester.expect(`model Foo is Record<unknown>;`).toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-core/bad-record-type",
      message: `Foo should not use 'is Record<unknown>'. Use 'is Record<string>' instead.`,
    });
  });

  it("emit warning if string but has properties", async () => {
    await tester
      .expect(
        `
        model Foo is Record<string> {
            name: string;
        }
      `,
      )
      .toEmitDiagnostics({
        code: "@azure-tools/typespec-azure-core/bad-record-type",
        message: `Foo that uses 'is Record<string>' should not have properties.`,
      });
  });
});

describe("models extends Record<T>", () => {
  it("valid for string with no properties", async () => {
    await tester.expect(`model Foo extends Record<string> {}`).toBeValid();
  });

  it("emit warning if unknown with long inheritance chain", async () => {
    await tester
      .expect(
        `
      model Foo extends Record<unknown> {};
      model Bar extends Foo {};
      model Baz extends Bar {};
      `,
      )
      .toEmitDiagnostics({
        code: "@azure-tools/typespec-azure-core/bad-record-type",
        message: `Foo should not use 'extends Record<unknown>'. Use 'extends Record<string>' instead.`,
      });
  });

  it("emit warning if string but has properties", async () => {
    await tester
      .expect(
        `model Foo extends Record<string> {
      name: string;
    }`,
      )
      .toEmitDiagnostics({
        code: "@azure-tools/typespec-azure-core/bad-record-type",
        message: `Foo that uses 'extends Record<string>' should not have properties.`,
      });
  });
});

describe("models properties of type Record<T>", () => {
  it("valid for string", async () => {
    await tester
      .expect(
        `model Foo {
      props: Record<string>;
    }`,
      )
      .toBeValid();
  });

  it("emit warning if unknown", async () => {
    await tester
      .expect(
        `model Foo {
      props: Record<unknown>;
    }`,
      )
      .toEmitDiagnostics({
        code: "@azure-tools/typespec-azure-core/bad-record-type",
        message: `Foo.props should not use ': Record<unknown>'. Use ': Record<string>' instead.`,
      });
  });

  it.each(["is", "extends"])(
    "reports only the named record definition using %s",
    async (keyword) => {
      await tester
        .expect(
          `
        model Foo ${keyword} Record<unknown> {}
        model Bar {
          foo: Foo;
          anotherFoo: Foo;
        }
      `,
        )
        .toEmitDiagnostics({
          code: "@azure-tools/typespec-azure-core/bad-record-type",
          message: `Foo should not use '${keyword} Record<unknown>'. Use '${keyword} Record<string>' instead.`,
        });
    },
  );

  it("does not repeat a suppressed warning at references to a named record", async () => {
    await Tester.compile(
      `
        #suppress "@azure-tools/typespec-azure-core/bad-record-type" "Open-ended dictionary is required."
        model Foo is Record<unknown>;
        model Bar {
          foo: Foo;
        }
      `,
      {
        compilerOptions: {
          linterRuleSet: {
            enable: { "@azure-tools/typespec-azure-core/bad-record-type": true },
          },
        },
      },
    );
  });

  it("reports record aliases at the property", async () => {
    await tester
      .expect(
        `
        alias UnknownRecord = Record<unknown>;
        model Foo {
          props: UnknownRecord;
        }
      `,
      )
      .toEmitDiagnostics({
        code: "@azure-tools/typespec-azure-core/bad-record-type",
        message: `Foo.props should not use ': Record<unknown>'. Use ': Record<string>' instead.`,
      });
  });
});
