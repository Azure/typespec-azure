C# SDK model names should use these recommended suffixes:

- Use `Config` instead of `Options`, except for client options.
- Use `Content` instead of `Request`.
- Use `Result` instead of `Response`.
- Reserve `Operation` for SDK operation objects, not DTOs, on both data and management planes.
- On the management plane only, reserve `Data` for established ARM resource-data roles.

The rule checks the C#-resolved model name and respects `@clientName` overrides.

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

## Operation and Data

`Operation` checks public project model declarations, including unused and inherited DTOs and LRO payloads. Internal models, imported declarations, templates, and C# alternate types are excluded. A TypeSpec base named `Operation` does not make a DTO an SDK operation object. Exact C# names are respected; no SDK is built to run this check.

`Data` checks project models reachable through public ARM operation parameters and responses. Registered ARM resources and their transitive subtypes are exempt, as are custom and virtual resources. Data-plane services, unused models, and internal paths are excluded. Resource roles are not inferred from model names or property shapes, and resources are not required to end in `Data`.

Choose a meaningful, collision-free name for `Operation` and `Data` findings; no automatic rename is offered for them. Do not change inheritance or the wire contract to satisfy a naming warning. The existing Options/Request/Response checks and code fixes are unchanged.

Preset registrations are unchanged: `best-practices:csharp` and `client-sdk` enable this rule, including the new checks; the general `data-plane` and `resource-manager` presets do not enable it. There are no suffix-specific configuration options.

## Impact

- **Area:** SDK

Misleading suffixes obscure the model's role in a C# SDK. Review renames against the shipped SDK's compatibility baseline: changing a public C# type name can be breaking even when the wire contract is unchanged.
