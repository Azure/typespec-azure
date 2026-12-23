import { Tester } from "#test/tester.js";
import {
  type LinterRuleTester,
  type TesterInstance,
  createLinterRuleTester,
  expectDiagnostics,
} from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";

import { patchOperationsRule } from "../../src/rules/arm-resource-patch.js";

let runner: TesterInstance;
let tester: LinterRuleTester;

const code = "@azure-tools/typespec-azure-resource-manager/arm-resource-patch";
const legacyCode = "@azure-tools/typespec-azure-resource-manager/no-unsafe-patch-body-properties";
const required = (path: string) => ({
  code,
  message: `Properties of a PATCH request body must not be required, property:${path}.`,
});
const defaultValue = (path: string) => ({
  code,
  message: `Properties of a PATCH request body must not have default value, property:${path}.`,
});
const missing = (path: string) => ({
  code,
  message: `The property '${path}' in the request body either does not appear in the resource model or is nested at the wrong level.`,
});
const immutable = (path: string) => ({
  code,
  message: `PATCH request body property '${path}' is immutable and must be excluded from PATCH input.`,
});

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    patchOperationsRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

it("Requires PATCH to be a proper subset of resource for model references", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Foo;
    
      model FooResource is TrackedResource<FooProperties> {
        @visibility(Lifecycle.Read)
        @key("foo")
        @segment("foo")
        @path
        name: string;
        ...ManagedServiceIdentityProperty;
      }

      model MyBadPatch {
        ...Foundations.ArmTagsProperty;
        blah?: string;
        blahdeeblah?: string;
      }

      @armResourceOperations
      #suppress "deprecated" "test"
      interface FooResources
        extends ResourceRead<FooResource>, ResourceCreate<FooResource>, ResourceDelete<FooResource> {
         @armResourceUpdate(FooResource)
         #suppress "@typespec/http/deprecated-implicit-optionality" "For test"
         @patch(#{implicitOptionality: true}) myFooUpdate(...ResourceInstanceParameters<FooResource>, @bodyRoot body: MyBadPatch) : ArmResponse<FooResource> | ErrorResponse;
        }

        enum ResourceState {
         Succeeded,
         Canceled,
         Failed
       }

       model FooProperties {
         displayName?: string = "default";
         provisioningState: ResourceState;
       }
    `,
    )
    .toEmitDiagnostics([missing("blah"), missing("blahdeeblah")]);
});

it("Requires PATCH to be a proper subset of resource for model spread", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Foo;

      model FooResource is TrackedResource<FooProperties> {
        @visibility(Lifecycle.Read)
        @key("foo")
        @segment("foo")
        @path
        name: string;
        ...ManagedServiceIdentityProperty;
      }

      model MyBadPatch {
        ...Foundations.ArmTagsProperty;

        blah?: string;
        blahdeeblah?: string;
      }

      @armResourceOperations
      #suppress "deprecated" "test"
      interface FooResources
        extends ResourceRead<FooResource>, ResourceCreate<FooResource>, ResourceDelete<FooResource> {
         @armResourceUpdate(FooResource)
         #suppress "@typespec/http/deprecated-implicit-optionality" "For test"
         @patch(#{implicitOptionality: true}) myFooUpdate(...ResourceInstanceParameters<FooResource>, ...MyBadPatch) : ArmResponse<FooResource> | ErrorResponse;
        }

        enum ResourceState {
         Succeeded,
         Canceled,
         Failed
       }

       model FooProperties {
         displayName?: string = "default";
         provisioningState: ResourceState;
       }
    `,
    )
    .toEmitDiagnostics([missing("blah"), missing("blahdeeblah")]);
});

