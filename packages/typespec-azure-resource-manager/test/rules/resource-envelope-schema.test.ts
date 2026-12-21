import {
  type LinterRuleTester,
  type TesterInstance,
  createLinterRuleTester,
} from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";

import { Tester } from "#test/tester.js";

import { resourceEnvelopeSchemaRule } from "../../src/rules/resource-envelope-schema.js";

let runner: TesterInstance;
let tester: LinterRuleTester;

beforeEach(async () => {
  runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    resourceEnvelopeSchemaRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

describe("resource identity properties", () => {
  it("accepts standard resources and ignores virtual resource path segments", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace
        namespace Microsoft.Foo;

        model FooResource is TrackedResource<{}> {
          ...ResourceNameParameter<FooResource>;
        }

        @resourceGroupResource
        @armVirtualResource
        model Division {
          #suppress "@azure-tools/typespec-azure-core/key-visibility-required" "Virtual"
          @path
          @segment("divisions")
          @key
          divisionId: string;
        }

        @parentResource(Division)
        @armVirtualResource
        model Group {
          #suppress "@azure-tools/typespec-azure-core/key-visibility-required" "Virtual"
          @path
          @segment("groups")
          @key
          groupId: string;
        }
        `,
      )
      .toBeValid();
  });

  it("accepts registered custom resources with top-level identity properties", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace
        namespace Microsoft.Foo;

        @Azure.ResourceManager.Private.genericResourceInternal
        model CustomResource {
          @visibility(Lifecycle.Read)
          name: string;

          @visibility(Lifecycle.Read)
          id?: Azure.Core.armResourceIdentifier;

          @visibility(Lifecycle.Read)
          type?: Azure.Core.armResourceType;
        }
        `,
      )
      .toBeValid();
  });

  it("reports invalid top-level identity properties on custom resources without a base model", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace
        namespace Microsoft.Foo;

        @Azure.ResourceManager.Private.genericResourceInternal
        model CustomResource {
          @visibility(Lifecycle.Read)
          name: string;

          @visibility(Lifecycle.Read, Lifecycle.Create)
          id?: Azure.Core.armResourceIdentifier;

          @visibility(Lifecycle.Read)
          type?: Azure.Core.armResourceType;
        }
        `,
      )
      .toEmitDiagnostics({
        code: "@azure-tools/typespec-azure-resource-manager/resource-envelope-schema",
        message:
          "ARM resource 'CustomResource' must define the following identity properties as read-only: 'id'.",
      });
  });

  it("accepts registered custom resources inheriting read-only identity properties", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace
        namespace Microsoft.Foo;

        model ResourceIdentity {
          @visibility(Lifecycle.Read)
          name: string;

          @visibility(Lifecycle.Read)
          id?: Azure.Core.armResourceIdentifier;

          @visibility(Lifecycle.Read)
          type?: Azure.Core.armResourceType;
        }

        @Azure.ResourceManager.Private.genericResourceInternal
        model CustomResource extends ResourceIdentity {
          properties?: {};
        }
        `,
      )
      .toBeValid();
  });

  it("reports invalid identity properties inherited from a base model", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace
        namespace Microsoft.Foo;

        model ResourceIdentity {
          @visibility(Lifecycle.Read)
          name: string;

          @visibility(Lifecycle.Read)
          id?: Azure.Core.armResourceIdentifier;

          @visibility(Lifecycle.Read, Lifecycle.Create)
          type?: Azure.Core.armResourceType;
        }

        @Azure.ResourceManager.Private.genericResourceInternal
        model CustomResource extends ResourceIdentity {
        }
        `,
      )
      .toEmitDiagnostics({
        code: "@azure-tools/typespec-azure-resource-manager/resource-envelope-schema",
        message:
          "ARM resource 'CustomResource' must define the following identity properties as read-only: 'type'.",
      });
  });

  it("reports missing or writable resource identity properties", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace
        namespace Microsoft.Foo;

        model WritableResource is TrackedResource<{}> {
          ...ResourceNameParameter<WritableResource>;

          @visibility(Lifecycle.Read, Lifecycle.Create)
          id?: Azure.Core.armResourceIdentifier;
        }

        model RenamedResource is TrackedResource<{}> {
          ...ResourceNameParameter<RenamedResource>;

          @encodedName("application/json", "resourceIdentifier")
          id?: Azure.Core.armResourceIdentifier;
        }
        `,
      )
      .toEmitDiagnostics([
        {
          code: "@azure-tools/typespec-azure-resource-manager/resource-envelope-schema",
          message:
            "ARM resource 'WritableResource' must define the following identity properties as read-only: 'id'.",
        },
        {
          code: "@azure-tools/typespec-azure-resource-manager/resource-envelope-schema",
          message:
            "ARM resource 'RenamedResource' must define the following identity properties as read-only: 'id'.",
        },
      ]);
  });
});

describe("resource tags", () => {
  it("accepts absent or string-valued tags", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace
        namespace Microsoft.Foo;

        enum TagValue {
          First,
          Second,
        }

        model WithoutTags is ProxyResource<{}> {
          ...ResourceNameParameter<WithoutTags>;
        }

        model EnumTags is ProxyResource<{}> {
          ...ResourceNameParameter<EnumTags>;
          tags?: Record<TagValue>;
        }

        model NullableTags is ProxyResource<{}> {
          ...ResourceNameParameter<NullableTags>;
          tags?: Record<string> | null;
        }
        `,
      )
      .toBeValid();
  });

  it("reports tags that are not string-valued records", async () => {
    const diagnostic = {
      code: "@azure-tools/typespec-azure-resource-manager/resource-envelope-schema",
      message: "The resource 'tags' property must be a record with string values.",
    };

    await tester
      .expect(
        `
        @armProviderNamespace
        namespace Microsoft.Foo;

        model NonStringTags is ProxyResource<{}> {
          ...ResourceNameParameter<NonStringTags>;
          tags?: Record<int32>;
        }

        model NullableTagValues is ProxyResource<{}> {
          ...ResourceNameParameter<NullableTagValues>;
          tags?: Record<string | null> | null;
        }

        model NonRecordTags is ProxyResource<{}> {
          ...ResourceNameParameter<NonRecordTags>;
          tags?: Record<string> | string | null;
        }

        model EncodedTags is TrackedResource<{}> {
          ...ResourceNameParameter<EncodedTags>;

          @encodedName("application/json", "tags")
          labels?: Record<int32>;
        }
        `,
      )
      .toEmitDiagnostics([diagnostic, diagnostic, diagnostic, diagnostic]);
  });
});
