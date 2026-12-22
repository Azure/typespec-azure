import { Tester } from "#test/tester.js";
import {
  type LinterRuleTester,
  type TesterInstance,
  createLinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";

import { lroLocationHeaderRule } from "../../src/rules/lro-location-header.js";

let runner: TesterInstance;
let tester: LinterRuleTester;

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    lroLocationHeaderRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

it("Emits a warning for LRO 202 response that does not contain a Location header", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;
      model Employee is ProxyResource<EmployeeProperties> {
        ...ResourceNameParameter<Employee>;
      }
      model EmployeeProperties {}
      
      @armResourceOperations
      interface Employees {
        @armResourceDelete(Employee)
        delete is ArmResourceDeleteWithoutOkAsync<Employee, EmployeeProperties, LroHeaders = {}>;
      }
    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/lro-location-header",
    });
});

it("Emits a warning for custom 202 response that does not contain a Location header", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;
      model Employee is ProxyResource<EmployeeProperties> {
        ...ResourceNameParameter<Employee>;
      }
      model EmployeeProperties {}
      @armResourceOperations
      interface Employees {
        @armResourceDelete(Employee)
        delete(): { @statusCode _: 202 };
      }
    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/lro-location-header",
    });
});

it("Does not emit a warning for LRO 202 response that contains the Location response header", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;
      model Employee is ProxyResource<EmployeeProperties> {
        ...ResourceNameParameter<Employee>;
      }
      model EmployeeProperties {}
      @armResourceOperations
      interface Employees {
        delete is ArmResourceDeleteWithoutOkAsync<Employee, EmployeeProperties>;
      }`,
    )
    .toBeValid();
});

it("reports a project-template alias once on the exposed operation", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      @post
      @route("/providers/Microsoft.Contoso/actions/start")
      op Start<T>(): { @statusCode _: 202 };

      /*target*/op start is Start<string>;
    `,
    )
    .toEmitDiagnostics((result) => ({
      code: "@azure-tools/typespec-azure-resource-manager/lro-location-header",
      severity: "warning",
      message: "A 202 response should include a Location response header.",
      pos: result.pos.target.pos,
    }));
});

it("reports an exposed operation inherited from a generic interface", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      interface Starts<T> {
        /*target*/@post
        start(@body body: T): { @statusCode _: 202 };
      }

      @route("/providers/Microsoft.Contoso/actions/start")
      interface Actions extends Starts<string> {}
    `,
    )
    .toEmitDiagnostics((result) => ({
      code: "@azure-tools/typespec-azure-resource-manager/lro-location-header",
      severity: "warning",
      message: "A 202 response should include a Location response header.",
      pos: result.pos.target.pos,
    }));
});

it("allows a project-template alias with a mixed-case Location header", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      @post
      @route("/providers/Microsoft.Contoso/actions/start")
      op Start<T>(): {
        @statusCode _: 202;
        @header("lOcAtIoN") location: string;
      };

      op start is Start<string>;
    `,
    )
    .toBeValid();
});

it("reports each independent alias of the same operation template", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      @post
      op Start<T>(): { @statusCode _: 202 };

      /*first*/@route("/providers/Microsoft.Contoso/actions/first")
      op first is Start<string>;

      /*second*/@route("/providers/Microsoft.Contoso/actions/second")
      op second is Start<string>;
    `,
    )
    .toEmitDiagnostics((result) => [
      {
        code: "@azure-tools/typespec-azure-resource-manager/lro-location-header",
        severity: "warning",
        message: "A 202 response should include a Location response header.",
        pos: result.pos.first.pos,
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/lro-location-header",
        severity: "warning",
        message: "A 202 response should include a Location response header.",
        pos: result.pos.second.pos,
      },
    ]);
});

it("does not require a Location header for a non-202 response", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      @post
      @route("/providers/Microsoft.Contoso/actions/start")
      op Start<T>(): { @statusCode _: 201 };

      op start is Start<string>;
    `,
    )
    .toBeValid();
});
