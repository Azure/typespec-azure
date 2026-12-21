import { getSourceLocation } from "@typespec/compiler";
import { describe, expect, it } from "vitest";
import { computeDiffs } from "../src/diff/diff-engine.js";
import { analyzeBaseAndHead, analyzeProgram } from "../src/pipeline/orchestrator.js";
import {
  resolveBaseSourceLocations,
  resolveHeadSourceLocations,
  resolveFindingLocation as resolveResolvedFindingLocation,
} from "../src/pipeline/resolve-location.js";
import { createVersionedView, enumerateVersions } from "../src/pipeline/versions.js";
import type { Finding, VersionedView } from "../src/types.js";
import { Tester, TesterWithSuppressions } from "./test-host.js";

const resolveFindingLocation = (finding: Finding) =>
  resolveResolvedFindingLocation(finding)?.location;

describe("resolveFindingLocation", () => {
  describe("fallback chain guarantees", () => {
    it("resolves location for OperationAdded (no type, no origin)", async () => {
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget { name: string; }

        @route("/widgets")
        @get
        op listWidgets(): Widget[];

        @added(Versions.v2)
        @route("/widgets/{id}")
        @get
        op getWidget(@path id: string): Widget;
      `);

      const { diffs } = computeDiffs(baseView, headView);
      const opAdded = diffs.find((d) => d.kind === "OperationAdded");
      expect(opAdded).toBeDefined();

      const finding = makeFinding(opAdded!, headView);
      const location = resolveFindingLocation(finding);

      expect(location).toBeDefined();
      expect(location!.file).toBeDefined();
      expect(location!.file.path).toContain(".tsp");
    });

    it("resolves location for OperationRemoved (no type, no origin)", async () => {
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget { name: string; }

        @route("/widgets")
        @get
        op listWidgets(): Widget[];

        @removed(Versions.v2)
        @route("/widgets/{id}")
        @get
        op getWidget(@path id: string): Widget;
      `);

      const { diffs } = computeDiffs(baseView, headView);
      const opRemoved = diffs.find((d) => d.kind === "OperationRemoved");
      expect(opRemoved).toBeDefined();

      const finding = makeFinding(opRemoved!, baseView);
      const location = resolveFindingLocation(finding);

      expect(location).toBeDefined();
      expect(location!.file).toBeDefined();
      expect(location!.file.path).toContain(".tsp");
    });

    it("resolves location via origin when available (property on named model)", async () => {
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          @added(Versions.v2) age: int32;
        }

        @route("/widgets")
        @post
        op createWidget(@body widget: Widget): Widget;
      `);

      const { diffs } = computeDiffs(baseView, headView);
      const propAdded = diffs.find((d) => d.kind === "RequestPropertyAdded");
      expect(propAdded).toBeDefined();

      const finding = makeFinding(propAdded!, headView);
      const location = resolveFindingLocation(finding);

      expect(location).toBeDefined();
      expect(location!.file).toBeDefined();
      expect(location!.file.path).toContain(".tsp");
    });

    it("resolves location via headSourceLocation for diffs with direct source", async () => {
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          @added(Versions.v2) tag?: string;
        }

        @route("/widgets")
        @post
        op createWidget(@body widget: Widget): Widget;
      `);

      const { diffs } = computeDiffs(baseView, headView);
      const propAdded = diffs.find((d) => d.kind === "RequestPropertyAdded");
      expect(propAdded).toBeDefined();

      const finding = makeFinding(propAdded!, headView);
      const location = resolveFindingLocation(finding);

      expect(location).toBeDefined();
      // Should never return undefined
      expect(location).not.toBeUndefined();
    });

    it("falls back to parent model when property has no source location", async () => {
      // This tests the scenario where a property is on an intrinsic type
      // and has no direct source location — we should fall back to the model
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          @added(Versions.v2) count: int32;
        }

        @route("/widgets")
        @post
        op createWidget(@body widget: Widget): Widget;
      `);

      const { diffs } = computeDiffs(baseView, headView);
      const propAdded = diffs.find((d) => d.kind === "RequestPropertyAdded");
      expect(propAdded).toBeDefined();

      const finding = makeFinding(propAdded!, headView);
      const location = resolveFindingLocation(finding);
      // Even if the property itself pointed to an intrinsic, we should get a location
      expect(location).toBeDefined();
    });

    it("never returns undefined for any finding with operation identity", async () => {
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          @added(Versions.v2) score: int32;
        }

        @route("/widgets")
        @get
        op listWidgets(): Widget[];

        @added(Versions.v2)
        @route("/widgets/{id}")
        @get
        op getWidget(@path id: string): Widget;

        @route("/widgets")
        @post
        op createWidget(@body widget: Widget): Widget;
      `);

      const { diffs } = computeDiffs(baseView, headView);
      expect(diffs.length).toBeGreaterThan(0);

      for (const diff of diffs) {
        const finding = makeFinding(diff, headView);
        const location = resolveFindingLocation(finding);
        expect(
          location,
          `Expected location for ${diff.kind} at element "${diff.identity.element}" but got undefined`,
        ).toBeDefined();
      }
    });
  });

  describe("location quality", () => {
    it("prefers origin source location over operation fallback", async () => {
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          @added(Versions.v2) age: int32;
        }

        @route("/widgets")
        @post
        op createWidget(@body widget: Widget): Widget;
      `);

      const { diffs } = computeDiffs(baseView, headView);
      const propAdded = diffs.find((d) => d.kind === "RequestPropertyAdded");
      expect(propAdded).toBeDefined();
      // If origin is present, location should come from origin (more specific)
      expect(propAdded!.origin).toBeDefined();

      const finding = makeFinding(propAdded!, headView);
      const location = resolveFindingLocation(finding);
      // Origin location should be used (property-level), not operation-level
      expect(location).toEqual(propAdded!.origin!.sourceLocation);
    });

    it("operation source location points to user code not library code", async () => {
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget { name: string; }

        @route("/widgets")
        @get
        op listWidgets(): Widget[];

        @added(Versions.v2)
        @route("/widgets/{id}")
        @get
        op getWidget(@path id: string): Widget;
      `);

      const { diffs } = computeDiffs(baseView, headView);
      const opAdded = diffs.find((d) => d.kind === "OperationAdded");
      expect(opAdded).toBeDefined();

      const finding = makeFinding(opAdded!, headView);
      const location = resolveFindingLocation(finding);

      expect(location).toBeDefined();
      // Should NOT point to node_modules or library code
      expect(location!.file.path).not.toContain("node_modules");
    });
  });

  describe("direct unit tests for fallback paths", () => {
    it("returns undefined when diff has no data at all", () => {
      const finding = makeFinding(
        { kind: "OperationAdded", identity: { element: "" }, message: "test" },
        {} as any,
      );
      const location = resolveFindingLocation(finding);
      expect(location).toBeUndefined();
    });

    it("reports direct sourceTraceLevel when headSourceLocation exists", () => {
      const fakeLoc = {
        file: { path: "/user/direct.tsp", text: "model Foo {}\n" },
        pos: 0,
        end: 5,
      };
      const finding = makeFinding(
        {
          kind: "RequestPropertyAdded",
          identity: {
            operation: { method: "GET", path: "/foo" },
            component: "request",
            element: "body.x",
          },
          message: "test",
          headSourceLocation: fakeLoc,
        },
        {} as any,
      );

      const resolved = resolveResolvedFindingLocation(finding);

      expect(resolved?.location).toEqual(fakeLoc);
      expect(resolved?.sourceTraceLevel).toBe("direct");
    });

    it("reports origin sourceTraceLevel when only origin sourceLocation exists", () => {
      const fakeLoc = {
        file: { path: "/user/origin.tsp", text: "model Foo { x: string; }\n" },
        pos: 0,
        end: 5,
      };
      const finding = makeFinding(
        {
          kind: "RequestPropertyAdded",
          identity: {
            operation: { method: "GET", path: "/foo" },
            component: "request",
            element: "body.x",
          },
          message: "test",
          origin: { declarationPath: "Foo.x", type: {} as any, sourceLocation: fakeLoc },
        },
        {} as any,
      );

      const resolved = resolveResolvedFindingLocation(finding);

      expect(resolved?.location).toEqual(fakeLoc);
      expect(resolved?.sourceTraceLevel).toBe("origin");
    });

    it("reports base sourceTraceLevel when only baseSourceLocation exists", () => {
      const fakeLoc = {
        file: { path: "/user/base.tsp", text: "model Foo { x: string; }\n" },
        pos: 0,
        end: 5,
      };
      const finding = makeFinding(
        {
          kind: "RequestPropertyRemoved",
          identity: {
            operation: { method: "GET", path: "/foo" },
            component: "request",
            element: "body.x",
          },
          message: "test",
          baseSourceLocation: fakeLoc,
        },
        {} as any,
      );

      const resolved = resolveResolvedFindingLocation(finding);

      expect(resolved?.location).toEqual(fakeLoc);
      expect(resolved?.sourceTraceLevel).toBe("base");
    });

    it("reports direct sourceTraceLevel when falling back to a type's own location", async () => {
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          @added(Versions.v2) age: int32;
        }

        @route("/widgets")
        @post
        op createWidget(@body widget: Widget): Widget;
      `);

      const { diffs } = computeDiffs(baseView, headView);
      const propAdded = diffs.find((d) => d.kind === "RequestPropertyAdded");
      expect(propAdded).toBeDefined();
      expect(propAdded!.headType).toBeDefined();

      const resolved = resolveResolvedFindingLocation(
        makeFinding(
          {
            ...propAdded!,
            origin: undefined,
            headSourceLocation: undefined,
            baseSourceLocation: undefined,
          },
          headView,
        ),
      );

      expect(resolved?.sourceTraceLevel).toBe("direct");
      expect(getLineAtLocation(resolved!.location)).toContain("age");
    });

    it("reports parentModel sourceTraceLevel when only the parent model is available", async () => {
      const { headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
        }

        @route("/widgets")
        @get
        op listWidgets(): Widget;
      `);

      const widget = headView.versionedNamespace.models.get("Widget");
      const prop = widget?.properties.get("name");
      expect(widget).toBeDefined();
      expect(prop).toBeDefined();

      const finding = makeFinding(
        {
          kind: "RequestPropertyAdded",
          identity: {
            operation: { method: "GET", path: "/widgets" },
            component: "request",
            element: "body.name",
          },
          message: "test",
          headType: { ...prop, node: undefined, model: widget } as any,
        },
        headView,
      );

      const resolved = resolveResolvedFindingLocation(finding);

      expect(resolved?.location).toBeDefined();
      expect(resolved?.location.file.text).toContain("model Widget");
      expect(resolved?.sourceTraceLevel).toBe("parentModel");
    });

    it("reports operation sourceTraceLevel when only operationSourceLocation exists", () => {
      const fakeLoc = {
        file: { path: "/user/op.tsp", text: "op getFoo(): void;\n" },
        pos: 0,
        end: 2,
      };
      const finding = makeFinding(
        {
          kind: "OperationAdded",
          identity: {
            operation: { method: "GET", path: "/foo" },
            component: "request",
            element: "",
          },
          message: "test",
          operationSourceLocation: fakeLoc,
        },
        {} as any,
      );

      const resolved = resolveResolvedFindingLocation(finding);

      expect(resolved?.location).toEqual(fakeLoc);
      expect(resolved?.sourceTraceLevel).toBe("operation");
    });

    it("reports namespace sourceTraceLevel when only the service namespace is available", async () => {
      const { headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
        }

        @route("/widgets")
        @get
        op listWidgets(): Widget;
      `);

      const finding = makeFinding(
        {
          kind: "AuthSchemeRemoved",
          identity: { element: "authSchemes.Bearer" },
          message: "test",
        },
        headView,
      );

      const resolved = resolveResolvedFindingLocation(finding);

      expect(resolved?.location).toBeDefined();
      expect(resolved?.location.file.text).toContain("namespace TestService");
      expect(resolved?.sourceTraceLevel).toBe("namespace");
    });

    it("includes the element path in namespace-level resolved locations", async () => {
      const { headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
        }

        @route("/widgets")
        @get
        op listWidgets(): Widget;
      `);

      const finding = makeFinding(
        {
          kind: "AuthSchemeRemoved",
          identity: { element: "authSchemes.Bearer" },
          message: "test",
        },
        headView,
      );

      const resolved = resolveResolvedFindingLocation(finding);

      expect(resolved?.sourceTraceLevel).toBe("namespace");
      expect(resolved?.elementPath).toBe("authSchemes.Bearer");
    });

    it("uses headSourceLocation when origin is absent", () => {
      const fakeLoc = { file: { path: "/user/code.tsp", text: "model Foo {}\n" }, pos: 0, end: 5 };
      const finding = makeFinding(
        {
          kind: "RequestPropertyAdded",
          identity: {
            operation: { method: "GET", path: "/foo" },
            component: "request",
            element: "body.x",
          },
          message: "test",
          headSourceLocation: fakeLoc,
        },
        {} as any,
      );
      const location = resolveFindingLocation(finding);
      expect(location).toEqual(fakeLoc);
    });

    it("uses baseSourceLocation when head is absent", () => {
      const fakeLoc = { file: { path: "/user/code.tsp", text: "model Foo {}\n" }, pos: 0, end: 5 };
      const finding = makeFinding(
        {
          kind: "RequestPropertyRemoved",
          identity: {
            operation: { method: "GET", path: "/foo" },
            component: "request",
            element: "body.x",
          },
          message: "test",
          baseSourceLocation: fakeLoc,
        },
        {} as any,
      );
      const location = resolveFindingLocation(finding);
      expect(location).toEqual(fakeLoc);
    });

    it("skips invalid origin location (empty path)", () => {
      const invalidLoc = { file: { path: "", text: "" }, pos: 0, end: 0 };
      const validLoc = {
        file: { path: "/user/code.tsp", text: "op foo(): void;\n" },
        pos: 0,
        end: 5,
      };
      const finding = makeFinding(
        {
          kind: "RequestPropertyAdded",
          identity: {
            operation: { method: "GET", path: "/foo" },
            component: "request",
            element: "body.x",
          },
          message: "test",
          origin: { declarationPath: "Foo.x", type: {} as any, sourceLocation: invalidLoc },
          operationSourceLocation: validLoc,
        },
        {} as any,
      );
      const location = resolveFindingLocation(finding);
      expect(location).toEqual(validLoc);
    });

    it("skips <unknown location> origin path", () => {
      const unknownLoc = { file: { path: "<unknown location>", text: "" }, pos: 0, end: 0 };
      const opLoc = {
        file: { path: "/user/op.tsp", text: "op create(): void;\n" },
        pos: 0,
        end: 5,
      };
      const finding = makeFinding(
        {
          kind: "RequestPropertyAdded",
          identity: {
            operation: { method: "POST", path: "/foo" },
            component: "request",
            element: "body.x",
          },
          message: "test",
          origin: { declarationPath: "Foo.x", type: {} as any, sourceLocation: unknownLoc },
          operationSourceLocation: opLoc,
        },
        {} as any,
      );
      const location = resolveFindingLocation(finding);
      expect(location).toEqual(opLoc);
    });

    it("uses operationSourceLocation as final fallback", () => {
      const opLoc = {
        file: { path: "/user/ops.tsp", text: "op get(): Widget;\n" },
        pos: 0,
        end: 5,
      };
      const finding = makeFinding(
        {
          kind: "OperationAdded",
          identity: {
            operation: { method: "GET", path: "/widgets" },
            component: "request",
            element: "",
          },
          message: "test",
          operationSourceLocation: opLoc,
        },
        {} as any,
      );
      const location = resolveFindingLocation(finding);
      expect(location).toEqual(opLoc);
    });

    it("ignores invalid source locations without files", () => {
      const finding = makeFinding(
        {
          kind: "RequestPropertyAdded",
          identity: {
            operation: { method: "POST", path: "/w" },
            component: "request",
            element: "body.x",
          },
          message: "test",
          headSourceLocation: {} as any,
        },
        {} as any,
      );

      const location = resolveFindingLocation(finding);
      expect(location).toBeUndefined();
    });

    it("swallows source-location lookup exceptions", () => {
      const throwingType = {
        kind: "Model",
        name: "Broken",
        namespace: undefined,
        get node() {
          throw new Error("boom");
        },
      } as any;

      const finding = makeFinding(
        {
          kind: "RequestPropertyAdded",
          identity: {
            operation: { method: "POST", path: "/w" },
            component: "request",
            element: "body.x",
          },
          message: "test",
          headType: throwingType,
        },
        {} as any,
      );

      const location = resolveFindingLocation(finding);
      expect(location).toBeUndefined();
    });

    it("falls back to type direct location when origin is invalid", () => {
      // Simulate a type that has a valid getSourceLocation but origin is invalid
      const invalidOriginLoc = { file: { path: "", text: "" }, pos: 0, end: 0 };
      const typeLoc = {
        file: { path: "/user/model.tsp", text: "model Widget { x: int32; }\n" },
        pos: 15,
        end: 20,
      };
      // Mock a type with node so getSourceLocation works via our test
      const finding = makeFinding(
        {
          kind: "RequestPropertyAdded",
          identity: {
            operation: { method: "POST", path: "/w" },
            component: "request",
            element: "body.x",
          },
          message: "test",
          origin: {
            declarationPath: "Widget.x",
            type: {} as any,
            sourceLocation: invalidOriginLoc,
          },
          headSourceLocation: typeLoc,
        },
        {} as any,
      );
      const location = resolveFindingLocation(finding);
      // Should use headSourceLocation since origin is invalid
      expect(location).toEqual(typeLoc);
    });

    it("returns undefined when all fallbacks are exhausted", () => {
      const finding = makeFinding(
        {
          kind: "RequestPropertyAdded",
          identity: {
            operation: { method: "POST", path: "/w" },
            component: "request",
            element: "body.x",
          },
          message: "test",
          // headType is Intrinsic-like with no source location
          headType: { kind: "Intrinsic", name: "never" } as any,
        },
        {} as any,
      );
      const location = resolveFindingLocation(finding);
      // Intrinsic has no source location and no model parent, so undefined
      expect(location).toBeUndefined();
    });

    it("falls back through model property sourceProperty chain", () => {
      // Simulate ModelProperty with sourceProperty chain ending at a model
      const parentModel = {
        kind: "Model",
        name: "Base",
        node: { kind: 10, symbol: undefined, parent: undefined },
      } as any;
      const chainEnd = {
        kind: "ModelProperty",
        name: "prop",
        model: parentModel,
        sourceProperty: undefined,
        node: { kind: 11, parent: { symbol: undefined }, symbol: undefined },
      } as any;
      const headProp = {
        kind: "ModelProperty",
        name: "prop",
        model: undefined,
        sourceProperty: chainEnd,
        node: undefined,
      } as any;

      const finding = makeFinding(
        {
          kind: "RequestPropertyAdded",
          identity: {
            operation: { method: "POST", path: "/w" },
            component: "request",
            element: "body.prop",
          },
          message: "test",
          headType: headProp,
        },
        {} as any,
      );
      // This tests the path through resolveTypeLocationWithModelFallback
      // The compiler may return a synthetic location for mock nodes
      // Either returns a synthetic location or undefined — both are acceptable
      // The important thing is this exercises the sourceProperty chain + model fallback code paths
      expect(() => resolveFindingLocation(finding)).not.toThrow();
    });

    it("exercises EnumMember fallback with mock type", () => {
      const enumParent = {
        kind: "Enum",
        name: "Status",
        node: { kind: 15, symbol: undefined, parent: undefined },
      } as any;
      const member = {
        kind: "EnumMember",
        name: "active",
        enum: enumParent,
        node: undefined,
      } as any;

      const finding = makeFinding(
        {
          kind: "ResponseEnumMemberAdded",
          identity: {
            operation: { method: "GET", path: "/x" },
            component: "response",
            element: "body.status",
          },
          message: "test",
          headType: member,
        },
        {} as any,
      );
      // EnumMember fallback to parent enum exercised
      // Result depends on whether compiler can resolve location from mock
      expect(() => resolveFindingLocation(finding)).not.toThrow();
    });

    it("exercises UnionVariant fallback with mock type", () => {
      const unionParent = {
        kind: "Union",
        name: "Shape",
        node: { kind: 16, symbol: undefined, parent: undefined },
      } as any;
      const variant = {
        kind: "UnionVariant",
        name: "circle",
        union: unionParent,
        node: undefined,
      } as any;

      const finding = makeFinding(
        {
          kind: "ResponseUnionVariantAdded",
          identity: {
            operation: { method: "GET", path: "/x" },
            component: "response",
            element: "body.shape",
          },
          message: "test",
          headType: variant,
        },
        {} as any,
      );
      // UnionVariant fallback to parent union exercised
      expect(() => resolveFindingLocation(finding)).not.toThrow();
    });

    it("exercises EnumMember without parent enum", () => {
      const member = {
        kind: "EnumMember",
        name: "active",
        enum: undefined,
        node: undefined,
      } as any;

      const finding = makeFinding(
        {
          kind: "ResponseEnumMemberAdded",
          identity: {
            operation: { method: "GET", path: "/x" },
            component: "response",
            element: "body.status",
          },
          message: "test",
          headType: member,
        },
        {} as any,
      );
      const location = resolveFindingLocation(finding);
      expect(location).toBeUndefined();
    });

    it("exercises UnionVariant without parent union", () => {
      const variant = {
        kind: "UnionVariant",
        name: "circle",
        union: undefined,
        node: undefined,
      } as any;

      const finding = makeFinding(
        {
          kind: "ResponseUnionVariantAdded",
          identity: {
            operation: { method: "GET", path: "/x" },
            component: "response",
            element: "body.shape",
          },
          message: "test",
          headType: variant,
        },
        {} as any,
      );
      const location = resolveFindingLocation(finding);
      expect(location).toBeUndefined();
    });

    it("exercises ModelProperty with no node (no synthetic location)", () => {
      // ModelProperty without node means getSourceLocation returns undefined
      const parentModel = { kind: "Model", name: "Widget", namespace: undefined } as any;
      const prop = {
        kind: "ModelProperty",
        name: "x",
        model: parentModel,
        sourceProperty: undefined,
      } as any;

      const finding = makeFinding(
        {
          kind: "RequestPropertyAdded",
          identity: {
            operation: { method: "POST", path: "/w" },
            component: "request",
            element: "body.x",
          },
          message: "test",
          headType: prop,
        },
        {} as any,
      );
      const location = resolveFindingLocation(finding);
      // Without node, getSourceLocation returns undefined for all types
      // This exercises the full fallback chain in resolveTypeLocationWithModelFallback
      expect(location).toBeUndefined();
    });

    it("exercises enum member fallback path", async () => {
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        enum Color {
          red,
          blue,
          @added(Versions.v2) green,
        }

        model Widget { color: Color; }

        @route("/widgets")
        @get
        op listWidgets(): Widget[];
      `);

      const { diffs } = computeDiffs(baseView, headView);
      // All diffs should resolve a location
      for (const diff of diffs) {
        const finding = makeFinding(diff, headView);
        const location = resolveFindingLocation(finding);
        if (diff.headType || diff.origin || diff.operationSourceLocation) {
          expect(location, `No location for ${diff.kind}`).toBeDefined();
        }
      }
    });

    it("exercises union variant path", async () => {
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        union Shape {
          circle: "circle",
          @added(Versions.v2) square: "square",
        }

        model Widget { shape: Shape; }

        @route("/widgets")
        @get
        op listWidgets(): Widget[];
      `);

      const { diffs } = computeDiffs(baseView, headView);
      for (const diff of diffs) {
        const finding = makeFinding(diff, headView);
        const location = resolveFindingLocation(finding);
        if (diff.headType || diff.origin || diff.operationSourceLocation) {
          expect(location, `No location for ${diff.kind}`).toBeDefined();
        }
      }
    });
  });

  describe("source link for removed properties — principled behavior", () => {
    it("Phase A: property truly deleted from head → links to parent model in HEAD", async () => {
      // Base has city property, head does not — property truly doesn't exist in head source
      const { program: baseProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model Widget {
          name: string;
          city: string;
        }

        @route("/widgets") @get op listWidgets(): Widget[];
      `);

      const { program: headProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model Widget {
          name: string;
        }

        @route("/widgets") @get op listWidgets(): Widget[];
      `);

      const result = analyzeBaseAndHead(baseProgram, headProgram, { phase: "same-version" });
      const removal = result.findings.find((f) => f.diff.kind.includes("PropertyRemoved"));
      expect(removal).toBeDefined();

      const resolved = resolveResolvedFindingLocation(removal!);
      const location = resolved?.location;
      expect(location).toBeDefined();
      expect(resolved?.sourceTraceLevel).toBe("parentModel");
      // Location should be from HEAD source (which doesn't contain "city")
      const fileText = location!.file.text;
      expect(fileText).toContain("model Widget");
      expect(fileText).not.toContain("city");
    });

    it("Phase B: property with @removed → links to property itself (exists in head source)", async () => {
      // Single program, property has @removed — it still exists in head source
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          @removed(Versions.v2)
          city: string;
        }

        @route("/widgets") @get op listWidgets(): Widget[];
      `);

      const result = analyzeProgram(program, { phase: "cross-version" });
      const removal = result.findings.find((f) => f.diff.kind.includes("PropertyRemoved"));
      expect(removal).toBeDefined();

      const resolved = resolveResolvedFindingLocation(removal!);
      const location = resolved?.location;
      expect(location).toBeDefined();
      expect(resolved?.sourceTraceLevel).toBe("direct");
      // Should point to the city property itself since it exists in head source
      // (same program — baseSourceLocation IS head source)
      expect(getLineAtLocation(location!)).toContain("city");
    });

    it("Phase A: property with @added(v2) in head → links to property in HEAD (exists in head source)", async () => {
      // Base has property in v1 (no @added). Head adds @added(v2) which projects it out of v1.
      // Phase A comparing v1: base has it, head@v1 doesn't. But property EXISTS in head source.
      const { program: baseProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          city: string;
        }

        @route("/widgets") @get op listWidgets(): Widget[];
      `);

      const { program: headProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          @added(Versions.v2)
          city: string;
        }

        @route("/widgets") @get op listWidgets(): Widget[];
      `);

      const result = analyzeBaseAndHead(baseProgram, headProgram, { phase: "same-version" });
      const removal = result.findings.find((f) => f.diff.kind.includes("PropertyRemoved"));
      expect(removal).toBeDefined();

      const resolved = resolveResolvedFindingLocation(removal!);
      const location = resolved?.location;
      expect(location).toBeDefined();
      expect(resolved?.sourceTraceLevel).toBe("direct");
      // Should point to the city property itself in HEAD source
      // (property exists in head, just projected out of v1 via @added(v2))
      const fileText = location!.file.text;
      expect(getLineAtLocation(location!)).toContain("city");
      expect(fileText).toContain("@added");
    });
  });

  describe("demo PR and edge-case coverage", () => {
    it("PR #2: Phase B unsuppressed @removed resolves directly to the head property", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          @removed(Versions.v2)
          city?: string;
        }

        @route("/widgets")
        @get
        op listWidgets(): Widget[];
      `);

      const result = analyzeProgram(program, { phase: "cross-version" });
      const removal = result.findings.find((f) => f.diff.kind.includes("PropertyRemoved"));

      expect(removal).toBeDefined();
      expect(removal?.suppressed).toBe(false);
      const resolved = resolveResolvedFindingLocation(removal!);
      expect(resolved?.sourceTraceLevel).toBe("direct");
      expect(getLineAtLocation(resolved!.location)).toContain("city");
    });

    it("PR #3: Phase B suppressed findings still resolve directly to the head property", async () => {
      const { program } = await TesterWithSuppressions.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          @breakingChangeJustification("city removed", #{ kind: "ResourcePropertyRemoved" })
          @removed(Versions.v2)
          city?: string;
        }

        @route("/widgets")
        @put
        op createWidget(@body widget: Widget): Widget;
      `);

      const result = analyzeProgram(program, { phase: "cross-version" });
      const removal = result.findings.find(
        (f) => f.suppressed && f.diff.kind.includes("PropertyRemoved"),
      );

      expect(removal).toBeDefined();
      expect(removal?.suppressed).toBe(true);
      const resolved = resolveResolvedFindingLocation(removal!);
      expect(resolved?.sourceTraceLevel).toBe("direct");
      expect(getLineAtLocation(resolved!.location)).toContain("city");
    });

    it("PR #5: Phase A cross-compilation removals resolve to the parent model in head", async () => {
      const { program: baseProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model Widget {
          name: string;
          city: string;
        }

        @route("/widgets")
        @put
        op createWidget(@body widget: Widget): Widget;
      `);

      const { program: headProgram } = await TesterWithSuppressions.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model Widget {
          name: string;
        }

        @route("/widgets")
        @put
        op createWidget(@body widget: Widget): Widget;
      `);

      const result = analyzeBaseAndHead(baseProgram, headProgram, { phase: "same-version" });
      const removal = result.findings.find((f) => f.diff.kind.includes("PropertyRemoved"));

      expect(removal).toBeDefined();
      expect(removal?.suppressed).toBe(false);
      const resolved = resolveResolvedFindingLocation(removal!);
      expect(resolved?.sourceTraceLevel).toBe("parentModel");
      expect(getLineAtLocation(resolved!.location)).toContain("model Widget");
    });

    it("spread-model removals trace back through sourceProperty as origin", async () => {
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Base {
          @removed(Versions.v2)
          sharedField?: string;
        }

        model Widget {
          ...Base;
          name: string;
        }

        @route("/widgets/{id}")
        @get
        op getWidget(@path id: string): Widget;
      `);

      const { diffs } = computeDiffs(baseView, headView);
      const removal = diffs.find((d) => d.kind === "ResponsePropertyRemoved");

      expect(removal?.origin?.declarationPath).toContain("Base.sharedField");
      const resolved = resolveResolvedFindingLocation(makeFinding(removal!, headView));
      expect(resolved?.sourceTraceLevel).toBe("origin");
      expect(getLineAtLocation(resolved!.location)).toContain("sharedField");
    });

    it("type fallback through sourceProperty chain reports origin trace level", async () => {
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Base {
          @removed(Versions.v2)
          sharedField?: string;
        }

        model Widget {
          ...Base;
          name: string;
        }

        @route("/widgets/{id}")
        @get
        op getWidget(@path id: string): Widget;
      `);

      const { diffs } = computeDiffs(baseView, headView);
      const removal = diffs.find((d) => d.kind === "ResponsePropertyRemoved");
      expect(removal).toBeDefined();
      expect(removal!.baseType).toBeDefined();

      const resolved = resolveResolvedFindingLocation(
        makeFinding(
          {
            ...removal!,
            origin: undefined,
            headSourceLocation: undefined,
            baseSourceLocation: undefined,
            baseType: { ...removal!.baseType, node: undefined } as any,
            headType: undefined,
          },
          headView,
        ),
      );

      expect(resolved?.sourceTraceLevel).toBe("origin");
      expect(getLineAtLocation(resolved!.location)).toContain("sharedField");
    });

    it("visibility-filtered projected models use the AST source model name fallback", async () => {
      const { program: baseProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model Resource<T> { name: string; properties: T; }

        model EmployeeProperties {
          department: string;
          city?: string;
        }

        @route("/employees/{name}")
        @put
        op createEmployee(@path name: string, @body body: Resource<EmployeeProperties>): Resource<EmployeeProperties>;
      `);

      const { program: headProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model Resource<T> { name: string; properties: T; }

        model EmployeeProperties {
          department: string;
        }

        @route("/employees/{name}")
        @put
        op createEmployee(@path name: string, @body body: Resource<EmployeeProperties>): Resource<EmployeeProperties>;
      `);

      const result = analyzeBaseAndHead(baseProgram, headProgram, { phase: "same-version" });
      const removal = result.findings.find((f) => f.diff.kind.includes("PropertyRemoved"));

      expect(removal).toBeDefined();
      const resolved = resolveResolvedFindingLocation(removal!);
      expect(resolved?.sourceTraceLevel).toBe("parentModel");
      expect(getLineAtLocation(resolved!.location)).toContain("model EmployeeProperties");
    });

    it("scopes duplicate model lookup to the finding service namespace", async () => {
      const { program: baseProgram } = await Tester.compile(`
        @versioned(WidgetVersions)
        @service
        namespace WidgetService {
          enum WidgetVersions { v1: "2024-01-01" }

          model Widget {
            city: string;
            widgetOnly: string;
          }

          @route("/widgets")
          @get
          op getWidget(): Widget;
        }

        @versioned(GadgetVersions)
        @service
        namespace GadgetService {
          enum GadgetVersions { v1: "2024-01-01" }

          model Widget {
            city: string;
            gadgetOnly: string;
          }

          @route("/gadgets")
          @get
          op getGadget(): Widget;
        }
      `);

      const { program: headProgram } = await Tester.compile(`
        @versioned(WidgetVersions)
        @service
        namespace WidgetService {
          enum WidgetVersions { v1: "2024-01-01" }

          model Widget {
            city: string;
            widgetOnly: string;
          }

          @route("/widgets")
          @get
          op getWidget(): Widget;
        }

        @versioned(GadgetVersions)
        @service
        namespace GadgetService {
          enum GadgetVersions { v1: "2024-01-01" }

          model Widget {
            gadgetOnly: string;
          }

          @route("/gadgets")
          @get
          op getGadget(): Widget;
        }
      `);

      const result = analyzeBaseAndHead(baseProgram, headProgram, {
        phase: "same-version",
        serviceName: "GadgetService",
      });
      const removal = result.findings.find((f) => f.diff.kind.includes("PropertyRemoved"));

      expect(removal).toBeDefined();
      const resolved = resolveResolvedFindingLocation(removal!);
      expect(resolved?.sourceTraceLevel).toBe("parentModel");
      expect(getLineAtLocation(resolved!.location)).toContain("model Widget");
      expect(resolved!.location.pos).toBeGreaterThan(
        resolved!.location.file.text.indexOf("namespace GadgetService"),
      );
      expect(resolved!.location.pos).toBeLessThan(
        resolved!.location.file.text.indexOf('@route("/gadgets")'),
      );
    });

    it("TrackedResource-style origin gaps still fall back to the operation location", async () => {
      const { baseView, headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Resource<T> { name: string; properties: T; }

        model EmployeeProperties {
          name: string;
          @removed(Versions.v2)
          legacy?: string;
        }

        @route("/employees/{name}")
        @put
        op createEmployee(@path name: string, @body body: Resource<EmployeeProperties>): Resource<EmployeeProperties>;
      `);

      const { diffs } = computeDiffs(baseView, headView);
      const removal = diffs.find((d) => d.kind.includes("PropertyRemoved"));

      expect(removal).toBeDefined();
      const finding = makeFinding(
        {
          ...removal,
          origin: undefined,
          headSourceLocation: undefined,
          headSourceTraceLevel: undefined,
          baseSourceLocation: undefined,
          headType: undefined,
          baseType: undefined,
        },
        headView,
      );

      const resolved = resolveResolvedFindingLocation(finding);
      expect(resolved?.sourceTraceLevel).toBe("operation");
      expect(getLineAtLocation(resolved!.location)).toContain("op createEmployee");
    });

    it("service-level diffs fall back to the service namespace", async () => {
      const { headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
        model Widget { name: string; }
        op getWidget(): Widget;
      `);

      const resolved = resolveResolvedFindingLocation(
        makeFinding(
          {
            kind: "ApiVersionRemoved",
            identity: { element: "versions.2024-01-01" },
            message: "test",
          },
          headView,
        ),
      );

      expect(resolved?.sourceTraceLevel).toBe("namespace");
      expect(getLineAtLocation(resolved!.location)).toContain("namespace TestService");
    });

    it("inline anonymous model properties can fall back to the operation declaration", async () => {
      const { headView } = await compileViews(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        @route("/widgets")
        @put
        op createWidget(@body body: { name: string; }): { name: string; };
      `);

      const operationLocation = findOperationLocation(headView, "createWidget");
      const resolved = resolveResolvedFindingLocation(
        makeFinding(
          {
            kind: "RequestPropertyRemoved",
            identity: {
              operation: { method: "PUT", path: "/widgets", name: "createWidget" },
              component: "request",
              element: "body.inline",
            },
            message: "test",
            operationSourceLocation: operationLocation,
          },
          headView,
        ),
      );

      expect(resolved?.sourceTraceLevel).toBe("operation");
      expect(getLineAtLocation(resolved!.location)).toContain("op createWidget");
    });

    it("namespace fallback chooses the correct service when multiple services exist", async () => {
      const { program } = await Tester.compile(`
        @versioned(WidgetVersions)
        @service
        namespace WidgetService {
          enum WidgetVersions { v1: "2024-01-01", v2: "2025-01-01" }
          model Widget { name: string; }
          op getWidget(): Widget;
        }

        @versioned(GadgetVersions)
        @service
        namespace GadgetService {
          enum GadgetVersions { v1: "2024-06-01", v2: "2025-06-01" }
          model Gadget { id: string; }
          op getGadget(): Gadget;
        }
      `);

      const gadgetView = createViewForService(program, "GadgetService", "2025-06-01");
      const resolved = resolveResolvedFindingLocation(
        makeFinding(
          {
            kind: "ApiVersionRemoved",
            identity: { element: "versions.2024-06-01" },
            message: "test",
          },
          gadgetView,
        ),
      );

      expect(resolved?.sourceTraceLevel).toBe("namespace");
      expect(getLineAtLocation(resolved!.location)).toContain("namespace GadgetService");
    });

    it("resolveHeadSourceLocations skips non-model-property base types", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
        model Widget { name: string; }
        op getWidget(): Widget;
      `);

      const finding = makeFinding(
        {
          kind: "RequestTypeChanged",
          identity: {
            operation: { method: "GET", path: "/widgets" },
            component: "request",
            element: "body",
          },
          message: "test",
          baseType: { kind: "Model", name: "Widget", namespace: undefined } as any,
        },
        createViewForService(program, "TestService", "2025-01-01"),
      );

      resolveHeadSourceLocations([finding], program);
      expect(finding.diff.headSourceLocation).toBeUndefined();
    });

    it("resolveHeadSourceLocations uses origin paths to find nested models", async () => {
      const { program: baseProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace Outer.Inner;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
        model Widget { city: string; }
        op getWidget(): Widget;
      `);

      const { program: headProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace Outer.Inner;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
        model Widget { city: string; country?: string; }
        op getWidget(): Widget;
      `);

      const [baseService] = enumerateVersions(baseProgram);
      const baseView = createVersionedView(baseProgram, baseService.service, "2024-01-01");
      const city = baseView.versionedNamespace.models.get("Widget")!.properties.get("city")!;

      const finding = makeFinding(
        {
          kind: "ResponsePropertyRemoved",
          identity: {
            operation: { method: "GET", path: "/widgets" },
            component: "response",
            element: "body.properties.city",
          },
          message: "test",
          baseType: city,
          origin: {
            declarationPath: "Outer.Inner.Widget.city",
            type: city,
            sourceLocation: getSourceLocation(city, { locateId: true })!,
          },
        },
        baseView,
      );

      resolveHeadSourceLocations([finding], headProgram);
      expect(finding.diff.headSourceTraceLevel).toBe("direct");
      expect(getLineAtLocation(finding.diff.headSourceLocation!)).toContain("city");
    });

    it("resolveHeadSourceLocations falls back to recursive program lookup when service namespace is absent", async () => {
      const { program: baseProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace Outer.Inner;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
        model Widget { city: string; }
        op getWidget(): Widget;
      `);

      const { program: headProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace Outer.Inner;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
        model Widget { city: string; }
        op getWidget(): Widget;
      `);

      const [baseService] = enumerateVersions(baseProgram);
      const baseView = createVersionedView(baseProgram, baseService.service, "2024-01-01");
      const city = baseView.versionedNamespace.models.get("Widget")!.properties.get("city")!;

      const finding = {
        ...makeFinding(
          {
            kind: "ResponsePropertyRemoved",
            identity: {
              operation: { method: "GET", path: "/widgets" },
              component: "response",
              element: "body.properties.city",
            },
            message: "test",
            baseType: city,
          },
          baseView,
        ),
        serviceNamespace: undefined,
      };

      resolveHeadSourceLocations([finding], headProgram);
      expect(finding.diff.headSourceTraceLevel).toBe("direct");
      expect(getLineAtLocation(finding.diff.headSourceLocation!)).toContain("city");
    });

    it("resolveHeadSourceLocations falls back after malformed origin paths and missing service namespaces", async () => {
      const { program: baseProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
        model Widget { city: string; }
        op getWidget(): Widget;
      `);

      const { program: headProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
        model Widget { city: string; }
        op getWidget(): Widget;
      `);

      const [baseService] = enumerateVersions(baseProgram);
      const baseView = createVersionedView(baseProgram, baseService.service, "2024-01-01");
      const city = baseView.versionedNamespace.models.get("Widget")!.properties.get("city")!;

      const finding = {
        ...makeFinding(
          {
            kind: "ResponsePropertyRemoved",
            identity: {
              operation: { method: "GET", path: "/widgets" },
              component: "response",
              element: "body.properties.city",
            },
            message: "test",
            baseType: city,
            origin: {
              declarationPath: ".",
              type: city,
              sourceLocation: getSourceLocation(city, { locateId: true })!,
            },
          },
          baseView,
        ),
        serviceNamespace: {
          kind: "Namespace",
          name: "MissingLeaf",
          namespace: {
            kind: "Namespace",
            name: "MissingRoot",
            namespace: undefined,
          },
        } as any,
      };

      resolveHeadSourceLocations([finding], headProgram);
      expect(finding.diff.headSourceTraceLevel).toBe("direct");
      expect(getLineAtLocation(finding.diff.headSourceLocation!)).toContain("city");
    });

    it("resolveHeadSourceLocations leaves findings unchanged when no head model can be found", async () => {
      const { program: baseProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
        model Widget { city: string; }
        op getWidget(): Widget;
      `);

      const { program: headProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }
        model Gadget { id: string; }
        op getGadget(): Gadget;
      `);

      const [baseService] = enumerateVersions(baseProgram);
      const baseView = createVersionedView(baseProgram, baseService.service, "2024-01-01");
      const city = baseView.versionedNamespace.models.get("Widget")!.properties.get("city")!;

      const finding = {
        ...makeFinding(
          {
            kind: "ResponsePropertyRemoved",
            identity: {
              operation: { method: "GET", path: "/widgets" },
              component: "response",
              element: "body.properties.city",
            },
            message: "test",
            baseType: city,
          },
          baseView,
        ),
        serviceNamespace: {
          kind: "Namespace",
          name: "MissingService",
          namespace: undefined,
        } as any,
      };

      resolveHeadSourceLocations([finding], headProgram);
      expect(finding.diff.headSourceLocation).toBeUndefined();
      expect(finding.diff.headSourceTraceLevel).toBeUndefined();
    });

    it("resolveBaseSourceLocations resolves base property removals to the base declaration", async () => {
      const { program: baseProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model Widget {
          name: string;
          city: string;
        }

        @route("/widgets")
        @get
        op getWidget(): Widget;
      `);

      const { program: headProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model Widget {
          name: string;
        }

        @route("/widgets")
        @get
        op getWidget(): Widget;
      `);

      const [baseService] = enumerateVersions(baseProgram);
      const [headService] = enumerateVersions(headProgram);
      const baseView = createVersionedView(baseProgram, baseService.service, "2024-01-01");
      const headView = createVersionedView(headProgram, headService.service, "2024-01-01");
      const { diffs } = computeDiffs(baseView, headView);
      const removal = diffs.find((d) => d.kind === "ResponsePropertyRemoved");

      expect(removal).toBeDefined();

      const finding = makeFinding(removal!, baseView);
      resolveBaseSourceLocations([finding], baseProgram);

      expect(getLineAtLocation(finding.diff.baseSourceLocation!)).toContain("city");
      expect(finding.diff.baseSourceTraceLevel).toBe("direct");
    });

    it("resolveBaseSourceLocations resolves base property type changes to the base declaration", async () => {
      const { program: baseProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model Widget {
          city: string;
        }

        @route("/widgets")
        @get
        op getWidget(): Widget;
      `);

      const { program: headProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model Widget {
          city: int32;
        }

        @route("/widgets")
        @get
        op getWidget(): Widget;
      `);

      const [baseService] = enumerateVersions(baseProgram);
      const [headService] = enumerateVersions(headProgram);
      const baseView = createVersionedView(baseProgram, baseService.service, "2024-01-01");
      const headView = createVersionedView(headProgram, headService.service, "2024-01-01");
      const { diffs } = computeDiffs(baseView, headView);
      const typeChanged = diffs.find((d) => d.kind === "ResponsePropertyTypeChanged");

      expect(typeChanged).toBeDefined();

      const finding = makeFinding(typeChanged!, baseView);
      resolveBaseSourceLocations([finding], baseProgram);

      expect(getLineAtLocation(finding.diff.baseSourceLocation!)).toContain("city");
      expect(finding.diff.baseSourceTraceLevel).toBe("direct");
    });

    it("resolveBaseSourceLocations keeps parameter removals on the declaration ModelProperty", async () => {
      const { program: baseProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        @route("/widgets")
        @get
        op listWidgets(@query filter: string): string;
      `);

      const { program: headProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        @route("/widgets")
        @get
        op listWidgets(): string;
      `);

      const [baseService] = enumerateVersions(baseProgram);
      const [headService] = enumerateVersions(headProgram);
      const baseView = createVersionedView(baseProgram, baseService.service, "2024-01-01");
      const headView = createVersionedView(headProgram, headService.service, "2024-01-01");
      const { diffs } = computeDiffs(baseView, headView);
      const removal = diffs.find((d) => d.kind === "RequestQueryParameterRemoved");

      expect(removal).toBeDefined();

      const finding = makeFinding(removal!, baseView);
      resolveBaseSourceLocations([finding], baseProgram);

      expect(finding.diff.baseType?.kind).toBe("ModelProperty");
      expect(getLineAtLocation(finding.diff.baseSourceLocation!)).toContain("filter");
      expect(finding.diff.baseSourceTraceLevel).toBe("direct");
    });

    it("resolveBaseSourceLocations traces copied base properties back to the declaration ancestor", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model BaseModel {
          city?: string;
        }

        model Widget {
          ...BaseModel;
          name: string;
        }

        @route("/widgets")
        @get
        op getWidget(): Widget;
      `);

      const [service] = enumerateVersions(program);
      const baseView = createVersionedView(program, service.service, "2024-01-01");
      const baseModel = baseView.versionedNamespace.models.get("BaseModel");
      const widget = baseView.versionedNamespace.models.get("Widget");
      const originalCity = baseModel?.properties.get("city");

      expect(widget).toBeDefined();
      expect(originalCity).toBeDefined();

      const projectedCity = {
        ...originalCity,
        model: widget,
        sourceProperty: originalCity,
      } as any;

      const finding = makeFinding(
        {
          kind: "ResponsePropertyRemoved",
          identity: {
            operation: { method: "GET", path: "/widgets" },
            component: "response",
            element: "body.properties.city",
          },
          message: "test",
          baseType: projectedCity,
        },
        baseView,
      );
      resolveBaseSourceLocations([finding], program);

      expect(getLineAtLocation(finding.diff.baseSourceLocation!)).toContain("city");
      expect(finding.diff.baseSourceTraceLevel).toBe("ancestor");
    });

    it("analyzeBaseAndHead populates base locations from the base program in Phase A", async () => {
      const { program: baseProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model Widget {
          name: string;
          city: string;
        }

        @route("/widgets")
        @get
        op getWidget(): Widget;
      `);

      const { program: headProgram } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model Widget {
          name: string;
        }

        @route("/widgets")
        @get
        op getWidget(): Widget;
      `);

      const result = analyzeBaseAndHead(baseProgram, headProgram, { phase: "same-version" });
      const removal = result.findings.find((f) => f.diff.kind === "ResponsePropertyRemoved");

      expect(removal).toBeDefined();
      expect(getLineAtLocation(removal!.diff.baseSourceLocation!)).toContain("city");
      expect(removal!.diff.baseSourceLocation!.file.text).toContain("city: string");
      expect(removal!.diff.baseSourceTraceLevel).toBe("direct");
    });

    it("reports distinct removed response headers at their base declarations", async () => {
      const spec = (headers: string) => `
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01" }

        model Result {
          @statusCode code: 200;
          ${headers}
          @body body: string;
        }

        @route("/widgets")
        @get
        op getWidget(): Result;
      `;
      const { program: baseProgram } = await Tester.compile(
        spec(`
          @header("x-request-id") requestId: string;
          @header("x-correlation-id") correlationId: string;
        `),
      );
      const { program: headProgram } = await Tester.compile(spec(""));
      const { findings } = analyzeBaseAndHead(baseProgram, headProgram, { phase: "same-version" });
      const removals = findings.filter((f) => f.diff.kind === "ResponseHeaderRemoved");

      expect(removals).toHaveLength(2);
      for (const [header, property] of [
        ["x-request-id", "requestId"],
        ["x-correlation-id", "correlationId"],
      ]) {
        const removal = removals.find(({ diff }) => diff.identity.element === `headers.${header}`);
        expect(removal?.diff.identity).toMatchObject({ component: "response", statusCode: "200" });
        expect(getLineAtLocation(resolveFindingLocation(removal!)!)).toContain(
          `${property}: string`,
        );
      }
    });

    it("analyzeProgram populates base locations for Phase B removals", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          @removed(Versions.v2)
          city: string;
        }

        @route("/widgets")
        @get
        op getWidget(): Widget;
      `);

      const result = analyzeProgram(program, { phase: "cross-version" });
      const removal = result.findings.find((f) => f.diff.kind === "ResponsePropertyRemoved");

      expect(removal).toBeDefined();
      expect(getLineAtLocation(removal!.diff.baseSourceLocation!)).toContain("city");
      expect(removal!.diff.baseSourceTraceLevel).toBe("direct");
    });

    it("resolveBaseSourceLocations annotates operation and namespace base trace levels", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        @removed(Versions.v2)
        @route("/widgets")
        @get
        op getWidget(): string;
      `);

      const service = enumerateVersions(program)[0];
      const baseView = createVersionedView(program, service.service, "2024-01-01");
      const headView = createVersionedView(program, service.service, "2025-01-01");
      const { diffs } = computeDiffs(baseView, headView);
      const operationRemoved = diffs.find((d) => d.kind === "OperationRemoved");

      expect(operationRemoved).toBeDefined();

      const operationFinding = makeFinding(operationRemoved!, baseView);
      const namespaceFinding = makeFinding(
        {
          kind: "ApiVersionRemoved",
          identity: { element: "versions.2024-01-01" },
          message: "test",
        },
        baseView,
      );

      resolveBaseSourceLocations([operationFinding, namespaceFinding], program);

      expect(getLineAtLocation(operationFinding.diff.baseSourceLocation!)).toContain(
        "op getWidget",
      );
      expect(operationFinding.diff.baseSourceTraceLevel).toBe("operation");
      expect(namespaceFinding.diff.baseSourceTraceLevel).toBe("namespace");
      expect(getLineAtLocation(namespaceFinding.diff.baseSourceLocation!)).toContain(
        "namespace TestService",
      );
    });

    it("analyzeProgram populates base locations for removed operations", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        @removed(Versions.v2)
        @route("/widgets")
        @get
        op getWidget(): string;
      `);

      const result = analyzeProgram(program, { phase: "cross-version" });
      const operationRemoved = result.findings.find((f) => f.diff.kind === "OperationRemoved");

      expect(operationRemoved).toBeDefined();
      expect(getLineAtLocation(operationRemoved!.diff.baseSourceLocation!)).toContain(
        "op getWidget",
      );
      expect(operationRemoved!.diff.baseSourceTraceLevel).toBe("operation");
    });
  });
});

// Helpers

function makeFinding(diff: any, view: VersionedView): Finding {
  return {
    diff,
    severity: "error",
    rule: "test",
    phase: "cross-version",
    suppressed: false,
    serviceNamespace: view.versionedNamespace,
    versionPair: { baseVersion: "2024-01-01", headVersion: "2025-01-01", phase: "cross-version" },
  };
}

async function compileViews(
  spec: string,
): Promise<{ baseView: VersionedView; headView: VersionedView }> {
  const normalizedSpec = spec.replace(/^\s*using TypeSpec\.(Http|Versioning);\s*$/gm, "");
  const { program } = await Tester.compile(normalizedSpec);
  const [service] = enumerateVersions(program);
  expect(service).toBeDefined();

  return {
    baseView: createVersionedView(program, service.service, service.versions[0]),
    headView: createVersionedView(program, service.service, service.versions[1]),
  };
}

function getLineAtLocation(location: { file: { text: string }; pos: number }): string {
  const text = location.file.text;
  const lineStart = text.lastIndexOf("\n", location.pos - 1) + 1;
  let lineEnd = text.indexOf("\n", location.pos);
  if (lineEnd === -1) {
    lineEnd = text.length;
  }
  return text.substring(lineStart, lineEnd).trim();
}

function createViewForService(program: any, serviceName: string, version: string): VersionedView {
  const service = enumerateVersions(program).find((entry) => entry.service.name === serviceName);
  expect(service).toBeDefined();
  return createVersionedView(program, service!.service, version);
}

function findOperationLocation(view: VersionedView, operationName: string) {
  const operation = view.versionedNamespace.operations.get(operationName);
  expect(operation).toBeDefined();
  return operation
    ? (getSourceLocation(operation, { locateId: true }) ?? getSourceLocation(operation))
    : undefined;
}
