import type { SourceLocation } from "@typespec/compiler";

import { resolveFindingLocation } from "../pipeline/resolve-location.js";
import type { Finding, OriginDeclaration } from "../types.js";
import { isOperationIdentity } from "../types.js";
import { resolveSuppressionTarget } from "./target.js";

/**
 * Suppression guidance for a finding — tells the user exactly how to suppress
 * a detected breaking change if it is intentional.
 */
export interface SuppressionGuidance {
  /** The decorator to add (e.g., `@breakingChangeJustification("reason", #{ kind: "SomeKind" })`). */
  decorator: string;
  /** Where to place it: description of the target location. */
  placement: string;
  /** The file path where the decorator should be placed (if known). */
  file?: string;
  /** A complete code example showing the decorator in context. */
  example: string;
}

/** Text shown in place of suppression guidance for findings that cannot be suppressed. */
export const NOT_SUPPRESSIBLE = "Not suppressible (same-version finding)";

/**
 * Whether a finding can be suppressed with a decorator.
 * Same-version (Phase A) findings are not suppressible.
 */
export function isSuppressibleFinding(finding: Finding): boolean {
  return finding.phase !== "same-version";
}

/**
 * Generate suppression guidance for a finding.
 * Tells the user what decorator to use and where to place it.
 * Returns `undefined` for findings that cannot be suppressed.
 */
export function formatSuppressionGuidance(finding: Finding): SuppressionGuidance | undefined {
  if (!isSuppressibleFinding(finding)) return undefined;
  const decorator = buildDecorator(finding, "your reason here");
  const placement = getPlacementDescription(finding);
  const file = getTargetFile(finding);
  const example = buildExample(finding, decorator);

  return { decorator, placement, file, example };
}

/**
 * Get a one-line suppression hint suitable for console/annotation output.
 * Returns `undefined` for findings that cannot be suppressed.
 */
export function formatSuppressionHint(finding: Finding): string | undefined {
  if (!isSuppressibleFinding(finding)) return undefined;
  return buildDecorator(finding, "your reason here");
}

/**
 * Describe where the suppression decorator should be placed.
 */
function getPlacementDescription(finding: Finding): string {
  // If we have an origin, the decorator goes on the origin type
  if (finding.diff.origin) {
    return `On the declaration: ${finding.diff.origin.declarationPath}`;
  }

  // For operation-level changes, place on the operation
  if (isOperationIdentity(finding.diff.identity)) {
    const op = finding.diff.identity.operation;
    return `On the operation: ${op.method} ${op.path}`;
  }

  // Service-level changes
  return `On the service namespace or affected declaration`;
}

/**
 * Get the target file for placement (from origin or finding location).
 */
function getTargetFile(finding: Finding): string | undefined {
  if (finding.diff.origin?.sourceLocation) {
    return finding.diff.origin.sourceLocation.file.path;
  }

  return resolveFindingLocation(finding)?.location.file.path;
}

/**
 * Build a code example showing the decorator in context.
 */
function buildExample(finding: Finding, decorator: string): string {
  if (finding.diff.origin) {
    const path = finding.diff.origin.declarationPath;
    const parts = path.split(".");
    const name = parts[parts.length - 1];

    // Check if this is a property-level diff (element contains a property path)
    const element = finding.diff.identity.element;
    const isPropertyLevel =
      element.includes("properties.") ||
      element.includes("query.") ||
      element.includes("headers.") ||
      element.includes("path.");

    if (isPropertyLevel && parts.length > 1) {
      const parentName = parts[parts.length - 2];
      return [`model ${parentName} {`, `  ${decorator}`, `  ${name}: ...;`, `}`].join("\n");
    }

    // Type-level origin
    return [`${decorator}`, `model ${name} { ... }`].join("\n");
  }

  // Operation-level
  if (isOperationIdentity(finding.diff.identity)) {
    const opName = finding.diff.identity.operation.name ?? "myOperation";
    return [`${decorator}`, `op ${opName}(...): ...;`].join("\n");
  }

  // Fallback
  return decorator;
}

/**
 * Format a diff-style suppression snippet showing the decorator (as added line)
 * above the target declaration line it would decorate, with optional line numbers.
 * Returns `undefined` for findings that cannot be suppressed.
 *
 * For removed elements where no head source exists, targets the parent model
 * declaration since the property no longer exists.
 */
