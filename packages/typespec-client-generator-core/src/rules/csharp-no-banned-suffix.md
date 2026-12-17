C# SDK model names should avoid banned suffixes:

- Use `Config` instead of `Options`, except for client options.
- Use `Content` instead of `Request`.
- Use `Result` instead of `Response`.
- Reserve `Operation` for SDK operation objects, not DTOs, on both data and management planes.
- On the management plane only, reserve `Data` for established ARM resource-data roles.

The rule checks the C#-resolved model name and respects `@clientName` overrides.

The `Operation` and management-plane `Data` checks apply to public project model declarations, including models that no operation uses. Internal models, alternate types, and template declarations or instances are excluded. The `Data` check uses the model's nearest service to determine whether it belongs to the management plane.

This rule was renamed from `csharp-model-suffix` to `csharp-no-banned-suffix` without a compatibility alias. Update explicit linter `enable` and `disable` entries and diagnostic suppressions to use the new rule name. The `best-practices:csharp` preset enables it; the general `client-sdk`, `data-plane`, and `resource-manager` presets do not.

#### ❌ Incorrect

```tsp
model SearchOptions {
  filter: string;
}

model CreateWidgetRequest {
  name: string;
}

model CreateWidgetResponse {
  id: string;
}

model WidgetDeploymentOperation {
  progress: int32;
}

// In an ARM service:
model WidgetSettingsData {
  size: int32;
}
@get @route("/settings") op readSettings(): WidgetSettingsData;
```

#### ✅ Correct

```tsp
model SearchConfig {
  filter: string;
}

model CreateWidgetContent {
  name: string;
}

model CreateWidgetResult {
  id: string;
}

model WidgetDeploymentStatus {
  progress: int32;
}

// In an ARM service:
model WidgetSettings {
  size: int32;
}
@get @route("/settings") op readSettings(): WidgetSettings;
```

Or using `@@clientName` in `client.tsp` to override just the C# name:

```tsp
// client.tsp
@@clientName(SearchOptions, "SearchConfig", "csharp");
@@clientName(CreateWidgetRequest, "CreateWidgetContent", "csharp");
@@clientName(CreateWidgetResponse, "CreateWidgetResult", "csharp");
@@clientName(WidgetDeploymentOperation, "WidgetDeploymentStatus", "csharp");
@@clientName(WidgetSettingsData, "WidgetSettings", "csharp");
```

## Impact

- **Area:** SDK

Misleading suffixes obscure the model's role in a C# SDK. Review renames against the shipped SDK's compatibility baseline: changing a public C# type name can be breaking even when the wire contract is unchanged.
