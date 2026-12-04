using TypeSpec.Reflection;

namespace Azure.Core;

/**
 * Options for the breakingChangeJustification decorator.
 */
model BreakingChangeJustificationOptions {
  /** Optional DiffKind filter (e.g., "ResponsePropertyRemoved"). */
  kind?: string;

  /** Optional version lower bound — suppression applies when head version >= since. */
  since?: string;

  /**
   * Identity path from the suppression site to the violation target.
   * Required when the suppression is not on the target node itself.
   * Uses dot-separated segments matching the finding's element path
   * (e.g., "body.properties.legacy", "query.filter", "properties.name").
   */
  path?: string;
}

/**
 * Records an in-code justification for a breaking change that has already been approved.
 *
 * The decorator does not grant approval. When comparing different API versions,
 * the breaking-change tool uses the justification to suppress matching findings.
 *
 * @param reason A required explanation of why the breaking change was approved.
 * @param options Optional filters (`kind`, `since`, and `path`) that limit which findings the justification applies to.
 */
extern dec breakingChangeJustification(
  target:
    | Model
    | ModelProperty
    | Operation
    | Enum
    | EnumMember
    | Union
    | UnionVariant
    | Scalar
    | Interface
    | Namespace,
  reason: valueof string,
  options?: valueof BreakingChangeJustificationOptions
);
