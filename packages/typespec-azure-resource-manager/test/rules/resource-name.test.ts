import { Tester } from "#test/tester.js";
import {
  type LinterRuleTester,
  type TesterInstance,
  createLinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";

import { resourceNameRule } from "../../src/rules/resource-name.js";

let runner: TesterInstance;
let tester: LinterRuleTester;

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    resourceNameRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

describe("resource name field should be marked with an @path decorator", () => {
  it("is valid if resource name has all decorators", async () => {
    await tester
      .expect(
        `
          @armProviderNamespace
          namespace Microsoft.Foo;
  
          model FooResource is TrackedResource<{}> {
            @key("foo")
            @path
            @segment("foo")
            name: string;
          }
      `,
      )
      .toBeValid();
  });

  it("emit diagnostic if @path is missing", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace
        namespace Microsoft.Foo;

        model FooResource is TrackedResource<{}> {
          @key("foo")
          @segment("foo")
          name: string;
        }
        `,
      )
      .toEmitDiagnostics({
        code: "@azure-tools/typespec-azure-resource-manager/resource-name",
        message: `The resource 'name' field should be marked with an @path decorator.`,
      });
  });

  it("does not report writable names with @path", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace
        namespace Microsoft.Foo;

        @Azure.ResourceManager.Private.armResourceWithParameter({}, "widgets", "widgetName")
        model Widget {
          @path
          @visibility(Lifecycle.Read, Lifecycle.Create)
          name: string;
        }
        `,
      )
      .toBeValid();
  });
});

describe("resource name must not use invalid char", () => {
  it("is valid", async () => {
    await tester.expect(`model FooProperties {}`).toBeValid();
  });

  it("emit warnings if resource use _", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace
        namespace Microsoft.Foo;

        model Foo_Resource is TrackedResource<{}> {
          @key("foo") @segment("foo") @path
          name: string;
        }
        @armResourceOperations
        interface FooResources extends ResourceRead<Foo_Resource> {}
      `,
      )
      .toEmitDiagnostics({
        code: "@azure-tools/typespec-azure-resource-manager/resource-name",
        message: "Arm resource name must contain only alphanumeric characters.",
      });
  });
});
