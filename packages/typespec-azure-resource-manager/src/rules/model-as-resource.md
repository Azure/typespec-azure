ARM operations that describe a resource should use resource operation decorators or standard ARM resource operation templates, not action templates with overridden HTTP verbs.

This rule is disabled by default: it is not part of the `all` ruleset of this library and is turned off in the `resource-manager` ruleset of `@azure-tools/typespec-azure-rulesets`. It inspects resolved HTTP verbs, paths, and responses, including operations associated with an ancestor resource and provider-level operations. Enable it explicitly:

```yaml
linter:
  enable:
    "@azure-tools/typespec-azure-resource-manager/model-as-resource": true
```

An instance path has a literal `/providers/<provider>/` followed by alternating literal resource types and resource-name parameters, ending in a parameter. Collection paths have the same structure but end in a literal resource type. Nested and extension-resource paths are supported. Literal singleton names are not inferred.

For actions and unregistered operations, the rule checks:

- Instance `PUT`, `PATCH`, and `DELETE`: use `@armResourceCreateOrUpdate`, `@armResourceUpdate`, and `@armResourceDelete`, respectively.
- Instance `GET`: use `@armResourceRead` if a 200 response exists and either its body has `id`, `name`, and `type` properties or a `PUT` exists at the same path.
- Collection `GET`: use `@armResourceList` when a 200 response body has a `value` array of models with `id`, `name`, and `type` properties. A `nextLink` is optional. Items with serialized `id` and `name` but no `type` also qualify when a `GET` or `PUT` exists at the corresponding instance path (`<collection path>/{name}`).

Response wrappers, inherited properties, JSON property names, and read visibility are respected. `POST`, non-resource GET payloads, and registered lifecycle/list operations are not diagnosed. A wrong HTTP verb on an already registered lifecycle operation is a separate concern.

## Impact

- **Area:** Emitters, SDK

Resource operations modeled as actions can be absent from resource-oriented output such as Bicep, and clients cannot reliably identify resource lifecycle and list operations.

The examples assume the usual ARM imports and `using` statements, an ARM service namespace, and this resource:

```typespec
model Widget is ProxyResource<{}> {
  ...ResourceNameParameter<Widget>;
}
```

## ❌ Incorrect

Overriding an action's HTTP verb does not register a resource read operation. This interface uses an explicit route; `@armResourceOperations` would apply `@autoRoute` and append an action segment, producing an action path instead.

```typespec
interface Widgets {
  @get
  @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Contoso/widgets/{widgetName}")
  @armResourceAction(Widget)
  read(
    @path subscriptionId: string,
    @path resourceGroupName: string,
    @path widgetName: string,
  ): Widget;
}
```

## ✅ Correct

Use the standard template to register the operation and derive its resource path:

```typespec
@armResourceOperations
interface Widgets {
  read is ArmResourceRead<Widget>;
}
```

For custom wire contracts, use the corresponding resource operation decorator and associate the operation with the actual resource model, not an ancestor.

## Suppression

Prefer registering the resource and using the correct resource operation template or decorator. Suppress only for an intentional resource-shaped RPC contract that cannot be changed for compatibility, with an ARM review justification:

```typespec
interface Widgets {
  #suppress "@azure-tools/typespec-azure-resource-manager/model-as-resource" "Existing RPC contract retained for compatibility after ARM review."
  @get
  @route("/subscriptions/{subscriptionId}/resourceGroups/{resourceGroupName}/providers/Microsoft.Contoso/widgets/{widgetName}")
  @armResourceAction(Widget)
  inspect(
    @path subscriptionId: string,
    @path resourceGroupName: string,
    @path widgetName: string,
  ): Widget;
}
```