it("emit diagnostic when there is no request body", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace
      namespace Microsoft.Foo;

      model FooResource is TrackedResource<FooProperties> {
        @key("foo")
        @segment("foo")
        @path
        name: string;
        ...ManagedServiceIdentityProperty;
        ...ManagedByProperty;
        ...ResourceSkuProperty;
        ...ResourcePlanProperty;
      }

      model MyPatchModel {
        properties: FooUpdateProperties;
      }

      @armResourceOperations
      #suppress "deprecated" "test"
      interface FooResources
        extends ResourceRead<FooResource>,ResourceCreate<FooResource> ,ResourceDelete<FooResource>{
          @autoRoute
          @armResourceUpdate(FooResource)
          #suppress "@typespec/http/deprecated-implicit-optionality" "For test"
          @patch(#{implicitOptionality: true}) 
          op update(...ResourceInstanceParameters<FooResource>
          ):TrackedResource<FooResource> | ErrorResponse;
      }

      enum ResourceState {
        Succeeded,
        Canceled,
        Failed
      }

      model FooProperties {
        displayName?: string = "default";
        provisioningState: ResourceState;
      }

      model FooUpdateProperties {
        extra?: string ;
      }

    `,
    )
    .toEmitDiagnostics({
      code: "@azure-tools/typespec-azure-resource-manager/arm-resource-patch",
      message: "The PATCH operation must have a request body.",
    });
});

describe("Commvault partial-update regression", () => {
  const libraryFiles = {
    "node_modules/commvault-base/package.json": JSON.stringify({
      name: "commvault-base",
      version: "1.0.0",
      tspMain: "main.tsp",
    }),
    "node_modules/commvault-base/main.tsp": `
      import "@azure-tools/typespec-azure-resource-manager";
      using Azure.ResourceManager;
      namespace LiftrBase;
      model OfferDetails { publisherId: string; offerId: string; planId?: string; }
      model MarketplaceDetails {
        @visibility(Lifecycle.Read) subscriptionStatus?: string;
        offerDetails: OfferDetails;
      }
      model UserDetails { firstName?: string; lastName?: string; emailAddress?: string; }
      model BaseResourceProperties {
        @visibility(Lifecycle.Create, Lifecycle.Read, Lifecycle.Update)
        marketplace: MarketplaceDetails;
        user: UserDetails;
        @visibility(Lifecycle.Read) provisioningState?: string;
      }
    `,
  };
  const resource = `
    @armProviderNamespace namespace Microsoft.Commvault;
    model CloudAccountProperties is LiftrBase.BaseResourceProperties {
      @visibility(Lifecycle.Read) ssoUrl?: string;
      @visibility(Lifecycle.Create) roleAssignmentsOnCcaCreate?: string[];
    }
    model CloudAccount is TrackedResource<CloudAccountProperties> {
      ...ResourceNameParameter<CloudAccount>;
    }
  `;

  beforeEach(async () => {
    tester = createLinterRuleTester(
      await Tester.files(libraryFiles).import("commvault-base").createInstance(),
      patchOperationsRule,
      "@azure-tools/typespec-azure-resource-manager",
    );
  });

  // Reduced from https://github.com/Azure/azure-rest-api-specs/blob/2f40414843c3098af00f7a2773c139d67363ce75/specification/liftrcommvault/Commvault.ContentStore.Management/main.tsp#L177-L224:
  // inherited LiftrBase fields stay required despite the legacy template's implicit optionality.
  it.each(["ArmResourcePatchAsync", "ArmResourcePatchSync"])(
    "reports inherited required Commvault fields at the service operation using %s",
    async (template) => {
      await tester
        .expect(
          `${resource}
          @armResourceOperations interface CloudAccounts {
            /*update*/update is ${template}<CloudAccount, CloudAccountProperties>;
          }
        `,
        )
        .toEmitDiagnostics((result) =>
          [
            "properties.marketplace",
            "properties.marketplace.offerDetails",
            "properties.marketplace.offerDetails.publisherId",
            "properties.marketplace.offerDetails.offerId",
            "properties.user",
          ].map((path) => ({
            code,
            message: `Properties of a PATCH request body must not be required, property:${path}.`,
            pos: result.pos.update.pos,
          })),
        );
    },
  );

  it("accepts the explicit nested Commvault update-model correction", async () => {
    await tester
      .expect(
        `${resource}
        model CloudAccountUpdate {
          ...Foundations.ArmTagsProperty;
          properties?: {
            marketplace?: { offerDetails?: { publisherId?: string; offerId?: string; planId?: string; }; };
            user?: LiftrBase.UserDetails;
          };
        }
        @armResourceOperations interface CloudAccounts {
          update is ArmCustomPatchAsync<CloudAccount, PatchModel = CloudAccountUpdate>;
        }
      `,
      )
      .toBeValid();
  });
});

it("checks optionality, falsy defaults, resource visibility, and layout inside dictionary values", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace namespace Microsoft.Test;
      model Value {
        name: string;
        enabled?: boolean;
        count?: int32;
        label?: string;
        @visibility(Lifecycle.Read) state?: string;
      }
      model Widget is ProxyResource<{ values?: Record<Value> }> {
        ...ResourceNameParameter<Widget>;
      }
      model Patch {
        properties?: {
          values?: Record<{
            name: string;
            enabled?: boolean = false;
            count?: int32 = 0;
            label?: string = "";
            state?: string;
            extra?: string;
          }>;
        };
      }
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget, PatchModel = Patch>;
      }
    `,
    )
    .toEmitDiagnostics([
      required("properties.values.*.name"),
      defaultValue("properties.values.*.enabled"),
      defaultValue("properties.values.*.count"),
      defaultValue("properties.values.*.label"),
      immutable("properties.values.*.state"),
      missing("properties.values.*.extra"),
    ]);
});

