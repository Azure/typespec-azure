This rule checks names against the .NET guidance for [name-availability APIs](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-check-name-availability), [request types](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-request-suffix), and [response types](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-response-suffix).

Name-availability APIs should use one meaningful resource or provider noun across the C# method, dedicated request, result, and reason type. Distinct child-resource checks can use a distinct noun. The rule recognizes REST actions and contract-backed route/method forms, respects C#-scoped names, and checks exposed convenience payloads. Protocol-only methods do not necessarily expose their transport models.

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

Choose the noun from the actual contract, not a mechanical RP prefix. Use C#-scoped overrides without changing routes or serialized names. No automatic rename is offered. Non-exact `Request`/`Response` names normally become `Content`/`Result`, but generated names must be reviewed where collisions, customizations or compatibility affect projection.

Custom contracts, ambiguous transport roles, and the final emitter-specific surface still require generated C# API review. A matching pattern alone does not establish the correct domain. Check the shipped compatibility baseline before renaming; preserve existing public names when a rename would break compatibility.

## Impact

- **Area:** SDK

Unqualified or inconsistent names can make unrelated availability APIs difficult to distinguish in C#.
