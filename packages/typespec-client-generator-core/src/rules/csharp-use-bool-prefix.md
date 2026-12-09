This rule checks effective C# names against the Azure SDK for .NET boolean naming rules: [boolean members read affirmatively](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#fdg-naming-booleans), and [boolean properties and parameters start with a verb](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-boolean-properties-parameters).

Choose a meaningful predicate name, such as `IsEnabled`, `HasChildren`, `CanDelete`, or `ShouldRetry`. The rule checks the effective C# name, including `@clientName` overrides.

Supported prefixes include auxiliaries such as `Was`, `Are`, `Will`, and `Does`, as well as both the base and third-person singular forms of the supported verbs, such as `Enable`/`Enables`, `Include`/`Includes`, `Use`/`Uses`, `Exclude`/`Excludes`, `Support`/`Supports`, and `Contain`/`Contains`. Prefixes are compared case-insensitively and must be followed by another word.

#### ❌ Incorrect

```tsp
model Widget {
  enabled: boolean;
}

op listWidgets(detailed?: boolean): Widget[];
```

#### ✅ Correct

```tsp
model Widget {
  isEnabled: boolean;
}

op listWidgets(shouldIncludeDetails?: boolean): Widget[];
```

To preserve the original TypeSpec and wire names, override only the C# name in `client.tsp`:

```tsp
import "@azure-tools/typespec-client-generator-core";

using Azure.ClientGenerator.Core;

@@clientName(Widget.enabled, "IsEnabled", "csharp");
@@clientName(listWidgets::parameters.detailed, "IsDetailed", "csharp");
```

Quick fixes offer C#-scoped names with `Is`, `Has`, `Can`, or `Should` prefixes. Choose a name that matches the intended meaning rather than applying a prefix mechanically. Ensure `client.tsp` is included in compilation.

## Affirmative naming

Negative predicates such as `IsNotEnabled` and `HasNoChildren` require manual review rather than an automatic rename.

Do not simply rename `IsNotEnabled` to `IsEnabled`: a `@clientName` override does not invert values, so such a rename would reverse how consumers interpret `true`. Review the contract and any required value transformation before changing the name. Preserve compatibility with already-shipped SDKs where necessary.

## Impact

- **Area:** SDK

Boolean names without a predicate prefix make the meaning of C# SDK properties and parameters less clear. A C#-scoped override preserves the wire contract and other languages, but renaming a member in an already-shipped C# SDK can be a breaking change.
