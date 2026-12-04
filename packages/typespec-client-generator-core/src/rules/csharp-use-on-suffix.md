This rule checks effective C# names against the [Azure SDK for .NET timestamp naming rule](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-timestamp-suffix).

It checks public model properties, convenience-method parameters, and client initialization parameters of timestamp types (`utcDateTime` and `offsetDateTime`, including derived and nullable types). Common and C#-scoped `@clientName` overrides and C# type and visibility customizations are respected. Members that are not exposed in the public C# SDK are not checked.

The rule does not check other date-related types or infer timestamp types from names. It does not validate arbitrary external C# types or diagnose public `System.DateTime` exposure; those require separate type-design review.

#### ❌ Incorrect

```tsp
@service
namespace Example;

model Widget {
  creationTime: utcDateTime;
  expirationTime: offsetDateTime;
}

@get
op read(@query startTime: utcDateTime): Widget;
```

#### ✅ Correct

```tsp
@service
namespace Example;

model Widget {
  createdOn: utcDateTime;
  expiresOn: offsetDateTime;
}

@get
op read(@query startedOn: utcDateTime): Widget;
```

When the wire name or the name used by other languages is intentional, prefer C#-scoped overrides in your client customization file rather than renaming the TypeSpec member:

```tsp
@@clientName(Example.Widget.creationTime, "CreatedOn", "csharp");
@@clientName(Example.Widget.expirationTime, "ExpiresOn", "csharp");
@@clientName(Example.read::parameters.startTime, "startedOn", "csharp");
```

The check validates the suffix, not the event meaning required by the linked naming rule. It intentionally offers no automatic rename: ambiguous names such as `time` require manual review.

## AI SDK libraries

The `suffix` option defaults to `On` and accepts `On` or `At`. For target .NET SDK libraries under `sdk/ai`, configure `suffix: At` to check the linked naming rule's AI convention instead of disabling the rule:

```yaml
linter:
  extends:
    - "@azure-tools/typespec-client-generator-core/best-practices:csharp"
  enable:
    "@azure-tools/typespec-client-generator-core/csharp-use-on-suffix":
      suffix: At
```

The same `enable` entry can be used with `@azure-tools/typespec-azure-rulesets/client-sdk`, where this rule is opt-in. With `suffix: At`, names such as `CreatedAt` and `startedAt` are accepted, while `CreatedOn` and `startTime` are reported. Effective C# `@clientName` overrides are still respected. Project owners must select this convention explicitly; the linter does not detect the target SDK directory.

## Impact

- **Area:** SDK

Inconsistent timestamp suffixes make C# SDK APIs harder to discover and use. Renaming a public property or parameter can break consumers of an already-shipped SDK even if a C#-scoped `@clientName` preserves the wire contract. Apply naming corrections to new or intentionally renamed APIs, not as automatic cleanup of shipped GA APIs.

## Suppression

Suppression is acceptable to preserve an already-shipped C# API name or when a reviewed exception applies. For new APIs, choose a meaningful name with the configured suffix or add a C#-scoped `@clientName` override. For an AI SDK library, configure `suffix: At` as described above rather than suppressing the rule.

```tsp
model Widget {
  #suppress "@azure-tools/typespec-client-generator-core/csharp-use-on-suffix" "Preserve the shipped public C# name."
  createdAt: utcDateTime;
}
```
