import { Tester } from "#test/test-host.js";
import { type LinterRuleTester, createLinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";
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

describe("operation templates", () => {
  const diagnostic = {
    code: "@azure-tools/typespec-azure-core/operation-missing-api-version",
    severity: "warning",
    message: "Operation is missing an api version parameter.",
  } as const;

  it("reports a versioned operation alias missing the parameter only once", async () => {
    await tester
      .expect(
        `
        @service
        @versioned(Versions)
        namespace Test;

        enum Versions { v1: "v1"; }

        @route("/items")
        op GetItem<T>(): T;

        /*target*/op getItem is GetItem<string>;
        `,
      )
      .toEmitDiagnostics((result) => ({ ...diagnostic, pos: result.pos.target.pos }));
  });

  it("reports a versioned endpoint inherited from a generic interface", async () => {
    await tester
      .expect(
        `
        @service
        @versioned(Versions)
        namespace Test;

        enum Versions { v1: "v1"; }

        interface Reads<T> {
          /*target*/@route("/items")
          read(): T;
        }

        interface Items extends Reads<string> {}
        `,
      )
      .toEmitDiagnostics((result) => ({ ...diagnostic, pos: result.pos.target.pos }));
  });

  it("accepts a versioned operation alias with an apiVersion string parameter", async () => {
    await tester
      .expect(
        `
        @service
        @versioned(Versions)
        namespace Test;

        enum Versions { v1: "v1"; }

        op GetItem<T>(apiVersion: string): T;
        op getItem is GetItem<string>;
        `,
      )
      .toBeValid();
  });

  it("exempts unversioned aliases and inherited endpoints missing the parameter", async () => {
    await tester
      .expect(
        `
        @service
        namespace Test;

        @route("/item")
        op GetItem<T>(): T;
        op getItem is GetItem<string>;

        interface Reads<T> {
          @route("/items")
          read(): T;
        }
        interface Items extends Reads<string> {}
        `,
      )
      .toBeValid();
  });

  it("reports each independent alias of the same operation template", async () => {
    await tester
      .expect(
        `
        @service
        @versioned(Versions)
        namespace Test;

        enum Versions { v1: "v1"; }

        op Read<T>(): T;

        /*first*/@route("/first")
        op first is Read<string>;

        /*second*/@route("/second")
        op second is Read<string>;
        `,
      )
      .toEmitDiagnostics((result) => [
        { ...diagnostic, pos: result.pos.first.pos },
        { ...diagnostic, pos: result.pos.second.pos },
      ]);
  });
});
