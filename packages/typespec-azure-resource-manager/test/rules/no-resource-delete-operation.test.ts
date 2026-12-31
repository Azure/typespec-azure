import { Tester } from "#test/tester.js";
import {
  type LinterRuleTester,
  type TesterInstance,
  createLinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, it } from "vitest";

import { deleteOperationMissingRule } from "../../src/rules/no-resource-delete-operation.js";

let runner: TesterInstance;
let tester: LinterRuleTester;

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    deleteOperationMissingRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

it("is valid if arm resource has a delete operation", async () => {
  await tester
    .expect(
      `
              @armProviderNamespace
        namespace Microsoft.Foo;

        model Foo is TrackedResource<{}> {
          ...ResourceNameParameter<Foo>;
        }

        @armResourceOperations
        interface FooOperations  {
          createOrUpdate is ArmResourceCreateOrReplaceAsync<Foo>;
          delete is ArmResourceDeleteWithoutOkAsync<Foo>;
        }
      `,
    )
    .toBeValid();
});

it("emit warnings if TrackedResource is missing a delete operation", async () => {
  await tester
    .expect(
      `
          @armProviderNamespace
      namespace Microsoft.Foo;

      model Foo is TrackedResource<{}> {
        ...ResourceNameParameter<Foo>;
      }

      @armResourceOperations
      interface FooOperations  {
        createOrUpdate is ArmResourceCreateOrReplaceAsync<Foo>;
      }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/no-resource-delete-operation",
      message: `Resource 'Foo' must have a delete operation.`,
    });
});

it("emit warnings if the delete operation is for another resource", async () => {
  await tester
    .expect(
      `
          @armProviderNamespace
      namespace Microsoft.Foo;

      model Foo is TrackedResource<{}> {
        ...ResourceNameParameter<Foo>;
      }
      model Bar is TrackedResource<{}> {
        ...ResourceNameParameter<Bar>;
      }

      @armResourceOperations
      interface FooOperations  {
        createOrUpdate is ArmResourceCreateOrReplaceAsync<Foo>;
        delete is ArmResourceDeleteWithoutOkAsync<Bar>;
      }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/no-resource-delete-operation",
      message: `Resource 'Foo' must have a delete operation.`,
    });
});

it("emits warning when Legacy.LegacyOperations defines PUT without DELETE", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Foo;

      model Parent is TrackedResource<{}> {
        ...ResourceNameParameter<Parent>;
      }

      @parentResource(Parent)
      model Child is ProxyResource<{}> {
        ...ResourceNameParameter<Child>;
      }

      alias ChildOps = Azure.ResourceManager.Legacy.LegacyOperations<
        {
          ...ApiVersionParameter;
          ...SubscriptionIdParameter;
          ...ResourceGroupParameter;
          ...Azure.ResourceManager.Legacy.Provider;
          @path @segment("parents") @key parentName: string;
        },
        {
          @path @segment("children") @key childName: string;
        }
      >;

      @armResourceOperations
      interface Children {
        get is ChildOps.Read<Child>;
        createOrUpdate is ChildOps.CreateOrUpdateSync<Child>;
      }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/no-resource-delete-operation",
      message: `Resource 'Child' must have a delete operation.`,
    });
});

it("is valid when DELETE is defined with Legacy.LegacyOperations", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Foo;

      model Parent is TrackedResource<{}> {
        ...ResourceNameParameter<Parent>;
      }

      @parentResource(Parent)
      model Child is ProxyResource<{}> {
        ...ResourceNameParameter<Child, SegmentName = "children">;
      }

      alias ChildOps = Azure.ResourceManager.Legacy.LegacyOperations<
        {
          ...ApiVersionParameter;
          ...SubscriptionIdParameter;
          ...ResourceGroupParameter;
          ...Azure.ResourceManager.Legacy.Provider;
          @path @segment("parents") @key parentName: string;
        },
        {
          @path @segment("children") @key childName: string;
        }
      >;

      @armResourceOperations
      interface Children {
        createOrUpdate is ArmResourceCreateOrReplaceAsync<Child>;
        delete is ChildOps.DeleteWithoutOkAsync<Child>;
      }
      `,
    )
    .toBeValid();
});

it("checks each resolved resource path independently for shared resource models", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Foo;

      model ParentA is TrackedResource<{}> {
        ...ResourceNameParameter<ParentA>;
      }

      model ParentB is TrackedResource<{}> {
        ...ResourceNameParameter<ParentB>;
      }

      @parentResource(ParentA)
      model SharedChild is ProxyResource<{}> {
        ...ResourceNameParameter<SharedChild>;
      }

      alias ParentAChildOps = Azure.ResourceManager.Legacy.LegacyOperations<
        {
          ...ApiVersionParameter;
          ...SubscriptionIdParameter;
          ...ResourceGroupParameter;
          ...Azure.ResourceManager.Legacy.Provider;
          @path @segment("parentAs") @key parentAName: string;
        },
        {
          @path @segment("sharedChildren") @key childName: string;
        }
      >;

      alias ParentBChildOps = Azure.ResourceManager.Legacy.LegacyOperations<
        {
          ...ApiVersionParameter;
          ...SubscriptionIdParameter;
          ...ResourceGroupParameter;
          ...Azure.ResourceManager.Legacy.Provider;
          @path @segment("parentBs") @key parentBName: string;
        },
        {
          @path @segment("sharedChildren") @key childName: string;
        }
      >;

      @armResourceOperations
      interface ParentAChildren {
        createOrUpdate is ParentAChildOps.CreateOrUpdateAsync<SharedChild>;
        delete is ParentAChildOps.DeleteWithoutOkAsync<SharedChild>;
      }

      @armResourceOperations
      interface ParentBChildren {
        createOrUpdate is ParentBChildOps.CreateOrUpdateAsync<SharedChild>;
      }
      `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/no-resource-delete-operation",
      message: `Resource 'SharedChild' must have a delete operation.`,
    });
});

it("ignores POST operations authored with Legacy.CreateOrUpdateSync", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Foo;

      model Foo is TrackedResource<{}> {
        ...ResourceNameParameter<Foo>;
      }

      alias FooActionOps = Azure.ResourceManager.Legacy.LegacyOperations<
        {
          ...ApiVersionParameter;
          ...SubscriptionIdParameter;
          ...ResourceGroupParameter;
          ...Azure.ResourceManager.Legacy.Provider;
          @path @segment("foos") @key fooName: string;
        },
        {
          @path @segment("createKey") @key keyName: string;
        }
      >;

      @armResourceOperations
      interface Foos {
        createOrUpdate is ArmResourceCreateOrReplaceAsync<Foo>;
        delete is ArmResourceDeleteWithoutOkAsync<Foo>;
        @post
        createKey is FooActionOps.CreateOrUpdateSync<Foo, Request = void>;
      }
      `,
    )
    .toBeValid();
});
