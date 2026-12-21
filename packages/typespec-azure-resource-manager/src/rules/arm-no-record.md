ARM requires Resource provider teams to define types explicitly. This is to ensure good customer experience in terms of the discoverability of concrete type definitions.

The restriction includes dictionary spreads and dictionaries inside nullable types, unions, and arrays. It also applies when a resource template receives a dictionary as its properties type. A model named `Record` with only explicitly declared properties is not a dictionary. Standard ARM tags and managed-identity models remain supported.

## Impact

- **Area:** API, SDK

`Record<>` (additionalProperties) types are difficult to use from both the API and generated SDKs.

## LintDiff Equivalent

This rule corresponds to the LintDiff rule [AvoidAdditionalProperties](https://github.com/Azure/azure-openapi-validator/blob/main/docs/avoid-additional-properties.md).

## ❌ Incorrect: Resource dictionary property

```tsp
@armProviderNamespace
namespace Microsoft.Contoso;

model Widget is TrackedResource<Record<unknown>> {
  ...ResourceNameParameter<Widget>;
}

@armResourceOperations
interface Widgets {
  get is ArmResourceRead<Widget>;
}
```

## ✅ Correct: Resource dictionary property

```tsp
@armProviderNamespace
namespace Microsoft.Contoso;

model Widget is TrackedResource<WidgetProperties> {
  ...ResourceNameParameter<Widget>;
}

model WidgetProperties {
  addresses: Address[];
}

model Address {
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
}

@armResourceOperations
interface Widgets {
  get is ArmResourceRead<Widget>;
}
```

## ❌ Incorrect: Dictionary alias

```tsp
model Address is Record<string>;
```

## ✅ Correct: Dictionary alias

```tsp
model Address {
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
}
```

## ❌ Incorrect: Dictionary inheritance

```tsp
model Address extends Record<string> {}
```

## ✅ Correct: Dictionary inheritance

```tsp
model Address {
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
}
```

## ❌ Incorrect: Dictionary spread

```tsp
model Address {
  ...Record<string>;
}
```

## ✅ Correct: Dictionary spread

```tsp
model Address {
  street: string;
  city: string;
}
```

## Suppression

Suppress only when required to match an existing API; otherwise use a defined type.