it("accepts a partial dictionary value with compatible resource properties", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace namespace Microsoft.Test;
      model Widget is ProxyResource<{
        values?: Record<{ name: string; @visibility(Lifecycle.Read) state: string; }>;
      }> { ...ResourceNameParameter<Widget>; }
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget, PatchModel = {
          properties?: { values?: Record<{ name?: string; }>; };
        }>;
      }
    `,
    )
    .toBeValid();
});

it("checks nested layout under named keys allowed by a resource dictionary", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace namespace Microsoft.Test;
      model Widget is ProxyResource<{ values?: Record<{ name: string; }>; }> {
        ...ResourceNameParameter<Widget>;
      }
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget, PatchModel = {
          properties?: { values?: { first?: { name?: string; extra?: string; }; }; };
        }>;
      }
    `,
    )
    .toEmitDiagnostics(missing("properties.values.first.extra"));
});

it("terminates recursive dictionary comparison without skipping sibling occurrences", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace namespace Microsoft.Test;
      model Node { value?: string; children?: Record<Node>; }
      model PatchNode { value: string; children?: Record<PatchNode>; }
      model Widget is ProxyResource<{ first?: Record<Node>; second?: Record<Node> }> {
        ...ResourceNameParameter<Widget>;
      }
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget, PatchModel = {
          properties?: { first?: Record<PatchNode>; second?: Record<PatchNode>; };
        }>;
      }
    `,
    )
    .toEmitDiagnostics([
      required("properties.first.*.value"),
      required("properties.second.*.value"),
    ]);
});

it("checks collection properties without imposing partial-object safety on sequence elements", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace namespace Microsoft.Test;
      model Item { name: string; enabled?: boolean; }
      model PatchItem { name: string; enabled?: boolean = false; }
      model Widget is ProxyResource<{ items?: Item[]; pair?: [Item, Item]; }> {
        ...ResourceNameParameter<Widget>;
      }
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget, PatchModel = {
          properties?: { items: PatchItem[]; pair?: [PatchItem, PatchItem]; };
        }>;
      }
    `,
    )
    .toEmitDiagnostics(required("properties.items"));
});

