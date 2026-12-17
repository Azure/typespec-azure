import { Tester } from "#test/test-host.js";
import { type LinterRuleTester, createLinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";
import { apiVersionRule } from "../../src/rules/operation-missing-api-version.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await Tester.createInstance();
  tester = createLinterRuleTester(runner, apiVersionRule, "@azure-tools/typespec-azure-core");
});

it("emits `operation-missing-api-version` when a versioned operation does not include the ApiVersionParameter", async () => {
  await tester
    .expect(
      `
        @service
        @versioned(Versions)
        namespace Test;
        
        enum Versions {
                  v1_0: "v1.0";
        }

        @route("/test")
        op test(): string;

        interface TestInterface {
          @route("/interfaceTest")
          op interfaceTest(): string;
        }
      `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-core/operation-missing-api-version",
        severity: "warning",
        message: "Operation is missing an api version parameter.",
      },
      {
        code: "@azure-tools/typespec-azure-core/operation-missing-api-version",
        severity: "warning",
        message: "Operation is missing an api version parameter.",
      },
    ]);
});

it("does not emit `operation-missing-api-version` when a versioned operation includes the ApiVersionParameter", async () => {
  await tester
    .expect(
      `
        @service
        @versioned(Versions)
        namespace Test;
        
        enum Versions {
                  v1_0: "v1.0";
        }

        op test(...Azure.Core.Foundations.ApiVersionParameter): string;
        op test2(apiVersion: string): string;
      `,
    )
    .toBeValid();
});

it("does not emit `operation-missing-api-version` when an unversioned operation does not include the ApiVersionParameter", async () => {
  await tester
    .expect(
      `
        @service
        namespace Test;
        
        enum Versions {
                  v1_0: "v1.0";
        }

        op test(): string;
      `,
    )
    .toBeValid();
});

it("emits one warning for a concrete alias of an operation template", async () => {
  await tester
    .expect(
      `
        @service
        @versioned(Versions)
        namespace Test;

        enum Versions {
          v1_0: "v1.0";
        }

        @route("/items")
        op GetItem<T>(): T;

        op getItem is GetItem<string>;
      `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-core/operation-missing-api-version",
        severity: "warning",
        message: "Operation is missing an api version parameter.",
      },
    ]);
});

it("preserves diagnostics on exposed operations inherited from a templated interface", async () => {
  await tester
    .expect(
      `
        @service
        @versioned(Versions)
        namespace Test;

        enum Versions {
          v1_0: "v1.0";
        }

        interface Items<T> {
          @route("/items")
          op getItem(): T;
        }

        interface ConcreteItems extends Items<string> {}
      `,
    )
    .toEmitDiagnostics([
      {
        code: "@azure-tools/typespec-azure-core/operation-missing-api-version",
        severity: "warning",
        message: "Operation is missing an api version parameter.",
      },
    ]);
});
