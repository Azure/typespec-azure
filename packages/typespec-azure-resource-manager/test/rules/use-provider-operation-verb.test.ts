import { Tester } from "#test/tester.js";
import {
  createLinterRuleTester,
  mockFile,
  type LinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeAll, it } from "vitest";
import { useProviderOperationVerbRule } from "../../src/rules/use-provider-operation-verb.js";

let tester: LinterRuleTester;
const code = "@azure-tools/typespec-azure-resource-manager/use-provider-operation-verb";

beforeAll(async () => {
  // The provider decorator is not available on the December release branch.
  const runner = await Tester.files({
    "provider-operation.js": mockFile.js({
      $decorators: {
        "Azure.ResourceManager": { providerOperation: function $providerOperation() {} },
      },
    }),
    "provider-operation.tsp": `
      import "./provider-operation.js";
      namespace Azure.ResourceManager;
      extern dec providerOperation(target: TypeSpec.Reflection.Operation);
    `,
  })
    .import("./provider-operation.tsp")
    .createInstance();
  tester = createLinterRuleTester(
    runner,
    useProviderOperationVerbRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

function providerOperations(operations: string): string {
  return `
    @armProviderNamespace
    namespace Microsoft.Contoso;

    interface ProviderOperations {
      ${operations}
    }
  `;
}

function providerOperationWithVerb(verb: string): string {
  return providerOperations(`
    @${verb}
    checkCapacity(
      ...Azure.ResourceManager.Foundations.DefaultBaseParameters<TenantActionScope>,
      ...Azure.ResourceManager.Foundations.DefaultProviderNamespace,
      @query location: string,
    ): string;
  `);
}

it.each(["get", "post"])("allows a provider %s without a decorator", async (verb) => {
  await tester.expect(providerOperationWithVerb(verb)).toBeValid();
});

it.each(["put", "patch", "delete", "head"])("reports a provider %s", async (verb) => {
  await tester.expect(providerOperationWithVerb(verb)).toEmitDiagnostics({
    code,
    severity: "warning",
    message: `Provider ${verb.toUpperCase()} operation must use GET or POST.`,
  });
});

it("accepts standard provider operations", async () => {
  await tester
    .expect(
      providerOperations(`
        list is Azure.ResourceManager.Operations.list;
        checkCapacity is ArmProviderActionSync;
      `),
    )
    .toBeValid();
});

it("validates a verb override on a provider action template", async () => {
  await tester
    .expect(
      providerOperations(`
        @put
        checkCapacity is ArmProviderActionSync;
      `),
    )
    .toEmitDiagnostics({
      code,
      message: "Provider PUT operation must use GET or POST.",
    });
});

it("recognizes explicitly marked provider operations without provider path parameters", async () => {
  await tester
    .expect(
      providerOperations(`
        @providerOperation
        @patch
        checkCapacity(): string;
      `),
    )
    .toEmitDiagnostics({
      code,
      message: "Provider PATCH operation must use GET or POST.",
    });
});

it("does not apply provider verb constraints to resource operations", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      model Employee is TrackedResource<{}> {
        ...ResourceNameParameter<Employee>;
      }

      @armResourceOperations
      interface Employees {
        createOrReplace is ArmResourceCreateOrReplaceAsync<Employee>;

        @put
        listByParent is ArmResourceListByParent<Employee>;

        @providerOperation
        @delete
        remove(...ResourceInstanceParameters<Employee>): void;

        @put
        replace(
          ...Azure.ResourceManager.Foundations.DefaultBaseParameters<TenantActionScope>,
          ...Azure.ResourceManager.Foundations.DefaultProviderNamespace,
          @path @segment("employees") employeeName: string,
        ): void;
      }
      `,
    )
    .toBeValid();
});

it("ignores non-provider operations even when they have an explicit verb", async () => {
  await tester
    .expect(
      `
      @put
      op write(): string;
      `,
    )
    .toBeValid();
});

it.each(["Azure.Core", "Azure.ResourceManager"])(
  "does not lint operations in %s",
  async (namespace) => {
    await tester
      .expect(
        `
        namespace ${namespace};
        @providerOperation
        @put
        op checkCapacity(): string;
        `,
      )
      .toBeValid();
  },
);
