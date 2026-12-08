Do not use `@clientName` when its value matches the existing name and removing it would not change the generated SDK name.

Redundant `@clientName` decorators add noise without changing the generated client surface. The comparison is case-sensitive, so real renames and case-only renames (such as `@clientName("Foo")` on `foo`) are still allowed. Language-scoped `@clientName` decorators that restore the original name over an unscoped `@clientName` override, as well as `@clientName(exact(...))` decorators that suppress emitter casing transforms, are also allowed because removing them would change the generated SDK name.

## ❌ Incorrect

```tsp
model Widget {
  @clientName("name")
  name: string;
}
```

```tsp
@get
op list(@query @clientName("filter") filter?: string): Widget[];
```

## ✅ Correct

Remove the unnecessary `@clientName` decorator:

```tsp
model Widget {
  name: string;
}
```

Real renames and case-only renames are allowed:

```tsp
model Widget {
  @clientName("widgetName")
  name: string;

  @clientName("Sku")
  sku: string;
}
```

A language-scoped `@clientName` that restores the original name over an unscoped rename is also allowed:

```tsp
model Widget {
  @clientName("widgetName")
  @clientName("name", "python")
  name: string;
}
```

## LintDiff Equivalent

This rule addresses the intent of [`XmsClientName`](https://github.com/Azure/azure-openapi-validator/blob/main/packages/rulesets/src/spectral/functions/Extensions/xms-client-name.ts) natively for TypeSpec `@clientName` decorators. While `XmsClientName` validates raw `x-ms-client-name` extensions in OpenAPI v2 specifications, this rule validates `@clientName` directly in TypeSpec across models, properties, parameters, operations, enums, unions, and language-scoped overrides.
