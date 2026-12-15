This rule checks names against the .NET guidance for [name-availability APIs](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-check-name-availability), [request types](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-request-suffix), and [response types](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-response-suffix).

For an explicitly identified `checkNameAvailability` REST action, the rule checks the C# method and, when exposed by a convenience API, directly associated request and success-response models and the response's `reason` enum. It compares straightforward qualified nouns across that family and respects C#-scoped names. Protocol-only methods are checked, but their raw transport models are not assumed to be public.

For example, a widget check with `CheckNameAvailability`, `NameAvailabilityRequest`, `NameAvailabilityResponse`, and `CheckNameAvailabilityReason` needs review. If the contract really checks widget names, a coordinated C# surface could use `CheckWidgetNameAvailability`, `WidgetNameAvailabilityContent`, `WidgetNameAvailabilityResult`, and `WidgetNameUnavailableReason`. A check for widget children may need a different noun. Use C#-scoped `@clientName` overrides when other languages should retain the existing names; do not change routes or serialized names.

```typespec
@clientName("WidgetNameAvailabilityContent", "csharp")
model NameAvailabilityRequest {
  name: string;
}

@clientName("WidgetNameAvailabilityResult", "csharp")
model NameAvailabilityResponse {
  nameAvailable: boolean;
  reason?: CheckNameAvailabilityReason;
}

@clientName("WidgetNameUnavailableReason", "csharp")
enum CheckNameAvailabilityReason {
  Invalid,
  AlreadyExists,
}

@clientName("CheckWidgetNameAvailability", "csharp")
@post
@action("checkNameAvailability")
op checkNameAvailability(@body body: NameAvailabilityRequest): NameAvailabilityResponse;
```

The rule does not choose a noun or offer automatic fixes: review the contract and generated C# scope for collisions before renaming. The C# emitter normally changes non-exact model names ending in `Request` or `Response` to `Content` or `Result`; exact names are preserved. A customization, compatibility baseline, or collision can preserve a different name, and those inputs are not visible to this rule. It recognizes explicit action metadata, not operations identified only by their names or routes. For associated payload and reason types, it only checks names containing `NameAvailability`, `NameUnavailable`, or `NameUnavailability`, so a differently named transport type requires manual review. It does not resolve alternate types, method overrides, internal non-body parameter types, implicit or multipart request bodies, ambiguous success responses, inherited reason properties, or complex identifier transformations. It does not compare nouns containing acronyms or digits. A compliant naming pattern alone does not establish that the chosen noun identifies the correct domain.

## Impact

- **Area:** SDK

Unqualified or inconsistent names can make unrelated availability APIs difficult to distinguish in C#.

## Suppression

Suppression is appropriate when a generated name must be preserved for compatibility or when the rule cannot account for the actual generated surface. Establish a compatibility baseline or review changed APIs externally: the rule cannot tell whether an API has already shipped or is new.
