Resource actions (`POST` operations registered with `@armResourceAction` or the `ArmResourceAction*` templates) are associated with the resource they are registered on. If the operation path continues past that resource's instance path with additional `type/{name}` segments before the action name, the action actually targets a descendant resource, but it is attached to an ancestor.

Correct the operation path, or attach the action operation to the appropriate resource, creating intermediate resources if necessary.

Only `type/{name}` pairs where the name is a path parameter are considered. Fixed singleton segments such as `confirmations/password` are not reported by this rule.

## Impact

- **Area:** API, SDK

Tooling that relies on resource metadata (SDK generators, Bicep and other resource model consumers) associates the action with the wrong resource. The descendant resource is either missing from the resource model or appears without the action, and generated clients expose the action on the wrong resource type.

## ❌ Incorrect

```tsp
model Widget is TrackedResource<WidgetProperties> {
  ...ResourceNameParameter<Widget>;
}

@armResourceOperations
interface Widgets {
  get is ArmResourceRead<Widget>;

  // POST .../widgets/{widgetName}/gadgets/{gadgetName}/restart is attached to Widget
  restart is ArmResourceActionSync<
    Widget,
    void,
    OkResponse,
    Parameters = {
      @path @segment("gadgets") gadgetName: string;
    }
  >;
}
```

## ✅ Correct

```tsp
@parentResource(Widget)
model Gadget is ProxyResource<GadgetProperties> {
  ...ResourceNameParameter<Gadget>;
}

@armResourceOperations
interface Gadgets {
  get is ArmResourceRead<Gadget>;
  restart is ArmResourceActionSync<Gadget, void, OkResponse>;
}
```

## Suppression

Suppression is not recommended. Attach the action to the resource identified by the full operation path, adding intermediate resources if they are not yet modeled. If the path is intentional and cannot change, suppress with a justification:

```tsp
#suppress "@azure-tools/typespec-azure-resource-manager/arm-resource-action-attachment" "Existing API attaches the action to the parent resource."
```
