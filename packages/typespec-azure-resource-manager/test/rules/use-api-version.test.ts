import { Tester } from "#test/tester.js";
import {
  LinterRuleTester,
  TesterInstance,
  createLinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";

import { useApiVersionRule } from "../../src/rules/use-api-version.js";

let runner: TesterInstance;
let tester: LinterRuleTester;

const missingApiVersion = {
  code: "@azure-tools/typespec-azure-resource-manager/use-api-version",
  severity: "warning" as const,
  message:
    "All Resource operations must use an api-version parameter. Please include Azure.ResourceManager.ApiVersionParameter in the operation parameter list using the spread (...ApiVersionParameter) operator, or using one of the common resource parameter models.",
};

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    useApiVersionRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

it("Detects missing api-version parameters", async () => {
  await tester
    .expect(
      `
        @armProviderNamespace
        namespace Microsoft.Foo;
  
        model FooResource is TrackedResource<{}> {
          ...ResourceNameParameter<FooResource>;
        }

        model MyResourceCommonParameters<TResource extends {}> {
          ...SubscriptionIdParameter;
          ...ResourceGroupParameter;
          ...ProviderNamespace<TResource>;
        }
  
        model MyResourceInstanceParameters<TResource extends {}> {
          ...MyResourceCommonParameters<TResource>;
          ...KeysOf<TResource>;
        }
  
        @armResourceOperations
        #suppress "deprecated" "test"
        interface FooResources
          extends ResourceRead<FooResource>, ResourceCreate<FooResource>, ResourceDelete<FooResource> {
            @armResourceAction(FooResource)
            @action @post myFooAction(...MyResourceInstanceParameters<FooResource>) : ArmResponse<FooResource> | ErrorResponse;
          }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/use-api-version",
      message:
        "All Resource operations must use an api-version parameter. Please include Azure.ResourceManager.ApiVersionParameter in the operation parameter list using the spread (...ApiVersionParameter) operator, or using one of the common resource parameter models.",
    });
});

it("doesn't emit diagnostic for operations that include ApiVersionParameter", async () => {
  await tester
    .expect(
      `
        @armProviderNamespace
        namespace Microsoft.Foo;

        model FooResource is TrackedResource<{}> {
          ...ResourceNameParameter<FooResource>;
        }

        @armResourceOperations
        interface FooResources extends TrackedResourceOperations<FooResource, {}> {}
      `,
    )
    .toBeValid();
});

it("doesn't emit diagnostic for internal operations", async () => {
  await tester
    .expect(
      `
    @armProviderNamespace
    namespace Microsoft.Foo;

    model VmSize {
      cpus: int32;
    }

    @armResourceOperations
    interface ProviderOperations {
      @get
      getVmsSizes is ArmProviderActionSync<void, VmSize, SubscriptionActionScope>;
    }
    `,
    )
    .toBeValid();
});

it("doesn't emit diagnostic for operation templates", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.ContosoProviderHub;

      @armResourceOperations
      interface Employees {
        getData is ArmBodyProviderActionSync<string>;
      }

      op ArmBodyProviderActionSync<T>(t: T, ...Azure.ResourceManager.Foundations.DefaultBaseParameters<TenantActionScope>): void;
    `,
    )
    .toBeValid();
});

it("reports an inherited endpoint with no API-version parameter", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      interface Reads<T> {
        /*target*/@get read(@path name: string): T;
      }

      @route("/providers/Microsoft.Contoso/widgets/{name}")
      interface Widgets extends Reads<string> {}
      `,
    )
    .toEmitDiagnostics((result) => ({
      ...missingApiVersion,
      pos: result.pos.target.pos,
    }));
});

it("reports an inherited endpoint with only an API-version header", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      interface Reads<T> {
        /*target*/@get read(
          @path name: string,
          @header("api-version") apiVersion: string
        ): T;
      }

      @route("/providers/Microsoft.Contoso/widgets/{name}")
      interface Widgets extends Reads<string> {}
      `,
    )
    .toEmitDiagnostics((result) => ({
      ...missingApiVersion,
      pos: result.pos.target.pos,
    }));
});

it("accepts an inherited endpoint using the common ApiVersionParameter", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      interface Reads<T> {
        @get read(@path name: string, ...ApiVersionParameter): T;
      }

      @route("/providers/Microsoft.Contoso/widgets/{name}")
      interface Widgets extends Reads<string> {}
      `,
    )
    .toBeValid();
});

it("reports a concrete operation alias without reporting its template source", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      @get
      @route("/providers/Microsoft.Contoso/widgets/{name}")
      op Read<T>(@path name: string): T;

      /*target*/op read is Read<string>;
      `,
    )
    .toEmitDiagnostics((result) => ({
      ...missingApiVersion,
      pos: result.pos.target.pos,
    }));
});

it("reports each inherited endpoint even when they share an authored target", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Contoso;

      interface Reads<T> {
        /*target*/@get read(@path name: string): T;
      }

      @route("/providers/Microsoft.Contoso/widgets/{name}")
      interface Widgets extends Reads<string> {}

      @route("/providers/Microsoft.Contoso/gadgets/{name}")
      interface Gadgets extends Reads<string> {}
      `,
    )
    .toEmitDiagnostics((result) => [
      { ...missingApiVersion, pos: result.pos.target.pos },
      { ...missingApiVersion, pos: result.pos.target.pos },
    ]);
});
