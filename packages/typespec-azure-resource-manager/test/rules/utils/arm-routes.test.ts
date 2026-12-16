import type { HttpOperation } from "@typespec/http";
import { describe, expect, it } from "vitest";
import {
  inferResourceOperationKind,
  normalizeArmRoute,
  parseArmRoute,
  type ParseArmRouteOptions,
} from "../../../src/rules/utils/arm-routes.js";

const rg = "/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}";

function parse(path: string, options?: ParseArmRouteOptions, declared?: string[]) {
  const names = declared ?? [...path.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]);
  const httpOperation = {
    path,
    parameters: { parameters: names.map((name) => ({ type: "path", name })) },
  } as unknown as HttpOperation;
  return parseArmRoute(httpOperation, options);
}

describe("parseArmRoute", () => {
  it("classifies even and odd resource segment counts", () => {
    expect(parse(`${rg}/providers/Microsoft.Test/widgets/{widgetName}`)).toEqual({
      provider: "Microsoft.Test",
      scope: "subscriptions/{}/resourcegroups/{}",
      pairs: [{ type: "widgets", name: "{widgetName}" }],
      trailingType: undefined,
      shape: "instance",
    });
    expect(parse(`${rg}/providers/Microsoft.Test/widgets/{widgetName}/parts`)).toMatchObject({
      pairs: [{ type: "widgets", name: "{widgetName}" }],
      trailingType: "parts",
      shape: "collection",
    });
    expect(parse(`${rg}/providers/Microsoft.Test`)?.shape).toBeUndefined();
  });

  it.each([
    `${rg}/widgets/{widgetName}`,
    `${rg}/providers/{provider}/widgets/{widgetName}`,
    `${rg}/providers/Microsoft.Test/{type}/{widgetName}`,
    `${rg}/providers/Microsoft.Test/widgets/{widgetName}/{partName}`,
  ])("rejects a route without alternating type and name segments: %s", (path) => {
    expect(parse(path)).toBeUndefined();
  });

  it("splits at the last providers segment of a nested extension route", () => {
    expect(
      parse(
        `${rg}/providers/Microsoft.Parent/parents/{parentName}/providers/Microsoft.Test/widgets`,
      ),
    ).toMatchObject({
      provider: "Microsoft.Test",
      scope: "subscriptions/{}/resourcegroups/{}/providers/microsoft.parent/parents/{}",
      pairs: [],
      shape: "collection",
    });
  });

  it("ignores a literal query string unless asked to keep it", () => {
    const path = `${rg}/providers/Microsoft.Test/widgets/{widgetName}?api-version=1`;
    expect(parse(path, {}, ["subscriptionId", "resourceGroupName", "widgetName"])?.shape).toBe(
      "instance",
    );
    expect(
      parse(path, { ignoreQuery: false }, ["subscriptionId", "resourceGroupName", "widgetName"]),
    ).toBeUndefined();
  });

  it("accepts literal names only when allowed, passing the preceding pairs", () => {
    const path = `${rg}/providers/Microsoft.Test/widgets/{widgetName}/settings/default`;
    expect(parse(path)).toBeUndefined();
    const calls: unknown[] = [];
    expect(
      parse(path, {
        isAllowedLiteralName: (type, name, route) => {
          calls.push([type, name, route.provider, route.scope, [...route.pairs]]);
          return name === "default";
        },
      }),
    ).toMatchObject({ pairs: [{}, { type: "settings", name: "default" }], shape: "instance" });
    expect(calls).toEqual([
      [
        "settings",
        "default",
        "Microsoft.Test",
        "subscriptions/{}/resourcegroups/{}",
        [{ type: "widgets", name: "{widgetName}" }],
      ],
    ]);
  });

  it("can require route parameters to be declared path parameters", () => {
    const path = `/subscriptions/{subscriptionId}/providers/Microsoft.Test/widgets/{widgetName}`;
    expect(parse(path, {}, [])?.shape).toBe("instance");
    expect(parse(path, { requireDeclaredPathParameters: true }, ["widgetName"])).toMatchObject({
      scope: "subscriptions/{subscriptionid}",
      shape: "instance",
    });
    expect(
      parse(path, { requireDeclaredPathParameters: true }, ["subscriptionId"]),
    ).toBeUndefined();
  });
});

it("normalizes case, parameters and query strings", () => {
  expect(normalizeArmRoute(`${rg}/providers/Microsoft.Test/Widgets/{name}?x=1`)).toBe(
    "subscriptions/{}/resourcegroups/{}/providers/microsoft.test/widgets/{}",
  );
});

describe("inferResourceOperationKind", () => {
  const instance = parse(`${rg}/providers/Microsoft.Test/widgets/{widgetName}`)!;
  const collection = parse(`${rg}/providers/Microsoft.Test/widgets/{widgetName}/parts`)!;

  it.each([
    ["get", "read"],
    ["put", "createOrUpdate"],
    ["patch", "update"],
    ["delete", "delete"],
    ["head", "checkExistence"],
    ["post", undefined],
  ] as const)("maps instance %s to %s", (verb, kind) => {
    expect(inferResourceOperationKind(verb, instance)).toBe(kind);
  });

  it("maps collection verbs using whether the trailing segment is a known type", () => {
    expect(inferResourceOperationKind("get", collection)).toBe("list");
    expect(inferResourceOperationKind("post", collection)).toBeUndefined();
    expect(inferResourceOperationKind("get", collection, { collectionIsKnownType: false })).toBe(
      undefined,
    );
    expect(inferResourceOperationKind("post", collection, { collectionIsKnownType: false })).toBe(
      "action",
    );
    const topLevel = parse(`${rg}/providers/Microsoft.Test/widgets`)!;
    expect(
      inferResourceOperationKind("post", topLevel, { collectionIsKnownType: false }),
    ).toBeUndefined();
  });
});
