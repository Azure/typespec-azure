In management-plane C# libraries, reserve the `Data` suffix for ARM resource-data types. Use descriptive domain names for ordinary settings, configuration, and payload models. See the [Azure SDK for .NET naming guidance](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-data-collection-suffixes).

#### ❌ Incorrect

```tsp
@armProviderNamespace("Contoso.Widgets")
namespace Contoso.Widgets;

model WidgetSettingsData {
  size: int32;
}

@get
@route("/settings")
op readSettings(): WidgetSettingsData;
```

#### ✅ Correct

```tsp
@armProviderNamespace("Contoso.Widgets")
namespace Contoso.Widgets;

@clientName("WidgetSettings", "csharp")
model WidgetSettingsData {
  size: int32;
}

@get
@route("/settings")
op readSettings(): WidgetSettingsData;
```

The examples assume the ARM, HTTP, and client-generator-core namespaces are in scope. Choose a meaningful, collision-free C# name; no automatic rename is offered. Do not change inheritance or the wire contract to satisfy this naming rule.

The rule uses TypeSpec ARM resource roles, not emitted C# inheritance. Custom and virtual ARM resources are excluded because their mappings can differ. Review emitter-specific mappings against the generated API. This rule does not require adding `Data` to resource names.

## Impact

- **Area:** SDK

An ordinary management model ending in `Data` can incorrectly imply resource identity and ARM resource-data behavior. Renaming a shipped public C# type is a breaking change even when its wire representation stays unchanged.