export function formatSuppressionDiff(finding: Finding): string | undefined {
  if (!isSuppressibleFinding(finding)) return undefined;
  const hasDirectHeadLocation =
    finding.diff.headSourceTraceLevel === "direct" ||
    (finding.diff.headSourceTraceLevel === undefined && !!finding.diff.headType);
  const hasParentModelHeadLocation = finding.diff.headSourceTraceLevel === "parentModel";

  // Case 1: Property still exists in head (versioned changes, or non-removal diffs)
  // Decorator goes directly on the element.
  if (finding.diff.headSourceLocation && hasDirectHeadLocation) {
    const decorator = buildDecorator(finding, "reason");
    return buildDiffFromLocation(finding.diff.headSourceLocation, decorator);
  }

  // Case 2: Property no longer exists in head — decorate the parent model with a path.
  // Decorator must go on the parent model with path option targeting the property.
  if (hasParentModelHeadLocation && finding.diff.origin) {
    const propertyPath = getPropertyPath(finding.diff.origin);
    const decorator = buildDecorator(finding, "reason", propertyPath);
    return buildRemovedPropertyDiff(finding.diff.origin, decorator);
  }

  // Case 3: Origin exists (e.g., cross-version with origin from base)
  const decorator = buildDecorator(finding, "reason");
  if (finding.diff.origin?.sourceLocation) {
    return buildDiffFromLocation(finding.diff.origin.sourceLocation, decorator);
  }

  // Case 4: Operation-level fallback
  if (finding.diff.operationSourceLocation) {
    return buildDiffFromLocation(finding.diff.operationSourceLocation, decorator);
  }

  // Final fallback: just show the decorator
  return `+ ${decorator}`;
}

function buildDecorator(finding: Finding, reason: string, path?: string): string {
  const decoratorName = "@breakingChangeJustification";
  const suppressionPath = path ?? resolveSuppressionTarget(finding).path;
  const pathOption = suppressionPath ? `, path: "${suppressionPath}"` : "";
  return `${decoratorName}("${reason}", #{ kind: "${finding.diff.kind}"${pathOption} })`;
}

/**
 * Extract the property name from an origin declaration path.
 * e.g., "Contoso.Management.EmployeeProperties.city" → "city"
 */
function getPropertyPath(origin: OriginDeclaration): string | undefined {
  const parts = origin.declarationPath.split(".");
  return parts.length > 1 ? parts[parts.length - 1] : undefined;
}

/**
 * Build a diff snippet from a source location: decorator as added line, target line as context.
 * Uses standard diff format (+ prefix for additions, space for context) for GitHub rendering.
 */
function buildDiffFromLocation(loc: SourceLocation, decorator: string): string {
  const { text } = loc.file;
  const targetLine = getLineAtPos(text, loc.pos);
  const targetText = targetLine.trim();

  return `+ ${decorator}\n  ${targetText}`;
}

/**
 * Build a diff snippet for a removed property.
 * The decorator goes on the parent model since the property no longer exists.
 */
function buildRemovedPropertyDiff(origin: OriginDeclaration, decorator: string): string {
  const parts = origin.declarationPath.split(".");
  const parentName = parts.length > 1 ? parts[parts.length - 2] : "Model";

  // Try to find the parent model declaration line from the origin source
  const loc = origin.sourceLocation;
  if (loc) {
    const { text } = loc.file;
    const modelPattern = new RegExp(`model\\s+${parentName}\\s*`);
    const textBefore = text.substring(0, loc.pos);
    const match = textBefore.match(modelPattern);
    if (match && match.index !== undefined) {
      const modelLine = getLineAtPos(text, match.index).trim();
      return `+ ${decorator}\n  ${modelLine}`;
    }
  }

  // Fallback: synthetic model line
  return `+ ${decorator}\n  model ${parentName} {`;
}

/** Get the full text of the line containing the given character offset. */
function getLineAtPos(text: string, pos: number): string {
  const lineStart = text.lastIndexOf("\n", pos - 1) + 1;
  let lineEnd = text.indexOf("\n", pos);
  if (lineEnd === -1) lineEnd = text.length;
  return text.substring(lineStart, lineEnd);
}
