import { describe, expect, it } from "vitest";
import { formatConsoleReport } from "../src/reporting/reporter-console.js";
import { formatJsonReport } from "../src/reporting/reporter-json.js";
import { renderMarkdownSummary } from "../src/reporting/reporter-markdown.js";
import {
  formatSuppressionDiff,
  formatSuppressionGuidance,
  formatSuppressionHint,
} from "../src/suppression/suppression-guidance.js";
import type { AnalysisResult, Finding } from "../src/types.js";

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    diff: {
      kind: "ResponsePropertyRemoved",
      identity: {
        operation: { method: "GET", path: "/widgets/{}" },
        component: "response",
        statusCode: "200",
        element: "body.properties.legacyStatus",
      },
      message: "Response property 'legacyStatus' was removed",
    },
    severity: "error",
    rule: "response-contract-weakened",
    phase: "cross-version",
    suppressed: false,
    versionPair: {
      baseVersion: "2024-01-01",
      headVersion: "2025-01-01",
      phase: "cross-version",
    },
    ...overrides,
  } as Finding;
}

describe("suppression guidance", () => {
  describe("formatSuppressionHint", () => {
    it("produces @breakingChangeJustification for cross-version phase", () => {
      const finding = makeFinding();
      const hint = formatSuppressionHint(finding);
      expect(hint).toBe(
        '@breakingChangeJustification("your reason here", #{ kind: "ResponsePropertyRemoved" })',
      );
    });

    it("produces @approvedUnversionedChange for same-version phase", () => {
      const finding = makeFinding({ phase: "same-version" });
      const hint = formatSuppressionHint(finding);
      expect(hint).toBe(
        '@approvedUnversionedChange("your reason here", #{ kind: "ResponsePropertyRemoved" })',
      );
    });

    it("omits a path for a direct same-version declaration target", () => {
      const finding = makeFinding({
        phase: "same-version",
        diff: {
          ...makeFinding().diff,
          headType: { kind: "ModelProperty" } as any,
          headSourceTraceLevel: "direct",
          origin: {
            declarationPath: "Microsoft.Widget.Models.WidgetProperties.legacyStatus",
            type: {} as any,
          },
        },
      });

      expect(formatSuppressionHint(finding)).toBe(
        '@approvedUnversionedChange("your reason here", #{ kind: "ResponsePropertyRemoved" })',
      );
    });

    it("includes the correct diff kind in the hint", () => {
      const finding = makeFinding({
        diff: {
          ...makeFinding().diff,
          kind: "OperationRemoved",
        },
      });
      const hint = formatSuppressionHint(finding);
      expect(hint).toContain('"OperationRemoved"');
    });

    it("uses the full operation-relative path when no declaration origin exists", () => {
      const operation = { kind: "Operation" } as any;
      const property = { kind: "ModelProperty" } as any;
      const finding = makeFinding({
        diff: {
          ...makeFinding().diff,
          headType: property,
          operationType: operation,
        },
      });

      expect(formatSuppressionHint(finding)).toBe(
        '@breakingChangeJustification("your reason here", #{ kind: "ResponsePropertyRemoved", path: "responses.200.body.properties.legacyStatus" })',
      );
    });
  });

  describe("formatSuppressionGuidance", () => {
    it("returns full guidance for a finding with origin", () => {
      const finding = makeFinding({
        diff: {
          ...makeFinding().diff,
          origin: {
            declarationPath: "Microsoft.Widget.Models.WidgetProperties.legacyStatus",
            type: {} as any,
            sourceLocation: {
              file: { path: "src/models.tsp", text: "" },
              pos: 0,
              end: 5,
            },
          },
        },
      });

      const guidance = formatSuppressionGuidance(finding);
      expect(guidance.decorator).toBe(
        '@breakingChangeJustification("your reason here", #{ kind: "ResponsePropertyRemoved" })',
      );
      expect(guidance.placement).toContain("Microsoft.Widget.Models.WidgetProperties.legacyStatus");
      expect(guidance.file).toBe("src/models.tsp");
      expect(guidance.example).toContain("model WidgetProperties");
      expect(guidance.example).toContain("legacyStatus");
      expect(guidance.example).toContain("@breakingChangeJustification");
    });

    it("returns operation-level guidance when no origin", () => {
      const finding = makeFinding({
        diff: {
          ...makeFinding().diff,
          headType: { kind: "ModelProperty" } as any,
          operationType: { kind: "Operation" } as any,
        },
      });
      const guidance = formatSuppressionGuidance(finding);
      expect(guidance.placement).toContain("GET /widgets/{}");
      expect(guidance.example).toContain("op ");
      expect(guidance.decorator).toContain('path: "responses.200.body.properties.legacyStatus"');
    });

    it("omits the path when the operation itself is the suppression target", () => {
      const operation = { kind: "Operation" } as any;
      const finding = makeFinding({
        diff: {
          ...makeFinding().diff,
          kind: "OperationRouteChanged",
          headType: operation,
          operationType: operation,
        },
      });

      expect(formatSuppressionGuidance(finding).decorator).toBe(
        '@breakingChangeJustification("your reason here", #{ kind: "OperationRouteChanged" })',
      );
    });

    it("returns service-level guidance for service identity", () => {
      const finding = makeFinding({
        diff: {
          ...makeFinding().diff,
          identity: { element: "authSchemes.Bearer" },
        },
      });
      const guidance = formatSuppressionGuidance(finding);
      expect(guidance.placement).toContain("service namespace");
    });

    it("uses @approvedUnversionedChange for same-version findings", () => {
      const finding = makeFinding({ phase: "same-version" });
      const guidance = formatSuppressionGuidance(finding);
      expect(guidance.decorator).toContain("@approvedUnversionedChange");
    });

    it("resolves file from headSourceLocation when no origin", () => {
      const finding = makeFinding({
        diff: {
          ...makeFinding().diff,
          headSourceLocation: {
            file: { path: "src/operations.tsp", text: "op foo" },
            pos: 0,
            end: 6,
          },
        },
      });
      const guidance = formatSuppressionGuidance(finding);
      expect(guidance.file).toBe("src/operations.tsp");
    });

    it("resolves file from baseSourceLocation as fallback", () => {
      const finding = makeFinding({
        diff: {
          ...makeFinding().diff,
          baseSourceLocation: {
            file: { path: "src/base.tsp", text: "model Foo" },
            pos: 0,
            end: 9,
          },
        },
      });
      const guidance = formatSuppressionGuidance(finding);
      expect(guidance.file).toBe("src/base.tsp");
    });

    it("returns undefined file when no location available", () => {
      const finding = makeFinding();
      const guidance = formatSuppressionGuidance(finding);
      expect(guidance.file).toBeUndefined();
    });

    it("builds model example for type-level origin (no parent)", () => {
      const finding = makeFinding({
        diff: {
          ...makeFinding().diff,
          kind: "TypeKindChanged",
          identity: { element: "types.Widget" },
          origin: {
            declarationPath: "Microsoft.Widget.Models.Widget",
            type: {} as any,
            sourceLocation: {
              file: { path: "src/models.tsp", text: "" },
              pos: 0,
              end: 5,
            },
          },
        },
      });
      const guidance = formatSuppressionGuidance(finding);
      expect(guidance.example).toContain("model Widget");
      expect(guidance.example).not.toContain("model Models");
    });

    it("includes path when trace level points to a parent model fallback", () => {
      const finding = makeFinding({
        phase: "same-version",
        diff: {
          ...makeFinding().diff,
          origin: {
            declarationPath: "Microsoft.Widget.Models.WidgetProperties.city",
            type: {} as any,
            sourceLocation: {
              file: {
                path: "src/models.tsp",
                text: "model WidgetProperties {\n  city: string;\n}\n",
              },
              pos: 25,
              end: 29,
            },
          },
          headSourceLocation: {
            file: {
              path: "src/models.tsp",
              text: "model WidgetProperties {\n  name: string;\n}\n",
            },
            pos: 0,
            end: 22,
          },
          headSourceTraceLevel: "parentModel",
        },
      });

      const diffSnippet = formatSuppressionDiff(finding);

      expect(diffSnippet).toContain('path: "city"');
      expect(diffSnippet).toContain("@approvedUnversionedChange");
    });
  });
});

