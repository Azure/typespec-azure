import { Tester } from "#test/tester.js";
import { createLinterRuleTester, type LinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";
import { resourceMissingListRule } from "../../src/rules/resource-missing-list.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    resourceMissingListRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});

const code = "@azure-tools/typespec-azure-resource-manager/resource-missing-list";
const groupPath =
  "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Foo/widgets";
const subscriptionPath = "/subscriptions/{subscriptionId}/providers/Microsoft.Foo/widgets";
const service = `
  @armProviderNamespace @service namespace Microsoft.Foo;
  /*widget*/model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
`;

function missing(name: string, path: string, versions?: string, serviceName?: string) {
  return {
    code,
    severity: "warning" as const,
    message: `Resource '${name}' must have a LIST operation at '${path}'${versions ? ` for ${versions}` : ""}${serviceName ? ` in service '${serviceName}'` : ""}.`,
  };
}

function pathParameters(path: string): string {
  return [...path.matchAll(/\{([^}]+)\}/g)].map((match) => `@path ${match[1]}: string`).join(", ");
}

describe("resource-missing-list", () => {
  it("does not report resources from ARM libraries", async () => {
    await tester.expect("@armProviderNamespace namespace Microsoft.Foo;").toBeValid();
  });

  it("does not report operations declared only in an ARM library", async () => {
    await tester
      .expect(
        `
        @armLibraryNamespace namespace Shared {
          model Widget is ProxyResource<{}> { ...ResourceNameParameter<Widget>; }
          @armResourceOperations interface Widgets {
            get is ArmResourceRead<Widget>;
          }
        }
        @armProviderNamespace("Microsoft.Foo") @useLibraryNamespace(Shared)
        namespace Service {}
      `,
      )
      .toBeValid();
  });

  it.each(["get is ArmResourceRead<Widget>;", "create is ArmResourceCreateOrReplaceSync<Widget>;"])(
    "requires a resource-group list even when a subscription list exists: %s",
    async (identity) => {
      await tester
        .expect(
          `${service}
        @armResourceOperations interface Widgets {
          ${identity}
          listBySubscription is ArmListBySubscriptionScope<Widget>;
        }
      `,
        )
        .toEmitDiagnostics((result) => ({
          ...missing("Widget", groupPath),
          pos: result.pos.widget.pos,
        }));
    },
  );

  it("does not require an additional subscription list for a resource-group resource", async () => {
    await tester
      .expect(
        `${service}
        @armResourceOperations interface Widgets {
          get is ArmResourceRead<Widget>;
          listByGroup is ArmResourceListByParent<Widget>;
        }
      `,
      )
      .toBeValid();
  });

  it.each([
    { decorator: "@subscriptionResource", path: subscriptionPath },
    { decorator: "@tenantResource", path: "/providers/Microsoft.Foo/widgets" },
  ])("requires the containing-scope list for $decorator", async ({ decorator, path }) => {
    const resource = `
      @armProviderNamespace namespace Microsoft.Foo;
      ${decorator}
      model Widget is ProxyResource<{}> { ...ResourceNameParameter<Widget>; }
    `;
    await tester
      .expect(
        `${resource}
        @armResourceOperations interface Widgets {
          get is ArmResourceRead<Widget>;
        }
      `,
      )
      .toEmitDiagnostics(missing("Widget", path));
    await tester
      .expect(
        `${resource}
        @armResourceOperations interface Widgets {
          get is ArmResourceRead<Widget>;
          list is ArmResourceListByParent<Widget>;
        }
      `,
      )
      .toBeValid();
  });

  it("does not accept an explicitly named list at a different scope", async () => {
    const instancePath = `${groupPath}/{widgetName}`;
    await tester
      .expect(
        `${service}
        interface Widgets {
          @route("${instancePath}") @get @armResourceRead(Widget, "Shared")
          op get(${pathParameters(instancePath)}): Widget;
          @route("${subscriptionPath}") @get @armResourceList(Widget, "Shared")
          op list(${pathParameters(subscriptionPath)}): ResourceListResult<Widget>;
        }
      `,
      )
      .toEmitDiagnostics(missing("Widget", groupPath));
  });

  it("matches collection paths despite parameter names and segment casing", async () => {
    const instancePath = `${groupPath}/{widgetName}`;
    const listPath =
      "/Subscriptions/{subscription}/ResourceGroups/{group}/Providers/MICROSOFT.FOO/Widgets";
    await tester
      .expect(
        `${service}
        interface Widgets {
          @route("${instancePath}") @get @armResourceRead(Widget)
          op get(${pathParameters(instancePath)}): Widget;
          @route("${listPath}") @get @armResourceList(Widget)
          op list(${pathParameters(listPath)}): ResourceListResult<Widget>;
        }
      `,
      )
      .toBeValid();
  });

  it("checks an instance path with differently cased provider segments", async () => {
    const collectionPath =
      "/Subscriptions/{subscriptionId}/ResourceGroups/{resourceGroupName}/Providers/Microsoft.Foo/Widgets";
    const instancePath = `${collectionPath}/{widgetName}`;
    await tester
      .expect(
        `${service}
        interface Widgets {
          @route("${instancePath}") @get @armResourceRead(Widget)
          op get(${pathParameters(instancePath)}): Widget;
        }
      `,
      )
      .toEmitDiagnostics(missing("Widget", collectionPath));
  });

  it.each([
    { instanceParent: "id-{parent}", listParent: "id-{otherParent}", valid: true },
    { instanceParent: "id-{parent}", listParent: "other-{otherParent}", valid: false },
    { instanceParent: "{first}-{second}", listParent: "{only}", valid: false },
  ])(
    "matches embedded parent parameters while preserving literals: $listParent",
    async ({ instanceParent, listParent, valid }) => {
      const collectionPath = `${groupPath}/${instanceParent}/parts`;
      const instancePath = `${collectionPath}/{part}`;
      const listPath = `${groupPath}/${listParent}/parts`;
      const expectation = tester.expect(`${service}
        interface Widgets {
          @route("${instancePath}") @get @armResourceRead(Widget)
          op get(${pathParameters(instancePath)}): Widget;
          @route("${listPath}") @get @armResourceList(Widget)
          op list(${pathParameters(listPath)}): ResourceListResult<Widget>;
        }
      `);
      if (valid) {
        await expectation.toBeValid();
      } else {
        await expectation.toEmitDiagnostics(missing("Widget", collectionPath));
      }
    },
  );

  it.each([
    { parentName: "current", valid: true },
    { parentName: "other", valid: false },
  ])(
    "preserves literal parent names for list matching: $parentName",
    async ({ parentName, valid }) => {
      const collectionPath = `${groupPath}/current/parts`;
      const instancePath = `${collectionPath}/{partName}`;
      const listPath = `${groupPath}/${parentName}/parts`;
      const expectation = tester.expect(`${service}
      interface Widgets {
        @route("${instancePath}") @get @armResourceRead(Widget, "Shared")
        op get(${pathParameters(instancePath)}): Widget;
        @route("${listPath}") @get @armResourceList(Widget, "Shared")
        op list(${pathParameters(listPath)}): ResourceListResult<Widget>;
      }
    `);
      if (valid) {
        await expectation.toBeValid();
      } else {
        await expectation.toEmitDiagnostics(missing("Widget", collectionPath));
      }
    },
  );

  it("accepts a list shared by resource records for one collection", async () => {
    const instancePath = `${groupPath}/{widgetName}`;
    await tester
      .expect(
        `${service}
        interface Widgets {
          @route("${instancePath}") @get @armResourceRead(Widget, "First")
          op get(${pathParameters(instancePath)}): Widget;
          @route("${instancePath}") @put @armResourceCreateOrUpdate(Widget, "Second")
          op create(${pathParameters(instancePath)}): Widget;
          @route("${groupPath}") @get @armResourceList(Widget, "First")
          op list(${pathParameters(groupPath)}): ResourceListResult<Widget>;
        }
      `,
      )
      .toBeValid();
  });

  it("reports one warning for a collection split across resource records", async () => {
    const instancePath = `${groupPath}/{widgetName}`;
    await tester
      .expect(
        `${service}
        interface Widgets {
          @route("${instancePath}") @get @armResourceRead(Widget, "First")
          op get(${pathParameters(instancePath)}): Widget;
          @route("${instancePath}") @put @armResourceCreateOrUpdate(Widget, "Second")
          op create(${pathParameters(instancePath)}): Widget;
        }
      `,
      )
      .toEmitDiagnostics(missing("Widget", groupPath));
  });

  it("does not treat a non-GET operation as a resource list", async () => {
    const instancePath = `${groupPath}/{widgetName}`;
    await tester
      .expect(
        `${service}
        interface Widgets {
          @route("${instancePath}") @get @armResourceRead(Widget)
          op get(${pathParameters(instancePath)}): Widget;
          @route("${groupPath}") @post @armResourceList(Widget)
          op list(${pathParameters(groupPath)}): ResourceListResult<Widget>;
        }
      `,
      )
      .toEmitDiagnostics(missing("Widget", groupPath));
  });

  const scopes = [
    "Extension.Tenant",
    "Extension.Subscription",
    "Extension.ResourceGroup",
    "Extension.ManagementGroup",
    "Extension.ServiceGroup",
    "Extension.ScopeParameter",
    'Extension.ExternalResource<"Microsoft.Compute", "virtualMachines", "vmName">',
  ];

  it.each(scopes)("requires a list at the %s scope", async (scope) => {
    await tester
      .expect(
        `
        @armProviderNamespace @service namespace Microsoft.Foo;
        model Widget is ExtensionResource<{}> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface Widgets {
          get is Extension.Read<${scope}, Widget>;
        }
      `,
      )
      .toEmitDiagnostics({ code, message: /^Resource 'Widget' must have a LIST operation at / });
  });

  it("accepts a list at each scope where an extension resource is defined", async () => {
    const operations = scopes
      .map(
        (scope, index) => `
          get${index} is Extension.Read<${scope}, Widget>;
          list${index} is Extension.ListByTarget<${scope}, Widget>;
        `,
      )
      .join("\n");
    await tester
      .expect(
        `
        @armProviderNamespace @service namespace Microsoft.Foo;
        model Widget is ExtensionResource<{}> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface Widgets { ${operations} }
      `,
      )
      .toBeValid();
  });

  it("checks each scope of a shared extension model independently", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @service namespace Microsoft.Foo;
        model Widget is ExtensionResource<{}> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface Widgets {
          getGroup is Extension.Read<Extension.ResourceGroup, Widget>;
          getSubscription is Extension.Read<Extension.Subscription, Widget>;
          listGroup is Extension.ListByTarget<Extension.ResourceGroup, Widget>;
        }
      `,
      )
      .toEmitDiagnostics(missing("Widget", subscriptionPath));
  });

  const child = `
    @singleton("default")
    @parentResource(Widget)
    model Part is ProxyResource<{}> { ...ResourceNameParameter<Part>; }
    @armResourceOperations interface Widgets {
      get is ArmResourceRead<Widget>;
      list is ArmResourceListByParent<Widget>;
    }
  `;

  it("requires a singleton child's list under its immediate parent", async () => {
    await tester
      .expect(
        `${service}${child}
        @armResourceOperations interface Parts {
          get is ArmResourceRead<Part>;
        }
      `,
      )
      .toEmitDiagnostics(missing("Part", `${groupPath}/{widgetName}/parts`));
  });

  it("accepts a singleton child's own parent-scoped list", async () => {
    await tester
      .expect(
        `${service}${child}
        @armResourceOperations interface Parts {
          get is ArmResourceRead<Part>;
          list is ArmResourceListByParent<Part>;
        }
      `,
      )
      .toBeValid();
  });

  it("does not report a synthetic parent when only the child is declared with operations", async () => {
    await tester
      .expect(
        `${service}
        @parentResource(Widget)
        model Part is ProxyResource<{}> { ...ResourceNameParameter<Part>; }
        @armResourceOperations interface Parts {
          get is ArmResourceRead<Part>;
          list is ArmResourceListByParent<Part>;
        }
      `,
      )
      .toBeValid();
  });

  it("checks one model used at different resource nesting levels separately", async () => {
    const rootInstance = `${groupPath}/{widgetName}`;
    const childCollection = `${rootInstance}/parts`;
    const childInstance = `${childCollection}/{partName}`;
    await tester
      .expect(
        `${service}
        interface Widgets {
          @route("${rootInstance}") @get @armResourceRead(Widget)
          op get(${pathParameters(rootInstance)}): Widget;
          @route("${childInstance}") @get @armResourceRead(Widget)
          op getPart(${pathParameters(childInstance)}): Widget;
          @route("${groupPath}") @get @armResourceList(Widget)
          op list(${pathParameters(groupPath)}): ResourceListResult<Widget>;
        }
      `,
      )
      .toEmitDiagnostics(missing("Widget", childCollection));
  });

  it("does not infer a child list from a parent GET action", async () => {
    await tester
      .expect(
        `${service}
        @parentResource(Widget)
        model Part is ProxyResource<{}> { ...ResourceNameParameter<Part>; }
        @armResourceOperations interface Widgets {
          get is ArmResourceRead<Widget>;
          list is ArmResourceListByParent<Widget>;
          @get @action("parts")
          listParts is ArmResourceActionSync<Widget, void, ArmResponse<ResourceListResult<Part>>>;
        }
        @armResourceOperations interface Parts {
          get is ArmResourceRead<Part>;
        }
      `,
      )
      .toEmitDiagnostics(missing("Part", `${groupPath}/{widgetName}/parts`));
  });

  it("accepts a matching action explicitly registered as a child resource list", async () => {
    await tester
      .expect(
        `${service}
        @parentResource(Widget)
        model Part is ProxyResource<{}> { ...ResourceNameParameter<Part>; }
        @armResourceOperations interface Widgets {
          get is ArmResourceRead<Widget>;
          list is ArmResourceListByParent<Widget>;
          @get @action("parts") @armResourceList(Part)
          listParts is ArmResourceActionSync<Widget, void, ArmResponse<ResourceListResult<Part>>>;
        }
        @armResourceOperations interface Parts {
          get is ArmResourceRead<Part>;
        }
      `,
      )
      .toBeValid();
  });

  it.each(["", "@service"])(
    "checks list availability in each version (%s)",
    async (serviceDecorator) => {
      await tester
        .expect(
          `
        @armProviderNamespace ${serviceDecorator} @versioned(Versions)
        namespace Microsoft.Foo;
        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
        model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface Widgets {
          get is ArmResourceRead<Widget>;
          @added(Versions.v2)
          list is ArmResourceListByParent<Widget>;
        }
      `,
        )
        .toEmitDiagnostics(missing("Widget", groupPath, "2024-01-01"));
    },
  );

  it("groups missing versions for the same resource collection", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @versioned(Versions) namespace Microsoft.Foo;
        enum Versions { v1: "2024-01-01", v2: "2025-01-01", v3: "2026-01-01" }
        model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface Widgets {
          get is ArmResourceRead<Widget>;
          @added(Versions.v3)
          list is ArmResourceListByParent<Widget>;
        }
      `,
      )
      .toEmitDiagnostics(missing("Widget", groupPath, "2024-01-01, 2025-01-01"));
  });

  it("reports renamed versioned resources on their source declaration", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @versioned(Versions) namespace Microsoft.Foo;
        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
        /*widget*/@renamedFrom(Versions.v2, "OldWidget")
        model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface Widgets {
          get is ArmResourceRead<Widget>;
        }
      `,
      )
      .toEmitDiagnostics((result) => [
        {
          ...missing("Widget", groupPath.replace("/widgets", "/oldWidgets"), "2024-01-01"),
          pos: result.pos.widget.pos,
        },
        { ...missing("Widget", groupPath, "2025-01-01"), pos: result.pos.widget.pos },
      ]);
  });

  it("only requires a list in versions with a resource identity operation", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @versioned(Versions) namespace Microsoft.Foo;
        enum Versions { v1: "2024-01-01", v2: "2025-01-01", v3: "2026-01-01" }
        model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
        @armResourceOperations interface Widgets {
          @added(Versions.v2)
          get is ArmResourceRead<Widget>;
          @added(Versions.v3)
          list is ArmResourceListByParent<Widget>;
        }
      `,
      )
      .toEmitDiagnostics(missing("Widget", groupPath, "2025-01-01"));
  });

  it("does not use a versioned service's list for an unversioned service", async () => {
    await tester
      .expect(
        `
        @armLibraryNamespace namespace Shared {
          model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
        }
        @armProviderNamespace("Microsoft.Foo") @useLibraryNamespace(Shared) @versioned(Versions)
        namespace First {
          enum Versions { v1: "2024-01-01" }
          @armResourceOperations interface Widgets {
            get is ArmResourceRead<Shared.Widget>;
            list is ArmResourceListByParent<Shared.Widget>;
          }
        }
        @armProviderNamespace("Microsoft.Foo") @useLibraryNamespace(Shared)
        namespace Second {
          @armResourceOperations interface Widgets {
            get is ArmResourceRead<Shared.Widget>;
          }
        }
      `,
      )
      .toEmitDiagnostics(missing("Widget", groupPath, undefined, "Second"));
  });

  it("checks a versioned service that uses a shared ARM library resource", async () => {
    await tester
      .expect(
        `
        @armLibraryNamespace
        namespace Shared {
          model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
        }

        @armProviderNamespace("Microsoft.Foo") @useLibraryNamespace(Shared) @versioned(Versions)
        namespace Service {
          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
          @armResourceOperations interface Widgets {
            get is ArmResourceRead<Shared.Widget>;
            @added(Versions.v2)
            list is ArmResourceListByParent<Shared.Widget>;
          }
        }
      `,
      )
      .toEmitDiagnostics(missing("Widget", groupPath, "2024-01-01"));
  });

  it("checks each versioned service using the same shared resource", async () => {
    await tester
      .expect(
        `
        @armLibraryNamespace namespace Shared {
          model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
        }
        @armProviderNamespace("Microsoft.Foo") @useLibraryNamespace(Shared) @versioned(Versions)
        namespace First {
          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
          @armResourceOperations interface Widgets {
            get is ArmResourceRead<Shared.Widget>;
            list is ArmResourceListByParent<Shared.Widget>;
          }
        }
        @armProviderNamespace("Microsoft.Foo") @useLibraryNamespace(Shared) @versioned(Versions)
        namespace Second {
          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
          @armResourceOperations interface Widgets {
            get is ArmResourceRead<Shared.Widget>;
            @removed(Versions.v2)
            list is ArmResourceListByParent<Shared.Widget>;
          }
        }
      `,
      )
      .toEmitDiagnostics(missing("Widget", groupPath, "2025-01-01", "Second"));
  });

  it("checks independently versioned ARM services", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @versioned(Versions)
        namespace Microsoft.First {
          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
          model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
          @armResourceOperations interface Widgets {
            get is ArmResourceRead<Widget>;
            @added(Versions.v2)
            list is ArmResourceListByParent<Widget>;
          }
        }
        @armProviderNamespace @versioned(Versions)
        namespace Microsoft.Second {
          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
          model Gadget is TrackedResource<{}> { ...ResourceNameParameter<Gadget>; }
          @armResourceOperations interface Gadgets {
            get is ArmResourceRead<Gadget>;
            @removed(Versions.v2)
            list is ArmResourceListByParent<Gadget>;
          }
        }
      `,
      )
      .toEmitDiagnostics([
        missing(
          "Widget",
          groupPath.replace("Microsoft.Foo", "Microsoft.First"),
          "2024-01-01",
          "Microsoft.First",
        ),
        missing(
          "Gadget",
          groupPath.replace("Microsoft.Foo/widgets", "Microsoft.Second/gadgets"),
          "2025-01-01",
          "Microsoft.Second",
        ),
      ]);
  });

  it("does not guess a collection for a generic resource-id path", async () => {
    await tester
      .expect(
        `${service}
        interface Widgets {
          @route("/{resourceId}") @get @armResourceRead(Widget)
          op get(@path resourceId: string): Widget;
        }
      `,
      )
      .toBeValid();
  });

  it("does not skip an unversioned ARM service alongside a versioned service", async () => {
    await tester
      .expect(
        `
        @armProviderNamespace @service @versioned(Versions)
        namespace Microsoft.Versioned {
          enum Versions { v1: "2024-01-01" }
          model Widget is TrackedResource<{}> { ...ResourceNameParameter<Widget>; }
          @armResourceOperations interface Widgets {
            get is ArmResourceRead<Widget>;
            list is ArmResourceListByParent<Widget>;
          }
        }
        @armProviderNamespace @service
        namespace Microsoft.Unversioned {
          model Gadget is TrackedResource<{}> { ...ResourceNameParameter<Gadget>; }
          @armResourceOperations interface Gadgets {
            get is ArmResourceRead<Gadget>;
          }
        }
      `,
      )
      .toEmitDiagnostics({
        code,
        message: /^Resource 'Gadget' must have a LIST operation at /,
      });
  });
});
