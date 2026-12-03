import { Tester } from "#test/tester.js";
import { ok } from "node:assert";
import { expect, it } from "vitest";
import {
  getProviderOperation,
  isProviderOperation,
  isResourceOperation,
} from "../src/operations.js";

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
