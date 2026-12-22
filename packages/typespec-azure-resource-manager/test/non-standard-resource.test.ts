import { describe, expect, it } from "vitest";

import { getArmResources, resolveArmResources } from "../src/resource.js";
import { Tester } from "./tester.js";

const widgetPath =
  "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Test/widgets/{widgetName}";

const readOperation = `
  interface Widgets {
    @route("${widgetPath}") @get @armResourceRead(Widget)
    op read(@path subscriptionId: string, @path resourceGroupName: string, @path widgetName: string): Widget;
  }
`;

describe("@nonStandardResource", () => {
  it.each([
    {
      model: `@Azure.ResourceManager.Legacy.nonStandardResource model Widget { name: string; properties?: {}; }`,
      kind: "Generic",
    },
    {
      model: `model Widget is Azure.ResourceManager.Legacy.NonStandardResource { name: string; }`,
      kind: "Generic",
    },
    {
      model: `model Widget is Azure.ResourceManager.Legacy.NonStandardProxyResource { properties?: {}; }`,
      kind: "Proxy",
    },
    {
      model: `model Widget is Azure.ResourceManager.Legacy.NonStandardTrackedResource { properties?: {}; }`,
      kind: "Tracked",
    },
    {
      model: `model Widget is Azure.ResourceManager.Legacy.NonStandardExtensionResource { properties?: {}; }`,
      kind: "Extension",
    },
  ])("registers the resource and its operations: $model", async ({ model, kind }) => {
    const { program } = await Tester.compile(`
      @armProviderNamespace namespace Microsoft.Test;
      ${model}
      ${readOperation}
    `);
    expect(getArmResources(program).map((r) => [r.name, r.kind])).toEqual([["Widget", kind]]);
    const provider = resolveArmResources(program);
    expect(provider.resources?.map((r) => r.type.name)).toEqual(["Widget"]);
    expect(provider.resources?.[0].operations.lifecycle.read?.map((op) => op.name)).toEqual([
      "read",
    ]);
    expect(provider.providerOperations).toEqual([]);
  });

  it("uses the key and segment of the name property when present", async () => {
    const { program } = await Tester.compile(`
      @armProviderNamespace namespace Microsoft.Test;
      @Azure.ResourceManager.Legacy.nonStandardResource
      model Widget {
        @key("widgetName") @segment("widgets") @path name: string;
      }
    `);
    expect(getArmResources(program)).toMatchObject([
      { name: "Widget", keyName: "widgetName", collectionName: "widgets" },
    ]);
  });

  it("does not register @customAzureResource models", async () => {
    const { program } = await Tester.compile(`
      @armProviderNamespace namespace Microsoft.Test;
      model Widget is Azure.ResourceManager.Legacy.CustomAzureResource { name: string; }
    `);
    expect(getArmResources(program)).toEqual([]);
  });
});
