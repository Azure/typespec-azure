// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT License. See License.txt in the project root for license information.

import { describe, expect, it } from "vitest";

import packageJson from "../../package.json" with { type: "json" };
import { emitGoFor } from "./scenario-runner.js";

describe("testdata/_metadata.json", () => {
  it("exports resourceProviders for a single-provider ARM spec", async () => {
    const files = await emitGoFor(`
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

      @armResourceOperations
      interface Employees {
        get is ArmResourceRead<Employee>;
      }

      @armResourceOperations
      interface Tasks {
        get is ArmResourceRead<Task>;
      }
    `);

    const metadata = JSON.parse(files.get("testdata/_metadata.json")!);
    expect(metadata).toEqual({
      apiVersions: {
        "Microsoft.Contoso": "2024-01-01",
      },
      resourceProviders: [
        {
          providerNamespace: "Microsoft.Contoso",
          apiVersion: "2024-01-01",
          resourceTypes: ["employees", "employees/tasks"],
        },
      ],
      emitterVersion: packageJson.version,
    });
  });

  it("exports multiple resourceProviders entries for multi-provider ARM specs", async () => {
    const files = await emitGoFor(`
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

      @client({
        name: "CombinedArmClient",
        service: [Network, Compute],
        autoMergeService: true,
      })
      namespace CombinedArm {}
    `);

    const metadata = JSON.parse(files.get("testdata/_metadata.json")!);
    expect(metadata).toEqual({
      apiVersions: {
        Network: "2024-01-01",
        Compute: "2024-07-01",
      },
      resourceProviders: [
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
      ],
      emitterVersion: packageJson.version,
    });
  });

  it("exports empty resourceTypes for provider-only ARM specs", async () => {
    const files = await emitGoFor(`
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

    const metadata = JSON.parse(files.get("testdata/_metadata.json")!);
    expect(metadata).toEqual({
      apiVersions: {
        "Microsoft.Contoso": "2024-01-01",
      },
      resourceProviders: [
        {
          providerNamespace: "Microsoft.Contoso",
          apiVersion: "2024-01-01",
          resourceTypes: [],
        },
      ],
      emitterVersion: packageJson.version,
    });
  });

  it("omits resourceProviders for non-ARM data-plane specs", async () => {
    const files = await emitGoFor(`
      @service(#{ title: "Widget Service" })
      @versioned(Versions)
      namespace WidgetService;

      enum Versions {
        v1: "2024-01-01",
      }

      @route("/widgets")
      @get
      op getWidget(): void;
    `);

    const metadata = JSON.parse(files.get("testdata/_metadata.json")!);
    expect(metadata).toEqual({
      apiVersions: {
        WidgetService: "2024-01-01",
      },
      emitterVersion: packageJson.version,
    });
    expect("resourceProviders" in metadata).toBe(false);
  });
});