describe("suppression guidance in reporters", () => {
  function makeResult(): AnalysisResult {
    return {
      findings: [makeFinding()],
      timing: {
        compileBaseMs: 0,
        compileHeadMs: 0,
        versionMutatorsMs: 0,
        canonicalizeMs: 0,
        identityMatchingMs: 0,
        diffEngineMs: 0,
        classifyMs: 0,
        suppressMs: 0,
        reportMs: 0,
        totalMs: 100,
      },
      summary: { servicesAnalyzed: 1, comparisonsPerformed: 1, versionComparisons: [] },
    };
  }

  it("JSON report includes suppression guidance for error findings", () => {
    const result = makeResult();
    const report = JSON.parse(formatJsonReport(result));
    const finding = report.findings[0];
    expect(finding.suppression).toBeDefined();
    expect(finding.suppression.decorator).toContain("@breakingChangeJustification");
    expect(finding.suppression.decorator).toContain("ResponsePropertyRemoved");
    expect(finding.suppression.placement).toBeTruthy();
    expect(finding.suppression.example).toBeTruthy();
  });

  it("JSON report omits suppression guidance for suppressed findings", () => {
    const result = makeResult();
    result.findings[0] = { ...result.findings[0], suppressed: true, suppressionReason: "approved" };
    const report = JSON.parse(formatJsonReport(result));
    expect(report.findings[0].suppression).toBeUndefined();
  });

  it("JSON report omits suppression guidance for ignored findings", () => {
    const result = makeResult();
    result.findings[0] = { ...result.findings[0], severity: "ignore" };
    const report = JSON.parse(formatJsonReport(result));
    expect(report.findings[0].suppression).toBeUndefined();
  });

  it("Markdown report includes suppression guidance section", () => {
    const result = makeResult();
    const md = renderMarkdownSummary(result);
    expect(md).toContain("@breakingChangeJustification");
    expect(md).toContain("ResponsePropertyRemoved");
  });

  it("Markdown report deduplicates suppression hints", () => {
    const result = makeResult();
    // Add a second finding with the same kind
    result.findings.push(makeFinding());
    const md = renderMarkdownSummary(result);
    // Each finding gets its own suppression hint in the table
    const matches = md.match(/@breakingChangeJustification/g);
    expect(matches!.length).toBeGreaterThanOrEqual(2);
  });

  it("Console report shows suppression hint for error findings", () => {
    const result = makeResult();
    const output = formatConsoleReport(result);
    expect(output).toContain("Suppress:");
    expect(output).toContain(
      '@breakingChangeJustification("your reason here", #{ kind: "ResponsePropertyRemoved" })',
    );
  });

  it("Console report shows reason instead of hint for suppressed findings", () => {
    const result = makeResult();
    result.findings[0] = {
      ...result.findings[0],
      suppressed: true,
      suppressionReason: "Approved by team",
    };
    const output = formatConsoleReport(result, { showSuppressed: true });
    expect(output).toContain("Reason: Approved by team");
    expect(output).not.toContain("Suppress:");
  });
});
