Every exposed ARM operation needs an explicit classification: an operation associated with a registered ARM resource model, or a provider operation marked with `@providerOperation`.

The rule checks the exact model referenced by a resource operation decorator, even when the operation does not follow a conventional resource path. `@Legacy.customAzureResource` and the custom-resource templates do **not** register a resource by themselves. Use a standard resource template, such as `ProxyResource`, `TrackedResource`, or `Legacy.GenericResource`, or an appropriate resource registration decorator.

For operations without either classification, the rule inspects the resolved HTTP verb and the path after the last `/providers/<namespace>/` segment:

- GET, PUT, PATCH, DELETE, and HEAD instance paths alternate static resource-type segments with path parameters.
- GET collection paths end with a static segment naming a registered resource type at that provider, scope, and parent ancestry; other GET paths with a trailing static segment need `@providerOperation`.
- POST resource actions have an instance prefix followed by a static action segment, rather than a known child resource-type segment.
- A static instance name is recognized only when it matches a registered singleton at that provider, scope, and resource-type ancestry.

An unclassified resource-shaped operation needs an ARM resource operation decorator or template referencing a registered model. Other unclassified operations need `@providerOperation`. Standard provider actions, name availability operations, operation-status operations, and modern and legacy provider operations-list templates apply that decorator automatically.

Explicit provider classification exempts path inference, including for the provider's collection-shaped `/operations` endpoint. It does not excuse an unregistered model referenced by a resource decorator. Registering an operation as both provider and resource also produces a warning.

This rule is disabled in the central `resource-manager` ruleset and included in the ARM library's `all` ruleset. It does not validate resource response schemas or replace the verb compatibility checks in `use-operation-decorator`.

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

Prefer registering the resource and applying the appropriate operation decorator, or marking a genuine provider operation with `@providerOperation`. Suppression is acceptable temporarily when migrating an existing specification and the metadata gap is understood and tracked.

```typespec
#suppress "@azure-tools/typespec-azure-resource-manager/provider-or-resource-operation" "Legacy metadata migration is tracked separately."
@get
@route("/information")
op information(): string;
```
