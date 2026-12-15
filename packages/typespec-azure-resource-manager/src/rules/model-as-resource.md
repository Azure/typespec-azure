ARM operations that describe a resource should use resource operation decorators or standard ARM resource operation templates, not action templates with overridden HTTP verbs.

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

Overriding an action's HTTP verb does not register a resource read operation.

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
