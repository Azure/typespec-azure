import { deepStrictEqual, ok, strictEqual } from "assert";

import { resolveArmResources } from "@azure-tools/typespec-azure-resource-manager";
import { describe, it } from "vitest";

import {
  ArmBaseTester,
  ArmTester,
  createClientCustomizationInput,
  createSdkContextForTester,
  SimpleTester,
} from "../tester.js";

describe("SdkPackage.metadata.resourceProviders", () => {
  it("omits resourceProviders for non-ARM data-plane specs", async () => {
    const { program } = await SimpleTester.compile(`
      @service(#{ title: "Widget Service" })
      @versioned(WidgetService.Versions)
      namespace WidgetService;

      enum Versions {
        v1,
      }

      op getWidget(): void;
    `);

    const context = await createSdkContextForTester(program);
    strictEqual(context.sdkPackage.metadata.resourceProviders, undefined);
    strictEqual("resourceProviders" in context.sdkPackage.metadata, false);
  });

  it("extracts top-level, child, and singleton resource types while excluding operations and actions", async () => {
    const { program } = await ArmTester.compile(`
      @armProviderNamespace
      @service(#{ title: "Contoso" })
      @versioned(Versions)
      @armCommonTypesVersion(CommonTypes.Versions.v5)
      namespace Microsoft.Contoso;

      enum Versions {
        v2024_01_01: "2024-01-01",
      }

      interface Operations extends Azure.ResourceManager.Operations {}

      model Employee is TrackedResource<EmployeeProperties> {
        ...ResourceNameParameter<Employee>;
      }

      model EmployeeProperties {
        name?: string;
      }

      @parentResource(Employee)
      model Task is ProxyResource<TaskProperties> {
        ...ResourceNameParameter<Task>;
      }

      model TaskProperties {
        title?: string;
      }

      @parentResource(Employee)
      @singleton
      model Settings is ProxyResource<SettingsProperties> {
        ...ResourceNameParameter<Settings>;
      }

      model SettingsProperties {
        enabled?: boolean;
      }

      @armResourceOperations
      interface Employees {
        get is ArmResourceRead<Employee>;
        createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
        move is ArmResourceActionSync<Employee, void, void>;
      }

      @armResourceOperations
      interface Tasks {
        get is ArmResourceRead<Task>;
      }

      @armResourceOperations
      interface SettingsOps {
        get is ArmResourceRead<Settings>;
      }
    `);

    const context = await createSdkContextForTester(program);
    deepStrictEqual(context.sdkPackage.metadata.resourceProviders, [
      {
        providerNamespace: "Microsoft.Contoso",
        apiVersion: "2024-01-01",
        resourceTypes: ["employees", "employees/settings", "employees/tasks"],
      },
    ]);
  });

  it("uses the explicit @armProviderNamespace value when it differs from the TypeSpec namespace", async () => {
    const { program } = await ArmTester.compile(`
      @armProviderNamespace("Microsoft.Storage")
      @service(#{ title: "Storage" })
      @versioned(Versions)
      @armCommonTypesVersion(CommonTypes.Versions.v5)
      namespace StorageService;

      enum Versions {
        v2024_01_01: "2024-01-01",
      }

      model StorageAccount is TrackedResource<StorageAccountProperties> {
        ...ResourceNameParameter<StorageAccount>;
      }

      model StorageAccountProperties {
        tier?: string;
      }

      @armResourceOperations
      interface StorageAccounts {
        get is ArmResourceRead<StorageAccount>;
      }
    `);

    const context = await createSdkContextForTester(program);
    strictEqual(context.sdkPackage.metadata.apiVersions?.get("StorageService"), "2024-01-01");
    deepStrictEqual(context.sdkPackage.metadata.resourceProviders, [
      {
        providerNamespace: "Microsoft.Storage",
        apiVersion: "2024-01-01",
        resourceTypes: ["storageAccounts"],
      },
    ]);
  });

  it("reflects @added and @removed resources for the selected api-version", async () => {
    const spec = `
      @armProviderNamespace
      @service(#{ title: "Contoso" })
      @versioned(Versions)
      @armCommonTypesVersion(CommonTypes.Versions.v5)
      namespace Microsoft.Contoso;

      enum Versions {
        v2023_01_01: "2023-01-01",
        v2024_01_01: "2024-01-01",
      }

      model Widget is TrackedResource<WidgetProperties> {
        ...ResourceNameParameter<Widget>;
      }

      model WidgetProperties {
        name?: string;
      }

      @removed(Versions.v2024_01_01)
      model LegacyItem is TrackedResource<LegacyItemProperties> {
        ...ResourceNameParameter<LegacyItem>;
      }

      model LegacyItemProperties {
        name?: string;
      }

      @added(Versions.v2024_01_01)
      model Gadget is TrackedResource<GadgetProperties> {
        ...ResourceNameParameter<Gadget>;
      }

      model GadgetProperties {
        name?: string;
      }

      @armResourceOperations
      interface Widgets {
        get is ArmResourceRead<Widget>;
      }

      @removed(Versions.v2024_01_01)
      @armResourceOperations
      interface LegacyItems {
        get is ArmResourceRead<LegacyItem>;
      }

      @added(Versions.v2024_01_01)
      @armResourceOperations
      interface Gadgets {
        get is ArmResourceRead<Gadget>;
      }
    `;

    const { program: oldProgram } = await ArmTester.compile(spec);
    const oldContext = await createSdkContextForTester(oldProgram, {
      "api-version": "2023-01-01",
    });
    deepStrictEqual(oldContext.sdkPackage.metadata.resourceProviders, [
      {
        providerNamespace: "Microsoft.Contoso",
        apiVersion: "2023-01-01",
        resourceTypes: ["legacyItems", "widgets"],
      },
    ]);

    const { program: latestProgram } = await ArmTester.compile(spec);
    const latestContext = await createSdkContextForTester(latestProgram);
    deepStrictEqual(latestContext.sdkPackage.metadata.resourceProviders, [
      {
        providerNamespace: "Microsoft.Contoso",
        apiVersion: "2024-01-01",
        resourceTypes: ["gadgets", "widgets"],
      },
    ]);
  });

  it("handles api-version 'all' with all declared resource types", async () => {
    const { program } = await ArmTester.compile(`
      @armProviderNamespace
      @service(#{ title: "Contoso" })
      @versioned(Versions)
      @armCommonTypesVersion(CommonTypes.Versions.v5)
      namespace Microsoft.Contoso;

      enum Versions {
        v2023_01_01: "2023-01-01",
        v2024_01_01: "2024-01-01",
      }

      @removed(Versions.v2024_01_01)
      model LegacyItem is TrackedResource<LegacyItemProperties> {
        ...ResourceNameParameter<LegacyItem>;
      }

      model LegacyItemProperties {
        name?: string;
      }

      @added(Versions.v2024_01_01)
      model Gadget is TrackedResource<GadgetProperties> {
        ...ResourceNameParameter<Gadget>;
      }

      model GadgetProperties {
        name?: string;
      }

      @removed(Versions.v2024_01_01)
      @armResourceOperations
      interface LegacyItems {
        get is ArmResourceRead<LegacyItem>;
      }

      @added(Versions.v2024_01_01)
      @armResourceOperations
      interface Gadgets {
        get is ArmResourceRead<Gadget>;
      }
    `);

    const context = await createSdkContextForTester(program, {
      "api-version": "all",
    });
    deepStrictEqual(context.sdkPackage.metadata.resourceProviders, [
      {
        providerNamespace: "Microsoft.Contoso",
        apiVersion: "all",
        resourceTypes: ["gadgets", "legacyItems"],
      },
    ]);
  });

  it("supports multi-service ARM specs sharing one provider namespace with different API versions", async () => {
    const { program } = await ArmBaseTester.compile(
      createClientCustomizationInput(
        `
        @armProviderNamespace("Microsoft.Compute")
        @service(#{ title: "Compute" })
        @versioned(Versions)
        @armCommonTypesVersion(CommonTypes.Versions.v5)
        namespace Compute {
          enum Versions {
            v2024_07_01: "2024-07-01",
          }

          model VirtualMachine is TrackedResource<VirtualMachineProperties> {
            ...ResourceNameParameter<VirtualMachine>;
          }

          model VirtualMachineProperties {
            size?: string;
          }

          @armResourceOperations
          interface VirtualMachines {
            get is ArmResourceRead<VirtualMachine>;
          }
        }

        @armProviderNamespace("Microsoft.Compute")
        @service(#{ title: "ComputeDisk" })
        @versioned(Versions)
        @armCommonTypesVersion(CommonTypes.Versions.v5)
        namespace ComputeDisk {
          enum Versions {
            v2024_03_02: "2024-03-02",
          }

          model Disk is TrackedResource<DiskProperties> {
            ...ResourceNameParameter<Disk>;
          }

          model DiskProperties {
            sizeGb?: int32;
          }

          @armResourceOperations
          interface Disks {
            get is ArmResourceRead<Disk>;
          }
        }
        `,
        `
        @client({
          name: "ComputeManagementClient",
          service: [Compute, ComputeDisk],
          autoMergeService: true,
        })
        namespace ComputeClient;
        `,
        ["@azure-tools/typespec-azure-core", "@azure-tools/typespec-azure-resource-manager"],
        ["Azure.Core", "Azure.ResourceManager"],
      ),
    );

    const context = await createSdkContextForTester(program);
    deepStrictEqual(context.sdkPackage.metadata.resourceProviders, [
      {
        providerNamespace: "Microsoft.Compute",
        apiVersion: "2024-03-02",
        resourceTypes: ["disks"],
      },
      {
        providerNamespace: "Microsoft.Compute",
        apiVersion: "2024-07-01",
        resourceTypes: ["virtualMachines"],
      },
    ]);
  });

  it("supports multi-service ARM specs with distinct provider namespaces", async () => {
    const { program } = await ArmBaseTester.compile(
      createClientCustomizationInput(
        `
        @armProviderNamespace("Microsoft.Network")
        @service(#{ title: "Network" })
        @versioned(Versions)
        @armCommonTypesVersion(CommonTypes.Versions.v5)
        namespace Network {
          enum Versions {
            v2024_01_01: "2024-01-01",
          }

          model VirtualNetwork is TrackedResource<VirtualNetworkProperties> {
            ...ResourceNameParameter<VirtualNetwork>;
          }

          model VirtualNetworkProperties {
            cidr?: string;
          }

          @armResourceOperations
          interface VirtualNetworks {
            get is ArmResourceRead<VirtualNetwork>;
          }
        }

        @armProviderNamespace("Microsoft.Compute")
        @service(#{ title: "Compute" })
        @versioned(Versions)
        @armCommonTypesVersion(CommonTypes.Versions.v5)
        namespace Compute {
          enum Versions {
            v2024_07_01: "2024-07-01",
          }

          model VirtualMachine is TrackedResource<VirtualMachineProperties> {
            ...ResourceNameParameter<VirtualMachine>;
          }

          model VirtualMachineProperties {
            size?: string;
          }

          @armResourceOperations
          interface VirtualMachines {
            get is ArmResourceRead<VirtualMachine>;
          }
        }
        `,
        `
        @client({
          name: "CombinedArmClient",
          service: [Network, Compute],
          autoMergeService: true,
        })
        namespace CombinedArm;
        `,
        ["@azure-tools/typespec-azure-core", "@azure-tools/typespec-azure-resource-manager"],
        ["Azure.Core", "Azure.ResourceManager"],
      ),
    );

    const context = await createSdkContextForTester(program);
    deepStrictEqual(context.sdkPackage.metadata.resourceProviders, [
      {
        providerNamespace: "Microsoft.Compute",
        apiVersion: "2024-07-01",
        resourceTypes: ["virtualMachines"],
      },
      {
        providerNamespace: "Microsoft.Network",
        apiVersion: "2024-01-01",
        resourceTypes: ["virtualNetworks"],
      },
    ]);
  });

  it("excludes external synthetic parents on extension resources", async () => {
    const { program } = await ArmTester.compile(`
      @armProviderNamespace
      @service(#{ title: "Contoso" })
      @versioned(Versions)
      @armCommonTypesVersion(CommonTypes.Versions.v5)
      namespace Microsoft.Contoso;

      enum Versions {
        v2024_01_01: "2024-01-01",
      }

      model MonitoringExtension is ExtensionResource<MonitoringExtensionProperties> {
        ...ResourceNameParameter<MonitoringExtension>;
      }

      model MonitoringExtensionProperties {
        enabled?: boolean;
      }

      @armResourceOperations
      interface MonitoringExtensions {
        get is Extension.Read<
          Extension.ExternalResource<
            "Microsoft.Compute",
            "virtualMachines",
            "vmName"
          >,
          MonitoringExtension
        >;
      }
    `);

    const context = await createSdkContextForTester(program);
    deepStrictEqual(context.sdkPackage.metadata.resourceProviders, [
      {
        providerNamespace: "Microsoft.Contoso",
        apiVersion: "2024-01-01",
        resourceTypes: ["monitoringExtensions"],
      },
    ]);
  });

  it("emits an empty resourceTypes array for provider-only ARM specs", async () => {
    const { program } = await ArmTester.compile(`
      @armProviderNamespace
      @service(#{ title: "Contoso" })
      @versioned(Versions)
      @armCommonTypesVersion(CommonTypes.Versions.v5)
      namespace Microsoft.Contoso;

      enum Versions {
        v2024_01_01: "2024-01-01",
      }

      interface Operations extends Azure.ResourceManager.Operations {}
    `);

    const context = await createSdkContextForTester(program);
    deepStrictEqual(context.sdkPackage.metadata.resourceProviders, [
      {
        providerNamespace: "Microsoft.Contoso",
        apiVersion: "2024-01-01",
        resourceTypes: [],
      },
    ]);
  });

  it("omits apiVersion for unversioned ARM specs", async () => {
    const { program } = await ArmTester.compile(`
      @armProviderNamespace
      @service(#{ title: "Contoso" })
      @armCommonTypesVersion(CommonTypes.Versions.v5)
      namespace Microsoft.Contoso;

      model Widget is TrackedResource<WidgetProperties> {
        ...ResourceNameParameter<Widget>;
      }

      model WidgetProperties {
        name?: string;
      }

      @armResourceOperations
      interface Widgets {
        get is ArmResourceRead<Widget>;
      }
    `);

    const context = await createSdkContextForTester(program);
    deepStrictEqual(context.sdkPackage.metadata.resourceProviders, [
      {
        providerNamespace: "Microsoft.Contoso",
        resourceTypes: ["widgets"],
      },
    ]);
    strictEqual("apiVersion" in context.sdkPackage.metadata.resourceProviders![0], false);
  });

  it("isolates mutation realms when resolveArmResources runs before and after createSdkContext", async () => {
    const { program } = await ArmTester.compile(`
      @armProviderNamespace
      @service(#{ title: "Contoso" })
      @versioned(Versions)
      @armCommonTypesVersion(CommonTypes.Versions.v5)
      namespace Microsoft.Contoso;

      enum Versions {
        v2023_01_01: "2023-01-01",
        v2024_01_01: "2024-01-01",
      }

      model Widget is TrackedResource<WidgetProperties> {
        ...ResourceNameParameter<Widget>;
      }

      model WidgetProperties {
        name?: string;
      }

      @added(Versions.v2024_01_01)
      model Gadget is TrackedResource<GadgetProperties> {
        ...ResourceNameParameter<Gadget>;
      }

      model GadgetProperties {
        name?: string;
      }

      @armResourceOperations
      interface Widgets {
        get is ArmResourceRead<Widget>;
      }

      @added(Versions.v2024_01_01)
      @armResourceOperations
      interface Gadgets {
        get is ArmResourceRead<Gadget>;
      }
    `);

    // Pre-populate an ARM versioned snapshot realm before TCGC runs.
    const beforeV1 = resolveArmResources(program, { version: "2023-01-01" });
    const beforeDeclaration = resolveArmResources(program);
    strictEqual(beforeV1.resources?.length, 1);
    strictEqual(beforeDeclaration.resources?.length, 2);

    const context = await createSdkContextForTester(program);
    strictEqual(context.sdkPackage.clients.length, 1);
    deepStrictEqual(context.sdkPackage.metadata.resourceProviders, [
      {
        providerNamespace: "Microsoft.Contoso",
        apiVersion: "2024-01-01",
        resourceTypes: ["gadgets", "widgets"],
      },
    ]);

    // Subsequent resolveArmResources calls must stay unaffected by TCGC's mutation realm.
    const afterV1 = resolveArmResources(program, { version: "2023-01-01" });
    const afterDeclaration = resolveArmResources(program);
    ok(afterV1.resources);
    ok(afterDeclaration.resources);
    strictEqual(afterV1.resources.length, 1);
    strictEqual(afterDeclaration.resources.length, 2);
  });
});
