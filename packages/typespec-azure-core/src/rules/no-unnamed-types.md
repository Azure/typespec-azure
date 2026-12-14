Azure services should not define anonymous models, union expressions, enum expressions, or scalar expressions inline. Instead, types must be defined as named declarations.

Define a named model for each custom response payload.

## Impact

- **Area:** SDK, API

Anonymous inline types - models, unions, enums, or scalars - cannot be represented directly by many target languages, forcing awkward or unusable SDK types.

## Rationale

Many target languages cannot represent inline union types or anonymous models directly and require them to be named types. By requiring named types in the specification, we ensure:

- **Consistent code generation**: Generated SDKs in languages like C#, Java, and Python can properly represent the type as a named type
- **Better documentation**: Named types provide clear type names that appear in generated documentation
- **Improved maintainability**: Named types are easier to reuse across multiple properties and operations

## Examples

### ❌ Incorrect

#### Property types

Using inline union expressions:

```tsp
model Request {
  approvalStatus: "Approved" | "Rejected" | string;
}
```

Using anonymous inline models:

```tsp
model Outer {
  nested: {
    foo: string;
  };
}
```

#### Request bodies

Using an anonymous request body as a template argument:

```tsp
@post op Send<T>(@body body: T): void;
op send is Send<{
  name: string;
}>;
```

#### Response bodies

Anonymous operation response bodies, such as `@get op read(): { value: string };`, are also discouraged.

Define a named model for the response payload instead of an inline model. These excerpts assume an ARM provider context with `Widget` already declared and the HTTP and ARM namespaces in scope:

```tsp
@armResourceOperations
interface Widgets {
  get is ArmResourceRead<
    Widget,
    Response = ArmResponse<{
      etag: string;
    }>
  >;
}
```

A generic HTTP envelope does not name its payload. The following customization still returns an unnamed dictionary:

```tsp
@armResourceOperations
interface Widgets {
  getSettings is ArmResourceRead<Widget, Response = ArmResponse<Record<string>>>;
}
```

### ✅ Correct

#### Property types

Define unions as named types:

```tsp
model Request {
  approvalStatus: RequestApprovalStatus;
}

union RequestApprovalStatus {
  Approved: "Approved",
  Rejected: "Rejected",
  string,
}
```

Define models as named types:

```tsp
model Nested {
  foo: string;
}

model Outer {
  nested: Nested;
}
```

#### Request bodies

Define a named request model before passing it to an operation template:

```tsp
model Request {
  name: string;
}

@post op Send<T>(@body body: T): void;
op send is Send<Request>;
```

#### Response bodies

Declare the customized payload as a named model:

```tsp
model WidgetResponse extends Widget {
  etag: string;
}

@armResourceOperations
interface Widgets {
  get is ArmResourceRead<Widget, Response = ArmResponse<WidgetResponse>>;
}
```

For dictionaries, declare the concrete model rather than an alias:

```tsp
model Settings is Record<string>;

@armResourceOperations
interface Widgets {
  getSettings is ArmResourceRead<Widget, Response = ArmResponse<Settings>>;
}
```

Use standard response templates such as `ArmResponse<Widget>` with a named payload.

:::note
Enums are also discouraged, see [no-enum rule](./no-enum.md) for more details.
:::

## Exceptions

The following patterns are **not** flagged:

- Nullable unions (e.g. `MyModel | null`)
- Status code unions (e.g. `@statusCode _: 200 | 400`)
- Content-type header unions (e.g. `@header contentType: "application/json" | "text/plain"`)
- HTTP response metadata and envelopes themselves; their actual payloads are still checked
- Unions where all non-null variants are scalars (e.g. `string | int32`)

For request bodies passed through `@body` or `@bodyRoot`, including ARM action templates, define a named model instead of a nonempty anonymous model. Generic request-body and property types do not require a separate named declaration.

## Suppression

Suppress only when required to match an existing API; otherwise define the type as a named declaration.

## LintDiff Equivalent

The request-body check partially covers
[AvoidAnonymousParameter](https://github.com/Azure/azure-openapi-validator/blob/main/docs/anonymous-body-parameter.md).
Generic dictionaries such as `Record<string>` remain valid in request bodies.

The response check partially covers
[AvoidAnonymousTypes](https://github.com/Azure/azure-openapi-validator/blob/main/docs/avoid-anonymous-types.md).
