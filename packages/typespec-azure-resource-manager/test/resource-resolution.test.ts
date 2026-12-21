import { ok } from "assert";

import { getNamespaceFullName, listServices } from "@typespec/compiler";
import { unsafe_Realm } from "@typespec/compiler/experimental";
import { expectDiagnostics } from "@typespec/compiler/testing";
import { getAllVersions, type Version } from "@typespec/versioning";
import { describe, expect, it } from "vitest";

import { getArmProviderNamespace } from "../src/namespace.js";
import type { ArmOperationKind, ArmResourceOperation } from "../src/operations.js";
import {
  isResourceOperationMatch,
  parseArmResourceInstancePath,
  resolveArmResources,
  type ResolvedResource,
  type ResourcePathInfo,
  type ResourceType,
} from "../src/resource.js";
import { Tester } from "./tester.js";

interface ArmOperationCheck {
  operationGroup: string;
  name: string;
  kind: ArmOperationKind;
  path?: string;
}

interface ResourceOperationsCheck {
  lists?: ArmOperationCheck[];
  lifecycle?: {
    createOrUpdate?: ArmOperationCheck[];
    read?: ArmOperationCheck[];
    update?: ArmOperationCheck[];
    delete?: ArmOperationCheck[];
    checkExistence?: ArmOperationCheck[];
  };
  actions?: ArmOperationCheck[];
}

interface ResolvedResourceCheck {
  resourceType: ResourceType;
  resourceInstancePath: string;
  resourceName?: string;
  operations: ResourceOperationsCheck;
}

const multiServiceVersionedSpec = `
using Azure.Core;

@service(#{ title: "Compute" })
@armProviderNamespace("Microsoft.Compute")
@versioned(Versions)
namespace Compute {
  enum Versions {
    @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
    v1: "2024-11-01",
    @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
    v2: "2025-04-01",
  }

  @renamedFrom(Versions.v2, "OldVirtualMachine")
  model VirtualMachine is TrackedResource<{}> {
    ...ResourceNameParameter<VirtualMachine>;
  }

  @parentResource(VirtualMachine)
  model VirtualMachineExtension is ProxyResource<{}> {
    ...ResourceNameParameter<VirtualMachineExtension>;
  }

  @added(Versions.v2)
  model CapacityReservation is ProxyResource<{}> {
    ...ResourceNameParameter<CapacityReservation>;
  }

  @armResourceOperations
  interface VirtualMachines {
    get is ArmResourceRead<VirtualMachine>;
  }

  @armResourceOperations
  interface VirtualMachineExtensions {
    get is ArmResourceRead<VirtualMachineExtension>;
  }

  @added(Versions.v2)
  @armResourceOperations
  interface CapacityReservations {
    get is ArmResourceRead<CapacityReservation>;
  }

  @added(Versions.v2)
  @route("/providers/Microsoft.Compute/computeStatus")
  interface ComputeStatus {
    @get status(): string;
  }
}

@service(#{ title: "Compute Disk" })
@armProviderNamespace("Microsoft.Compute")
@versioned(Versions)
namespace ComputeDisk {
  enum Versions {
    @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
    v1: "2024-03-02",
    @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
    v2: "2025-01-02",
  }

  model Disk is TrackedResource<{}> {
    ...ResourceNameParameter<Disk>;
  }

  @added(Versions.v2)
  model Snapshot is ProxyResource<{}> {
    ...ResourceNameParameter<Snapshot>;
  }

  @armResourceOperations
  interface Disks {
    get is ArmResourceRead<Disk>;
  }

  @added(Versions.v2)
  @armResourceOperations
  interface Snapshots {
    get is ArmResourceRead<Snapshot>;
  }
}

@service(#{ title: "Compute Gallery" })
@armProviderNamespace("Microsoft.Compute")
@versioned(Versions)
namespace ComputeGallery {
  enum Versions {
    @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
    v1: "2024-03-03",
    @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
    v2: "2025-03-03",
  }

  model GalleryProperties {
    @typeChangedFrom(Versions.v2, string)
    value: int32;
  }

  model Gallery is TrackedResource<GalleryProperties> {
    ...ResourceNameParameter<Gallery>;
  }

  @armResourceOperations
  interface Galleries {
    get is ArmResourceRead<Gallery>;
  }
}

@service(#{ title: "Utility" })
@versioned(Versions)
namespace Utility {
  enum Versions {
    v1: "2025-01-01",
  }
}
`;

function checkArmOperationsHas(
  operations: ArmResourceOperation[] | undefined,
  checks: ArmOperationCheck[],
) {
  ok(operations);
  expect(operations).toBeDefined();
  expect(operations).toHaveLength(checks.length);
  for (const check of checks) {
    expect(
      operations.some(
        (op) =>
          op.operationGroup === check.operationGroup &&
          op.name === check.name &&
          op.kind === check.kind &&
          (check.path === undefined || op.path === check.path),
      ),
    ).toBe(true);
  }
}

function checkResolvedOperations(operations: ResolvedResource, check: ResolvedResourceCheck) {
  expect(operations.resourceType).toEqual(check.resourceType);
  expect(operations.resourceInstancePath).toEqual(check.resourceInstancePath);
  if (check.resourceName !== undefined) {
    expect(operations.resourceName).toEqual(check.resourceName);
  }
  if (check.operations.actions) {
    checkArmOperationsHas(operations.operations.actions, check.operations.actions);
  } else {
    expect(operations.operations.actions).toHaveLength(0);
  }
  if (check.operations.lists) {
    checkArmOperationsHas(operations.operations.lists, check.operations.lists);
  } else {
    expect(operations.operations.lists).toHaveLength(0);
  }
  if (check.operations.lifecycle) {
    if (check.operations.lifecycle.createOrUpdate) {
      checkArmOperationsHas(
        operations.operations.lifecycle.createOrUpdate,
        check.operations.lifecycle.createOrUpdate,
      );
    } else {
      expect(operations.operations.lifecycle.createOrUpdate).toBeUndefined();
    }
    if (check.operations.lifecycle.delete) {
      checkArmOperationsHas(
        operations.operations.lifecycle.delete,
        check.operations.lifecycle.delete,
      );
    } else {
      expect(operations.operations.lifecycle.delete).toBeUndefined();
    }
    if (check.operations.lifecycle.read) {
      checkArmOperationsHas(operations.operations.lifecycle.read, check.operations.lifecycle.read);
    } else {
      expect(operations.operations.lifecycle.read).toBeUndefined();
    }
    if (check.operations.lifecycle.update) {
      checkArmOperationsHas(
        operations.operations.lifecycle.update,
        check.operations.lifecycle.update,
      );
    } else {
      expect(operations.operations.lifecycle.update).toBeUndefined();
    }
    if (check.operations.lifecycle.checkExistence) {
      checkArmOperationsHas(
        operations.operations.lifecycle.checkExistence,
        check.operations.lifecycle.checkExistence,
      );
    } else {
      expect(operations.operations.lifecycle.checkExistence).toBeUndefined();
    }
  } else {
    expect(operations.operations.lifecycle).toEqual({});
  }
}

function getAllResourceOperations(resource: ResolvedResource): ArmResourceOperation[] {
  return [
    ...(resource.operations.lifecycle.read ?? []),
    ...(resource.operations.lifecycle.createOrUpdate ?? []),
    ...(resource.operations.lifecycle.update ?? []),
    ...(resource.operations.lifecycle.delete ?? []),
    ...(resource.operations.lifecycle.checkExistence ?? []),
    ...resource.operations.lists,
    ...resource.operations.actions,
    ...(resource.associatedOperations ?? []),
  ];
}

function expectResolvedResourceName(
  provider: ReturnType<typeof resolveArmResources>,
  typeName: string,
  resourceInstancePath: string,
  resourceName: string,
): ResolvedResource {
  const resources = provider.resources?.filter(
    (resource) =>
      resource.type.name === typeName && resource.resourceInstancePath === resourceInstancePath,
  );
  expect(resources).toHaveLength(1);
  const resource = resources![0];
  expect(resource.resourceName).toBe(resourceName);
  for (const operation of getAllResourceOperations(resource)) {
    expect(operation).toMatchObject({
      resourceName,
      resourceModelName: resourceName,
    });
  }
  return resource;
}

function expectResolvedResourceNames(
  provider: ReturnType<typeof resolveArmResources>,
  expectations: readonly (readonly [
    typeName: string,
    resourceInstancePath: string,
    resourceName: string,
  ])[],
): void {
  for (const expectation of expectations) {
    expectResolvedResourceName(provider, ...expectation);
  }
}

