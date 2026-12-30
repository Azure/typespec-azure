import { assert, beforeEach, describe, it } from "vitest";

import {
  createAccess,
  type AccessContext,
} from "./generated/azure/client-generator-core/access/src/api/accessContext.js";
import {
  discriminator,
  internal,
  internalDecoratorInInternal,
  noDecoratorInInternal,
  operation,
  publicDecoratorInInternal,
} from "./generated/azure/client-generator-core/access/src/api/operations.js";
import { AccessClient } from "./generated/azure/client-generator-core/access/src/index.js";

describe("Azure ClientGeneratorCore Access Client", () => {
  let client: AccessClient;
  let context: AccessContext;

  beforeEach(() => {
    const options = {
      endpoint: "http://localhost:3002",
      allowInsecureConnection: true,
      retryOptions: {
        maxRetries: 0,
      },
    };
    client = new AccessClient(options);
    context = createAccess(options);
  });

  it("should not expose internal operations on AccessClient", () => {
    assert.isUndefined((client as any).noDecoratorInInternal);
    assert.isUndefined((client as any).internalDecoratorInInternal);
    assert.isUndefined((client as any).publicDecoratorInInternal);
    assert.isUndefined((client as any).internal);
    assert.isUndefined((client as any).operation);
    assert.isUndefined((client as any).discriminator);
  });

  it("should get no decorator in public operation", async () => {
    const result = await client.noDecoratorInPublic("sample");
    assert.equal(result.name, "sample");
  });

  it("should get public decorator in public operation", async () => {
    const result = await client.publicDecoratorInPublic("sample");
    assert.equal(result.name, "sample");
  });

  it("should get no decorator in internal operation", async () => {
    const result = await noDecoratorInInternal(context, "sample");
    assert.equal(result.name, "sample");
  });

  it("should get internal decorator in internal operation", async () => {
    const result = await internalDecoratorInInternal(context, "sample");
    assert.equal(result.name, "sample");
  });

  it("should get public decorator in internal operation", async () => {
    const result = await publicDecoratorInInternal(context, "sample");
    assert.equal(result.name, "sample");
  });

  it("should get public shared model in operation", async () => {
    const result = await client.public("sample");
    assert.equal(result.name, "sample");
  });

  it("should get internal shared model in operation", async () => {
    const result = await internal(context, "sample");
    assert.equal(result.name, "sample");
  });

  it("should get relative model in operation", async () => {
    const result = await operation(context, "Madge");
    assert.equal(result.name, "Madge");
    assert.equal(result.inner.name, "Madge");
  });

  it("should get relative model in discriminator", async () => {
    const result = await discriminator(context, "real");
    assert.equal(result.name, "Madge");
    assert.equal(result.kind, "real");
  });
});