it("keeps collection element type compatibility separate from partial-object safety", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace namespace Microsoft.Test;
      model Widget is ProxyResource<{ values?: { name: string; }[]; }> {
        ...ResourceNameParameter<Widget>;
      }
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget, PatchModel = {
          properties?: { values?: { name: int32; }[]; };
        }>;
      }
    `,
    )
    .toEmitDiagnostics({
      code,
      message:
        "The type of PATCH property 'properties.values[].name' must be compatible with the resource property.",
    });
});

it("applies full safety checks inside identity", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace namespace Microsoft.Test;
      model Widget is ProxyResource<{}> {
        ...ResourceNameParameter<Widget>;
        identity?: { type: string; @visibility(Lifecycle.Read) principalId?: string; };
      }
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget, PatchModel = {
          identity?: { type: string = "SystemAssigned"; principalId?: string; };
        }>;
      }
    `,
    )
    .toEmitDiagnostics([
      required("identity.type"),
      defaultValue("identity.type"),
      immutable("identity.principalId"),
    ]);
});

it("retains tags validation without skipping independent nested layout errors", async () => {
  await tester
    .expect(
      `
      @armProviderNamespace namespace Microsoft.Test;
      model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
      @armResourceOperations interface Widgets {
        update is ArmCustomPatchSync<Widget, PatchModel = {
          properties?: { extra?: string; };
        }>;
      }
    `,
    )
    .toEmitDiagnostics([
      { code, message: "Resource PATCH must contain the 'tags' property." },
      missing("properties.extra"),
    ]);
});

it.each([
  [code, legacyCode],
  [legacyCode, code],
])("avoids duplicate ARM findings when rule order is %s then %s", async (first, second) => {
  const [, diagnostics] = await runner.compileAndDiagnose(
    `
    @armProviderNamespace namespace Microsoft.Test;
    model Widget is ProxyResource<{ value?: string }> { ...ResourceNameParameter<Widget>; }
    @armResourceOperations interface Widgets {
      update is ArmCustomPatchSync<Widget, PatchModel = { properties?: { value: string; }; }>;
    }
    @patch @route("/custom")
    op custom(@body body: { value: string; }): void;
  `,
    {
      compilerOptions: {
        linterRuleSet: { enable: { [first]: true, [second]: true } },
      },
    },
  );
  expectDiagnostics(diagnostics, [
    { ...required("value"), code: legacyCode },
    required("properties.value"),
  ]);
});

it.each([false, true])(
  "validates PATCH against the resource independently of a customized PUT request: %s",
  async (customPut) => {
    const putCode = "@azure-tools/typespec-azure-resource-manager/arm-resource-operation-response";
    const [, diagnostics] = await runner.compileAndDiagnose(
      `
      @armProviderNamespace namespace Microsoft.Test;
      model Widget is ProxyResource<{
        common?: string;
        @visibility(Lifecycle.Update) updateOnly?: string;
      }> { ...ResourceNameParameter<Widget>; }
      model Input { properties?: { common?: string; }; }
      @armResourceOperations interface Widgets {
        ${
          customPut
            ? `@put @armResourceCreateOrUpdate(Widget)
               create(...ResourceInstanceParameters<Widget>, @bodyRoot body: Input): ArmResponse<Widget>;`
            : "create is ArmResourceCreateOrReplaceSync<Widget>;"
        }
        update is ArmCustomPatchSync<Widget, PatchModel = {
          properties?: { updateOnly?: string; };
        }>;
      }
    `,
      {
        compilerOptions: {
          linterRuleSet: { enable: { [code]: true, [putCode]: true } },
        },
      },
    );
    expectDiagnostics(
      diagnostics,
      customPut
        ? [
            {
              code: putCode,
              message:
                "PUT request body must use resource model Microsoft.Test.Widget. Found Microsoft.Test.Input.",
            },
          ]
        : [],
    );
  },
);