describe("unit tests for resource manager helpers", () => {
  describe("parseArmResourceInstancePath handles ARM resource IDs", () => {
    const cases: {
      title: string;
      path: string;
      expected: ResourcePathInfo;
    }[] = [
      {
        title: "tracked resource path",
        path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/foos/{fooName}",
        expected: {
          resourceType: {
            provider: "Microsoft.Test",
            types: ["foos"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/foos/{fooName}",
        },
      },
      {
        title: "extension resource path",
        path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/foos/{fooName}/providers/Microsoft.Bar/bars/{barName}",
        expected: {
          resourceType: {
            provider: "Microsoft.Bar",
            types: ["bars"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/foos/{fooName}/providers/Microsoft.Bar/bars/{barName}",
        },
      },
      {
        title: "singleton resource path",
        path: "/providers/Microsoft.Test/foos/default",
        expected: {
          resourceType: {
            provider: "Microsoft.Test",
            types: ["foos"],
          },
          resourceInstancePath: "/providers/Microsoft.Test/foos/default",
        },
      },
      {
        title: "singleton resource path with non-default literal name",
        path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/foos/current",
        expected: {
          resourceType: {
            provider: "Microsoft.Test",
            types: ["foos"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/foos/current",
        },
      },
      {
        title: "resource group resource path",
        path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}",
        expected: {
          resourceType: {
            provider: "Microsoft.Resources",
            types: ["resourceGroups"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}",
        },
      },
      {
        title: "subscription resource path",
        path: "/subscriptions/{subscriptionId}",
        expected: {
          resourceType: {
            provider: "Microsoft.Resources",
            types: ["subscriptions"],
          },
          resourceInstancePath: "/subscriptions/{subscriptionId}",
        },
      },
      {
        title: "generic resource id parameter",
        path: "/{resourceId}",
        expected: {
          resourceType: {
            provider: "",
            types: [],
          },
          resourceInstancePath: "/{resourceId}",
        },
      },
      {
        title: "handles paths with leading and trailing slashes",
        path: "/providers/Microsoft.Test/foos/default/",
        expected: {
          resourceType: {
            provider: "Microsoft.Test",
            types: ["foos"],
          },
          resourceInstancePath: "/providers/Microsoft.Test/foos/default",
        },
      },
      {
        title: "handles paths without leading and trailing slashes",
        path: "providers/Microsoft.Test/foos/default",
        expected: {
          resourceType: {
            provider: "Microsoft.Test",
            types: ["foos"],
          },
          resourceInstancePath: "/providers/Microsoft.Test/foos/default",
        },
      },
    ];
    for (const { title, path, expected } of cases) {
      it(`parses ${title} correctly`, () => {
        const result = parseArmResourceInstancePath(path);
        expect(result).toEqual(expected);
      });
    }

    const invalidCases: { title: string; path: string }[] = [
      {
        title: "list path",
        path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/foos",
      },
      {
        title: "action path",
        path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/foos/{fooName}/doSomething",
      },
      {
        title: "lifecycle operation path with no variables",
        path: "/subscriptions/resourceGroups/providers/Microsoft.Foo/andAnotherThing",
      },
      {
        title: "lifecycle operation path with no providers",
        path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/{providerName}/{resourceType}/{resourceName}/{childResourceType}/{childResourceName}/bars/{barName}/basses/drums/{actionName}/doSomething/{doSomethingElse}/andAnotherThing",
      },
    ];
    for (const { title, path } of invalidCases) {
      it(`returns undefined for ${title}`, () => {
        const result = parseArmResourceInstancePath(path);
        expect(result).toBeUndefined();
      });
    }
  });
  describe("isResourceOperationMatch matches operations over the same resource", () => {
    const cases: {
      title: string;
      source: {
        resourceType: ResourceType;
        resourceInstancePath: string;
        resourceNameIsExplicit?: boolean;
      };
      target: {
        resourceType: ResourceType;
        resourceInstancePath: string;
        resourceNameIsExplicit?: boolean;
      };
    }[] = [
      {
        title: "operations with default and parameterized names",
        source: {
          resourceType: {
            provider: "Microsoft.Bar",
            types: ["bars", "basses"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/{providerName}/{resourceType}/{resourceName}/{childResourceType}/{childResourceName}/providers/Microsoft.Bar/bars/{barName}/basses/{name}",
        },
        target: {
          resourceType: {
            provider: "Microsoft.Bar",
            types: ["bars", "basses"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/{providerName}/{resourceType}/{resourceName}/{childResourceType}/{childResourceName}/providers/Microsoft.Bar/bars/{barName}/basses/default",
        },
      },
      {
        title: "operations with different variable parameter names",
        source: {
          resourceType: {
            provider: "Microsoft.Bar",
            types: ["bars", "basses"],
          },
          resourceInstancePath:
            "/subscriptions/{subscription}/resourceGroups/{resourceGroup}/providers/{provider}/{resourceType}/{resourceName}/{childResourceType}/{childResourceName}/providers/Microsoft.Bar/bars/{bar}/basses/{name}",
        },
        target: {
          resourceType: {
            provider: "Microsoft.Bar",
            types: ["bars", "basses"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/{providerName}/{resourceType}/{resourceName}/{childResourceType}/{childResourceName}/providers/Microsoft.Bar/bars/{barName}/basses/default",
        },
      },
      {
        title: "operations with different static path capitalization",
        source: {
          resourceType: {
            provider: "Microsoft.Bar",
            types: ["bars", "basses"],
          },
          resourceInstancePath:
            "/Subscriptions/{subscriptionId}/resourcegroups/{resourceGroupName}/Providers/{providerName}/{resourceType}/{resourceName}/{childResourceType}/{childResourceName}/Providers/Microsoft.Bar/Bars/{barName}/Basses/{name}",
        },
        target: {
          resourceType: {
            provider: "Microsoft.Bar",
            types: ["bars", "basses"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/{providerName}/{resourceType}/{resourceName}/{childResourceType}/{childResourceName}/providers/Microsoft.Bar/bars/{barName}/basses/default",
        },
      },
      {
        title: "operations with different scopes but explicit resource names",
        source: {
          resourceType: {
            provider: "Microsoft.Foo",
            types: ["bars"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/providers/Microsoft.Foo/bars/{barName}",
          resourceNameIsExplicit: true,
        },
        target: {
          resourceType: {
            provider: "Microsoft.Foo",
            types: ["bars"],
          },
          resourceInstancePath: "/providers/Microsoft.Foo/bars/{barName}",
          resourceNameIsExplicit: true,
        },
      },
    ];
    for (const { title, source, target } of cases) {
      it(`matches ${title}`, () => {
        const result = isResourceOperationMatch(source, target);
        expect(result).toBe(true);
      });
    }
  });
  describe("isResourceOperationMatch does not match operations over different resources", () => {
    const cases: {
      title: string;
      source: {
        resourceType: ResourceType;
        resourceInstancePath: string;
        resourceName?: string;
        resourceNameIsExplicit?: boolean;
      };
      target: {
        resourceType: ResourceType;
        resourceInstancePath: string;
        resourceName?: string;
        resourceNameIsExplicit?: boolean;
      };
    }[] = [
      {
        title: "operations with different resource types",
        source: {
          resourceType: {
            provider: "Microsoft.Bar",
            types: ["bars"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Bar/bars/{barName}",
        },
        target: {
          resourceType: {
            provider: "Microsoft.Bar",
            types: ["basses"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Bar/basses/{bassName}",
        },
      },
      {
        title: "operations with different resource providers",
        source: {
          resourceType: {
            provider: "Microsoft.Bar",
            types: ["bars"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Bar/bars/{barName}",
        },
        target: {
          resourceType: {
            provider: "Microsoft.Foo",
            types: ["bars"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Foo/bars/{barName}",
        },
      },
      {
        title: "operations with different resource names",
        source: {
          resourceType: {
            provider: "Microsoft.Bar",
            types: ["bars"],
          },
          resourceInstancePath:
            "/subs/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Bar/bars/{barName}",
          resourceName: "Bar",
        },
        target: {
          resourceType: {
            provider: "Microsoft.Bar",
            types: ["bars"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Bar/bars/{barName}",
          resourceName: "NotBar",
        },
      },
      {
        title: "operations with different scopes (subscription vs tenant) and no explicit name",
        source: {
          resourceType: {
            provider: "Microsoft.Foo",
            types: ["bars"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/providers/Microsoft.Foo/bars/{barName}",
          resourceName: "Bars",
        },
        target: {
          resourceType: {
            provider: "Microsoft.Foo",
            types: ["bars"],
          },
          resourceInstancePath: "/providers/Microsoft.Foo/bars/{barName}",
          resourceName: "Bars",
        },
      },
      {
        title:
          "operations with different scopes (resource group vs subscription) and no explicit name",
        source: {
          resourceType: {
            provider: "Microsoft.Foo",
            types: ["bars"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/Providers/Microsoft.Foo/bars/{barName}",
          resourceName: "Bars",
        },
        target: {
          resourceType: {
            provider: "Microsoft.Foo",
            types: ["bars"],
          },
          resourceInstancePath:
            "/subscriptions/{subscriptionId}/Providers/Microsoft.Foo/bars/{barName}",
          resourceName: "Bars",
        },
      },
    ];
    for (const { title, source, target } of cases) {
      it(`does not match ${title}`, () => {
        const result = isResourceOperationMatch(source, target);
        expect(result).toBe(false);
      });
    }
  });
});
describe("end-to-end tests for resource manager helpers", () => {
  it.each([
    { description: "same path", parentName: "{eventId}", expectedName: "subscription" },
    {
      description: "different parameter names",
      parentName: "{trackingId}",
      expectedName: "subscription",
    },
    { description: "no same-scope parent", parentName: undefined, expectedName: undefined },
    {
      description: "different literal parent name",
      parentName: "current",
      expectedName: undefined,
    },
  ])(
    "resolves a nested resource's parent at the same scope: $description",
    async ({ parentName, expectedName }) => {
      const parentParameter = parentName?.startsWith("{")
        ? `, @path ${parentName.slice(1, -1)}: string`
        : "";
      const { program } = await Tester.compile(`
        @armProviderNamespace namespace Microsoft.Test;
        @subscriptionResource
        model Event is ProxyResource<{}> { ...ResourceNameParameter<Event>; }
        @parentResource(Event)
        model ImpactedResource is ProxyResource<{}> { ...ResourceNameParameter<ImpactedResource>; }

        interface Events {
          @route("/providers/Microsoft.Test/events/{eventId}") @get @armResourceRead(Event)
          op tenant(@path eventId: string): Event;
          ${
            parentName
              ? `@route("/subscriptions/{subscriptionId}/providers/Microsoft.Test/events/${parentName}")
                 @get @armResourceRead(Event)
                 op subscription(@path subscriptionId: string${parentParameter}): Event;`
              : ""
          }
        }
        interface ImpactedResources {
          @route("/subscriptions/{subscriptionId}/providers/Microsoft.Test/events/{eventId}/impactedResources/{impactedId}")
          @get @armResourceRead(ImpactedResource)
          op get(@path subscriptionId: string, @path eventId: string, @path impactedId: string): ImpactedResource;
        }
      `);
      const resources = resolveArmResources(program).resources!;
      const child = resources.find((r) => r.type.name === "ImpactedResource" && r.parent);
      ok(child);
      expect(child.parent?.resourceInstancePath).toBe(
        `/subscriptions/{subscriptionId}/providers/Microsoft.Test/events/${expectedName ? parentName : "{eventId}"}`,
      );
      expect(child.scope).toBe("Subscription");
      expect(child.parent?.operations.lifecycle.read?.[0].name).toBe(expectedName);
    },
  );
  it("presents every resolved resource as tracked or proxy", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

model Parent is TrackedResource<{}> {
  ...ResourceNameParameter<Parent>;
}

@parentResource(Parent)
model Child is ProxyResource<{}> {
  ...ResourceNameParameter<Child>;
}

model ExtensionWidget is ExtensionResource<{}> {
  ...ResourceNameParameter<ExtensionWidget>;
}

model PrivateLinkResource is PrivateLink;
alias PrivateLinkOperations = PrivateLinks<PrivateLinkResource>;

@armResourceOperations
interface Parents {
  get is ArmResourceRead<Parent>;
  getPrivateLink is PrivateLinkOperations.Read<Parent>;
}

@armResourceOperations
interface Children {
  get is ArmResourceRead<Child>;
}

@armResourceOperations
interface ExtensionWidgets {
  get is Extension.Read<Extension.Subscription, ExtensionWidget>;
}
`);

    for (const provider of [
      resolveArmResources(program),
      resolveArmResources(program, { nameResolver: () => undefined }),
    ]) {
      const resources = provider.resources;
      ok(resources);
      expect(resources.every((resource) => ["Tracked", "Proxy"].includes(resource.kind))).toBe(
        true,
      );
      expect(resources.find((resource) => resource.type.name === "Parent")?.kind).toBe("Tracked");
      for (const typeName of ["Child", "ExtensionWidget", "PrivateLinkResource"]) {
        expect(resources.find((resource) => resource.type.name === typeName)?.kind).toBe("Proxy");
      }
    }
  });

  it("preserves the complete legacy provider view when returning the cached result", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

model Parent is TrackedResource<{}> {
  ...ResourceNameParameter<Parent>;
}

@parentResource(Parent)
model Child is ProxyResource<{}> {
  ...ResourceNameParameter<Child>;
}

@armResourceOperations
interface Parents {
  get is ArmResourceRead<Parent>;
}

@armResourceOperations
interface Children {
  get is ArmResourceRead<Child>;
  createOrUpdate is ArmResourceCreateOrReplaceSync<Child>;
}
`);

    const first = resolveArmResources(program);
    const second = resolveArmResources(program);

    expect(second).toBe(first);
    expect(
      first.resources?.map((resource) => ({
        name: resource.resourceName,
        type: resource.type.name,
        resourceType: resource.resourceType,
        path: resource.resourceInstancePath,
        parent: resource.parent?.resourceName,
        scope: typeof resource.scope === "string" ? resource.scope : resource.scope?.resourceName,
        lifecycle: Object.fromEntries(
          Object.entries(resource.operations.lifecycle).map(([kind, operations]) => [
            kind,
            operations?.map((operation) => ({
              group: operation.operationGroup,
              name: operation.name,
              path: operation.path,
            })),
          ]),
        ),
      })),
    ).toEqual([
      {
        name: "Parent",
        type: "Parent",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["parents"],
        },
        path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/parents/{parentName}",
        parent: undefined,
        scope: "ResourceGroup",
        lifecycle: {
          read: [
            {
              group: "Parents",
              name: "get",
              path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/parents/{parentName}",
            },
          ],
          createOrUpdate: undefined,
          update: undefined,
          delete: undefined,
          checkExistence: undefined,
        },
      },
      {
        name: "Child",
        type: "Child",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["parents", "children"],
        },
        path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/parents/{parentName}/children/{childName}",
        parent: "Parent",
        scope: "ResourceGroup",
        lifecycle: {
          read: [
            {
              group: "Children",
              name: "get",
              path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/parents/{parentName}/children/{childName}",
            },
          ],
          createOrUpdate: [
            {
              group: "Children",
              name: "createOrUpdate",
              path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/parents/{parentName}/children/{childName}",
            },
          ],
          update: undefined,
          delete: undefined,
          checkExistence: undefined,
        },
      },
    ]);
    expect(
      first.providerOperations?.map((operation) => ({
        group: operation.operationGroup,
        name: operation.name,
        path: operation.path,
      })),
    ).toEqual([
      {
        group: "Operations",
        name: "list",
        path: "/providers/Microsoft.ContosoProviderHub/operations",
      },
    ]);
  }, 30_000);

  it("resolves resources and operations for a selected API version", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
@versioned(Versions)
namespace Microsoft.ContosoProviderHub;

enum Versions {
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v1: "2024-01-01",
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v2: "2025-01-01",
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v3: "2026-01-01",
}

@renamedFrom(Versions.v2, "OldWidget")
model Widget is TrackedResource<WidgetProperties> {
  ...ResourceNameParameter<Widget>;
}

model WidgetProperties {
  @typeChangedFrom(Versions.v2, string)
  value: int32;

  @added(Versions.v2)
  currentOnly?: string;

  @madeOptional(Versions.v3)
  flexible?: string;
}

@added(Versions.v2)
model Gadget is ProxyResource<{}> {
  ...ResourceNameParameter<Gadget>;
}

@added(Versions.v2)
@removed(Versions.v3)
model Temporary is ProxyResource<{}> {
  ...ResourceNameParameter<Temporary>;
}

interface Operations extends Azure.ResourceManager.Operations {}

@added(Versions.v2)
@providerOperation
@route("/providers/Microsoft.ContosoProviderHub/health")
@get op health(): string;

@added(Versions.v2)
@route("/providers/Microsoft.ContosoProviderHub/status")
interface ProviderStatus {
  @returnTypeChangedFrom(Versions.v3, string)
  @get status(): int32;
}

@renamedFrom(Versions.v2, "OldWidgets")
@armResourceOperations
interface Widgets {
  @renamedFrom(Versions.v2, "fetch")
  get is ArmResourceRead<Widget>;

  @added(Versions.v2)
  createOrUpdate is ArmResourceCreateOrReplaceSync<Widget>;

  @added(Versions.v2)
  @removed(Versions.v3)
  update is ArmResourcePatchSync<Widget, WidgetProperties>;
}

@added(Versions.v2)
@armResourceOperations
interface Gadgets {
  get is ArmResourceRead<Gadget>;
}

@added(Versions.v2)
@removed(Versions.v3)
@armResourceOperations
interface Temporaries {
  get is ArmResourceRead<Temporary>;
}
`);

    const legacyBeforeProjection = resolveArmResources(program);
    const v1 = resolveArmResources(program, { version: "2024-01-01" });
    const repeatedV1 = resolveArmResources(program, { version: "2024-01-01" });
    const namedV1 = resolveArmResources(program, {
      version: "2024-01-01",
      nameResolver: ({ kind, defaultName }) => {
        switch (kind) {
          case "resource-model":
          case "operation-group":
            return `Client${defaultName}`;
          case "operation":
            return `client${defaultName}`;
          case "resource":
            return undefined;
        }
      },
    });
    const differentlyNamedV1 = resolveArmResources(program, {
      version: "2024-01-01",
      nameResolver: ({ kind, defaultName }) =>
        kind === "resource" ? `Other${defaultName}` : undefined,
    });
    const v2 = resolveArmResources(program, { version: "2025-01-01" });
    const v3 = resolveArmResources(program, { version: "2026-01-01" });

    expect(repeatedV1).toBe(v1);
    expect(namedV1).not.toBe(v1);
    expect(namedV1.resources?.[0].resourceName).toBe("ClientOldWidget");
    expect(namedV1.resources?.[0].operations.lifecycle.read?.[0]).toMatchObject({
      name: "clientfetch",
      operationGroup: "ClientOldWidgets",
      resourceName: "ClientOldWidget",
    });
    expect(differentlyNamedV1.resources?.[0].resourceName).toBe("OtherOldWidget");
    expect(v1.resources).toHaveLength(1);
    const oldWidget = v1.resources![0];
    expect(oldWidget.type.name).toBe("OldWidget");
    expect(oldWidget.resourceName).toBe("OldWidget");
    expect(oldWidget.operations.lifecycle.read?.[0]).toMatchObject({
      name: "fetch",
      operationGroup: "OldWidgets",
    });
    expect(oldWidget.operations.lifecycle.createOrUpdate).toBeUndefined();
    expect(v1.providerOperations?.map((x) => x.name)).not.toContain("status");
    expect(v1.providerOperations?.map((x) => x.name)).not.toContain("health");

    const oldWidgetRealm = unsafe_Realm.realmForType.get(oldWidget.type);
    expect(oldWidgetRealm).toBeDefined();
    expect(unsafe_Realm.realmForType.get(repeatedV1.resources![0].type)).toBe(oldWidgetRealm);

    const oldProperties = oldWidget.type.properties.get("properties")?.type;
    ok(oldProperties?.kind === "Model");
    expect(oldProperties.properties.has("currentOnly")).toBe(false);
    expect(oldProperties.properties.get("value")?.type).toMatchObject({
      kind: "Scalar",
      name: "string",
    });

    expect(v2.resources?.map((x) => x.type.name).sort()).toEqual(["Gadget", "Temporary", "Widget"]);
    const widget = v2.resources!.find((x) => x.type.name === "Widget");
    ok(widget);
    expect(widget.operations.lifecycle.read?.[0]).toMatchObject({
      name: "get",
      operationGroup: "Widgets",
    });
    expect(widget.operations.lifecycle.createOrUpdate).toHaveLength(1);
    expect(widget.operations.lifecycle.update).toHaveLength(1);
    expect(v2.providerOperations?.map((x) => x.name)).toContain("status");
    expect(v2.providerOperations?.find((x) => x.name === "health")).toMatchObject({
      operationGroup: "ContosoProviderHub",
      kind: "other",
    });
    expect(
      v2.providerOperations?.find((x) => x.name === "status")?.operation.returnType,
    ).toMatchObject({
      kind: "Scalar",
      name: "string",
    });

    const currentProperties = widget.type.properties.get("properties")?.type;
    ok(currentProperties?.kind === "Model");
    expect(currentProperties.properties.has("currentOnly")).toBe(true);
    expect(currentProperties.properties.get("value")?.type).toMatchObject({
      kind: "Scalar",
      name: "int32",
    });
    expect(currentProperties.properties.get("flexible")?.optional).toBe(false);

    expect(v3.resources?.map((x) => x.type.name).sort()).toEqual(["Gadget", "Widget"]);
    const latestWidget = v3.resources!.find((x) => x.type.name === "Widget");
    ok(latestWidget);
    expect(latestWidget.operations.lifecycle.update).toBeUndefined();
    const latestProperties = latestWidget.type.properties.get("properties")?.type;
    ok(latestProperties?.kind === "Model");
    expect(latestProperties.properties.get("flexible")?.optional).toBe(true);
    expect(
      v3.providerOperations?.find((x) => x.name === "status")?.operation.returnType,
    ).toMatchObject({
      kind: "Scalar",
      name: "int32",
    });

    const legacy = resolveArmResources(program);
    expect(legacy).toBe(legacyBeforeProjection);
    expect(legacy.resources?.map((x) => x.type.name).sort()).toEqual([
      "Gadget",
      "Temporary",
      "Widget",
    ]);
    expect(legacy.resources?.some((x) => unsafe_Realm.realmForType.has(x.type))).toBe(false);
  }, 30_000);

  it("resolves selected versions from multiple ARM service namespaces", async () => {
    const { program } = await Tester.compile(multiServiceVersionedSpec);
    const armServices = listServices(program).filter(
      ({ type }) => getArmProviderNamespace(program, type) !== undefined,
    );
    expect(armServices.map(({ type }) => getNamespaceFullName(type))).toEqual([
      "Compute",
      "ComputeDisk",
      "ComputeGallery",
    ]);

    const latestSelections = armServices.map(({ type: namespace }) => {
      const version = getAllVersions(program, namespace)?.at(-1);
      ok(version);
      return { namespace, version };
    });
    const latest = resolveArmResources(program, { serviceVersions: latestSelections });
    expect(latest.resources?.map((resource) => resource.type.name).sort()).toEqual([
      "CapacityReservation",
      "Disk",
      "Gallery",
      "Snapshot",
      "VirtualMachine",
      "VirtualMachineExtension",
    ]);
    expect(latest.providerOperations?.map((operation) => operation.name)).toEqual(["status"]);

    const [compute, computeDisk, computeGallery] = armServices.map(({ type }) => type);
    const computeV1 = getAllVersions(program, compute)?.[0];
    const diskV2 = getAllVersions(program, computeDisk)?.[1];
    const galleryV1 = getAllVersions(program, computeGallery)?.[0];
    ok(computeV1);
    ok(diskV2);
    ok(galleryV1);

    const mixed = resolveArmResources(program, {
      serviceVersions: [
        { namespace: compute, version: computeV1 },
        { namespace: computeDisk, version: diskV2 },
        { namespace: computeGallery, version: galleryV1 },
      ],
    });
    expect(
      mixed.resources?.map((resource) => getNamespaceFullName(resource.type.namespace!)),
    ).toEqual(["Compute", "Compute", "ComputeDisk", "ComputeDisk", "ComputeGallery"]);
    expect(
      mixed.resources
        ?.filter((resource) => getNamespaceFullName(resource.type.namespace!) === "Compute")
        .map((resource) => resource.type.name)
        .sort(),
    ).toEqual(["OldVirtualMachine", "VirtualMachineExtension"]);
    expect(
      mixed.resources
        ?.filter((resource) => getNamespaceFullName(resource.type.namespace!) === "ComputeDisk")
        .map((resource) => resource.type.name)
        .sort(),
    ).toEqual(["Disk", "Snapshot"]);
    expect(mixed.providerOperations).toEqual([]);
    expect(mixed.resources?.every((resource) => unsafe_Realm.realmForType.has(resource.type))).toBe(
      true,
    );

    const extension = mixed.resources?.find(
      (resource) => resource.type.name === "VirtualMachineExtension",
    );
    ok(extension?.parent);
    expect(mixed.resources).toContain(extension.parent);
    expect(extension.parent.type.name).toBe("OldVirtualMachine");

    const gallery = mixed.resources?.find((resource) => resource.type.name === "Gallery");
    const galleryProperties = gallery?.type.properties.get("properties")?.type;
    ok(galleryProperties?.kind === "Model");
    expect(galleryProperties.properties.get("value")?.type).toMatchObject({
      kind: "Scalar",
      name: "string",
    });

    const galleryOnly = resolveArmResources(program, {
      serviceVersions: [{ namespace: computeGallery, version: galleryV1 }],
    });
    expect(galleryOnly.resources?.map((resource) => resource.type.name)).toEqual(["Gallery"]);
    expect(galleryOnly.providerOperations).toEqual([]);
  }, 30_000);

  it("customizes names with each selected service version", async () => {
    const { program } = await Tester.compile(multiServiceVersionedSpec);
    const selections = listServices(program)
      .filter(({ type }) => getArmProviderNamespace(program, type) !== undefined)
      .map(({ type: namespace }) => {
        const version = getAllVersions(program, namespace)?.at(-1);
        ok(version);
        return { namespace, version };
      });
    const baseline = resolveArmResources(program, { serviceVersions: selections });
    const requests = new Set<string>();
    const named = resolveArmResources(program, {
      serviceVersions: selections,
      nameResolver: ({ kind, type, version, defaultName }) => {
        const namespace =
          type?.namespace === undefined ? "synthetic" : getNamespaceFullName(type.namespace);
        requests.add(`${namespace}:${version}:${kind}`);
        switch (kind) {
          case "resource-model":
          case "operation-group":
            return `Client${defaultName}`;
          case "operation":
            return `client${defaultName}`;
          case "resource":
            return undefined;
        }
      },
    });

    expect(
      named.resources?.find((resource) => resource.type.name === "VirtualMachine"),
    ).toMatchObject({
      resourceName: "ClientVirtualMachine",
    });
    expect(named.resources?.find((resource) => resource.type.name === "Disk")).toMatchObject({
      resourceName: "ClientDisk",
    });
    expect(named.resources?.find((resource) => resource.type.name === "Gallery")).toMatchObject({
      resourceName: "ClientGallery",
    });
    expect(requests).toContain("Compute:2025-04-01:resource-model");
    expect(requests).toContain("Compute:2025-04-01:operation");
    expect(requests).toContain("Compute:2025-04-01:operation-group");
    expect(requests).toContain("ComputeDisk:2025-01-02:resource-model");
    expect(requests).toContain("ComputeGallery:2025-03-03:resource-model");
    expect(
      named.resources?.map((resource) => ({
        path: resource.resourceInstancePath,
        type: resource.resourceType,
      })),
    ).toEqual(
      baseline.resources?.map((resource) => ({
        path: resource.resourceInstancePath,
        type: resource.resourceType,
      })),
    );
  }, 30_000);

  it("reports invalid multi-service selections atomically", async () => {
    const { program } = await Tester.compile(multiServiceVersionedSpec);
    const services = new Map(
      listServices(program).map(({ type }) => [getNamespaceFullName(type), type]),
    );
    const compute = services.get("Compute");
    const computeDisk = services.get("ComputeDisk");
    const utility = services.get("Utility");
    ok(compute);
    ok(computeDisk);
    ok(utility);
    const computeV2 = getAllVersions(program, compute)?.[1];
    const diskV2 = getAllVersions(program, computeDisk)?.[1];
    const utilityV1 = getAllVersions(program, utility)?.[0];
    ok(computeV2);
    ok(diskV2);
    ok(utilityV1);

    expect(resolveArmResources(program, { serviceVersions: [] })).toEqual({});
    expect(
      resolveArmResources(program, {
        serviceVersions: [
          { namespace: compute, version: computeV2 },
          { namespace: compute, version: computeV2 },
        ],
      }),
    ).toEqual({});
    expect(
      resolveArmResources(program, {
        serviceVersions: [
          { namespace: compute, version: computeV2 },
          { namespace: utility, version: utilityV1 },
        ],
      }),
    ).toEqual({});
    expect(
      resolveArmResources(program, {
        serviceVersions: [{ namespace: compute, version: diskV2 }],
      }),
    ).toEqual({});
    expect(
      resolveArmResources(program, {
        serviceVersions: [{ namespace: compute, version: { ...computeV2 } as Version }],
      }),
    ).toEqual({});

    expectDiagnostics(program.diagnostics, [
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-service-versions-empty",
        message: "At least one ARM service version must be selected.",
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-service-duplicate",
        message: "ARM service namespace 'Compute' was selected more than once.",
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-service-not-arm",
        message: "Namespace 'Utility' is not an ARM provider service.",
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-service-version-mismatch",
        message:
          "API version '2025-01-02' belongs to namespace 'ComputeDisk', not selected namespace 'Compute'.",
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-service-version-invalid",
        message: "API version '2025-04-01' is not registered for ARM service namespace 'Compute'.",
      },
    ]);
  }, 30_000);

  it("reports invalid selected API versions", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
@versioned(Versions)
namespace Microsoft.ContosoProviderHub;

enum Versions {
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v1: "2024-01-01",
}

model Widget is TrackedResource<{}> {
  ...ResourceNameParameter<Widget>;
}

@armResourceOperations
interface Widgets {
  get is ArmResourceRead<Widget>;
}
`);

    expect(resolveArmResources(program, { version: "2099-01-01" })).toEqual({});
    expectDiagnostics(program.diagnostics, {
      code: "@azure-tools/typespec-azure-resource-manager/arm-resource-version-not-found",
      message: "API version '2099-01-01' was not found. Available versions: 2024-01-01.",
    });
  });

  it("reports a selected API version for a transiently versioned service", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

model Widget is TrackedResource<{}> {
  ...ResourceNameParameter<Widget>;
}

@armResourceOperations
interface Widgets {
  get is ArmResourceRead<Widget>;
}
`);

    expect(resolveArmResources(program, { version: "2024-01-01" })).toEqual({});
    expectDiagnostics(program.diagnostics, {
      code: "@azure-tools/typespec-azure-resource-manager/arm-resource-version-transient",
      message:
        "API version '2024-01-01' cannot be selected because the ARM service uses transient versioning.",
    });
  });

  it("customizes logical names without mutating the cached provider", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

model Parent is TrackedResource<{}> {
  ...ResourceNameParameter<Parent>;
}

@parentResource(Parent)
model Child is ProxyResource<{}> {
  ...ResourceNameParameter<Child>;
}

@armResourceOperations
interface Children {
  get is ArmResourceRead<Child>;
  createOrUpdate is ArmResourceCreateOrReplaceSync<Child>;
}
`);

    const original = resolveArmResources(program);
    const requests: Array<{
      kind: string;
      defaultName: string;
      typeName?: string;
      resourceModel?: string;
      resourceType?: string;
      resourceInstancePath?: string;
    }> = [];
    const named = resolveArmResources(program, {
      nameResolver: (request) => {
        requests.push({
          kind: request.kind,
          defaultName: request.defaultName,
          typeName: request.type?.name,
          resourceModel: request.resourceModel?.name,
          resourceType: request.resourceType,
          resourceInstancePath: request.resourceInstancePath,
        });
        switch (request.kind) {
          case "resource-model":
            return undefined;
          case "resource":
            return `Client${request.defaultName}`;
          case "operation":
            return `client${request.defaultName}`;
          case "operation-group":
            return `Client${request.defaultName}`;
        }
      },
    });

    expect(named).not.toBe(original);
    const child = named.resources?.find((x) => x.type.name === "Child");
    ok(child);
    expect(child.resourceName).toBe("ClientChild");
    expect(child.operations.lifecycle.read?.[0]).toMatchObject({
      name: "clientget",
      operationGroup: "ClientChildren",
      resourceName: "ClientChild",
      resourceModelName: "ClientChild",
    });

    const syntheticParent = named.resources?.find(
      (x) => x.resourceType.types.join("/") === "parents",
    );
    ok(syntheticParent);
    expect(syntheticParent.resourceName).toBe("ClientParent");
    expect(requests).toContainEqual({
      kind: "resource",
      defaultName: "Parent",
      typeName: undefined,
      resourceModel: undefined,
      resourceType: "Microsoft.ContosoProviderHub/parents",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/parents/{parentName}",
    });

    expect(requests).toContainEqual({
      kind: "resource-model",
      defaultName: "Child",
      typeName: "Child",
      resourceModel: undefined,
      resourceType: "Microsoft.ContosoProviderHub/parents/children",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/parents/{parentName}/children/{childName}",
    });
    expect(requests).toContainEqual({
      kind: "resource",
      defaultName: "Child",
      typeName: "Child",
      resourceModel: undefined,
      resourceType: "Microsoft.ContosoProviderHub/parents/children",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/parents/{parentName}/children/{childName}",
    });
    expect(requests).toContainEqual({
      kind: "operation",
      defaultName: "get",
      typeName: "get",
      resourceModel: "Child",
      resourceType: "Microsoft.ContosoProviderHub/parents/children",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/parents/{parentName}/children/{childName}",
    });
    expect(requests).toContainEqual({
      kind: "operation-group",
      defaultName: "Children",
      typeName: "Children",
      resourceModel: "Child",
      resourceType: "Microsoft.ContosoProviderHub/parents/children",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/parents/{parentName}/children/{childName}",
    });

    expect(resolveArmResources(program)).toBe(original);
    expect(original.resources?.find((x) => x.type.name === "Child")?.resourceName).toBe("Child");
    expect(
      original.resources?.find((x) => x.type.name === "Child")?.operations.lifecycle.read?.[0],
    ).toMatchObject({
      name: "get",
      operationGroup: "Children",
      resourceName: "Child",
      resourceModelName: "Child",
    });
  }, 30_000);

  it("applies resource-name precedence to standard and legacy resources", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

@subscriptionResource
model DefaultStandard is ProxyResource<{}> {
  ...ResourceNameParameter<DefaultStandard, SegmentName = "defaultStandards">;
}

@armResourceOperations
interface DefaultStandards {
  get is ArmResourceRead<DefaultStandard>;
}

@subscriptionResource
model ExplicitStandard is ProxyResource<{}> {
  ...ResourceNameParameter<ExplicitStandard, SegmentName = "explicitStandards">;
}

@armResourceOperations
interface ExplicitStandards {
  @armResourceRead(ExplicitStandard, "ExplicitStandardName")
  get is ArmResourceRead<ExplicitStandard>;
}

@subscriptionResource
model DefaultLegacy is ProxyResource<{}> {
  ...ResourceNameParameter<DefaultLegacy>;
}

alias DefaultLegacyOperations = Azure.ResourceManager.Legacy.LegacyOperations<
  {
    ...ApiVersionParameter;
    ...SubscriptionIdParameter;
    ...Azure.ResourceManager.Legacy.Provider;
  },
  {
    @segment("defaultLegacies")
    @key
    @TypeSpec.Http.path
    defaultLegacyName: string;
  }
>;

@armResourceOperations
interface DefaultLegacies {
  get is DefaultLegacyOperations.Read<DefaultLegacy>;
}

@subscriptionResource
model ExplicitLegacy is ProxyResource<{}> {
  ...ResourceNameParameter<ExplicitLegacy>;
}

alias ExplicitLegacyOperations = Azure.ResourceManager.Legacy.LegacyOperations<
  {
    ...ApiVersionParameter;
    ...SubscriptionIdParameter;
    ...Azure.ResourceManager.Legacy.Provider;
  },
  {
    @segment("explicitLegacies")
    @key
    @TypeSpec.Http.path
    explicitLegacyName: string;
  },
  ResourceName = "ExplicitLegacyName"
>;

@armResourceOperations
interface ExplicitLegacies {
  get is ExplicitLegacyOperations.Read<ExplicitLegacy>;
}
`);

    const paths = {
      defaultStandard:
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/defaultStandards/{defaultStandardName}",
      explicitStandard:
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/explicitStandards/{explicitStandardName}",
      defaultLegacy:
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/defaultLegacies/{defaultLegacyName}",
      explicitLegacy:
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/explicitLegacies/{explicitLegacyName}",
    };
    const baseline = resolveArmResources(program);
    expectResolvedResourceNames(baseline, [
      ["DefaultStandard", paths.defaultStandard, "DefaultStandard"],
      ["ExplicitStandard", paths.explicitStandard, "ExplicitStandardName"],
      ["DefaultLegacy", paths.defaultLegacy, "DefaultLegacies"],
      ["ExplicitLegacy", paths.explicitLegacy, "ExplicitLegacyName"],
    ]);

    const modelNames = resolveArmResources(program, {
      nameResolver: ({ kind, type }) => {
        if (kind === "resource-model") return `Client${type.name}`;
        return undefined;
      },
    });
    expectResolvedResourceNames(modelNames, [
      ["DefaultStandard", paths.defaultStandard, "ClientDefaultStandard"],
      ["ExplicitStandard", paths.explicitStandard, "ExplicitStandardName"],
      ["DefaultLegacy", paths.defaultLegacy, "DefaultLegacies"],
      ["ExplicitLegacy", paths.explicitLegacy, "ExplicitLegacyName"],
    ]);

    const finalNames = resolveArmResources(program, {
      nameResolver: ({ kind, type }) => {
        if (kind === "resource-model") return `Client${type.name}`;
        if (kind === "resource") return `Resolved${type?.name}`;
        return undefined;
      },
    });
    for (const [typeName, path] of Object.entries({
      DefaultStandard: paths.defaultStandard,
      ExplicitStandard: paths.explicitStandard,
      DefaultLegacy: paths.defaultLegacy,
      ExplicitLegacy: paths.explicitLegacy,
    })) {
      expectResolvedResourceName(finalNames, typeName, path, `Resolved${typeName}`);
    }
  }, 30_000);

  it("applies resource-name precedence to standard and legacy extension resources", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

model VirtualMachine is Extension.ExternalResource<
  "Microsoft.Compute",
  "virtualMachines",
  "vmName"
>;

model DefaultExtension is ExtensionResource<{}> {
  ...ResourceNameParameter<DefaultExtension, SegmentName = "defaultExtensions">;
}

model ExplicitExtension is ExtensionResource<{}> {
  ...ResourceNameParameter<ExplicitExtension, SegmentName = "explicitExtensions">;
}

@armResourceOperations
interface DefaultExtensions {
  get is Extension.Read<VirtualMachine, DefaultExtension>;
}

@armResourceOperations
interface SubscriptionExtensions {
  get is Extension.Read<Extension.Subscription, DefaultExtension>;
}

@armResourceOperations
interface ExplicitExtensions {
  get is Extension.Read<
    VirtualMachine,
    ExplicitExtension,
    OverrideResourceName = "ExplicitExtensionName"
  >;
}

model DefaultLegacyExtension is ExtensionResource<{}> {
  ...ResourceNameParameter<
    DefaultLegacyExtension,
    SegmentName = "defaultLegacyExtensions"
  >;
}

alias DefaultLegacyExtensionOperations = Azure.ResourceManager.Legacy.ExtensionOperations<
  {
    @TypeSpec.Http.path
    @key
    scope: string;
  },
  {
    ...Extension.ExtensionProviderNamespace<DefaultLegacyExtension>;
    ...ParentKeysOf<DefaultLegacyExtension>;
  },
  {
    ...Extension.ExtensionProviderNamespace<DefaultLegacyExtension>;
    ...KeysOf<DefaultLegacyExtension>;
  }
>;

@armResourceOperations
interface DefaultLegacyExtensions {
  get is DefaultLegacyExtensionOperations.Read<DefaultLegacyExtension>;
}

model ExplicitLegacyExtension is ExtensionResource<{}> {
  ...ResourceNameParameter<
    ExplicitLegacyExtension,
    SegmentName = "explicitLegacyExtensions"
  >;
}

alias ExplicitLegacyExtensionOperations = Azure.ResourceManager.Legacy.ExtensionOperations<
  {
    @TypeSpec.Http.path
    @key
    scope: string;
  },
  {
    ...Extension.ExtensionProviderNamespace<ExplicitLegacyExtension>;
    ...ParentKeysOf<ExplicitLegacyExtension>;
  },
  {
    ...Extension.ExtensionProviderNamespace<ExplicitLegacyExtension>;
    ...KeysOf<ExplicitLegacyExtension>;
  },
  ResourceName = "ExplicitLegacyExtensionName"
>;

@armResourceOperations
interface ExplicitLegacyExtensions {
  get is ExplicitLegacyExtensionOperations.Read<ExplicitLegacyExtension>;
}
`);

    const paths = {
      defaultExtension:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Compute/virtualMachines/{vmName}/providers/Microsoft.ContosoProviderHub/defaultExtensions/{defaultExtensionName}",
      explicitExtension:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Compute/virtualMachines/{vmName}/providers/Microsoft.ContosoProviderHub/explicitExtensions/{explicitExtensionName}",
      subscriptionExtension:
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/defaultExtensions/{defaultExtensionName}",
      defaultLegacyExtension:
        "/{scope}/providers/Microsoft.ContosoProviderHub/defaultLegacyExtensions/{defaultLegacyExtensionName}",
      explicitLegacyExtension:
        "/{scope}/providers/Microsoft.ContosoProviderHub/explicitLegacyExtensions/{explicitLegacyExtensionName}",
    };
    const baseline = resolveArmResources(program);
    expectResolvedResourceNames(baseline, [
      ["DefaultExtension", paths.defaultExtension, "VirtualMachineDefaultExtension"],
      ["DefaultExtension", paths.subscriptionExtension, "SubscriptionDefaultExtension"],
      ["ExplicitExtension", paths.explicitExtension, "ExplicitExtensionName"],
      ["DefaultLegacyExtension", paths.defaultLegacyExtension, "DefaultLegacyExtension"],
      ["ExplicitLegacyExtension", paths.explicitLegacyExtension, "ExplicitLegacyExtensionName"],
    ]);

    const modelNames = resolveArmResources(program, {
      nameResolver: ({ kind, type }) => {
        if (kind !== "resource-model") return undefined;
        if (type.name === "VirtualMachine") return "ComputeVm";
        if (type.name === "Subscription") return "ClientSubscription";
        if (type.name === "DefaultExtension") return "ClientExtension";
        if (type.name === "DefaultLegacyExtension") return "ClientLegacyExtension";
        return undefined;
      },
    });
    expectResolvedResourceNames(modelNames, [
      ["DefaultExtension", paths.defaultExtension, "ComputeVmClientExtension"],
      ["DefaultExtension", paths.subscriptionExtension, "ClientSubscriptionClientExtension"],
      ["ExplicitExtension", paths.explicitExtension, "ExplicitExtensionName"],
      ["DefaultLegacyExtension", paths.defaultLegacyExtension, "ClientLegacyExtension"],
      ["ExplicitLegacyExtension", paths.explicitLegacyExtension, "ExplicitLegacyExtensionName"],
    ]);

    const finalNames = resolveArmResources(program, {
      nameResolver: ({ kind, resourceInstancePath, type }) => {
        if (kind === "resource-model") {
          if (type.name === "VirtualMachine") return "ComputeVm";
          if (type.name === "Subscription") return "ClientSubscription";
          if (type.name === "DefaultExtension") return "ClientExtension";
          if (type.name === "DefaultLegacyExtension") return "ClientLegacyExtension";
        }
        if (kind === "resource" && type?.name === "DefaultExtension") {
          return resourceInstancePath === paths.defaultExtension
            ? "ResolvedDefaultExtension"
            : undefined;
        }
        if (kind === "resource" && type !== undefined) return `Resolved${type.name}`;
        return undefined;
      },
    });
    expectResolvedResourceNames(finalNames, [
      ["DefaultExtension", paths.defaultExtension, "ResolvedDefaultExtension"],
      ["DefaultExtension", paths.subscriptionExtension, "ClientSubscriptionClientExtension"],
      ["ExplicitExtension", paths.explicitExtension, "ResolvedExplicitExtension"],
      ["DefaultLegacyExtension", paths.defaultLegacyExtension, "ResolvedDefaultLegacyExtension"],
      ["ExplicitLegacyExtension", paths.explicitLegacyExtension, "ResolvedExplicitLegacyExtension"],
    ]);
  }, 30_000);

  it("applies resource-name precedence to private links and endpoint connections", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

model Employee is TrackedResource<{}> {
  ...ResourceNameParameter<Employee>;
}

model Department is TrackedResource<{}> {
  ...ResourceNameParameter<Department>;
}

model PrivateLinkResource is PrivateLink;
alias DefaultPrivateLinks = PrivateLinks<PrivateLinkResource>;
alias ExplicitPrivateLinks = PrivateLinks<
  PrivateLinkResource,
  ResourceName = "ExplicitPrivateLink"
>;

model PrivateEndpointConnection is PrivateEndpointConnectionResource;
alias DefaultPrivateEndpoints = PrivateEndpoints<PrivateEndpointConnection>;
alias ExplicitPrivateEndpoints = PrivateEndpoints<
  PrivateEndpointConnection,
  ResourceName = "ExplicitPrivateEndpointConnection"
>;

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  getPrivateLink is DefaultPrivateLinks.Read<Employee>;
  getPrivateEndpointConnection is DefaultPrivateEndpoints.Read<Employee>;
}

@armResourceOperations
interface Departments {
  get is ArmResourceRead<Department>;
  getPrivateLink is ExplicitPrivateLinks.Read<Department>;
  getPrivateEndpointConnection is ExplicitPrivateEndpoints.Read<Department>;
}
`);

    const paths = {
      employeeLink:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/privateLinkResources/{privateLinkResourceName}",
      departmentLink:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/departments/{departmentName}/privateLinkResources/{privateLinkResourceName}",
      employeeConnection:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/privateEndpointConnections/{privateEndpointConnectionName}",
      departmentConnection:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/departments/{departmentName}/privateEndpointConnections/{privateEndpointConnectionName}",
    };
    const baseline = resolveArmResources(program);
    expectResolvedResourceNames(baseline, [
      ["PrivateLinkResource", paths.employeeLink, "EmployeePrivateLinkResource"],
      ["PrivateLinkResource", paths.departmentLink, "ExplicitPrivateLink"],
      ["PrivateEndpointConnection", paths.employeeConnection, "EmployeePrivateEndpointConnection"],
      [
        "PrivateEndpointConnection",
        paths.departmentConnection,
        "ExplicitPrivateEndpointConnection",
      ],
    ]);

    const modelNames = resolveArmResources(program, {
      nameResolver: ({ kind, type }) => {
        if (kind !== "resource-model") return undefined;
        if (type.name === "Employee") return "Worker";
        if (type.name === "PrivateLinkResource") return "ClientLink";
        if (type.name === "PrivateEndpointConnection") return "ClientConnection";
        return undefined;
      },
    });
    expectResolvedResourceNames(modelNames, [
      ["PrivateLinkResource", paths.employeeLink, "WorkerClientLink"],
      ["PrivateLinkResource", paths.departmentLink, "ExplicitPrivateLink"],
      ["PrivateEndpointConnection", paths.employeeConnection, "WorkerClientConnection"],
      [
        "PrivateEndpointConnection",
        paths.departmentConnection,
        "ExplicitPrivateEndpointConnection",
      ],
    ]);

    const finalNames = resolveArmResources(program, {
      nameResolver: ({ kind, resourceInstancePath, type }) => {
        if (kind === "resource-model") {
          if (type.name === "Employee") return "Worker";
          if (type.name === "PrivateLinkResource") return "ClientLink";
          if (type.name === "PrivateEndpointConnection") return "ClientConnection";
        }
        if (kind !== "resource") return undefined;
        if (resourceInstancePath === paths.employeeLink) return "ResolvedEmployeeLink";
        if (resourceInstancePath === paths.departmentLink) return "ResolvedDepartmentLink";
        if (resourceInstancePath === paths.employeeConnection) return "ResolvedEmployeeConnection";
        if (resourceInstancePath === paths.departmentConnection) {
          return "ResolvedDepartmentConnection";
        }
        return undefined;
      },
    });
    expectResolvedResourceNames(finalNames, [
      ["PrivateLinkResource", paths.employeeLink, "ResolvedEmployeeLink"],
      ["PrivateLinkResource", paths.departmentLink, "ResolvedDepartmentLink"],
      ["PrivateEndpointConnection", paths.employeeConnection, "ResolvedEmployeeConnection"],
      ["PrivateEndpointConnection", paths.departmentConnection, "ResolvedDepartmentConnection"],
    ]);
  }, 30_000);

  it("customizes synthetic virtual resources by default name and instance path", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

@resourceGroupResource
@armVirtualResource
model Division {
  @path
  @segment("divisions")
  @key
  divisionId: string;
}

@parentResource(Division)
@armVirtualResource
model Group {
  @path
  @segment("groups")
  @key
  groupId: string;
}

@parentResource(Group)
model Employee is TrackedResource<{}> {
  ...ResourceNameParameter<Employee>;
}

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
}
`);

    const requests: Array<{
      defaultName: string;
      resourceInstancePath?: string;
      typeName?: string;
    }> = [];
    const resourceModelRequests: string[] = [];
    const divisionPath =
      "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/divisions/{divisionId}";
    const provider = resolveArmResources(program, {
      nameResolver: ({ kind, defaultName, resourceInstancePath, type }) => {
        if (kind === "resource-model") {
          resourceModelRequests.push(defaultName);
          return undefined;
        }
        if (kind !== "resource") return undefined;
        requests.push({ defaultName, resourceInstancePath, typeName: type?.name });
        if (defaultName === "Group") return "BusinessGroup";
        if (resourceInstancePath === divisionPath) return "BusinessDivision";
        return undefined;
      },
    });

    const division = provider.resources?.find(
      (resource) => resource.resourceType.types.join("/") === "divisions",
    );
    const group = provider.resources?.find(
      (resource) => resource.resourceType.types.join("/") === "divisions/groups",
    );
    const employee = provider.resources?.find(
      (resource) => resource.resourceType.types.join("/") === "divisions/groups/employees",
    );
    ok(division);
    ok(group);
    ok(employee);
    expect(division.resourceName).toBe("BusinessDivision");
    expect(group.resourceName).toBe("BusinessGroup");
    expect(employee.resourceName).toBe("Employee");
    expect(group.parent).toBe(division);
    expect(employee.parent).toBe(group);
    expect(resourceModelRequests).toEqual(["Employee"]);
    expect(requests).toContainEqual({
      defaultName: "Division",
      resourceInstancePath: divisionPath,
      typeName: undefined,
    });
    expect(requests).toContainEqual({
      defaultName: "Group",
      resourceInstancePath: `${divisionPath}/groups/{groupId}`,
      typeName: undefined,
    });
  }, 30_000);

  it("customizes every operation category", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {
  value?: string;
}

model MoveRequest {
  destination: string;
}

model MoveResponse {
  status: string;
}

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceSync<Employee>;
  update is ArmCustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is ArmResourceDeleteSync<Employee>;
  checkExistence is ArmResourceCheckExistence<Employee>;
  listByResourceGroup is ArmResourceListByParent<Employee>;
  move is ArmResourceActionSync<Employee, MoveRequest, MoveResponse>;
}
`);

    const original = resolveArmResources(program);
    const named = resolveArmResources(program, {
      nameResolver: ({ kind, defaultName }) => {
        switch (kind) {
          case "resource-model":
            return undefined;
          case "operation":
            return `client${defaultName}`;
          case "resource":
          case "operation-group":
            return `Client${defaultName}`;
        }
      },
    });

    const originalEmployee = original.resources?.find((x) => x.type.name === "Employee");
    const employee = named.resources?.find((x) => x.type.name === "Employee");
    ok(originalEmployee);
    ok(employee);
    expect(employee.resourceName).toBe("ClientEmployee");
    expect(
      getAllResourceOperations(employee)
        .map(({ kind, name, operationGroup, resourceName, resourceModelName }) => ({
          kind,
          name,
          operationGroup,
          resourceName,
          resourceModelName,
        }))
        .toSorted((a, b) => a.name.localeCompare(b.name)),
    ).toEqual(
      ["checkExistence", "createOrUpdate", "delete", "get", "listByResourceGroup", "move", "update"]
        .map((name) => ({
          kind:
            name === "get"
              ? "read"
              : name === "listByResourceGroup"
                ? "list"
                : name === "move"
                  ? "action"
                  : name,
          name: `client${name}`,
          operationGroup: "ClientEmployees",
          resourceName: "ClientEmployee",
          resourceModelName: "ClientEmployee",
        }))
        .toSorted((a, b) => a.name.localeCompare(b.name)),
    );

    expect(employee.associatedOperations).toEqual([]);
    expect(employee.associatedOperations).not.toBe(originalEmployee.associatedOperations);

    const providerOperation = named.providerOperations?.find((x) => x.name === "clientlist");
    ok(providerOperation);
    expect(providerOperation.operationGroup).toBe("ClientOperations");
  }, 30_000);

  it("preserves parent and resource-valued scope references in customized graphs", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

model Parent is TrackedResource<{}> {
  ...ResourceNameParameter<Parent>;
}

@parentResource(Parent)
model Child is ProxyResource<{}> {
  ...ResourceNameParameter<Child>;
}

model OrphanParent is TrackedResource<{}> {
  ...ResourceNameParameter<OrphanParent>;
}

@parentResource(OrphanParent)
model OrphanChild is ProxyResource<{}> {
  ...ResourceNameParameter<OrphanChild>;
}

model ExtensionWidget is ExtensionResource<{}> {
  ...ResourceNameParameter<ExtensionWidget>;
}

alias VirtualMachine = Extension.ExternalResource<
  "Microsoft.Compute",
  "virtualMachines",
  "vmName"
>;

@armResourceOperations
interface Parents {
  get is ArmResourceRead<Parent>;
}

@armResourceOperations
interface Children {
  get is ArmResourceRead<Child>;
}

@armResourceOperations
interface OrphanChildren {
  get is ArmResourceRead<OrphanChild>;
}

@armResourceOperations
interface ExtensionWidgets {
  get is Extension.Read<VirtualMachine, ExtensionWidget>;
}
`);

    const original = resolveArmResources(program);
    const named = resolveArmResources(program, {
      nameResolver: ({ kind, defaultName }) =>
        kind === "resource-model" ? undefined : `Client${defaultName}`,
    });

    const parent = named.resources?.find((x) => x.type.name === "Parent");
    const child = named.resources?.find((x) => x.type.name === "Child");
    ok(parent);
    ok(child);
    expect(child.parent).toBe(parent);
    expect(child.parent).not.toBe(original.resources?.find((x) => x.type.name === "Child")?.parent);
    expect(parent.resourceName).toBe("ClientParent");
    expect(child.resourceName).toBe("ClientChild");

    const orphanChild = named.resources?.find(
      (x) => x.type.name === "OrphanChild" && x.resourceType.types.at(-1) === "orphanChildren",
    );
    ok(orphanChild);
    ok(orphanChild.parent);
    expect(orphanChild.parent.resourceName).toBe("ClientOrphanParent");
    expect(named.resources).toContain(orphanChild.parent);

    const extensionWidget = named.resources?.find((x) => x.type.name === "ExtensionWidget");
    ok(extensionWidget);
    expect(typeof extensionWidget.scope).toBe("object");
    ok(typeof extensionWidget.scope === "object");
    expect(extensionWidget.scope.resourceName).toBe("ClientVirtualMachine");
    expect(named.resources).toContain(extensionWidget.scope);
    expect(extensionWidget.scope).not.toBe(
      original.resources?.find((x) => x.type.name === "ExtensionWidget")?.scope,
    );
  }, 30_000);

  it("handles metadata name resolver fallback, empty names, and errors", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

model Widget is TrackedResource<{}> {
  ...ResourceNameParameter<Widget>;
}

@armResourceOperations
interface Widgets {
  get is ArmResourceRead<Widget>;
}
`);

    const original = resolveArmResources(program);
    const fallback = resolveArmResources(program, {
      nameResolver: () => undefined,
    });
    expect(fallback).not.toBe(original);
    expect(fallback.resources?.[0].resourceName).toBe("Widget");

    const empty = resolveArmResources(program, {
      nameResolver: ({ kind }) => (kind === "resource" ? "" : undefined),
    });
    expect(empty.resources?.[0].resourceName).toBe("Widget");
    const emptyOperation = resolveArmResources(program, {
      nameResolver: ({ kind }) => (kind === "operation" ? "" : undefined),
    });
    expect(emptyOperation.resources?.[0].operations.lifecycle.read?.[0].name).toBe("get");
    const emptyOperationGroup = resolveArmResources(program, {
      nameResolver: ({ kind }) => (kind === "operation-group" ? "" : undefined),
    });
    expect(emptyOperationGroup.resources?.[0].operations.lifecycle.read?.[0].operationGroup).toBe(
      "Widgets",
    );
    expectDiagnostics(program.diagnostics, [
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-invalid-metadata-name",
        message: "The metadata name resolver returned an empty resource name for 'Widget'.",
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-invalid-metadata-name",
        message: "The metadata name resolver returned an empty operation name for 'get'.",
      },
      {
        code: "@azure-tools/typespec-azure-resource-manager/arm-resource-invalid-metadata-name",
        message: "The metadata name resolver returned an empty operation-group name for 'Widgets'.",
      },
    ]);

    expect(() =>
      resolveArmResources(program, {
        nameResolver: () => {
          throw new Error("consumer naming failed");
        },
      }),
    ).toThrow("consumer naming failed");
    expect(resolveArmResources(program)).toBe(original);
  });

  it("collects operation information for tracked resources", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {
  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  string,
  ResourceProvisioningState,
}

model MoveRequest {
  from: string;
  to: string;
}

model MoveResponse {
  movingStatus: string;
}

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
  update is ArmCustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is ArmResourceDeleteWithoutOkAsync<Employee>;
  listByResourceGroup is ArmResourceListByParent<Employee>;
  listBySubscription is ArmListBySubscription<Employee>;
  move is ArmResourceActionSync<Employee, MoveRequest, MoveResponse>;
  checkExistence is ArmResourceCheckExistence<Employee>;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    expect(provider.resources).toHaveLength(1);
    const employee = provider.resources![0];
    ok(employee);
    expect(employee).toMatchObject({
      kind: "Tracked",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: undefined,
    });

    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Employees", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Employees", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Employees", name: "get", kind: "read" }],
          update: [{ operationGroup: "Employees", name: "update", kind: "update" }],
          checkExistence: [
            { operationGroup: "Employees", name: "checkExistence", kind: "checkExistence" },
          ],
        },
        actions: [{ operationGroup: "Employees", name: "move", kind: "action" }],
        lists: [
          { operationGroup: "Employees", name: "listBySubscription", kind: "list" },
          { operationGroup: "Employees", name: "listByResourceGroup", kind: "list" },
        ],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceName: "Employee",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    checkArmOperationsHas(provider.providerOperations, [
      { operationGroup: "Operations", name: "list", kind: "other" },
    ]);
  });

  it("does not create resolved resource from list-only operation", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {
  name: string;
}

@armResourceOperations
interface Employees {
  listByResourceGroup is ArmResourceListByParent<Employee>;
}
`);

    const provider = resolveArmResources(program);
    expect(provider.resources).toHaveLength(0);
  });

  it.each([
    { identity: "no lifecycle operation", update: "" },
    { identity: "PATCH", update: "update is ArmCustomPatchSync<Employee>;" },
  ])("retains a registered action with $identity", async ({ update }) => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {
  name: string;
}

model MoveRequest {
  from: string;
  to: string;
}

model MoveResponse {
  movingStatus: string;
}

@armResourceOperations
interface Employees {
  ${update}
  move is ArmResourceActionSync<Employee, MoveRequest, MoveResponse>;
}
`);

    const provider = resolveArmResources(program);
    const providerActions = provider.providerOperations?.filter((op) => op.name === "move");
    const action = {
      name: "move",
      kind: "action",
      resourceName: "Employee",
      resourceModelName: "Employee",
      path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/move",
    };
    if (update) {
      expect(provider.resources).toHaveLength(1);
      expect(provider.resources![0].operations.actions).toMatchObject([action]);
      expect(providerActions).toEqual([]);
    } else {
      expect(provider.resources).toEqual([]);
      expect(providerActions).toMatchObject([action]);
    }
  });

  it.each([
    ["createOrUpdate", "ArmResourceCreateOrReplaceAsync", true],
    ["update", "ArmCustomPatchSync", true],
    ["delete", "ArmResourceDeleteSync", true],
    ["checkExistence", "ArmResourceCheckExistence", false],
  ] as const)("resolves an instance with only %s", async (kind, template, hasIdentity) => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {
  name: string;
}

@armResourceOperations
interface Employees {
  ${kind} is ${template}<Employee>;
}
`);

    const provider = resolveArmResources(program);
    if (!hasIdentity) {
      expect(provider.resources).toEqual([]);
      return;
    }
    expect(provider.resources).toHaveLength(1);
    const employee = provider.resources![0];
    ok(employee);
    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          [kind]: [{ operationGroup: "Employees", name: kind, kind }],
        },
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceName: "Employee",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });
    expect(provider.providerOperations?.map((op) => op.name)).not.toContain(kind);
  });

  it("collects operation information for extension resources", async () => {
    const { program } = await Tester.compile(`
      using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

model Employee is ExtensionResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  ResourceProvisioningState,
  string,
}

interface EmplOps<Scope extends Azure.ResourceManager.Foundations.SimpleResource> {
  get is Extension.Read<Scope, Employee>;

  create is Extension.CreateOrReplaceAsync<Scope, Employee>;
  update is Extension.CustomPatchSync<
    Scope,
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is Extension.DeleteWithoutOkAsync<Scope, Employee>;
  list is Extension.ListByTarget<Scope, Employee>;
  move is Extension.ActionSync<Scope, Employee, MoveRequest, MoveResponse>;
}

alias VirtualMachine = Extension.ExternalResource<
  "Microsoft.Compute",
  "virtualMachines",
  "vmName",
  NamePattern = "^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,80}$",
  Description = "The name of the virtual machine"
>;

alias Scaleset = Extension.ExternalResource<
  "Microsoft.Compute",
  "virtualMachineScaleSets",
  "scaleSetName",
  NamePattern = "^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,80}$",
  Description = "The name of the virtual machine scale set"
>;

alias VirtualMachineScaleSetVm = Extension.ExternalChildResource<
  Scaleset,
  "virtualMachineScaleSetVms",
  "scaleSetVmName",
  NamePattern = "^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,80}$",
  Description = "The name of the virtual machine scale set VM"
>;

@armResourceOperations
interface Employees extends EmplOps<Extension.ScopeParameter> {}
@armResourceOperations
interface Tenants extends EmplOps<Extension.Tenant> {}
@armResourceOperations
interface Subscriptions extends EmplOps<Extension.Subscription> {}
@armResourceOperations
interface ResourceGroups extends EmplOps<Extension.ResourceGroup> {}
@armResourceOperations
interface ManagementGroups extends EmplOps<Extension.ManagementGroup> {}
@armResourceOperations
interface ServiceGroups extends EmplOps<Extension.ServiceGroup> {}

@armResourceOperations
interface VirtualMachines extends EmplOps<VirtualMachine> {}

@armResourceOperations
interface ScaleSetVms extends EmplOps<VirtualMachineScaleSetVm> {}

model MoveRequest {
  from: string;
  to: string;
}

model MoveResponse {
  movingStatus: string;
}

alias GenericResourceParameters = {
  ...ApiVersionParameter;
  ...SubscriptionIdParameter;
  ...ResourceGroupParameter;

  @path
  @segment("providers")
  @key
  providerNamespace: string;

  @path @key parentType: string;
  @path @key parentName: string;
  @path @key resourceType: string;
  @path @key resourceName: string;
};

alias ParentParameters = {
  ...Extension.ExtensionProviderNamespace<Employee>;
  ...ParentKeysOf<Employee>;
};

interface GenericOps
  extends Azure.ResourceManager.Legacy.ExtensionOperations<
      GenericResourceParameters,
      ParentParameters,
      {
        ...Extension.ExtensionProviderNamespace<Employee>,
        ...KeysOf<Employee>,
      },
      "GenericEmployee"
    > {}

@armResourceOperations
interface GenericResources {
  get is GenericOps.Read<Employee>;
  create is GenericOps.CreateOrUpdateAsync<Employee>;
  update is GenericOps.CustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is GenericOps.DeleteWithoutOkAsync<Employee>;
  list is GenericOps.List<Employee>;
}

      `);
    const provider = resolveArmResources(program);
    expect(provider).toMatchObject({
      providerOperations: expect.any(Array),
    });
    ok(provider.resources);
    expect(provider.resources).toHaveLength(12);
    const employeeAtLocation = provider.resources[0];
    ok(employeeAtLocation);
    expect(employeeAtLocation).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "Tenant",
      parent: undefined,
    });

    checkResolvedOperations(employeeAtLocation, {
      operations: {
        lifecycle: {
          createOrUpdate: [{ operationGroup: "Tenants", name: "create", kind: "createOrUpdate" }],
          delete: [{ operationGroup: "Tenants", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Tenants", name: "get", kind: "read" }],
          update: [{ operationGroup: "Tenants", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "Tenants", name: "move", kind: "action" }],
        lists: [{ operationGroup: "Tenants", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceInstancePath: "/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const scope = provider.resources[1];
    ok(scope);
    expect(scope).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "Scope",
      parent: undefined,
    });
    checkResolvedOperations(scope, {
      operations: {
        lifecycle: {
          createOrUpdate: [{ operationGroup: "Employees", name: "create", kind: "createOrUpdate" }],
          delete: [{ operationGroup: "Employees", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Employees", name: "get", kind: "read" }],
          update: [{ operationGroup: "Employees", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "Employees", name: "move", kind: "action" }],
        lists: [{ operationGroup: "Employees", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceInstancePath:
        "/{scope}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const subscription = provider.resources[2];
    ok(subscription);
    expect(subscription).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "Subscription",
      parent: undefined,
    });
    checkResolvedOperations(subscription, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Subscriptions", name: "create", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Subscriptions", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Subscriptions", name: "get", kind: "read" }],
          update: [{ operationGroup: "Subscriptions", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "Subscriptions", name: "move", kind: "action" }],
        lists: [{ operationGroup: "Subscriptions", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const managementGroups = provider.resources[3];
    ok(managementGroups);
    expect(managementGroups).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ManagementGroup",
      parent: undefined,
    });
    checkResolvedOperations(managementGroups, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "ManagementGroups", name: "create", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "ManagementGroups", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "ManagementGroups", name: "get", kind: "read" }],
          update: [{ operationGroup: "ManagementGroups", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "ManagementGroups", name: "move", kind: "action" }],
        lists: [{ operationGroup: "ManagementGroups", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceInstancePath:
        "/providers/Microsoft.Management/managementGroups/{managementGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const serviceGroups = provider.resources[4];
    ok(serviceGroups);
    expect(serviceGroups).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ServiceGroup",
      parent: undefined,
    });
    checkResolvedOperations(serviceGroups, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "ServiceGroups", name: "create", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "ServiceGroups", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "ServiceGroups", name: "get", kind: "read" }],
          update: [{ operationGroup: "ServiceGroups", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "ServiceGroups", name: "move", kind: "action" }],
        lists: [{ operationGroup: "ServiceGroups", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceInstancePath:
        "/providers/Microsoft.Management/serviceGroups/{serviceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const resourceGroup = provider.resources[5];
    ok(resourceGroup);
    expect(resourceGroup).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
    });
    checkResolvedOperations(resourceGroup, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "ResourceGroups", name: "create", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "ResourceGroups", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "ResourceGroups", name: "get", kind: "read" }],
          update: [{ operationGroup: "ResourceGroups", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "ResourceGroups", name: "move", kind: "action" }],
        lists: [{ operationGroup: "ResourceGroups", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const vms = provider.resources[6];
    ok(vms);
    expect(vms).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: expect.objectContaining({
        resourceName: "VirtualMachine",
        resourceType: {
          provider: "Microsoft.Compute",
          types: ["virtualMachines"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Compute/virtualMachines/{vmName}",
      }),
      parent: undefined,
    });
    checkResolvedOperations(vms, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "VirtualMachines", name: "create", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "VirtualMachines", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "VirtualMachines", name: "get", kind: "read" }],
          update: [{ operationGroup: "VirtualMachines", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "VirtualMachines", name: "move", kind: "action" }],
        lists: [{ operationGroup: "VirtualMachines", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Compute/virtualMachines/{vmName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const scaleSetVms = provider.resources[7];
    ok(scaleSetVms);
    expect(scaleSetVms).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
    });
    expect(scaleSetVms.scope).toBeDefined();
    expect(scaleSetVms.scope).toMatchObject({
      resourceName: "VirtualMachineScaleSetVm",
      resourceType: {
        provider: "Microsoft.Compute",
        types: ["virtualMachineScaleSets", "virtualMachineScaleSetVms"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Compute/virtualMachineScaleSets/{scaleSetName}/virtualMachineScaleSetVms/{scaleSetVmName}",
    });
    checkResolvedOperations(scaleSetVms, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "ScaleSetVms", name: "create", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "ScaleSetVms", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "ScaleSetVms", name: "get", kind: "read" }],
          update: [{ operationGroup: "ScaleSetVms", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "ScaleSetVms", name: "move", kind: "action" }],
        lists: [{ operationGroup: "ScaleSetVms", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Compute/virtualMachineScaleSets/{scaleSetName}/virtualMachineScaleSetVms/{scaleSetVmName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });
    const generics = provider.resources[8];
    ok(generics);
    expect(generics).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ExternalResource",
    });
    checkResolvedOperations(generics, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "GenericResources", name: "create", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "GenericResources", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "GenericResources", name: "get", kind: "read" }],
          update: [{ operationGroup: "GenericResources", name: "update", kind: "update" }],
        },
        lists: [{ operationGroup: "GenericResources", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/{providerNamespace}/{parentType}/{parentName}/{resourceType}/{resourceName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const vmExternal = provider.resources[9];
    ok(vmExternal);
    expect(vmExternal).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.Compute",
      type: expect.anything(),
      scope: "ResourceGroup",
      resourceName: "VirtualMachine",
      resourceType: {
        provider: "Microsoft.Compute",
        types: ["virtualMachines"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Compute/virtualMachines/{vmName}",
    });

    const scaleSetVmExternal = provider.resources[10];
    ok(scaleSetVmExternal);
    expect(scaleSetVmExternal).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.Compute",
      type: expect.anything(),
      scope: "ResourceGroup",
      resourceName: "VirtualMachineScaleSetVm",
      resourceType: {
        provider: "Microsoft.Compute",
        types: ["virtualMachineScaleSets", "virtualMachineScaleSetVms"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Compute/virtualMachineScaleSets/{scaleSetName}/virtualMachineScaleSetVms/{scaleSetVmName}",
    });

    const scaleSetExternal = provider.resources[11];
    ok(scaleSetExternal);
    expect(scaleSetExternal).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.Compute",
      type: expect.anything(),
      scope: "ResourceGroup",
      resourceName: "VirtualMachineScaleSet",
      resourceType: {
        provider: "Microsoft.Compute",
        types: ["virtualMachineScaleSets"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Compute/virtualMachineScaleSets/{scaleSetName}",
    });

    checkArmOperationsHas(provider.providerOperations, [
      { operationGroup: "Operations", name: "list", kind: "other" },
    ]);
  });

  it("uses extension resource name as default for ScopeParameter scope", async () => {
    const { program } = await Tester.compile(`
      using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

model WidgetResource
  is Azure.ResourceManager.ExtensionResource<WidgetResourceProperties> {
  ...ResourceNameParameter<
    Resource = WidgetResource,
    KeyName = "widgetName",
    SegmentName = "widgets",
    NamePattern = ""
  >;
}

model WidgetResourceProperties {
  widgetId: string;
}

@armResourceOperations
interface WidgetResources {
  get is Extension.Read<Extension.ScopeParameter, WidgetResource>;
}
      `);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    ok(provider.resources);
    const widget = provider.resources.find(
      (r) =>
        r.resourceInstancePath ===
        "/{scope}/providers/Microsoft.ContosoProviderHub/widgets/{widgetName}",
    );
    ok(widget);
    expect(widget.resourceName).toEqual("WidgetResource");
  });

  it("allows overriding resource name for extension resources", async () => {
    const { program } = await Tester.compile(`
      using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

model Employee is ExtensionResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  ResourceProvisioningState,
  string,
}

interface EmplOps<Scope extends Azure.ResourceManager.Foundations.SimpleResource, LocalResourceName extends valueof string> {
  get is Extension.Read<Scope, Employee, OverrideResourceName = LocalResourceName>;

  create is Extension.CreateOrReplaceAsync<Scope, Employee, OverrideResourceName = LocalResourceName>;
  update is Extension.CustomPatchSync<
    Scope,
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>, 
    OverrideResourceName = LocalResourceName
  >;
  delete is Extension.DeleteWithoutOkAsync<Scope, Employee, OverrideResourceName = LocalResourceName>;
  list is Extension.ListByTarget<Scope, Employee, OverrideResourceName = LocalResourceName>;
  move is Extension.ActionSync<Scope, Employee, MoveRequest, MoveResponse, OverrideResourceName = LocalResourceName>;
}

alias VirtualMachine = Extension.ExternalResource<
  "Microsoft.Compute",
  "virtualMachines",
  "vmName",
  NamePattern = "^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,80}$",
  Description = "The name of the virtual machine"
>;

@armResourceOperations
interface Employees extends EmplOps<Extension.ScopeParameter, "EmployeesAtScope"> {}
@armResourceOperations
interface Tenants extends EmplOps<Extension.Tenant, "EmployeesAtTenant"> {}
@armResourceOperations
interface Subscriptions extends EmplOps<Extension.Subscription, "EmployeesAtSubscription"> {}

@armResourceOperations
interface VirtualMachines extends EmplOps<VirtualMachine, "EmployeesAtVirtualMachine"> {}

model MoveRequest {
  from: string;
  to: string;
}

model MoveResponse {
  movingStatus: string;
}

alias GenericResourceParameters = {
  ...ApiVersionParameter;
  ...SubscriptionIdParameter;
  ...ResourceGroupParameter;

  @path
  @segment("providers")
  @key
  providerNamespace: string;

  @path @key parentType: string;
  @path @key parentName: string;
  @path @key resourceType: string;
  @path @key resourceName: string;
};

alias ParentParameters = {
  ...Extension.ExtensionProviderNamespace<Employee>;
  ...ParentKeysOf<Employee>;
};

interface GenericOps
  extends Azure.ResourceManager.Legacy.ExtensionOperations<
      GenericResourceParameters,
      ParentParameters,
      {
        ...Extension.ExtensionProviderNamespace<Employee>,
        ...KeysOf<Employee>,
      },
      ResourceName = "EmployeesAtGenericResource"
    > {}

@armResourceOperations
interface GenericResources {
  get is GenericOps.Read<Employee>;
  create is GenericOps.CreateOrUpdateAsync<Employee>;
  update is GenericOps.CustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is GenericOps.DeleteWithoutOkAsync<Employee>;
  list is GenericOps.List<Employee>;
}

      `);
    const provider = resolveArmResources(program);
    expect(provider).toMatchObject({
      resources: expect.any(Array),
      providerOperations: expect.any(Array),
    });
    ok(provider.resources);
    expect(provider.resources).toHaveLength(6);
    const employee = provider.resources[0];
    ok(employee);
    expect(employee).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "Tenant",
    });

    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          createOrUpdate: [{ operationGroup: "Tenants", name: "create", kind: "createOrUpdate" }],
          delete: [{ operationGroup: "Tenants", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Tenants", name: "get", kind: "read" }],
          update: [{ operationGroup: "Tenants", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "Tenants", name: "move", kind: "action" }],
        lists: [{ operationGroup: "Tenants", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceInstancePath: "/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
      resourceName: "EmployeesAtTenant",
    });

    const scope = provider.resources[1];
    ok(scope);
    expect(scope).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "Scope",
    });
    checkResolvedOperations(scope, {
      operations: {
        lifecycle: {
          createOrUpdate: [{ operationGroup: "Employees", name: "create", kind: "createOrUpdate" }],
          delete: [{ operationGroup: "Employees", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Employees", name: "get", kind: "read" }],
          update: [{ operationGroup: "Employees", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "Employees", name: "move", kind: "action" }],
        lists: [{ operationGroup: "Employees", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceInstancePath:
        "/{scope}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
      resourceName: "EmployeesAtScope",
    });

    const subscription = provider.resources[2];
    ok(subscription);
    expect(subscription).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),

      scope: "Subscription",
    });
    checkResolvedOperations(subscription, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Subscriptions", name: "create", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Subscriptions", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Subscriptions", name: "get", kind: "read" }],
          update: [{ operationGroup: "Subscriptions", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "Subscriptions", name: "move", kind: "action" }],
        lists: [{ operationGroup: "Subscriptions", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
      resourceName: "EmployeesAtSubscription",
    });

    const vms = provider.resources[3];
    ok(vms);
    expect(vms).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),

      scope: expect.objectContaining({
        resourceName: "VirtualMachine",
        resourceType: {
          provider: "Microsoft.Compute",
          types: ["virtualMachines"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Compute/virtualMachines/{vmName}",
      }),
      parent: undefined,
    });
    checkResolvedOperations(vms, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "VirtualMachines", name: "create", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "VirtualMachines", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "VirtualMachines", name: "get", kind: "read" }],
          update: [{ operationGroup: "VirtualMachines", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "VirtualMachines", name: "move", kind: "action" }],
        lists: [{ operationGroup: "VirtualMachines", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceName: "EmployeesAtVirtualMachine",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Compute/virtualMachines/{vmName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const generics = provider.resources[4];
    ok(generics);
    expect(generics).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),

      scope: "ExternalResource",
    });
    checkResolvedOperations(generics, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "GenericResources", name: "create", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "GenericResources", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "GenericResources", name: "get", kind: "read" }],
          update: [{ operationGroup: "GenericResources", name: "update", kind: "update" }],
        },
        lists: [{ operationGroup: "GenericResources", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceName: "EmployeesAtGenericResource",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/{providerNamespace}/{parentType}/{parentName}/{resourceType}/{resourceName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    checkArmOperationsHas(provider.providerOperations, [
      { operationGroup: "Operations", name: "list", kind: "other" },
    ]);
  });

  it("collects operation information for private endpoints", async () => {
    const { program } = await Tester.compile(`

using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

// For more information about the proxy vs tracked,
// see https://armwiki.azurewebsites.net/rp_onboarding/tracked_vs_proxy_resources.html?q=proxy%20resource
model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  ResourceProvisioningState,

  Provisioning: "Provisioning",

  Updating: "Updating",

  Deleting: "Deleting",

  Accepted: "Accepted",

  string,
}

model PrivateEndpointConnection is PrivateEndpointConnectionResource;
alias PrivateEndpointOperations = PrivateEndpoints<PrivateEndpointConnection>;

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
  update is ArmCustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is ArmResourceDeleteSync<Employee>;
  listByResourceGroup is ArmResourceListByParent<Employee>;
  listBySubscription is ArmListBySubscription<Employee>;
  move is ArmResourceActionSync<Employee, MoveRequest, MoveResponse>;

  checkExistence is ArmResourceCheckExistence<Employee>;

  getPrivateEndpointConnection is PrivateEndpointOperations.Read<Employee>;
  createOrUpdatePrivateEndpointConnection is PrivateEndpointOperations.CreateOrUpdateAsync<Employee>;
  updatePrivateEndpointConnection is PrivateEndpointOperations.CustomPatchAsync<Employee>;
  deletePrivateEndpointConnection is PrivateEndpointOperations.DeleteAsync<Employee>;
  listPrivateEndpointConnections is PrivateEndpointOperations.ListByParent<Employee>;
}

model MoveRequest {
  from: string;

  to: string;
}

model MoveResponse {
  movingStatus: string;
}

@armResourceOperations
interface Dependents {
  get is ArmResourceRead<Dependent>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Dependent>;
  update is ArmCustomPatchSync<
    Dependent,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Dependent, DependentProperties>
  >;
  delete is ArmResourceDeleteSync<Dependent>;
  list is ArmResourceListByParent<Dependent>;
  getPrivateEndpointConnection is PrivateEndpointOperations.Read<Dependent>;
  createOrUpdatePrivateEndpointConnection is PrivateEndpointOperations.CreateOrUpdateAsync<Dependent>;
  updatePrivateEndpointConnection is PrivateEndpointOperations.CustomPatchAsync<Dependent>;
  deletePrivateEndpointConnection is PrivateEndpointOperations.DeleteAsync<Dependent>;
  listPrivateEndpointConnections is PrivateEndpointOperations.ListByParent<Dependent>;
}

@parentResource(Employee)
model Dependent is ProxyResource<DependentProperties> {
  ...ResourceNameParameter<Dependent>;
}

model DependentProperties {
  age: int32;
  gender: string;

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    expect(provider.resources).toHaveLength(4);
    ok(provider.resources);
    const employee = provider.resources[0];
    ok(employee);
    expect(employee).toMatchObject({
      kind: "Tracked",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),

      scope: "ResourceGroup",
    });
    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Employees", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Employees", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Employees", name: "get", kind: "read" }],
          update: [{ operationGroup: "Employees", name: "update", kind: "update" }],
          checkExistence: [
            { operationGroup: "Employees", name: "checkExistence", kind: "checkExistence" },
          ],
        },
        actions: [{ operationGroup: "Employees", name: "move", kind: "action" }],
        lists: [
          { operationGroup: "Employees", name: "listBySubscription", kind: "list" },
          { operationGroup: "Employees", name: "listByResourceGroup", kind: "list" },
        ],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceName: "Employee",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const dependent = provider.resources[3];
    ok(dependent);
    expect(dependent).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Employee",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["employees"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
      }),
    });

    checkResolvedOperations(dependent, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Dependents", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Dependents", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Dependents", name: "get", kind: "read" }],
          update: [{ operationGroup: "Dependents", name: "update", kind: "update" }],
        },
        lists: [{ operationGroup: "Dependents", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees", "dependents"],
      },
      resourceName: "Dependent",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/dependents/{dependentName}",
    });

    const privateEndpointConnection = provider.resources[1];
    ok(privateEndpointConnection);
    expect(privateEndpointConnection).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Employee",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["employees"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
      }),
    });
    checkResolvedOperations(privateEndpointConnection, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            {
              operationGroup: "Employees",
              name: "createOrUpdatePrivateEndpointConnection",
              kind: "createOrUpdate",
            },
          ],
          delete: [
            {
              operationGroup: "Employees",
              name: "deletePrivateEndpointConnection",
              kind: "delete",
            },
          ],
          read: [
            { operationGroup: "Employees", name: "getPrivateEndpointConnection", kind: "read" },
          ],
          update: [
            {
              operationGroup: "Employees",
              name: "updatePrivateEndpointConnection",
              kind: "update",
            },
          ],
        },
        lists: [
          { operationGroup: "Employees", name: "listPrivateEndpointConnections", kind: "list" },
        ],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees", "privateEndpointConnections"],
      },
      resourceName: "EmployeePrivateEndpointConnection",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/privateEndpointConnections/{privateEndpointConnectionName}",
    });

    const privateForDepInstance = provider.resources[2];
    ok(privateForDepInstance);
    expect(privateForDepInstance).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Dependent",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["employees", "dependents"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/dependents/{dependentName}",
      }),
    });

    checkResolvedOperations(privateForDepInstance, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            {
              operationGroup: "Dependents",
              name: "createOrUpdatePrivateEndpointConnection",
              kind: "createOrUpdate",
            },
          ],
          delete: [
            {
              operationGroup: "Dependents",
              name: "deletePrivateEndpointConnection",
              kind: "delete",
            },
          ],
          read: [
            { operationGroup: "Dependents", name: "getPrivateEndpointConnection", kind: "read" },
          ],
          update: [
            {
              operationGroup: "Dependents",
              name: "updatePrivateEndpointConnection",
              kind: "update",
            },
          ],
        },
        lists: [
          { operationGroup: "Dependents", name: "listPrivateEndpointConnections", kind: "list" },
        ],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees", "dependents", "privateEndpointConnections"],
      },
      resourceName: "DependentPrivateEndpointConnection",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/dependents/{dependentName}/privateEndpointConnections/{privateEndpointConnectionName}",
    });

    checkArmOperationsHas(provider.providerOperations, [
      { operationGroup: "Operations", name: "list", kind: "other" },
    ]);
  });

  it("allows overriding resource name for private endpoints", async () => {
    const { program } = await Tester.compile(`

using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

// For more information about the proxy vs tracked,
// see https://armwiki.azurewebsites.net/rp_onboarding/tracked_vs_proxy_resources.html?q=proxy%20resource
model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  ResourceProvisioningState,

  Provisioning: "Provisioning",

  Updating: "Updating",

  Deleting: "Deleting",

  Accepted: "Accepted",

  string,
}

model PrivateEndpointConnection is PrivateEndpointConnectionResource;
alias PrivateEndpointOperations = PrivateEndpoints<PrivateEndpointConnection, "EmployeePrivate">;

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
  update is ArmCustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is ArmResourceDeleteSync<Employee>;
  listByResourceGroup is ArmResourceListByParent<Employee>;
  listBySubscription is ArmListBySubscription<Employee>;
  move is ArmResourceActionSync<Employee, MoveRequest, MoveResponse>;

  checkExistence is ArmResourceCheckExistence<Employee>;

  getPrivateEndpointConnection is PrivateEndpointOperations.Read<Employee>;
  createOrUpdatePrivateEndpointConnection is PrivateEndpointOperations.CreateOrUpdateAsync<Employee>;
  updatePrivateEndpointConnection is PrivateEndpointOperations.CustomPatchAsync<Employee>;
  deletePrivateEndpointConnection is PrivateEndpointOperations.DeleteAsync<Employee>;
  listPrivateEndpointConnections is PrivateEndpointOperations.ListByParent<Employee>;
}

model MoveRequest {
  from: string;

  to: string;
}

model MoveResponse {
  movingStatus: string;
}

`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    expect(provider.resources).toHaveLength(2);
    ok(provider.resources);
    const employee = provider.resources[0];
    ok(employee);
    expect(employee).toMatchObject({
      kind: "Tracked",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
    });

    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Employees", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Employees", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Employees", name: "get", kind: "read" }],
          update: [{ operationGroup: "Employees", name: "update", kind: "update" }],
          checkExistence: [
            { operationGroup: "Employees", name: "checkExistence", kind: "checkExistence" },
          ],
        },
        actions: [{ operationGroup: "Employees", name: "move", kind: "action" }],
        lists: [
          { operationGroup: "Employees", name: "listBySubscription", kind: "list" },
          { operationGroup: "Employees", name: "listByResourceGroup", kind: "list" },
        ],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceName: "Employee",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const privateEndpointConnection = provider.resources[1];
    ok(privateEndpointConnection);
    expect(privateEndpointConnection).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Employee",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["employees"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
      }),
    });

    checkResolvedOperations(privateEndpointConnection, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            {
              operationGroup: "Employees",
              name: "createOrUpdatePrivateEndpointConnection",
              kind: "createOrUpdate",
            },
          ],
          delete: [
            {
              operationGroup: "Employees",
              name: "deletePrivateEndpointConnection",
              kind: "delete",
            },
          ],
          read: [
            { operationGroup: "Employees", name: "getPrivateEndpointConnection", kind: "read" },
          ],
          update: [
            {
              operationGroup: "Employees",
              name: "updatePrivateEndpointConnection",
              kind: "update",
            },
          ],
        },
        lists: [
          { operationGroup: "Employees", name: "listPrivateEndpointConnections", kind: "list" },
        ],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees", "privateEndpointConnections"],
      },
      resourceName: "EmployeePrivate",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/privateEndpointConnections/{privateEndpointConnectionName}",
    });

    checkArmOperationsHas(provider.providerOperations, [
      { operationGroup: "Operations", name: "list", kind: "other" },
    ]);
  });

  it("does not create resource entries for list-only private links", async () => {
    const { program } = await Tester.compile(`

using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

// For more information about the proxy vs tracked,
// see https://armwiki.azurewebsites.net/rp_onboarding/tracked_vs_proxy_resources.html?q=proxy%20resource
model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  ResourceProvisioningState,

  Provisioning: "Provisioning",

  Updating: "Updating",

  Deleting: "Deleting",

  Accepted: "Accepted",

  string,
}

model PrivateLinkResource is PrivateLink;
alias PrivateLinkOperations = PrivateLinks<PrivateLinkResource>;

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
  update is ArmCustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is ArmResourceDeleteSync<Employee>;
  listByResourceGroup is ArmResourceListByParent<Employee>;
  listBySubscription is ArmListBySubscription<Employee>;
  move is ArmResourceActionSync<Employee, MoveRequest, MoveResponse>;

  checkExistence is ArmResourceCheckExistence<Employee>;
}

@armResourceOperations(PrivateLinkResource)
interface EmployeePrivateLinks {
  list is PrivateLinkOperations.ListByParent<Employee>;
}

model MoveRequest {
  from: string;

  to: string;
}

model MoveResponse {
  movingStatus: string;
}

@armResourceOperations
interface Dependents {
  get is ArmResourceRead<Dependent>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Dependent>;
  update is ArmCustomPatchSync<
    Dependent,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Dependent, DependentProperties>
  >;
  delete is ArmResourceDeleteSync<Dependent>;
  list is ArmResourceListByParent<Dependent>;
}

@armResourceOperations(PrivateLinkResource)
interface DependentPrivateLinks {
  list is PrivateLinkOperations.ListByParent<Dependent>;
}

@parentResource(Employee)
model Dependent is ProxyResource<DependentProperties> {
  ...ResourceNameParameter<Dependent>;
}

model DependentProperties {
  age: int32;
  gender: string;

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    expect(provider.resources).toHaveLength(2);
    ok(provider.resources);
    const employee = provider.resources[0];
    ok(employee);
    expect(employee).toMatchObject({
      kind: "Tracked",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
    });

    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Employees", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Employees", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Employees", name: "get", kind: "read" }],
          update: [{ operationGroup: "Employees", name: "update", kind: "update" }],
          checkExistence: [
            { operationGroup: "Employees", name: "checkExistence", kind: "checkExistence" },
          ],
        },
        actions: [{ operationGroup: "Employees", name: "move", kind: "action" }],
        lists: [
          { operationGroup: "Employees", name: "listBySubscription", kind: "list" },
          { operationGroup: "Employees", name: "listByResourceGroup", kind: "list" },
        ],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceName: "Employee",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const dependent = provider.resources[1];
    ok(dependent);
    expect(dependent).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Employee",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["employees"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
      }),
    });

    checkResolvedOperations(dependent, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Dependents", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Dependents", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Dependents", name: "get", kind: "read" }],
          update: [{ operationGroup: "Dependents", name: "update", kind: "update" }],
        },
        lists: [{ operationGroup: "Dependents", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees", "dependents"],
      },
      resourceName: "Dependent",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/dependents/{dependentName}",
    });

    expect(provider.resources.some((r) => r.resourceName === "EmployeePrivateLinkResource")).toBe(
      false,
    );
    expect(provider.resources.some((r) => r.resourceName === "DependentPrivateLinkResource")).toBe(
      false,
    );

    checkArmOperationsHas(provider.providerOperations, [
      { operationGroup: "Operations", name: "list", kind: "other" },
      { operationGroup: "EmployeePrivateLinks", name: "list", kind: "list" },
      { operationGroup: "DependentPrivateLinks", name: "list", kind: "list" },
    ]);
  });

  it("collects operation information for private links with read operations", async () => {
    const { program } = await Tester.compile(`

using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {
  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  ResourceProvisioningState,
  Provisioning: "Provisioning",
  Updating: "Updating",
  Deleting: "Deleting",
  Accepted: "Accepted",
  string,
}

model PrivateLinkResource is PrivateLink;
alias PrivateLinkOperations = PrivateLinks<PrivateLinkResource>;

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
  update is ArmCustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is ArmResourceDeleteSync<Employee>;
  listByResourceGroup is ArmResourceListByParent<Employee>;
  listBySubscription is ArmListBySubscription<Employee>;
  move is ArmResourceActionSync<Employee, MoveRequest, MoveResponse>;
  checkExistence is ArmResourceCheckExistence<Employee>;
}

@armResourceOperations(PrivateLinkResource)
interface EmployeePrivateLinks {
  list is PrivateLinkOperations.ListByParent<Employee>;
  get is PrivateLinkOperations.Read<Employee>;
}

model MoveRequest {
  from: string;
  to: string;
}

model MoveResponse {
  movingStatus: string;
}

@armResourceOperations
interface Dependents {
  get is ArmResourceRead<Dependent>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Dependent>;
  update is ArmCustomPatchSync<
    Dependent,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Dependent, DependentProperties>
  >;
  delete is ArmResourceDeleteSync<Dependent>;
  list is ArmResourceListByParent<Dependent>;
}

@armResourceOperations(PrivateLinkResource)
interface DependentPrivateLinks {
  list is PrivateLinkOperations.ListByParent<Dependent>;
  get is PrivateLinkOperations.Read<Dependent>;
}

@parentResource(Employee)
model Dependent is ProxyResource<DependentProperties> {
  ...ResourceNameParameter<Dependent>;
}

model DependentProperties {
  age: int32;
  gender: string;
  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    expect(provider.resources).toHaveLength(4);
    ok(provider.resources);

    const employee = provider.resources.find((r) => r.resourceName === "Employee");
    ok(employee);
    const dependent = provider.resources.find((r) => r.resourceName === "Dependent");
    ok(dependent);

    const privateLink = provider.resources.find(
      (r) => r.resourceName === "EmployeePrivateLinkResource",
    );
    ok(privateLink);
    expect(privateLink).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Employee",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["employees"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
      }),
    });
    checkResolvedOperations(privateLink, {
      operations: {
        lifecycle: {
          read: [{ operationGroup: "EmployeePrivateLinks", name: "get", kind: "read" }],
        },
        lists: [{ operationGroup: "EmployeePrivateLinks", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees", "privateLinkResources"],
      },
      resourceName: "EmployeePrivateLinkResource",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/privateLinkResources/{privateLinkResourceName}",
    });

    const privateForDepInstance = provider.resources.find(
      (r) => r.resourceName === "DependentPrivateLinkResource",
    );
    ok(privateForDepInstance);
    expect(privateForDepInstance).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Dependent",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["employees", "dependents"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/dependents/{dependentName}",
      }),
    });

    checkResolvedOperations(privateForDepInstance, {
      operations: {
        lifecycle: {
          read: [{ operationGroup: "DependentPrivateLinks", name: "get", kind: "read" }],
        },
        lists: [{ operationGroup: "DependentPrivateLinks", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees", "dependents", "privateLinkResources"],
      },
      resourceName: "DependentPrivateLinkResource",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/dependents/{dependentName}/privateLinkResources/{privateLinkResourceName}",
    });

    checkArmOperationsHas(provider.providerOperations, [
      { operationGroup: "Operations", name: "list", kind: "other" },
    ]);
  });

  it("allows overriding resource name for private links", async () => {
    const { program } = await Tester.compile(`

using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

// For more information about the proxy vs tracked,
// see https://armwiki.azurewebsites.net/rp_onboarding/tracked_vs_proxy_resources.html?q=proxy%20resource
@parentResource(SubscriptionLocationResource)
model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  ResourceProvisioningState,

  Provisioning: "Provisioning",

  Updating: "Updating",

  Deleting: "Deleting",

  Accepted: "Accepted",

  string,
}

model PrivateLinkResource is PrivateLink;
alias PrivateLinkOperations = PrivateLinks<PrivateLinkResource>;

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
  update is ArmCustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is ArmResourceDeleteSync<Employee>;
  listByLocation is ArmResourceListByParent<Employee>;
  move is ArmResourceActionSync<Employee, MoveRequest, MoveResponse>;

  checkExistence is ArmResourceCheckExistence<Employee>;
}

@armResourceOperations(PrivateLinkResource)
interface EmployeePrivateLinks {
  list is PrivateLinkOperations.ListByParent<Employee, OverrideResourceName = "PrivateLinkForEmployee">;
  get is PrivateLinkOperations.Read<Employee, OverrideResourceName = "PrivateLinkForEmployee">;
}

model MoveRequest {
  from: string;

  to: string;
}

model MoveResponse {
  movingStatus: string;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    expect(provider.resources).toHaveLength(3);
    ok(provider.resources);
    const employee = provider.resources[0];
    ok(employee);
    expect(employee).toMatchObject({
      kind: "Tracked",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "Subscription",
      parent: expect.objectContaining({
        resourceName: "Location",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["locations"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/locations/{location}",
      }),
    });

    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Employees", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Employees", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Employees", name: "get", kind: "read" }],
          update: [{ operationGroup: "Employees", name: "update", kind: "update" }],
          checkExistence: [
            { operationGroup: "Employees", name: "checkExistence", kind: "checkExistence" },
          ],
        },
        actions: [{ operationGroup: "Employees", name: "move", kind: "action" }],
        lists: [{ operationGroup: "Employees", name: "listByLocation", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["locations", "employees"],
      },
      resourceName: "Employee",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/locations/{location}/employees/{employeeName}",
    });

    const privateLink = provider.resources[1];
    ok(privateLink);
    expect(privateLink).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "Subscription",
      parent: expect.objectContaining({
        resourceName: "Employee",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["locations", "employees"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/locations/{location}/employees/{employeeName}",
      }),
    });

    checkResolvedOperations(privateLink, {
      operations: {
        lifecycle: {
          read: [{ operationGroup: "EmployeePrivateLinks", name: "get", kind: "read" }],
        },
        lists: [{ operationGroup: "EmployeePrivateLinks", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["locations", "employees", "privateLinkResources"],
      },
      resourceName: "PrivateLinkForEmployee",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/locations/{location}/employees/{employeeName}/privateLinkResources/{privateLinkResourceName}",
    });
    const location = provider.resources[2];
    ok(location);
    expect(location).toMatchObject({
      type: expect.anything(),
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      scope: "Subscription",
      resourceName: "Location",
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["locations"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/locations/{location}",
    });

    checkArmOperationsHas(provider.providerOperations, [
      { operationGroup: "Operations", name: "list", kind: "other" },
    ]);
  });

  it("collects operation information for legacy endpoints", async () => {
    const { program } = await Tester.compile(`

using Azure.Core;

@armProviderNamespace
@service(#{ title: "ContosoProviderHubClient" })
@versioned(Versions)
namespace Microsoft.ContosoProviderHub;

enum Versions {
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v2021_20_01_preview: "2021-10-01-preview",
}

// For more information about the proxy vs tracked,
// see https://armwiki.azurewebsites.net/rp_onboarding/tracked_vs_proxy_resources.html?q=proxy%20resource
model Employee is ProxyResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  ResourceProvisioningState,

  Provisioning: "Provisioning",

  Updating: "Updating",

  Deleting: "Deleting",

  Accepted: "Accepted",

  string,
}

interface Operations extends Azure.ResourceManager.Operations {}

alias EmployeeRoomOps = Azure.ResourceManager.Legacy.LegacyOperations<
  {
    ...ApiVersionParameter;
    ...SubscriptionIdParameter;
    ...ResourceGroupParameter;
    ...Azure.ResourceManager.Legacy.Provider;

    @path
    @segment("buildings")
    @key
    @pattern("^[a-zA-Z](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$")
    buildingName: string;

    @path
    @segment("rooms")
    @key
    roomId: string;
  },
  {
    @path
    @segment("employeeResources")
    @key
    @pattern("^[^*#&+:<>?]+$")
    employeeId: string;
  }
>;

alias EmployeeBuildingOps = Azure.ResourceManager.Legacy.LegacyOperations<
  {
    ...ApiVersionParameter;
    ...SubscriptionIdParameter;
    ...ResourceGroupParameter;
    ...Azure.ResourceManager.Legacy.Provider;

    @path
    @segment("buildings")
    @key
    @pattern("^[a-zA-Z](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$")
    buildingName: string;
  },
  {
    @path
    @segment("employeeResources")
    @key
    @pattern("^[^*#&+:<>?]+$")
    employeeId: string;
  }
>;

@armResourceOperations
interface EmployeesByBuilding {
  get is EmployeeBuildingOps.Read<Employee>;
  createOrUpdate is EmployeeBuildingOps.CreateOrUpdateAsync<Employee>;
  update is EmployeeBuildingOps.CustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is EmployeeBuildingOps.DeleteSync<Employee>;
  list is EmployeeBuildingOps.List<Employee>;
  move is EmployeeBuildingOps.ActionSync<Employee, MoveRequest, MoveResponse>;
}

@armResourceOperations
interface EmployeesByRoom {
  get is EmployeeRoomOps.Read<Employee>;
  createOrUpdate is EmployeeRoomOps.CreateOrUpdateAsync<Employee>;
  update is EmployeeRoomOps.CustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is EmployeeRoomOps.DeleteSync<Employee>;
  list is EmployeeRoomOps.List<Employee>;
  move is EmployeeRoomOps.ActionSync<Employee, MoveRequest, MoveResponse>;
}

model MoveRequest {
  from: string;

  to: string;
}

model MoveResponse {
  movingStatus: string;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    expect(provider.resources).toHaveLength(4);
    ok(provider.resources);
    const employee = provider.resources[0];
    ok(employee);
    expect(employee).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Building",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["buildings"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}",
      }),
    });

    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            {
              operationGroup: "EmployeesByBuilding",
              name: "createOrUpdate",
              kind: "createOrUpdate",
            },
          ],
          delete: [{ operationGroup: "EmployeesByBuilding", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "EmployeesByBuilding", name: "get", kind: "read" }],
          update: [{ operationGroup: "EmployeesByBuilding", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "EmployeesByBuilding", name: "move", kind: "action" }],
        lists: [{ operationGroup: "EmployeesByBuilding", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["buildings", "employeeResources"],
      },
      resourceName: "BuildingsEmployeeResources",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}/employeeResources/{employeeId}",
    });

    const roomScope = provider.resources[1];
    expect(roomScope).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Room",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["buildings", "rooms"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}/rooms/{roomId}",
      }),
    });

    ok(roomScope);
    checkResolvedOperations(roomScope, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "EmployeesByRoom", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "EmployeesByRoom", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "EmployeesByRoom", name: "get", kind: "read" }],
          update: [{ operationGroup: "EmployeesByRoom", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "EmployeesByRoom", name: "move", kind: "action" }],
        lists: [{ operationGroup: "EmployeesByRoom", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["buildings", "rooms", "employeeResources"],
      },
      resourceName: "RoomsEmployeeResources",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}/rooms/{roomId}/employeeResources/{employeeId}",
    });

    const building = provider.resources[2];
    ok(building);
    expect(building).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      operations: {
        lifecycle: {},
        actions: [],
        lists: [],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["buildings"],
      },
      resourceName: "Building",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}",
    });
    const room = provider.resources[3];
    ok(room);
    expect(room).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      operations: {
        lifecycle: {},
        actions: [],
        lists: [],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["buildings", "rooms"],
      },
      resourceName: "Room",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}/rooms/{roomId}",
    });
  });

  it("allows overriding resource name for legacy endpoints", async () => {
    const { program } = await Tester.compile(`

using Azure.Core;

@armProviderNamespace
@service(#{ title: "ContosoProviderHubClient" })
@versioned(Versions)
namespace Microsoft.ContosoProviderHub;

enum Versions {
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v2021_20_01_preview: "2021-10-01-preview",
}

// For more information about the proxy vs tracked,
// see https://armwiki.azurewebsites.net/rp_onboarding/tracked_vs_proxy_resources.html?q=proxy%20resource
model Employee is ProxyResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  ResourceProvisioningState,

  Provisioning: "Provisioning",

  Updating: "Updating",

  Deleting: "Deleting",

  Accepted: "Accepted",

  string,
}

interface Operations extends Azure.ResourceManager.Operations {}

alias EmployeeBuildingOps = Azure.ResourceManager.Legacy.LegacyOperations<
  {
    ...ApiVersionParameter;
    ...SubscriptionIdParameter;
    ...ResourceGroupParameter;
    ...Azure.ResourceManager.Legacy.Provider;

    @path
    @segment("buildings")
    @key
    @pattern("^[a-zA-Z](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$")
    buildingName: string;
  },
  {
    @path
    @segment("employeeResources")
    @key
    @pattern("^[^*#&+:<>?]+$")
    employeeId: string;
  },
  ResourceName = "EmployeesForBuilding",
>;

@armResourceOperations
interface EmployeesByBuilding {
  get is EmployeeBuildingOps.Read<Employee>;
  createOrUpdate is EmployeeBuildingOps.CreateOrUpdateAsync<Employee>;
  update is EmployeeBuildingOps.CustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is EmployeeBuildingOps.DeleteSync<Employee>;
  list is EmployeeBuildingOps.List<Employee>;
  move is EmployeeBuildingOps.ActionSync<Employee, MoveRequest, MoveResponse>;
}

model MoveRequest {
  from: string;

  to: string;
}

model MoveResponse {
  movingStatus: string;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    expect(provider.resources).toHaveLength(2);
    ok(provider.resources);
    const employee = provider.resources[0];
    ok(employee);
    expect(employee).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Building",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["buildings"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}",
      }),
    });

    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            {
              operationGroup: "EmployeesByBuilding",
              name: "createOrUpdate",
              kind: "createOrUpdate",
            },
          ],
          delete: [{ operationGroup: "EmployeesByBuilding", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "EmployeesByBuilding", name: "get", kind: "read" }],
          update: [{ operationGroup: "EmployeesByBuilding", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "EmployeesByBuilding", name: "move", kind: "action" }],
        lists: [{ operationGroup: "EmployeesByBuilding", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["buildings", "employeeResources"],
      },
      resourceName: "EmployeesForBuilding",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}/employeeResources/{employeeId}",
    });
    const building = provider.resources[1];
    ok(building);
    expect(building).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      operations: {
        lifecycle: {},
        actions: [],
        lists: [],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["buildings"],
      },
      resourceName: "Building",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}",
    });
  });
  it("collects operation information for routed endpoints", async () => {
    const { program } = await Tester.compile(`

using Azure.Core;

@armProviderNamespace
@service(#{ title: "ContosoProviderHubClient" })
@versioned(Versions)
namespace Microsoft.ContosoProviderHub;

enum Versions {
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v2021_20_01_preview: "2021-10-01-preview",
}

// For more information about the proxy vs tracked,
// see https://armwiki.azurewebsites.net/rp_onboarding/tracked_vs_proxy_resources.html?q=proxy%20resource
model Employee is ProxyResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  ResourceProvisioningState,

  Provisioning: "Provisioning",

  Updating: "Updating",

  Deleting: "Deleting",

  Accepted: "Accepted",

  string,
}

interface Operations extends Azure.ResourceManager.Operations {}

alias BuildingParams = {
  ...ApiVersionParameter;
  ...SubscriptionIdParameter;
  ...ResourceGroupParameter;

  @path
  @segment("buildings")
  @key
  @pattern("^[a-zA-Z](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$")
  buildingName: string;
};

alias EmployeeParams = {
  @path
  @segment("employeeResources")
  @key
  @pattern("^[^*#&+:<>?]+$")
  employeeId: string;
};

alias EmployeeRoomOps = Azure.ResourceManager.Legacy.RoutedOperations<
  {
    ...BuildingParams;

    @path
    @segment("rooms")
    @key
    roomId: string;
  },
  EmployeeParams,
  ResourceRoute = #{
    route: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}/rooms/{roomId}/employeeResources",
  }
>;

alias EmployeeBuildingOps = Azure.ResourceManager.Legacy.RoutedOperations<
  BuildingParams,
  EmployeeParams,
  ResourceRoute = #{
    route: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}/employeeResources",
  }
>;

@armResourceOperations(#{ allowStaticRoutes: true })
interface EmployeesByBuilding {
  get is EmployeeBuildingOps.Read<Employee>;
  createOrUpdate is EmployeeBuildingOps.CreateOrUpdateAsync<Employee>;
  update is EmployeeBuildingOps.CustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<
      Employee,
      EmployeeProperties
    >
  >;
  delete is EmployeeBuildingOps.DeleteSync<Employee>;
  list is EmployeeBuildingOps.List<Employee>;
  @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}/employeeResources/{employeeId}/otherResource/thirdResource/{addedId}/move")
  move is EmployeeBuildingOps.ActionSync<
    Employee,
    MoveRequest,
    MoveResponse,
    Parameters = {
      
      @path
      @key
      addedId: string;
    }
  >;
}

@armResourceOperations(#{ allowStaticRoutes: true })
interface EmployeesByRoom {
  get is EmployeeRoomOps.Read<Employee>;
  createOrUpdate is EmployeeRoomOps.CreateOrUpdateAsync<Employee>;
  update is EmployeeRoomOps.CustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<
      Employee,
      EmployeeProperties
    >
  >;
  delete is EmployeeRoomOps.DeleteSync<Employee>;
  list is EmployeeRoomOps.List<Employee>;
  @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}/rooms/{roomId}/employeeResources/{employeeId}/roomMove/move")
  move is EmployeeRoomOps.ActionSync<Employee, MoveRequest, MoveResponse>;
}

model MoveRequest {
  from: string;

  to: string;
}

model MoveResponse {
  movingStatus: string;
}

`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    expect(provider.resources).toHaveLength(4);
    ok(provider.resources);
    const employee = provider.resources[0];
    ok(employee);
    expect(employee).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Building",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["buildings"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}",
      }),
    });

    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            {
              operationGroup: "EmployeesByBuilding",
              name: "createOrUpdate",
              kind: "createOrUpdate",
            },
          ],
          delete: [{ operationGroup: "EmployeesByBuilding", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "EmployeesByBuilding", name: "get", kind: "read" }],
          update: [{ operationGroup: "EmployeesByBuilding", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "EmployeesByBuilding", name: "move", kind: "action" }],
        lists: [{ operationGroup: "EmployeesByBuilding", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["buildings", "employeeResources"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}/employeeResources/{employeeId}",
      resourceName: "BuildingsEmployeeResources",
    });

    const roomScope = provider.resources[1];

    ok(roomScope);
    expect(roomScope).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Room",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["buildings", "rooms"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}/rooms/{roomId}",
      }),
    });
    checkResolvedOperations(roomScope, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "EmployeesByRoom", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "EmployeesByRoom", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "EmployeesByRoom", name: "get", kind: "read" }],
          update: [{ operationGroup: "EmployeesByRoom", name: "update", kind: "update" }],
        },
        actions: [{ operationGroup: "EmployeesByRoom", name: "move", kind: "action" }],
        lists: [{ operationGroup: "EmployeesByRoom", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["buildings", "rooms", "employeeResources"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}/rooms/{roomId}/employeeResources/{employeeId}",
      resourceName: "RoomsEmployeeResources",
    });
    const building = provider.resources[2];
    ok(building);
    expect(building).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      operations: {
        lifecycle: {},
        actions: [],
        lists: [],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["buildings"],
      },
      resourceName: "Building",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}",
    });
    const room = provider.resources[3];
    ok(room);
    expect(room).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      operations: {
        lifecycle: {},
        actions: [],
        lists: [],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["buildings", "rooms"],
      },
      resourceName: "Room",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/buildings/{buildingName}/rooms/{roomId}",
    });
  });
  it("collects operation information for networkSecurityPerimeters", async () => {
    const { program } = await Tester.compile(`

using Azure.Core;

@versioned(Versions)
@armProviderNamespace
namespace Microsoft.ContosoProviderHub;
enum Versions {
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v2025_11_19_preview: "2025-11-19-preview",
}

interface Operations extends Azure.ResourceManager.Operations {}

// For more information about the proxy vs tracked,
// see https://armwiki.azurewebsites.net/rp_onboarding/tracked_vs_proxy_resources.html?q=proxy%20resource
@parentResource(ResourceGroupLocationResource)
model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  ResourceProvisioningState,

  Provisioning: "Provisioning",

  Updating: "Updating",

  Deleting: "Deleting",

  Accepted: "Accepted",

  string,
}

model NetworkSecurityPerimeterConfiguration is Azure.ResourceManager.NspConfiguration;
alias NspConfigurationOperations = Azure.ResourceManager.NspConfigurations<NetworkSecurityPerimeterConfiguration>;

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
  update is ArmCustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is ArmResourceDeleteSync<Employee>;
  listByLocation is ArmResourceListByParent<Employee>;
  move is ArmResourceActionSync<Employee, MoveRequest, MoveResponse>;
  checkExistence is ArmResourceCheckExistence<Employee>;
}

@armResourceOperations(PrivateLinkResource)
interface EmployeeNetworkSecurityPerimeterConfigurations {
  list is NspConfigurationOperations.ListByParent<Employee>;
  get is NspConfigurationOperations.Read<Employee>;
}

model MoveRequest {
  from: string;

  to: string;
}

model MoveResponse {
  movingStatus: string;
}

@armResourceOperations
interface Dependents {
  get is ArmResourceRead<Dependent>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Dependent>;
  update is ArmCustomPatchSync<
    Dependent,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Dependent, DependentProperties>
  >;
  delete is ArmResourceDeleteSync<Dependent>;
  list is ArmResourceListByParent<Dependent>;
}

@armResourceOperations(PrivateLinkResource)
interface DependentNetworkSecurityPerimeterConfigurations {
  list is NspConfigurationOperations.ListByParent<Dependent>;
  get is NspConfigurationOperations.Read<Dependent>;
}

@parentResource(Employee)
model Dependent is ProxyResource<DependentProperties> {
  ...ResourceNameParameter<Dependent>;
}

model DependentProperties {
  age: int32;
  gender: string;

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    expect(provider.resources).toHaveLength(5);
    ok(provider.resources);
    const employee = provider.resources[0];
    ok(employee);
    expect(employee).toMatchObject({
      kind: "Tracked",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Location",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["locations"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/locations/{location}",
      }),
    });

    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Employees", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Employees", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Employees", name: "get", kind: "read" }],
          update: [{ operationGroup: "Employees", name: "update", kind: "update" }],
          checkExistence: [
            { operationGroup: "Employees", name: "checkExistence", kind: "checkExistence" },
          ],
        },
        actions: [{ operationGroup: "Employees", name: "move", kind: "action" }],
        lists: [{ operationGroup: "Employees", name: "listByLocation", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["locations", "employees"],
      },
      resourceName: "Employee",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/locations/{location}/employees/{employeeName}",
    });

    const dependent = provider.resources[3];
    ok(dependent);
    expect(dependent).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Employee",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["locations", "employees"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/locations/{location}/employees/{employeeName}",
      }),
    });

    checkResolvedOperations(dependent, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Dependents", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Dependents", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Dependents", name: "get", kind: "read" }],
          update: [{ operationGroup: "Dependents", name: "update", kind: "update" }],
        },
        lists: [{ operationGroup: "Dependents", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["locations", "employees", "dependents"],
      },
      resourceName: "Dependent",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/locations/{location}/employees/{employeeName}/dependents/{dependentName}",
    });

    const nsp = provider.resources[1];
    ok(nsp);
    expect(nsp).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Employee",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["locations", "employees"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/locations/{location}/employees/{employeeName}",
      }),
    });
    checkResolvedOperations(nsp, {
      operations: {
        lists: [
          {
            operationGroup: "EmployeeNetworkSecurityPerimeterConfigurations",
            name: "list",
            kind: "list",
          },
        ],
        lifecycle: {
          read: [
            {
              operationGroup: "EmployeeNetworkSecurityPerimeterConfigurations",
              name: "get",
              kind: "read",
            },
          ],
        },
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["locations", "employees", "networkSecurityPerimeterConfigurations"],
      },
      resourceName: "EmployeeNetworkSecurityPerimeterConfiguration",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/locations/{location}/employees/{employeeName}/networkSecurityPerimeterConfigurations/{networkSecurityPerimeterConfigurationName}",
    });

    const perimeterForDepInstance = provider.resources[2];
    ok(perimeterForDepInstance);
    expect(perimeterForDepInstance).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Dependent",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["locations", "employees", "dependents"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/locations/{location}/employees/{employeeName}/dependents/{dependentName}",
      }),
    });

    checkResolvedOperations(perimeterForDepInstance, {
      operations: {
        lists: [
          {
            operationGroup: "DependentNetworkSecurityPerimeterConfigurations",
            name: "list",
            kind: "list",
          },
        ],
        lifecycle: {
          read: [
            {
              operationGroup: "DependentNetworkSecurityPerimeterConfigurations",
              name: "get",
              kind: "read",
            },
          ],
        },
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["locations", "employees", "dependents", "networkSecurityPerimeterConfigurations"],
      },
      resourceName: "DependentNetworkSecurityPerimeterConfiguration",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/locations/{location}/employees/{employeeName}/dependents/{dependentName}/networkSecurityPerimeterConfigurations/{networkSecurityPerimeterConfigurationName}",
    });

    const location = provider.resources[4];
    ok(location);
    expect(location).toMatchObject({
      type: expect.anything(),
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      scope: "ResourceGroup",
      resourceName: "Location",
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["locations"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/locations/{location}",
    });

    checkArmOperationsHas(provider.providerOperations, [
      { operationGroup: "Operations", name: "list", kind: "other" },
    ]);
  });

  it("allows overriding resource name for network security perimeters", async () => {
    const { program } = await Tester.compile(`

using Azure.Core;

@versioned(Versions)
@armProviderNamespace
namespace Microsoft.ContosoProviderHub;
enum Versions {
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v2025_11_19_preview: "2025-11-19-preview",
}

interface Operations extends Azure.ResourceManager.Operations {}

// For more information about the proxy vs tracked,
// see https://armwiki.azurewebsites.net/rp_onboarding/tracked_vs_proxy_resources.html?q=proxy%20resource
model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  ResourceProvisioningState,

  Provisioning: "Provisioning",

  Updating: "Updating",

  Deleting: "Deleting",

  Accepted: "Accepted",

  string,
}

model NetworkSecurityPerimeterConfiguration is Azure.ResourceManager.NspConfiguration;
alias NspConfigurationOperations = Azure.ResourceManager.NspConfigurations<NetworkSecurityPerimeterConfiguration, ResourceName = "NetworkSecurityPerimeterConfiguration">;

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
  update is ArmCustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is ArmResourceDeleteSync<Employee>;
  listByResourceGroup is ArmResourceListByParent<Employee>;
  listBySubscription is ArmListBySubscription<Employee>;
  move is ArmResourceActionSync<Employee, MoveRequest, MoveResponse>;

  checkExistence is ArmResourceCheckExistence<Employee>;
}

@armResourceOperations(PrivateLinkResource)
interface EmployeeNetworkSecurityPerimeterConfigurations {
  list is NspConfigurationOperations.ListByParent<Employee>;
  get is NspConfigurationOperations.Read<Employee>;
}

model MoveRequest {
  from: string;

  to: string;
}

model MoveResponse {
  movingStatus: string;
}

@armResourceOperations
interface Dependents {
  get is ArmResourceRead<Dependent>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Dependent>;
  update is ArmCustomPatchSync<
    Dependent,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Dependent, DependentProperties>
  >;
  delete is ArmResourceDeleteSync<Dependent>;
  list is ArmResourceListByParent<Dependent>;
}

@armResourceOperations(PrivateLinkResource)
interface DependentNetworkSecurityPerimeterConfigurations {
  list is NspConfigurationOperations.ListByParent<Dependent>;
  get is NspConfigurationOperations.Read<Dependent>;
}

@parentResource(Employee)
model Dependent is ProxyResource<DependentProperties> {
  ...ResourceNameParameter<Dependent>;
}

model DependentProperties {
  age: int32;
  gender: string;

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    expect(provider.resources).toHaveLength(4);
    ok(provider.resources);
    const employee = provider.resources[0];
    ok(employee);
    expect(employee).toMatchObject({
      kind: "Tracked",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: undefined,
    });

    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Employees", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Employees", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Employees", name: "get", kind: "read" }],
          update: [{ operationGroup: "Employees", name: "update", kind: "update" }],
          checkExistence: [
            { operationGroup: "Employees", name: "checkExistence", kind: "checkExistence" },
          ],
        },
        actions: [{ operationGroup: "Employees", name: "move", kind: "action" }],
        lists: [
          { operationGroup: "Employees", name: "listBySubscription", kind: "list" },
          { operationGroup: "Employees", name: "listByResourceGroup", kind: "list" },
        ],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceName: "Employee",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const nsp = provider.resources[1];
    ok(nsp);
    expect(nsp).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Employee",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["employees"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
      }),
    });
    checkResolvedOperations(nsp, {
      operations: {
        lists: [
          {
            operationGroup: "EmployeeNetworkSecurityPerimeterConfigurations",
            name: "list",
            kind: "list",
          },
          {
            operationGroup: "DependentNetworkSecurityPerimeterConfigurations",
            name: "list",
            kind: "list",
          },
        ],
        lifecycle: {
          read: [
            {
              operationGroup: "EmployeeNetworkSecurityPerimeterConfigurations",
              name: "get",
              kind: "read",
            },
          ],
        },
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees", "networkSecurityPerimeterConfigurations"],
      },
      resourceName: "NetworkSecurityPerimeterConfiguration",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/networkSecurityPerimeterConfigurations/{networkSecurityPerimeterConfigurationName}",
    });

    checkArmOperationsHas(provider.providerOperations, [
      { operationGroup: "Operations", name: "list", kind: "other" },
    ]);
  });
  it("allows overriding parameter name for network security perimeters", async () => {
    const { program } = await Tester.compile(`

using Azure.Core;

@versioned(Versions)
@armProviderNamespace
namespace Microsoft.ContosoProviderHub;
enum Versions {
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v2025_11_19_preview: "2025-11-19-preview",
}

interface Operations extends Azure.ResourceManager.Operations {}

// For more information about the proxy vs tracked,
// see https://armwiki.azurewebsites.net/rp_onboarding/tracked_vs_proxy_resources.html?q=proxy%20resource
model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  ResourceProvisioningState,

  Provisioning: "Provisioning",

  Updating: "Updating",

  Deleting: "Deleting",

  Accepted: "Accepted",

  string,
}

model NetworkSecurityPerimeterConfiguration is Azure.ResourceManager.NspConfiguration;
alias NspConfigurationOperations = Azure.ResourceManager.NspConfigurations<NetworkSecurityPerimeterConfiguration, ResourceName = "NetworkSecurityPerimeterConfiguration", NspConfigurationKeyName="nspName">;

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
  update is ArmCustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
  delete is ArmResourceDeleteSync<Employee>;
  listByResourceGroup is ArmResourceListByParent<Employee>;
  listBySubscription is ArmListBySubscription<Employee>;
  move is ArmResourceActionSync<Employee, MoveRequest, MoveResponse>;

  checkExistence is ArmResourceCheckExistence<Employee>;
}

model ReconcileRequest {
  force: boolean;
}

model ReconcileResponse {
  status: string;
}
@armResourceOperations(NetworkSecurityPerimeterConfiguration)
interface EmployeeNetworkSecurityPerimeterConfigurations {
  list is NspConfigurationOperations.ListByParent<Employee>;
  get is NspConfigurationOperations.Read<Employee>;
  reconcile is NspConfigurationOperations.Action<
    Employee,
    ReconcileRequest,
    ReconcileResponse,
    KeyName = "reconciledNspName"
  >;
}

model MoveRequest {
  from: string;

  to: string;
}

model MoveResponse {
  movingStatus: string;
}

`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    expect(provider.resources).toHaveLength(2);
    ok(provider.resources);
    const employee = provider.resources[0];
    ok(employee);
    expect(employee).toMatchObject({
      kind: "Tracked",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: undefined,
    });

    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Employees", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Employees", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Employees", name: "get", kind: "read" }],
          update: [{ operationGroup: "Employees", name: "update", kind: "update" }],
          checkExistence: [
            { operationGroup: "Employees", name: "checkExistence", kind: "checkExistence" },
          ],
        },
        actions: [{ operationGroup: "Employees", name: "move", kind: "action" }],
        lists: [
          { operationGroup: "Employees", name: "listBySubscription", kind: "list" },
          { operationGroup: "Employees", name: "listByResourceGroup", kind: "list" },
        ],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees"],
      },
      resourceName: "Employee",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
    });

    const nsp = provider.resources[1];
    ok(nsp);
    expect(nsp).toMatchObject({
      kind: "Proxy",
      providerNamespace: "Microsoft.ContosoProviderHub",
      type: expect.anything(),
      scope: "ResourceGroup",
      parent: expect.objectContaining({
        resourceName: "Employee",
        resourceType: {
          provider: "Microsoft.ContosoProviderHub",
          types: ["employees"],
        },
        resourceInstancePath:
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}",
      }),
    });
    checkResolvedOperations(nsp, {
      operations: {
        lists: [
          {
            operationGroup: "EmployeeNetworkSecurityPerimeterConfigurations",
            name: "list",
            kind: "list",
          },
        ],
        lifecycle: {
          read: [
            {
              operationGroup: "EmployeeNetworkSecurityPerimeterConfigurations",
              name: "get",
              kind: "read",
              path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/networkSecurityPerimeterConfigurations/{nspName}",
            },
          ],
        },
        actions: [
          {
            operationGroup: "EmployeeNetworkSecurityPerimeterConfigurations",
            name: "reconcile",
            kind: "action",
            path: "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/networkSecurityPerimeterConfigurations/{reconciledNspName}/reconcile",
          },
        ],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["employees", "networkSecurityPerimeterConfigurations"],
      },
      resourceName: "NetworkSecurityPerimeterConfiguration",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/{employeeName}/networkSecurityPerimeterConfigurations/{nspName}",
    });

    checkArmOperationsHas(provider.providerOperations, [
      { operationGroup: "Operations", name: "list", kind: "other" },
    ]);
  });

  it("defines multiple ARM services", async () => {
    const { program } = await Tester.compile(`
      @service
      @armProviderNamespace
      namespace Microsoft.ServiceA {
        model ResA is TrackedResource<{}> {
          @key @segment("foos") @path name: string;
        }
        
        @armResourceOperations
        interface ResAOperations {
          get is ArmResourceRead<ResA>;
        }
      }

      @service
      @armProviderNamespace
      namespace Microsoft.ServiceB {
        model ResB is TrackedResource<{}> {
          @key @segment("foos") @path name: string;
        }

         
        @armResourceOperations
        interface ResBOperations {
          get is ArmResourceRead<ResB>;
        }
      }
    `);

    const provider = resolveArmResources(program);
    ok(provider.resources);
    expect(provider.resources).toHaveLength(2);
    const [ResA, ResB] = provider.resources;
    expect(ResA.kind).toEqual("Tracked");
    expect(ResA.resourceName).toEqual("ResA");
    expect(ResA.providerNamespace).toEqual("Microsoft.ServiceA");
    expect(ResB.kind).toEqual("Tracked");
    expect(ResB.resourceName).toEqual("ResB");
    expect(ResB.providerNamespace).toEqual("Microsoft.ServiceB");
  });

  // Regression test for https://github.com/Azure/typespec-azure/issues/3776
  it("specifying provider namespace name should be respected in routes", async () => {
    const { program } = await Tester.compile(`
      @service
      @armProviderNamespace("Provider.A")
      namespace Microsoft.ServiceA {
        model ResA is TrackedResource<{}> {
          @key @segment("foos") @path name: string;
        }
        
        @armResourceOperations
        interface ResAOperations {
          get is ArmResourceRead<ResA>;
        }
      }

      @service
      @armProviderNamespace("Provider.B")
      namespace Microsoft.ServiceB {
        model ResB is TrackedResource<{}> {
          @key @segment("foos") @path name: string;
        }

        @armResourceOperations
        interface ResBOperations {
          get is ArmResourceRead<ResB>;
        }
      }
    `);

    const provider = resolveArmResources(program);
    ok(provider.resources);
    expect(provider.resources).toHaveLength(2);
    const [ResA, ResB] = provider.resources;
    expect(ResA.resourceName).toEqual("ResA");
    expect(ResA.providerNamespace).toEqual("Provider.A");
    expect(ResA.resourceInstancePath).toEqual(
      "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Provider.A/foos/{name}",
    );
    expect(ResB.resourceName).toEqual("ResB");
    expect(ResB.providerNamespace).toEqual("Provider.B");
    expect(ResB.resourceInstancePath).toEqual(
      "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Provider.B/foos/{name}",
    );
  });

  const noProviderResourceGroupSpec = `
using Azure.Core;

@armProviderNamespace
namespace Microsoft.Resources;

interface Operations extends Azure.ResourceManager.Operations {}

@subscriptionResource
model ResourceGroup is TrackedResource<ResourceGroupProperties> {
  @key("resourceGroupName")
  @segment("resourceGroups")
  @path
  name: string;
}

model ResourceGroupProperties {
  @visibility(Lifecycle.Read)
  provisioningState?: ResourceProvisioningState;
}

@armResourceOperations
interface ResourceGroups {
  list is ArmResourceListByParent<ResourceGroup, Provider = {}>;
  get is ArmResourceRead<ResourceGroup, Provider = {}>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<ResourceGroup, Provider = {}>;
  update is ArmCustomPatchSync<ResourceGroup, Provider = {}>;
  delete is ArmResourceDeleteWithoutOkAsync<ResourceGroup, Provider = {}>;
}
`;

  it("generates correct paths for subscription resource without provider using empty Provider", async () => {
    const { program } = await Tester.compile(noProviderResourceGroupSpec);

    const provider = resolveArmResources(program);
    const resourceGroup = provider.resources?.find((r) => r.resourceName === "ResourceGroup");
    ok(resourceGroup, "ResourceGroup resource should be found");

    // Validate path - should NOT contain /providers/Microsoft.Resources/
    expect(resourceGroup.resourceInstancePath).toEqual(
      "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}",
    );
  });

  it("resolveArmResources correctly identifies subscription resource without provider", async () => {
    const { program } = await Tester.compile(noProviderResourceGroupSpec);

    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    const resourceGroup = provider.resources?.find((r) => r.resourceName === "ResourceGroup");
    ok(resourceGroup, "ResourceGroup resource should exist in resolved ARM resources");
    expect(resourceGroup.resourceType.provider).toEqual("Microsoft.Resources");
    expect(resourceGroup.resourceType.types).toEqual(["resourceGroups"]);
  });

  it("versioned spec with parent-child resources does not produce duplicate resources", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
@service(#{ title: "Azure Management emitter Testing" })
@versioned(Versions)
namespace Microsoft.ContosoProviderHub;

enum Versions {
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  \`2021-10-01-preview\`,
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  \`2022-01-01\`,
}

model EmployeeParent is TrackedResource<EmployeeParentProperties> {
  ...ResourceNameParameter<EmployeeParent>;
}

model EmployeeParentProperties {
}

@parentResource(EmployeeParent)
model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {
}

interface Operations extends Azure.ResourceManager.Operations {}

@armResourceOperations
interface EmployeesParent {
  get is ArmResourceRead<EmployeeParent>;
}

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    ok(provider.resources);
    // Should have exactly 2 resources (EmployeeParent and Employee), no duplicates
    expect(provider.resources).toHaveLength(2);
    const resourceNames = provider.resources.map((r) => r.resourceName);
    expect(resourceNames).toContain("EmployeeParent");
    expect(resourceNames).toContain("Employee");
  });

  it("separates cross-scope LegacyOperations with default resource names into distinct resources", async () => {
    const { program } = await Tester.compile(`

using Azure.Core;

@armProviderNamespace
@service(#{ title: "ContosoProviderHubClient" })
@versioned(Versions)
namespace Microsoft.ContosoProviderHub;

enum Versions {
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v2021_20_01_preview: "2021-10-01-preview",
}

@subscriptionResource
model SupportTicketDetails is ProxyResource<SupportTicketProperties> {
  ...ResourceNameParameter<
    Resource = SupportTicketDetails,
    KeyName = "supportTicketName",
    SegmentName = "supportTickets",
    NamePattern = ""
  >;
}

model SupportTicketProperties {
  description?: string;
}

interface Operations extends Azure.ResourceManager.Operations {}

// Subscription-scoped operations (includes SubscriptionIdParameter)
alias SubTicketOps = Azure.ResourceManager.Legacy.LegacyOperations<
  {
    ...ApiVersionParameter;
    ...SubscriptionIdParameter;
    ...Azure.ResourceManager.Legacy.Provider;
  },
  {
    @segment("supportTickets")
    @key
    @TypeSpec.Http.path
    supportTicketName: string;
  }
>;

// Tenant-scoped operations (no SubscriptionIdParameter)
alias TenantTicketOps = Azure.ResourceManager.Legacy.LegacyOperations<
  {
    ...ApiVersionParameter;
    ...Azure.ResourceManager.Legacy.Provider;
  },
  {
    @segment("supportTickets")
    @key
    @TypeSpec.Http.path
    supportTicketName: string;
  }
>;

@armResourceOperations
interface SupportTickets {
  get is SubTicketOps.Read<SupportTicketDetails>;
  list is SubTicketOps.List<SupportTicketDetails>;
}

@armResourceOperations
interface SupportTicketsNoSubscription {
  get is TenantTicketOps.Read<SupportTicketDetails>;
  list is TenantTicketOps.List<SupportTicketDetails>;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    ok(provider.resources);
    // Should produce 2 separate resources: one subscription-scoped, one tenant-scoped
    expect(provider.resources).toHaveLength(2);

    const subResource = provider.resources.find(
      (r) =>
        r.resourceInstancePath ===
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/supportTickets/{supportTicketName}",
    );
    ok(subResource);
    expect(subResource.scope).toEqual("Subscription");

    checkResolvedOperations(subResource, {
      operations: {
        lifecycle: {
          read: [{ operationGroup: "SupportTickets", name: "get", kind: "read" }],
        },
        lists: [{ operationGroup: "SupportTickets", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["supportTickets"],
      },
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/supportTickets/{supportTicketName}",
    });

    const tenantResource = provider.resources.find(
      (r) =>
        r.resourceInstancePath ===
        "/providers/Microsoft.ContosoProviderHub/supportTickets/{supportTicketName}",
    );
    ok(tenantResource);
    expect(tenantResource.scope).toEqual("Tenant");

    checkResolvedOperations(tenantResource, {
      operations: {
        lifecycle: {
          read: [{ operationGroup: "SupportTicketsNoSubscription", name: "get", kind: "read" }],
        },
        lists: [{ operationGroup: "SupportTicketsNoSubscription", name: "list", kind: "list" }],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["supportTickets"],
      },
      resourceInstancePath:
        "/providers/Microsoft.ContosoProviderHub/supportTickets/{supportTicketName}",
    });
  });

  it("separates cross-scope LegacyOperations with explicit same resource name by path", async () => {
    const { program } = await Tester.compile(`

using Azure.Core;

@armProviderNamespace
@service(#{ title: "ContosoProviderHubClient" })
@versioned(Versions)
namespace Microsoft.ContosoProviderHub;

enum Versions {
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v2021_20_01_preview: "2021-10-01-preview",
}

@subscriptionResource
model SupportTicketDetails is ProxyResource<SupportTicketProperties> {
  ...ResourceNameParameter<
    Resource = SupportTicketDetails,
    KeyName = "supportTicketName",
    SegmentName = "supportTickets",
    NamePattern = ""
  >;
}

model SupportTicketProperties {
  description?: string;
}

interface Operations extends Azure.ResourceManager.Operations {}

// Subscription-scoped operations with explicit resource name
alias SubTicketOps = Azure.ResourceManager.Legacy.LegacyOperations<
  {
    ...ApiVersionParameter;
    ...SubscriptionIdParameter;
    ...Azure.ResourceManager.Legacy.Provider;
  },
  {
    @segment("supportTickets")
    @key
    @TypeSpec.Http.path
    supportTicketName: string;
  },
  ResourceName = "SupportTickets",
>;

// Tenant-scoped operations with same explicit resource name
alias TenantTicketOps = Azure.ResourceManager.Legacy.LegacyOperations<
  {
    ...ApiVersionParameter;
    ...Azure.ResourceManager.Legacy.Provider;
  },
  {
    @segment("supportTickets")
    @key
    @TypeSpec.Http.path
    supportTicketName: string;
  },
  ResourceName = "SupportTickets",
>;

@armResourceOperations
interface SupportTickets {
  get is SubTicketOps.Read<SupportTicketDetails>;
  list is SubTicketOps.List<SupportTicketDetails>;
}

@armResourceOperations
interface SupportTicketsNoSubscription {
  get is TenantTicketOps.Read<SupportTicketDetails>;
  list is TenantTicketOps.List<SupportTicketDetails>;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    ok(provider.resources);
    // Same explicit resource name should not merge resources at different paths/scopes.
    expect(provider.resources).toHaveLength(2);

    const subResource = provider.resources.find(
      (r) =>
        r.resourceInstancePath ===
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/supportTickets/{supportTicketName}",
    );
    ok(subResource);
    expect(subResource.resourceName).toEqual("SupportTickets");
    expect(subResource.operations.lifecycle.read).toHaveLength(1);
    checkArmOperationsHas(subResource.operations.lists, [
      { operationGroup: "SupportTickets", name: "list", kind: "list" },
      { operationGroup: "SupportTicketsNoSubscription", name: "list", kind: "list" },
    ]);

    const tenantResource = provider.resources.find(
      (r) =>
        r.resourceInstancePath ===
        "/providers/Microsoft.ContosoProviderHub/supportTickets/{supportTicketName}",
    );
    ok(tenantResource);
    expect(tenantResource.resourceName).toEqual("SupportTickets");
    expect(tenantResource.operations.lifecycle.read).toHaveLength(1);
    checkArmOperationsHas(tenantResource.operations.lists, [
      { operationGroup: "SupportTickets", name: "list", kind: "list" },
      { operationGroup: "SupportTicketsNoSubscription", name: "list", kind: "list" },
    ]);
  });

  it.each([
    { propertyType: "{}" },
    { propertyType: "unknown" },
    { propertyType: "Record<unknown>" },
  ])(
    "collects operation information for GenericResource with $propertyType properties",
    async ({ propertyType }) => {
      const { program } = await Tester.compile(`

using Azure.Core;

@armProviderNamespace
@service(#{ title: "ContosoProviderHubClient" })
@versioned(Versions)
namespace Microsoft.Resources {
  enum Versions {
    @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
    v2021_20_01_preview: "2021-10-01-preview",
  }

  model MyGenericResource
    is Azure.ResourceManager.Legacy.GenericResource<${propertyType}> {
  }

  alias genericOps = Azure.ResourceManager.Legacy.RoutedOperations<
    {
      ...ApiVersionParameter;

      @path(#{ allowReserved: true })
      @key
      
      resourceId: string;
    },
    {}
  >;

  interface Operations extends Azure.ResourceManager.Operations {}

  @armResourceOperations
  interface GenericResourceOps {
    get is genericOps.Read<MyGenericResource>;
    createOrUpdate is genericOps.CreateOrUpdateAsync<MyGenericResource>;
    update is genericOps.CustomPatchSync<MyGenericResource, MyGenericResource>;
    delete is genericOps.DeleteWithoutOkAsync<MyGenericResource>;
    checkExistence is genericOps.CheckExistence<MyGenericResource>;
  }
}
`);
      const provider = resolveArmResources(program);
      expect(provider).toBeDefined();
      expect(provider.resources).toBeDefined();
      ok(provider.resources);
      expect(provider.resources).toHaveLength(1);

      const resource = provider.resources[0];
      ok(resource);
      expect(resource).toMatchObject({
        kind: "Proxy",
        providerNamespace: "Microsoft.Resources",
        type: expect.anything(),
      });

      checkResolvedOperations(resource, {
        operations: {
          lifecycle: {
            createOrUpdate: [
              {
                operationGroup: "GenericResourceOps",
                name: "createOrUpdate",
                kind: "createOrUpdate",
              },
            ],
            delete: [{ operationGroup: "GenericResourceOps", name: "delete", kind: "delete" }],
            read: [{ operationGroup: "GenericResourceOps", name: "get", kind: "read" }],
            update: [{ operationGroup: "GenericResourceOps", name: "update", kind: "update" }],
            checkExistence: [
              {
                operationGroup: "GenericResourceOps",
                name: "checkExistence",
                kind: "checkExistence",
              },
            ],
          },
        },
        resourceType: {
          provider: "",
          types: [],
        },
        resourceInstancePath: "/{resourceId}",
        resourceName: "",
      });
    },
  );

  it.each(["default", "current"])(
    "provides singleton information for @singleton('%s') decorated resources",
    async (singletonKey) => {
      const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

@singleton("${singletonKey}")
model SingletonResource is ProxyResource<SingletonResourceProperties> {
  ...ResourceNameParameter<SingletonResource>;
}

model SingletonResourceProperties {
  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  string,
  ResourceProvisioningState,
}

model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@armResourceOperations
interface SingletonResources {
  get is ArmResourceRead<SingletonResource>;
  createOrUpdate is ArmResourceCreateOrReplaceSync<SingletonResource>;
}

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
}
`);
      const provider = resolveArmResources(program);
      expect(provider).toBeDefined();
      expect(provider.resources).toBeDefined();

      const singletonResource = provider.resources!.find(
        (r) => r.type.name === "SingletonResource",
      );
      ok(singletonResource);
      expect(singletonResource.singleton).toBeDefined();
      expect(singletonResource.singleton!.keyValue).toEqual(singletonKey);

      const employee = provider.resources!.find((r) => r.type.name === "Employee");
      ok(employee);
      expect(employee.singleton).toBeUndefined();
    },
  );

  it("provides singleton information for resources with union name type", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

union ExampleSingletonValues {
  salaried: "salaried",
  hourly: "hourly",
  string,
}

@singleton("salaried")
model Employee is TrackedResource<EmployeeProperties> {
  ...ResourceNameParameter<Resource = Employee, Type = ExampleSingletonValues>;
}

model EmployeeProperties {

  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@lroStatus
union ProvisioningState {
  string,
  ResourceProvisioningState,
}

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();

    const employee = provider.resources!.find((r) => r.type.name === "Employee");
    ok(employee);
    expect(employee.resourceType).toEqual({
      provider: "Microsoft.ContosoProviderHub",
      types: ["employees"],
    });
    expect(employee.resourceInstancePath).toEqual(
      "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/employees/salaried",
    );
    expect(employee.singleton).toBeDefined();
    expect(employee.singleton!.keyValue).toEqual(["salaried", "hourly"]);
  });

  it("resolves resource type for nested singleton resources with non-default literal names", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.RecoveryServices;

interface Operations extends Azure.ResourceManager.Operations {}

model VaultResource is TrackedResource<VaultProperties> {
  ...ResourceNameParameter<
    Resource = VaultResource,
    KeyName = "vaultName",
    SegmentName = "vaults",
    NamePattern = ""
  >;
}

model VaultProperties {}

model BackupResourceConfig {}

@singleton("vaultstorageconfig")
@parentResource(VaultResource)
model BackupResourceConfigResource is ProxyResource<BackupResourceConfig> {
  ...ResourceNameParameter<
    Resource = BackupResourceConfigResource,
    KeyName = "backupstorageconfig",
    SegmentName = "backupstorageconfig",
    NamePattern = ""
  >;
}

@armResourceOperations
interface BackupResourceStorageConfigs {
  get is ArmResourceRead<BackupResourceConfigResource>;
  createOrUpdate is ArmResourceCreateOrReplaceSync<BackupResourceConfigResource>;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();

    const storageConfig = provider.resources!.find(
      (r) => r.type.name === "BackupResourceConfigResource",
    );
    ok(storageConfig);
    expect(storageConfig.resourceType).toEqual({
      provider: "Microsoft.RecoveryServices",
      types: ["vaults", "backupstorageconfig"],
    });
    expect(storageConfig.resourceInstancePath).toEqual(
      "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.RecoveryServices/vaults/{vaultName}/backupstorageconfig/vaultstorageconfig",
    );
    expect(storageConfig.singleton).toEqual({ keyValue: "vaultstorageconfig" });
  }, 30_000);

  it("does not create resource entry for non-prefix child resource list", async () => {
    const { program } = await Tester.compile(`
using Azure.Core;

@armProviderNamespace
namespace Microsoft.ContosoProviderHub;

interface Operations extends Azure.ResourceManager.Operations {}

model Test is TrackedResource<{}> {
  ...ResourceNameParameter<Test>;
}

@parentResource(Test)
model Employee is ProxyResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

model EmployeeProperties {
}

@armResourceOperations
interface Tests {
  get is ArmResourceRead<Test>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Test>;
  delete is ArmResourceDeleteWithoutOkAsync<Test>;
  listByResourceGroup is ArmResourceListByParent<Test>;
  listBySubscription is ArmListBySubscription<Test>;
}

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceSync<Employee>;
  delete is ArmResourceDeleteSync<Employee>;
  listByParent is ArmResourceListByParent<Employee>;
  listBySubscription is ArmListBySubscriptionScope<Employee>;
}
`);
    const provider = resolveArmResources(program);
    expect(provider).toBeDefined();
    expect(provider.resources).toBeDefined();
    ok(provider.resources);

    // Find the Employee resource at its normal scope
    const employee = provider.resources.find(
      (r) =>
        r.resourceName === "Employee" &&
        r.resourceInstancePath ===
          "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/tests/{testName}/employees/{employeeName}",
    );
    ok(employee);
    expect(employee).toMatchObject({
      providerNamespace: "Microsoft.ContosoProviderHub",
    });

    // Verify the listByParent operation is correctly resolved on the main resource
    checkResolvedOperations(employee, {
      operations: {
        lifecycle: {
          createOrUpdate: [
            { operationGroup: "Employees", name: "createOrUpdate", kind: "createOrUpdate" },
          ],
          delete: [{ operationGroup: "Employees", name: "delete", kind: "delete" }],
          read: [{ operationGroup: "Employees", name: "get", kind: "read" }],
        },
        lists: [
          {
            operationGroup: "Employees",
            name: "listByParent",
            kind: "list",
          },
        ],
      },
      resourceType: {
        provider: "Microsoft.ContosoProviderHub",
        types: ["tests", "employees"],
      },
      resourceName: "Employee",
      resourceInstancePath:
        "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.ContosoProviderHub/tests/{testName}/employees/{employeeName}",
    });

    // Non-prefix list paths should not create a separate resource entry.
    const subscriptionEmployee = provider.resources.find(
      (r) =>
        r.resourceInstancePath ===
        "/subscriptions/{subscriptionId}/providers/Microsoft.ContosoProviderHub/employees/{name}",
    );
    expect(subscriptionEmployee).toBeUndefined();
  });
});
