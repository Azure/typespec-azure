using TypeSpec.Reflection;

namespace Azure.Core;

/** Supported kinds of breaking changes that can be justified by the decorator. */
union BreakingChangeKind {

    | "ApiVersionRemoved"
    | "ApiVersionAdded"
    | "AuthSchemeRemoved"
    | "AuthSchemeAdded"
    | "OAuthScopeAdded"
    | "OAuthScopeRemoved"
    | "OperationRemoved"
    | "OperationAdded"
    | "OperationRouteChanged"
    | "RequestPathParameterAdded"
    | "RequestPathParameterRemoved"
    | "RequestQueryParameterAdded"
    | "RequestQueryParameterRemoved"
    | "RequestHeaderAdded"
    | "RequestHeaderRemoved"
    | "RequestParameterRenamed"
    | "RequestParameterMadeRequired"
    | "RequestParameterMadeOptional"
    | "RequestParameterDefaultChanged"
    | "RequestParameterLocationChanged"
    | "RequestPropertyAdded"
    | "RequestPropertyRemoved"
    | "RequestPropertyRenamed"
    | "RequestPropertyTypeChanged"
    | "RequestPropertyTypeNarrowed"
    | "RequestPropertyTypeWidened"
    | "RequestPropertyMadeRequired"
    | "RequestPropertyMadeOptional"
    | "RequestPropertyDefaultChanged"
    | "RequestTypeChanged"
    | "RequestTypeNarrowed"
    | "RequestTypeWidened"
    | "RequestTypeKindChanged"
    | "RequestEncodingChanged"
    | "RequestConstraintStrengthened"
    | "RequestConstraintRelaxed"
    | "RequestContentTypeAdded"
    | "RequestContentTypeRemoved"
    | "ResponsePropertyAdded"
    | "ResponsePropertyRemoved"
    | "ResponsePropertyRenamed"
    | "ResponsePropertyTypeChanged"
    | "ResponsePropertyTypeNarrowed"
    | "ResponsePropertyTypeWidened"
    | "ResponsePropertyMadeRequired"
    | "ResponsePropertyMadeOptional"
    | "ResponseTypeChanged"
    | "ResponseTypeNarrowed"
    | "ResponseTypeWidened"
    | "ResponseTypeKindChanged"
    | "ResponseEncodingChanged"
    | "ResponseConstraintStrengthened"
    | "ResponseConstraintRelaxed"
    | "ResponseStatusCodeAdded"
    | "ResponseStatusCodeRemoved"
    | "ResponseContentTypeAdded"
    | "ResponseContentTypeRemoved"
    | "ResponseHeaderAdded"
    | "ResponseHeaderRemoved"
    | "ErrorResponseAdded"
    | "ErrorResponseRemoved"
    | "TypeKindChanged"
    | "EnumerationMemberAdded"
    | "EnumerationMemberRemoved"
    | "EnumerationOpened"
    | "EnumerationClosed"
    | "DiscriminatorChanged"
    | "DefaultValueAdded"
    | "DefaultValueRemoved"
    | "DefaultValueChanged"
    | "ResourcePropertyAdded"
    | "ResourcePropertyRemoved"
    | "ResourcePropertyRenamed"
    | "ResourcePropertyTypeChanged"
    | "ResourcePropertyTypeNarrowed"
    | "ResourcePropertyTypeWidened"
    | "ResourcePropertyMadeRequired"
    | "ResourcePropertyMadeOptional",
}

/**
 * Options for the breakingChangeJustification decorator.
 */
model BreakingChangeJustificationOptions {
  /** Optional filter for the kind of breaking change the justification applies to. */
  kind?: BreakingChangeKind;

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
