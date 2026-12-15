Avoid unqualified C# names such as `CheckNameAvailability`, `NameAvailabilityContent`, `NameAvailabilityResult`, and `NameUnavailableReason`. Include the actual resource or provider concept, following the [.NET naming guidance](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-check-name-availability). Generic `Request`, `Response`, `Parameters`, and `CheckNameAvailability`-prefixed type variants are also reported.

#### ❌ Incorrect

```typespec
op checkNameAvailability(name: string): boolean;
```

#### ✅ Correct

```typespec
@clientName("CheckWidgetNameAvailability", "csharp")
op checkNameAvailability(name: string): boolean;
```

Examples assume a service context and client-generator-core decorators in scope. The check uses effective C# names for service operations and non-internal project models, enums, and enum-shaped unions. It does not infer operation semantics, choose replacement names, or validate the business noun. Choose a meaningful name and check compatibility before renaming a shipped API; no automatic rename is offered.

## Impact

- **Area:** SDK

Unqualified names make different resources' availability APIs difficult to distinguish in C#.
