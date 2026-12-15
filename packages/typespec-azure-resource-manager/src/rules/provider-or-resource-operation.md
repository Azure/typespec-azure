Every ARM operation must be either a resource operation associated with a registered ARM resource, or a provider operation marked with `@providerOperation`.

This rule reports an operation when:

- its resource operation decorator or template references a model that is not registered as an ARM resource, or
- it is not associated with a registered resource and is not marked with `@providerOperation`.

`@Legacy.customAzureResource` and the custom-resource templates do **not** register a resource by themselves. Use a standard resource template, such as `ProxyResource`, `TrackedResource`, or `ExtensionResource`, or an appropriate resource registration decorator.

To fix a violation:

- For an operation on a resource, use the standard resource operation templates, or apply the matching resource operation decorator (`@armResourceRead`, `@armResourceCreateOrUpdate`, `@armResourceUpdate`, `@armResourceDelete`, `@armResourceList`, or `@armResourceAction`) with the registered resource model.
- For an operation that does not belong to a resource, such as a subscription-level or tenant-level action, add `@providerOperation`. The standard provider operation templates, such as the operations list and name availability check, already apply it.

#### Incorrect

```typespec
@Legacy.customAzureResource
model Widget {}

interface Widgets {
  @armResourceRead(Widget)
  @get
  @route("/information")
  read(): void;
}
```

The decorator identifies `Widget`, but the custom-resource marker alone does not register it.

#### Correct

```typespec
model Widget is ProxyResource<{}> {
  ...ResourceNameParameter<Widget>;
}

@armResourceOperations
interface Widgets {
  read is ArmResourceRead<Widget>;
}
```

For a custom provider operation that is not associated with a resource:

```typespec
@providerOperation
@get
@route("/information")
op information(): string;
```

## Impact

- **Area:** Emitters, API

Missing registration can make resource metadata consumers omit an operation or resource, even when its HTTP route is valid. Explicit classification lets tools distinguish resource operations from provider-level APIs without guessing from names or response bodies.

## Suppression

Do not suppress. Prefer registering the resource and applying the appropriate operation decorator, or marking a genuine provider operation with `@providerOperation`. Suppression will result in problems with Bicep templates, management SDKs and other artifacts created from the API spec.
