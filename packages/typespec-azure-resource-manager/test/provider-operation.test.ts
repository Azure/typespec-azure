import { ok } from "node:assert";

import { describe, expect, it } from "vitest";

import { Tester } from "#test/tester.js";

import {
  getProviderOperation,
  isProviderOperation,
  isResourceOperation,
} from "../src/operations.js";
import { resolveArmResources } from "../src/resource.js";

it("distinguishes provider registration, resource registration, and neither", async () => {
  const { program, provider, read, other } = await Tester.compile(`
    @armProviderNamespace namespace Microsoft.Test;
    model Widget is ProxyResource<{}> { ...ResourceNameParameter<Widget>; }
    @armResourceOperations interface Widgets {
      @test read is ArmResourceRead<Widget>;
      @test @providerOperation @get @route("/information") provider(): void;
      @test @get @route("/other") other(): void;
    }
  `);
  ok(provider.entityKind === "Type" && provider.kind === "Operation");
  ok(read.entityKind === "Type" && read.kind === "Operation");
  ok(other.entityKind === "Type" && other.kind === "Operation");
  expect(getProviderOperation(program, provider)).toBe(provider);
  expect(isProviderOperation(program, read)).toBe(false);
  expect(isResourceOperation(program, read)).toBe(true);
  expect(isResourceOperation(program, provider)).toBe(false);
  expect(getProviderOperation(program, other)).toBeUndefined();
  expect(isResourceOperation(program, other)).toBe(false);
});

it("inherits provider markers through standard and user templates", async () => {
  const { program, sync, asynchronous, list } = await Tester.compile(`
    @armProviderNamespace namespace Microsoft.Test;
    op Custom<T> is ArmProviderActionSync<T>;
    @armResourceOperations interface Provider {
      @test sync is Custom<void>;
      @test asynchronous is ArmProviderActionAsync;
    }
    interface Operations extends Azure.ResourceManager.Operations {
      @test list is Azure.ResourceManager.Operations.list;
    }
  `);
  for (const operation of [sync, asynchronous, list]) {
    ok(operation.entityKind === "Type" && operation.kind === "Operation");
    expect(isProviderOperation(program, operation)).toBe(true);
    expect(isResourceOperation(program, operation)).toBe(false);
  }
});

describe("resolveArmResources providerOperations", () => {
  it("lists every @providerOperation operation exactly once", async () => {
    const { program } = await Tester.compile(`
      @armProviderNamespace namespace Microsoft.Test;
      model Widget is ProxyResource<{}> { ...ResourceNameParameter<Widget>; }
      @Legacy.customAzureResource model Custom {}
      model SharedA { a: string; }
      model SharedB { b: string; }

      interface Operations extends Azure.ResourceManager.Operations {}

      @providerOperation @get @route("/providers/Microsoft.Test/information")
      op information(): void;

      @get @route("/providers/Microsoft.Test/unmarked")
      op unmarked(): void;

      @sharedRoute @providerOperation @post @route("/providers/Microsoft.Test/shared")
      op sharedA(@body body: SharedA): void;
      @sharedRoute @providerOperation @post @route("/providers/Microsoft.Test/shared")
      op sharedB(@body body: SharedB): void;

      namespace Nested {
        @providerOperation @get @route("/providers/Microsoft.Test/nested")
        op nested(): void;
      }

      interface ProviderOps {
        @providerOperation @get @route("/providers/Microsoft.Test/marked") marked(): void;
        action is ArmProviderActionSync<{}, {}>;
        checkName is checkGlobalNameAvailability;
        status is GetResourceOperationStatus<ArmOperationStatus>;
        @providerOperation @armResourceRead(Custom) @get @route("/providers/Microsoft.Test/custom")
        unregistered(): Custom;
      }

      @armResourceOperations interface Widgets {
        @providerOperation get is ArmResourceRead<Widget>;
      }
    `);

    const provider = resolveArmResources(program);
    const keys = provider.providerOperations!.map(
      (x) => `${x.httpOperation.verb} ${x.path} ${x.name}`,
    );
    expect(new Set(keys).size).toBe(keys.length);
    const names = provider.providerOperations!.map((x) => x.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "list",
        "information",
        "sharedA",
        "sharedB",
        "nested",
        "marked",
        "action",
        "checkName",
        "status",
        "unregistered",
      ]),
    );
    expect(names).not.toContain("unmarked");
    expect(names).not.toContain("get");
    expect(provider.providerOperations!.find((x) => x.name === "nested")?.operationGroup).toBe(
      "Nested",
    );
    const widget = provider.resources!.find((x) => x.type.name === "Widget");
    expect(widget?.operations.lifecycle.read?.map((x) => x.name)).toEqual(["get"]);
  });
});
