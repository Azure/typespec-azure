This rule checks effective C# names against the [Azure SDK for .NET timestamp naming rule](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-timestamp-suffix).

It applies to public C# timestamp properties and parameters of type `utcDateTime` or `offsetDateTime`, including derived and nullable types. C# names supplied through `@clientName` are respected.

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

## AI SDK libraries

The `suffix` option defaults to `On` and accepts `On` or `At`. For .NET SDK libraries under `sdk/ai`, configure `suffix: At`:

```yaml
linter:
  extends:
    - "@azure-tools/typespec-client-generator-core/best-practices:csharp"
  enable:
    "@azure-tools/typespec-client-generator-core/csharp-use-on-suffix":
      suffix: At
```

With `suffix: At`, use names such as `CreatedAt` and `startedAt` instead of `CreatedOn` and `startedOn`.

## Impact

- **Area:** SDK

Inconsistent timestamp suffixes make C# SDK APIs harder to discover and use. Renaming a public property or parameter can break consumers of an already-shipped SDK even if a C#-scoped `@clientName` preserves the wire contract. Apply naming corrections to new or intentionally renamed APIs, not as automatic cleanup of shipped GA APIs.
