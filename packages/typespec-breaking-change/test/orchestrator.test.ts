import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzeBaseAndHead, analyzeProgram } from "../src/pipeline/orchestrator.js";
import { Tester, TesterWithSuppressions } from "./test-host.js";

describe("orchestrator", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("filters single-program analysis by service name", async () => {
    const { program } = await Tester.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

      model Widget {
        @removed(Versions.v2)
        legacy?: string;

        name: string;
      }

      @route("/widgets")
      @post
      op createWidget(@body widget: Widget): Widget;
    `);

    const result = analyzeProgram(program, { serviceName: "OtherService" });

    expect(result.findings).toHaveLength(0);
  });

  it("skips cross-version analysis in single-program mode when phase is same-version", async () => {
    const { program } = await Tester.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

      model Widget {
        @removed(Versions.v2)
        legacy?: string;

        name: string;
      }

      @route("/widgets")
      @post
      op createWidget(@body widget: Widget): Widget;
    `);

    const result = analyzeProgram(program, { phase: "same-version" });

    expect(result.findings).toHaveLength(0);
  });

  it("analyzes a single program with cross-version suppression applied", async () => {
    const { program } = await TesterWithSuppressions.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

      model Widget {
        @breakingChangeJustification("legacy field removal")
        @removed(Versions.v2)
        legacy?: string;

        name: string;
      }

      @route("/widgets")
      @post
      op createWidget(@body widget: Widget): Widget;
    `);

    const result = analyzeProgram(program);
    const finding = result.findings.find(
      (candidate) => candidate.diff.kind === "ResourcePropertyRemoved",
    );

    expect(finding).toBeDefined();
    expect(finding).toEqual(
      expect.objectContaining({
        phase: "cross-version",
        suppressed: true,
        suppressionReason: "legacy field removal",
        versionPair: expect.objectContaining({
          baseVersion: "2024-01-01",
          headVersion: "2025-01-01",
        }),
      }),
    );
    expect(result.timing.totalMs).toBeGreaterThanOrEqual(0);
  });

  it("suppresses with since parameter — only applies when head >= since version", async () => {
    const { program } = await TesterWithSuppressions.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions { v1: "2024-01-01", v2: "2025-01-01", v3: "2026-01-01" }

      model Widget {
        @breakingChangeJustification("property removed starting v3", #{ kind: "RequestPropertyRemoved", since: "2026-01-01" })
        @removed(Versions.v2)
        legacy?: string;

        name: string;
      }

      @route("/widgets")
      @post
      op createWidget(@body widget: Widget): Widget;
    `);

    const result = analyzeProgram(program);
    // The v1→v2 comparison has headVersion="2025-01-01" which is < since="2026-01-01"
    // So the suppression should NOT match for that pair
    const finding = result.findings.find(
      (f) =>
        f.diff.kind === "ResourcePropertyRemoved" && f.versionPair.headVersion === "2025-01-01",
    );
    expect(finding).toBeDefined();
    expect(finding!.suppressed).toBe(false);

    // The v2→v3 pair would have headVersion="2026-01-01" which is >= since
    const findingV3 = result.findings.find(
      (f) =>
        f.diff.kind === "ResourcePropertyRemoved" && f.versionPair.headVersion === "2026-01-01",
    );
    // If there's a v3 finding, it should be suppressed
    if (findingV3) {
      expect(findingV3.suppressed).toBe(true);
    }
  });

  it("end-to-end demo scenario: detect breaking change, suppress it, verify", async () => {
    // Step 1: Spec WITHOUT suppression — breaking change detected
    const { program: unsuppressed } = await TesterWithSuppressions.compile(`
      @versioned(Versions)
      @service
      namespace DemoService;

      enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

      model Fleet {
        name: string;
        @removed(Versions.v2) legacyId?: string;
      }

      @route("/fleets")
      @get
      op listFleets(): Fleet[];

      @route("/fleets/{name}")
      @get
      op getFleet(@path name: string): Fleet;
    `);

    const unsuppressedResult = analyzeProgram(unsuppressed);
    const breaking = unsuppressedResult.findings.filter(
      (f) => f.severity === "error" && !f.suppressed,
    );
    expect(breaking.length).toBeGreaterThan(0);
    expect(breaking.some((f) => f.diff.kind === "ResponsePropertyRemoved")).toBe(true);

    // Step 2: Same spec WITH suppression — breaking change is approved
    const { program: suppressed } = await TesterWithSuppressions.compile(`
      @versioned(Versions)
      @service
      namespace DemoService;

      enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

      model Fleet {
        name: string;
        @breakingChangeJustification("legacyId replaced by name field")
        @removed(Versions.v2) legacyId?: string;
      }

      @route("/fleets")
      @get
      op listFleets(): Fleet[];

      @route("/fleets/{name}")
      @get
      op getFleet(@path name: string): Fleet;
    `);

    const suppressedResult = analyzeProgram(suppressed);
    const suppressedFindings = suppressedResult.findings.filter(
      (f) => f.diff.kind === "ResponsePropertyRemoved",
    );
    expect(suppressedFindings.length).toBeGreaterThan(0);
    expect(suppressedFindings.every((f) => f.suppressed)).toBe(true);
    expect(suppressedFindings[0].suppressionReason).toBe("legacyId replaced by name field");

    // Step 3: Unsuppressed errors count should be zero for ResponsePropertyRemoved
    const remainingErrors = suppressedResult.findings.filter(
      (f) => f.diff.kind === "ResponsePropertyRemoved" && f.severity === "error" && !f.suppressed,
    );
    expect(remainingErrors).toHaveLength(0);
  });

  it("operation-level suppression requires a path for inline response model findings", async () => {
    const { program } = await TesterWithSuppressions.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

      @route("/widgets")
      @get
      @breakingChangeJustification("approved", #{ path: "responses.200.body.properties.legacy" })
      op getWidget(): { name: string; @removed(Versions.v2) legacy?: string; };
    `);

    const result = analyzeProgram(program);
    const errors = result.findings.filter((f) => f.severity === "error" && !f.suppressed);
    expect(errors).toHaveLength(0);
  });

  it("operation-level suppression requires a path for inline request body findings", async () => {
    const { program } = await TesterWithSuppressions.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

      @route("/widgets")
      @post
      @breakingChangeJustification("approved", #{ path: "request.body.properties.legacy" })
      op createWidget(@body body: { name: string; @removed(Versions.v2) legacy?: string; }): void;
    `);

    const result = analyzeProgram(program);
    const errors = result.findings.filter((f) => f.severity === "error" && !f.suppressed);
    expect(errors).toHaveLength(0);
  });

  it("without operation-level suppression, inline model findings are errors", async () => {
    const { program } = await TesterWithSuppressions.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

      @route("/widgets")
      @get
      op getWidget(): { name: string; @removed(Versions.v2) legacy?: string; };
    `);

    const result = analyzeProgram(program);
    const errors = result.findings.filter((f) => f.severity === "error" && !f.suppressed);
    expect(errors.length).toBeGreaterThan(0);
  });

  it("filters two-program analysis by service name", async () => {
    const { program: baseProgram } = await Tester.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

      model Widget {
        name: string;
      }

      @route("/widgets")
      @post
      op createWidget(@body widget: Widget): Widget;
    `);

    const { program: headProgram } = await Tester.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

      model Widget {
        name: string;

        @added(Versions.v2)
        extra?: string;
      }

      @route("/widgets")
      @post
      op createWidget(@body widget: Widget): Widget;
    `);

    const result = analyzeBaseAndHead(baseProgram, headProgram, { serviceName: "OtherService" });

    expect(result.findings).toHaveLength(0);
  });

  it("runs only cross-version analysis when phase is cross-version", async () => {
    const { program: baseProgram } = await Tester.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions {
        v1: "2024-01-01",
        v2: "2025-01-01",
      }

      model Widget {
        name: string;
      }

      @route("/widgets")
      @post
      op createWidget(@body widget: Widget): Widget;
    `);

    const { program: headProgram } = await Tester.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions {
        v1: "2024-01-01",
        v2: "2025-01-01",
        v3: "2026-01-01",
      }

      model Widget {
        name: string;
        @added(Versions.v2) age?: int32;
        @added(Versions.v3) height?: int32;
      }

      @route("/widgets")
      @post
      op createWidget(@body widget: Widget): Widget;
    `);

    const result = analyzeBaseAndHead(baseProgram, headProgram, {
      serviceName: "TestService",
      phase: "cross-version",
    });

    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.findings.every((finding) => finding.phase === "cross-version")).toBe(true);
  });

  it("uses Phase A to identify changed versions before Phase B", async () => {
    const { program: baseProgram } = await Tester.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions {
        v1: "2024-01-01",
        v2: "2025-01-01",
      }

      model Widget {
        name: string;
      }

      @route("/widgets")
      @post
      op createWidget(@body widget: Widget): Widget;
    `);

    const { program: headProgram } = await Tester.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions {
        v1: "2024-01-01",
        v2: "2025-01-01",
        v3: "2026-01-01",
      }

      model Widget {
        name: string;
        @added(Versions.v2) age?: int32;
        @added(Versions.v3) height?: int32;
      }

      @route("/widgets")
      @post
      op createWidget(@body widget: Widget): Widget;
    `);

    const result = analyzeBaseAndHead(baseProgram, headProgram);

    expect(
      result.findings.some(
        (finding) =>
          finding.phase === "same-version" && finding.versionPair.headVersion === "2025-01-01",
      ),
    ).toBe(true);
    expect(
      result.findings.some(
        (finding) =>
          finding.phase === "cross-version" && finding.versionPair.headVersion === "2025-01-01",
      ),
    ).toBe(true);
    expect(
      result.findings.some(
        (finding) =>
          finding.phase === "cross-version" && finding.versionPair.headVersion === "2026-01-01",
      ),
    ).toBe(true);
    expect(
      result.findings.some(
        (finding) =>
          finding.phase === "same-version" && finding.versionPair.headVersion === "2024-01-01",
      ),
    ).toBe(false);
  });

  it("skips Phase A pairs when the matching base service is missing", async () => {
    const { program: baseProgram } = await Tester.compile(`
      model Placeholder {
        name: string;
      }
    `);
    const { program: headProgram } = await Tester.compile(`
      @versioned(Versions)
      @service
      namespace HeadService;

      enum Versions {
        v1: "2025-01-01",
      }

      @route("/widgets")
      @get
      op getWidget(): string;
    `);

    const result = analyzeBaseAndHead(baseProgram, headProgram, {
      phase: "same-version",
    });

    expect(result.findings).toHaveLength(0);
  });

  it("skips Phase B when no changed or new versions are present", async () => {
    const { program: baseProgram } = await Tester.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions {
        v1: "2024-01-01",
        v2: "2025-01-01",
      }

      model Widget {
        name: string;
      }

      @route("/widgets")
      @post
      op createWidget(@body widget: Widget): Widget;
    `);

    const { program: headProgram } = await Tester.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions {
        v1: "2024-01-01",
        v2: "2025-01-01",
      }

      model Widget {
        name: string;
      }

      @route("/widgets")
      @post
      op createWidget(@body widget: Widget): Widget;
    `);

    const result = analyzeBaseAndHead(baseProgram, headProgram, { phase: "cross-version" });

    expect(result.findings).toHaveLength(0);
  });

  it("collapses Phase A findings across version pairs for the same logical change", async () => {
    const { program: baseProgram } = await Tester.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

      model Widget {
        name: string;
        city?: string;
      }

      @route("/widgets")
      @put
      op createWidget(@body widget: Widget): Widget;
    `);

    const { program: headProgram } = await Tester.compile(`
      @versioned(Versions)
      @service
      namespace TestService;

      enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

      model Widget {
        name: string;
      }

      @route("/widgets")
      @put
      op createWidget(@body widget: Widget): Widget;
    `);

    const result = analyzeBaseAndHead(baseProgram, headProgram, { phase: "same-version" });

    // Despite 2 versions, the same unversioned change should appear only once
    const cityRemoved = result.findings.filter(
      (f) => f.diff.kind === "ResourcePropertyRemoved" && f.diff.identity.element.includes("city"),
    );
    expect(cityRemoved).toHaveLength(1);

    // Should be Phase A
    expect(cityRemoved[0].phase).toBe("same-version");
  });

  describe("source type tracing and deduplication", () => {
    // Scenario 1: ARM-style nested envelope (TrackedResource<Props> pattern)
    // Properties are nested: body → properties → properties → actualProp
    // This is the exact pattern that failed in production with the Contoso spec.
    it("traces source through ARM-style nested envelope model", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Resource {
          name: string;
          properties: EmployeeProperties;
        }

        model EmployeeProperties {
          @removed(Versions.v2) city?: string;
          department: string;
        }

        @route("/employees/{name}")
        @get
        op getEmployee(@path name: string): Resource;

        @route("/employees/{name}")
        @put
        op createEmployee(@path name: string, @body body: Resource): Resource;

        @route("/employees/{name}")
        @patch
        op updateEmployee(@path name: string, @body body: Resource): Resource;
      `);

      const result = analyzeProgram(program);

      // "city" should produce exactly ONE finding per kind, not one per operation
      const resourceRemoved = result.findings.filter(
        (f) =>
          f.diff.kind === "ResourcePropertyRemoved" && f.diff.identity.element.includes("city"),
      );
      expect(resourceRemoved).toHaveLength(1);

      // Source type should trace back to the EmployeeProperties.city declaration
      const sourceType = resourceRemoved[0].diff.headType ?? resourceRemoved[0].diff.baseType;
      expect(sourceType).toBeDefined();
      expect(sourceType!.kind).toBe("ModelProperty");
      expect((sourceType as any).name).toBe("city");
    });

    // Scenario 2: Shared model across full CRUD (GET, PUT, PATCH, DELETE, LIST)
    it("deduplicates across full CRUD operation set", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          @removed(Versions.v2) legacy?: string;
        }

        @route("/widgets/{name}")
        @get op getWidget(@path name: string): Widget;

        @route("/widgets")
        @get op listWidgets(): Widget[];

        @route("/widgets/{name}")
        @put op createWidget(@path name: string, @body widget: Widget): Widget;

        @route("/widgets/{name}")
        @patch op updateWidget(@path name: string, @body widget: Widget): Widget;

        @route("/widgets/{name}")
        @delete op deleteWidget(@path name: string): void;
      `);

      const result = analyzeProgram(program);

      // Despite 5 operations, "legacy" should produce exactly 1 ResourcePropertyRemoved
      // (merged from Request + Response, then deduped across operations)
      const resourceRemoved = result.findings.filter(
        (f) =>
          f.diff.kind === "ResourcePropertyRemoved" && f.diff.identity.element.includes("legacy"),
      );
      expect(resourceRemoved).toHaveLength(1);
    });

    // Scenario 3: Type changes — both headType and baseType present
    it("traces source for type changes where both head and base types exist", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Employee {
          @typeChangedFrom(Versions.v2, int32)
          age?: int64;
          name: string;
        }

        @route("/employees/{name}")
        @get op getEmployee(@path name: string): Employee;

        @route("/employees/{name}")
        @put op createEmployee(@path name: string, @body body: Employee): Employee;

        @route("/employees/{name}")
        @patch op updateEmployee(@path name: string, @body body: Employee): Employee;
      `);

      const result = analyzeProgram(program);

      // Type change on "age" should produce exactly 1 merged Resource finding
      const resourceTypeChanged = result.findings.filter(
        (f) =>
          f.diff.kind === "ResourcePropertyTypeChanged" && f.diff.identity.element.includes("age"),
      );
      expect(resourceTypeChanged).toHaveLength(1);

      // headType should be the ModelProperty "age", not a Scalar
      for (const f of resourceTypeChanged) {
        expect(f.diff.headType).toBeDefined();
        expect(f.diff.headType!.kind).toBe("ModelProperty");
        expect((f.diff.headType as any).name).toBe("age");

        // Source location should point to user code, not intrinsics.tsp
        expect(f.diff.headSourceLocation).toBeDefined();
        expect(f.diff.headSourceLocation!.file.path).not.toContain("intrinsics");
      }
    });

    // Scenario 4: Model shared between request and response — merged into Resource finding
    it("merges request and response findings into Resource for shared model", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          @removed(Versions.v2) legacy?: string;
          name: string;
        }

        @route("/widgets")
        @put
        op createWidget(@body widget: Widget): Widget;
      `);

      const result = analyzeProgram(program);
      const legacyFindings = result.findings.filter(
        (f) => f.diff.identity.element.includes("legacy") && f.severity === "error",
      );

      // Should have one ResourcePropertyRemoved (merged from Request + Response)
      const kinds = new Set(legacyFindings.map((f) => f.diff.kind));
      expect(kinds.has("ResourcePropertyRemoved")).toBe(true);
      expect(legacyFindings.filter((f) => f.diff.kind === "ResourcePropertyRemoved")).toHaveLength(
        1,
      );
    });

    // Scenario 5: Deeply nested models (Model → SubModel → SubSubModel → property)
    it("traces source through deeply nested model hierarchy", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Outer {
          name: string;
          inner: Inner;
        }

        model Inner {
          details: Details;
        }

        model Details {
          @removed(Versions.v2) obsolete?: string;
          value: string;
        }

        @route("/items")
        @get op getItem(): Outer;

        @route("/items")
        @put op createItem(@body item: Outer): Outer;
      `);

      const result = analyzeProgram(program);

      const removed = result.findings.filter(
        (f) =>
          f.diff.kind === "ResourcePropertyRemoved" && f.diff.identity.element.includes("obsolete"),
      );

      // Exactly 1 Resource finding (merged from Request + Response) despite 2-level nesting
      expect(removed).toHaveLength(1);

      // Source type traces to Details.obsolete
      for (const f of removed) {
        const sourceType = f.diff.headType ?? f.diff.baseType;
        expect(sourceType).toBeDefined();
        expect(sourceType!.kind).toBe("ModelProperty");
        expect((sourceType as any).name).toBe("obsolete");
      }
    });

    // Scenario 6: Different properties on same model are NOT deduped
    it("does NOT deduplicate findings for different properties on the same model", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          @removed(Versions.v2) city?: string;
          @removed(Versions.v2) state?: string;
          name: string;
        }

        @route("/widgets")
        @put
        op createWidget(@body widget: Widget): Widget;
      `);

      const result = analyzeProgram(program);
      const resourceRemoved = result.findings.filter(
        (f) => f.diff.kind === "ResourcePropertyRemoved",
      );

      const elements = resourceRemoved.map((f) => f.diff.identity.element);
      expect(elements.some((e) => e.includes("city"))).toBe(true);
      expect(elements.some((e) => e.includes("state"))).toBe(true);
    });

    // Scenario 7: Source location never points to intrinsics
    it("source location points to user code for type changes, not compiler intrinsics", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Employee {
          @typeChangedFrom(Versions.v2, int32)
          age?: int64;
          name: string;
        }

        @route("/employees")
        @get
        op getEmployee(): Employee;
      `);

      const result = analyzeProgram(program);
      const typeChanged = result.findings.find(
        (f) => f.diff.kind === "ResponsePropertyTypeChanged",
      );

      expect(typeChanged).toBeDefined();
      expect(typeChanged!.diff.headSourceLocation).toBeDefined();
      expect(typeChanged!.diff.headSourceLocation!.file.path).not.toContain("intrinsics");
    });

    // Scenario 8: Suppression on shared model works across all operations
    it("suppression on a shared model property suppresses across all operations", async () => {
      const { program } = await TesterWithSuppressions.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Employee {
          name: string;
          @breakingChangeJustification("city removed", #{ kind: "RequestPropertyRemoved" })
          @breakingChangeJustification("city removed", #{ kind: "ResponsePropertyRemoved" })
          @removed(Versions.v2)
          city?: string;
        }

        @route("/employees/{name}")
        @get
        op getEmployee(@path name: string): Employee;

        @route("/employees/{name}")
        @put
        op createEmployee(@path name: string, @body employee: Employee): Employee;

        @route("/employees/{name}")
        @patch
        op updateEmployee(@path name: string, @body employee: Employee): Employee;
      `);

      const result = analyzeProgram(program);
      const cityFindings = result.findings.filter((f) => f.diff.identity.element.includes("city"));

      expect(cityFindings.length).toBeGreaterThan(0);
      for (const f of cityFindings) {
        expect(f.suppressed).toBe(true);
      }

      // No unsuppressed errors at all
      const unsuppressed = result.findings.filter((f) => f.severity === "error" && !f.suppressed);
      expect(unsuppressed).toHaveLength(0);
    });

    // Scenario 9: Suppression on nested ARM-style model works
    it("suppression on nested envelope property works", async () => {
      const { program } = await TesterWithSuppressions.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Resource {
          name: string;
          properties: EmployeeProperties;
        }

        model EmployeeProperties {
          @breakingChangeJustification("city removed", #{ kind: "RequestPropertyRemoved" })
          @breakingChangeJustification("city removed", #{ kind: "ResponsePropertyRemoved" })
          @removed(Versions.v2)
          city?: string;
          department: string;
        }

        @route("/employees/{name}")
        @get op getEmployee(@path name: string): Resource;

        @route("/employees/{name}")
        @put op createEmployee(@path name: string, @body body: Resource): Resource;
      `);

      const result = analyzeProgram(program);
      const cityFindings = result.findings.filter((f) => f.diff.identity.element.includes("city"));

      expect(cityFindings.length).toBeGreaterThan(0);
      for (const f of cityFindings) {
        expect(f.suppressed).toBe(true);
      }
    });

    // Scenario 10: Different models for request and response — NOT merged
    it("preserves separate Request and Response findings when models differ", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model WidgetInput {
          @removed(Versions.v2) legacy?: string;
          name: string;
        }

        model WidgetOutput {
          id: string;
          name: string;
          @removed(Versions.v2) oldField?: string;
        }

        @route("/widgets")
        @put
        op createWidget(@body widget: WidgetInput): WidgetOutput;
      `);

      const result = analyzeProgram(program);

      // Different properties in different models — should NOT merge
      const requestRemoved = result.findings.filter(
        (f) =>
          f.diff.kind === "RequestPropertyRemoved" && f.diff.identity.element.includes("legacy"),
      );
      const responseRemoved = result.findings.filter(
        (f) =>
          f.diff.kind === "ResponsePropertyRemoved" && f.diff.identity.element.includes("oldField"),
      );

      expect(requestRemoved).toHaveLength(1);
      expect(responseRemoved).toHaveLength(1);

      // No Resource merging happened (different element paths)
      const resourceFindings = result.findings.filter((f) => f.diff.kind.startsWith("Resource"));
      expect(resourceFindings).toHaveLength(0);
    });

    // Scenario 11: Resource kind in suppression matches after merge
    it("suppression with ResourcePropertyRemoved kind matches merged findings", async () => {
      const { program } = await TesterWithSuppressions.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          name: string;
          @breakingChangeJustification("intentional removal", #{ kind: "ResourcePropertyRemoved" })
          @removed(Versions.v2)
          city?: string;
        }

        @route("/widgets/{name}")
        @get op getWidget(@path name: string): Widget;

        @route("/widgets/{name}")
        @put op createWidget(@path name: string, @body widget: Widget): Widget;
      `);

      const result = analyzeProgram(program);
      const cityFindings = result.findings.filter((f) => f.diff.identity.element.includes("city"));

      expect(cityFindings.length).toBeGreaterThan(0);
      // All should be suppressed — ResourcePropertyRemoved matches the merged finding
      for (const f of cityFindings) {
        expect(f.suppressed).toBe(true);
        expect(f.diff.kind).toBe("ResourcePropertyRemoved");
      }
    });

    describe("Resource merge + suppression across diff kinds", () => {
      async function analyzeSuppressed(spec: string) {
        const { program } = await TesterWithSuppressions.compile(spec);
        return analyzeProgram(program, { phase: "cross-version" });
      }

      it("suppresses merged ResourcePropertyRemoved findings", async () => {
        const result = await analyzeSuppressed(`
          @versioned(Versions)
          @service
          namespace TestService;

          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

          model Widget {
            name: string;
            @breakingChangeJustification("legacy removed", #{ kind: "ResourcePropertyRemoved" })
            @removed(Versions.v2)
            legacy?: string;
          }

          @route("/widgets/{name}")
          @get op getWidget(@path name: string): Widget;

          @route("/widgets/{name}")
          @put op createWidget(@path name: string, @body body: Widget): Widget;
        `);

        const legacyFindings = result.findings.filter((f) =>
          f.diff.identity.element.includes("legacy"),
        );

        expect(legacyFindings).toHaveLength(1);
        expect(legacyFindings[0].diff.kind).toBe("ResourcePropertyRemoved");
        expect(legacyFindings[0].suppressed).toBe(true);
      });

      it("suppresses merged ResourcePropertyTypeChanged findings", async () => {
        const result = await analyzeSuppressed(`
          @versioned(Versions)
          @service
          namespace TestService;

          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

          model Widget {
            name: string;
            @breakingChangeJustification("count changed", #{ kind: "ResourcePropertyTypeChanged" })
            @typeChangedFrom(Versions.v2, string)
            count: int32;
          }

          @route("/widgets/{name}")
          @get op getWidget(@path name: string): Widget;

          @route("/widgets/{name}")
          @put op createWidget(@path name: string, @body body: Widget): Widget;
        `);

        const countFindings = result.findings.filter((f) =>
          f.diff.identity.element.includes("count"),
        );

        expect(countFindings).toHaveLength(1);
        expect(countFindings[0].diff.kind).toBe("ResourcePropertyTypeChanged");
        expect(countFindings[0].suppressed).toBe(true);
      });

      it("suppresses merged ResourcePropertyMadeOptional findings", async () => {
        const result = await analyzeSuppressed(`
          @versioned(Versions)
          @service
          namespace TestService;

          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

          model Widget {
            name: string;
            @breakingChangeJustification("status relaxed", #{ kind: "ResourcePropertyMadeOptional" })
            @madeOptional(Versions.v2)
            status?: string;
          }

          @route("/widgets/{name}")
          @get op getWidget(@path name: string): Widget;

          @route("/widgets/{name}")
          @put op createWidget(@path name: string, @body body: Widget): Widget;
        `);

        const statusFindings = result.findings.filter((f) =>
          f.diff.identity.element.includes("status"),
        );

        expect(statusFindings).toHaveLength(1);
        expect(statusFindings[0].diff.kind).toBe("ResourcePropertyMadeOptional");
        expect(statusFindings[0].suppressed).toBe(true);
      });

      it("suppresses merged ResourcePropertyMadeRequired findings", async () => {
        const result = await analyzeSuppressed(`
          @versioned(Versions)
          @service
          namespace TestService;

          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

          model Widget {
            name: string;
            @breakingChangeJustification("sku required", #{ kind: "ResourcePropertyMadeRequired" })
            @madeRequired(Versions.v2)
            sku: string;
          }

          @route("/widgets/{name}")
          @get op getWidget(@path name: string): Widget;

          @route("/widgets/{name}")
          @put op createWidget(@path name: string, @body body: Widget): Widget;
        `);

        const skuFindings = result.findings.filter((f) => f.diff.identity.element.includes("sku"));

        expect(skuFindings).toHaveLength(1);
        expect(skuFindings[0].diff.kind).toBe("ResourcePropertyMadeRequired");
        expect(skuFindings[0].suppressed).toBe(true);
      });

      it("suppresses mixed merged resource kinds independently", async () => {
        const result = await analyzeSuppressed(`
          @versioned(Versions)
          @service
          namespace TestService;

          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

          model Widget {
            name: string;
            @breakingChangeJustification("legacy removed", #{ kind: "ResourcePropertyRemoved" })
            @removed(Versions.v2)
            legacy?: string;

            @breakingChangeJustification("count changed", #{ kind: "ResourcePropertyTypeChanged" })
            @typeChangedFrom(Versions.v2, string)
            count: int32;
          }

          @route("/widgets/{name}")
          @get op getWidget(@path name: string): Widget;

          @route("/widgets/{name}")
          @put op createWidget(@path name: string, @body body: Widget): Widget;
        `);

        const legacyFinding = result.findings.find((f) =>
          f.diff.identity.element.includes("legacy"),
        );
        const countFinding = result.findings.find((f) => f.diff.identity.element.includes("count"));

        expect(legacyFinding?.diff.kind).toBe("ResourcePropertyRemoved");
        expect(legacyFinding?.suppressed).toBe(true);
        expect(countFinding?.diff.kind).toBe("ResourcePropertyTypeChanged");
        expect(countFinding?.suppressed).toBe(true);
      });

      it("suppresses request-only kinds without merging", async () => {
        const result = await analyzeSuppressed(`
          @versioned(Versions)
          @service
          namespace TestService;

          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

          model CreateWidgetRequest {
            name: string;
            @breakingChangeJustification("legacy removed", #{ kind: "RequestPropertyRemoved" })
            @removed(Versions.v2)
            legacy?: string;
          }

          @route("/widgets")
          @post op createWidget(@body body: CreateWidgetRequest): void;
        `);

        const legacyFindings = result.findings.filter((f) =>
          f.diff.identity.element.includes("legacy"),
        );

        expect(legacyFindings).toHaveLength(1);
        expect(legacyFindings[0].diff.kind).toBe("RequestPropertyRemoved");
        expect(legacyFindings[0].suppressed).toBe(true);
      });

      it("suppresses response-only kinds without merging", async () => {
        const result = await analyzeSuppressed(`
          @versioned(Versions)
          @service
          namespace TestService;

          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

          model Widget {
            name: string;
            @breakingChangeJustification("legacy removed", #{ kind: "ResponsePropertyRemoved" })
            @removed(Versions.v2)
            legacy?: string;
          }

          @route("/widgets/{name}")
          @get op getWidget(@path name: string): Widget;
        `);

        const legacyFindings = result.findings.filter((f) =>
          f.diff.identity.element.includes("legacy"),
        );

        expect(legacyFindings).toHaveLength(1);
        expect(legacyFindings[0].diff.kind).toBe("ResponsePropertyRemoved");
        expect(legacyFindings[0].suppressed).toBe(true);
      });

      it("does not suppress merged resource findings when the decorator kind is wrong", async () => {
        const result = await analyzeSuppressed(`
          @versioned(Versions)
          @service
          namespace TestService;

          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

          model Widget {
            name: string;
            @breakingChangeJustification("wrong kind", #{ kind: "ResourcePropertyTypeChanged" })
            @removed(Versions.v2)
            legacy?: string;
          }

          @route("/widgets/{name}")
          @get op getWidget(@path name: string): Widget;

          @route("/widgets/{name}")
          @put op createWidget(@path name: string, @body body: Widget): Widget;
        `);

        const legacyFindings = result.findings.filter((f) =>
          f.diff.identity.element.includes("legacy"),
        );

        expect(legacyFindings).toHaveLength(1);
        expect(legacyFindings[0].diff.kind).toBe("ResourcePropertyRemoved");
        expect(legacyFindings[0].suppressed).toBe(false);
      });

      it("supports Request/Response suppression kind aliases for merged resource findings", async () => {
        const result = await analyzeSuppressed(`
          @versioned(Versions)
          @service
          namespace TestService;

          enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

          model Widget {
            name: string;
            @breakingChangeJustification("legacy removed", #{ kind: "RequestPropertyRemoved" })
            @removed(Versions.v2)
            legacy?: string;
          }

          @route("/widgets/{name}")
          @get op getWidget(@path name: string): Widget;

          @route("/widgets/{name}")
          @put op createWidget(@path name: string, @body body: Widget): Widget;
        `);

        const legacyFindings = result.findings.filter((f) =>
          f.diff.identity.element.includes("legacy"),
        );

        expect(legacyFindings).toHaveLength(1);
        expect(legacyFindings[0].diff.kind).toBe("ResourcePropertyRemoved");
        expect(legacyFindings[0].suppressed).toBe(true);
      });
    });

    // Scenario 12: Source link resolution for spread models (TrackedResource pattern)
    it("source link resolves via node parent ID for spread/projected models", async () => {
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
        @put op createEmployee(@path name: string, @body body: Resource<EmployeeProperties>): Resource<EmployeeProperties>;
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
        @put op createEmployee(@path name: string, @body body: Resource<EmployeeProperties>): Resource<EmployeeProperties>;
      `);

      const result = analyzeBaseAndHead(baseProgram, headProgram, { phase: "same-version" });
      const removal = result.findings.find((f) => f.diff.kind.includes("PropertyRemoved"));
      expect(removal).toBeDefined();

      // headSourceLocation should point to HEAD's EmployeeProperties model
      // (property truly deleted — resolved via node parent ID lookup)
      expect(removal!.diff.headSourceLocation).toBeDefined();
      const headFile = removal!.diff.headSourceLocation!.file.text;
      expect(headFile).toContain("model EmployeeProperties");
      expect(headFile).not.toContain("city");
    });
  });

  describe("resource merge edge cases", () => {
    it("keeps request-only removals as RequestPropertyRemoved", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model CreateWidgetRequest {
          @removed(Versions.v2) legacy?: string;
          name: string;
        }

        @route("/widgets")
        @post
        op createWidget(@body body: CreateWidgetRequest): void;
      `);

      const result = analyzeProgram(program);
      const legacyFindings = result.findings.filter((f) =>
        f.diff.identity.element.includes("legacy"),
      );

      expect(legacyFindings).toHaveLength(1);
      expect(legacyFindings[0].diff.kind).toBe("RequestPropertyRemoved");
      expect(result.findings.some((f) => f.diff.kind === "ResourcePropertyRemoved")).toBe(false);
    });

    it("keeps response-only removals as ResponsePropertyRemoved", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          @removed(Versions.v2) legacy?: string;
          name: string;
        }

        @route("/widgets/{name}")
        @get
        op getWidget(@path name: string): Widget;
      `);

      const result = analyzeProgram(program);
      const legacyFindings = result.findings.filter((f) =>
        f.diff.identity.element.includes("legacy"),
      );

      expect(legacyFindings).toHaveLength(1);
      expect(legacyFindings[0].diff.kind).toBe("ResponsePropertyRemoved");
      expect(result.findings.some((f) => f.diff.kind === "ResourcePropertyRemoved")).toBe(false);
    });

    it("merges nested request and response property removals with the correct path", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Config {
          @removed(Versions.v2) timeout?: int32;
          mode: string;
        }

        model Widget {
          name: string;
          config: Config;
        }

        @route("/widgets/{name}")
        @put
        op createWidget(@path name: string, @body body: Widget): Widget;
      `);

      const result = analyzeProgram(program);
      const timeoutFindings = result.findings.filter((f) =>
        f.diff.identity.element.includes("timeout"),
      );

      expect(timeoutFindings).toHaveLength(1);
      expect(timeoutFindings[0].diff.kind).toBe("ResourcePropertyRemoved");
      expect(timeoutFindings[0].diff.identity.element).toBe(
        "body.properties.config.properties.timeout",
      );
    });

    it("keeps merged findings in request order followed by unmatched findings in input order", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Shared {
          name: string;
          @removed(Versions.v2) shared?: string;
        }
        model RequestOnly {
          name: string;
          @removed(Versions.v2) requestOnly?: string;
        }
        model ResponseOnly {
          name: string;
          @removed(Versions.v2) responseOnly?: string;
        }
        model Both {
          name: string;
          @removed(Versions.v2) both?: string;
        }

        @route("/shared") @get op readShared(): Shared;
        @route("/request") @post op send(@body body: RequestOnly): void;
        @route("/response") @get op receive(): ResponseOnly;
        @route("/both") @put op updateBoth(@body body: Both): Both;
        @route("/shared") @put op updateShared(@body body: Shared): void;
      `);

      const { findings } = analyzeProgram(program);
      expect(findings.map(({ diff }) => [diff.kind, diff.identity.element])).toEqual([
        ["ResourcePropertyRemoved", "body.properties.both"],
        ["ResourcePropertyRemoved", "body.properties.shared"],
        ["RequestPropertyRemoved", "body.properties.requestOnly"],
        ["ResponsePropertyRemoved", "body.properties.responseOnly"],
      ]);
    });

    it("merges GET, PUT, and PATCH findings into a single ResourcePropertyRemoved", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model Widget {
          @removed(Versions.v2) legacy?: string;
          name: string;
        }

        @route("/widgets/{name}")
        @get
        op getWidget(@path name: string): Widget;

        @route("/widgets/{name}")
        @put
        op createWidget(@path name: string, @body body: Widget): Widget;

        @route("/widgets/{name}")
        @patch
        op updateWidget(@path name: string, @body body: Widget): void;
      `);

      const result = analyzeProgram(program);
      const legacyFindings = result.findings.filter((f) =>
        f.diff.identity.element.includes("legacy"),
      );

      expect(legacyFindings).toHaveLength(1);
      expect(legacyFindings[0].diff.kind).toBe("ResourcePropertyRemoved");
      expect(legacyFindings.some((f) => f.diff.kind === "RequestPropertyRemoved")).toBe(false);
      expect(legacyFindings.some((f) => f.diff.kind === "ResponsePropertyRemoved")).toBe(false);
    });

    it("does not merge request and response findings from different models with the same property name", async () => {
      const { program } = await Tester.compile(`
        @versioned(Versions)
        @service
        namespace TestService;

        enum Versions { v1: "2024-01-01", v2: "2025-01-01" }

        model WidgetRequest {
          @removed(Versions.v2) name?: string;
          sku: string;
        }

        model WidgetResponse {
          id: string;
          @removed(Versions.v2) name?: string;
        }

        @route("/widgets")
        @post
        op createWidget(@body body: WidgetRequest): void;

        @route("/widgets/{id}")
        @get
        op getWidget(@path id: string): WidgetResponse;
      `);

      const result = analyzeProgram(program);
      const nameFindings = result.findings.filter((f) => f.diff.identity.element.endsWith(".name"));

      expect(nameFindings).toHaveLength(2);
      expect(nameFindings.filter((f) => f.diff.kind === "RequestPropertyRemoved")).toHaveLength(1);
      expect(nameFindings.filter((f) => f.diff.kind === "ResponsePropertyRemoved")).toHaveLength(1);
      expect(nameFindings.filter((f) => f.diff.kind === "ResourcePropertyRemoved")).toHaveLength(0);
    });
  });
});
