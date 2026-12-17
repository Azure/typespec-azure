Avoid public C# type names reserved by the Azure SDK analyzer's AZC0034 catalog, such as `ResourceIdentifier`. A different namespace does not remove a reserved-name conflict.

#### ❌ Incorrect

```tsp
@service
namespace Billing;
model ResourceIdentifier {
  value: string;
}
op readIdentifier(): ResourceIdentifier;
```

#### ✅ Correct

```tsp
@service
namespace Billing;
@Azure.ClientGenerator.Core.clientName("BillingResourceIdentifier", "csharp")
model ResourceIdentifier {
  value: string;
}
op readIdentifier(): ResourceIdentifier;
```

Review conflicts in context, manually or with an agent. Reuse an existing framework type when its contract matches; otherwise choose a descriptive service/domain name rather than blindly adding a prefix or suffix. No automatic rename is provided. A C#-only override preserves TypeSpec and wire names and other languages, but renaming a shipped SDK type can break compatibility.

The check covers public project models, enums, and directly enum-shaped unions, including unused declarations, not the full emitter-specific C# surface.

## Impact

- **Area:** SDK

Reserved names can confuse consumers or conflict with existing .NET and Azure SDK types.
