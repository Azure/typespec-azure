This rule checks effective C# names against the [Azure SDK for .NET timestamp naming rule](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-timestamp-suffix).

It applies to public C# timestamp properties and parameters of type `utcDateTime`, `offsetDateTime`, or `plainDate`, including derived and nullable types. Non-exact names are checked after the C# generator's date-time normalization: for example, `createdAt`, `startTime`, and `creationTime` become `CreatedOn`, `StartsOn`, and `CreatedOn` on properties and already satisfy the default convention. Exact `@clientName` overrides bypass normalization.

#### ❌ Incorrect

```tsp
model Widget {
  expiry: utcDateTime;
  lastModified: offsetDateTime;
}

@get
op read(@query notBefore: utcDateTime): Widget;
```

#### ✅ Correct

```tsp
model Widget {
  expiresOn: utcDateTime;
  modifiedOn: offsetDateTime;
}

@get
op read(@query startsOn: utcDateTime): Widget;
```

When wire names or names used by other languages are intentional, use C#-scoped overrides:

```tsp
@@clientName(Widget.expiry, exact("ExpiresOn"), "csharp");
@@clientName(Widget.lastModified, exact("ModifiedOn"), "csharp");
@@clientName(read::parameters.notBefore, exact("startsOn"), "csharp");
```

## AI SDK libraries

The `suffix` option defaults to `On` and accepts `On` or `At`. For .NET SDK libraries under `sdk/ai`, configure `suffix: At`:

```yaml
linter:
  extends:
    - "@azure-tools/typespec-client-generator-core/best-practices:csharp"
  enable:
    "@azure-tools/typespec-client-generator-core/csharp-timestamp-suffix":
      suffix: At
```

Use exact overrides such as `@clientName(exact("CreatedAt"), "csharp")` for properties or `@clientName(exact("startedAt"), "csharp")` for parameters. A non-exact `CreatedAt` is normalized to `CreatedOn` and does not satisfy `suffix: At`.

## Impact

- **Area:** SDK

Inconsistent timestamp suffixes make C# SDK APIs harder to discover and use. Renaming a public property or parameter can break consumers of an already-shipped SDK even if a C#-scoped `@clientName` preserves the wire contract. Apply naming corrections to new or intentionally renamed APIs, not as automatic cleanup of shipped GA APIs.
