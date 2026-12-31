---
title: "Linter usage"
---

## Usage

Add the following in `tspconfig.yaml`:

```yaml
linter:
  extends:
    - "@azure-tools/typespec-client-generator-core/all"
```

## RuleSets

Available ruleSets:

- `@azure-tools/typespec-client-generator-core/all`
- `@azure-tools/typespec-client-generator-core/best-practices:csharp`

## Rules

| Name                                                                                                                           | Description                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@azure-tools/typespec-client-generator-core/use-correct-verb`](../rules/use-correct-verb.md)                                 | PUT, PATCH, and DELETE SDK method names should start with 'create', 'update', and 'delete', respectively.                                                           |
| [`@azure-tools/typespec-client-generator-core/require-client-suffix`](../rules/require-client-suffix.md)                       | Client names should end with 'Client'.                                                                                                                              |
| [`@azure-tools/typespec-client-generator-core/property-name-conflict`](../rules/property-name-conflict.md)                     | Avoid naming conflicts between a property and a model of the same name.                                                                                             |
| [`@azure-tools/typespec-client-generator-core/csharp-no-url-suffix`](../rules/csharp-no-url-suffix.md)                         | Properties ending with 'Url' should use 'Uri' suffix instead to follow .NET naming conventions.                                                                     |
| [`@azure-tools/typespec-client-generator-core/csharp-no-reserved-names`](../rules/csharp-no-reserved-names.md)                 | Avoid reserved public C# type names.                                                                                                                                |
| [`@azure-tools/typespec-client-generator-core/csharp-no-banned-suffix`](../rules/csharp-no-banned-suffix.md)                   | Avoid banned model-name suffixes in C# SDKs.                                                                                                                        |
| [`@azure-tools/typespec-client-generator-core/csharp-timestamp-suffix`](../rules/csharp-timestamp-suffix.md)                   | Timestamp properties and parameters should end with 'On' (or 'At' for AI libraries) for C# SDKs.                                                                    |
| [`@azure-tools/typespec-client-generator-core/csharp-name-availability`](../rules/csharp-name-availability.md)                 | Avoid generic C# name-availability operation and type names.                                                                                                        |
| [`@azure-tools/typespec-client-generator-core/csharp-use-standard-acronyms`](../rules/csharp-use-standard-acronyms.md)         | C# SDK names should use standard acronym casing.                                                                                                                    |
| [`@azure-tools/typespec-client-generator-core/get-operation-name`](../rules/get-operation-name.md)                             | GET SDK method names should use 'Get' or 'List' as the verb prefix.                                                                                                 |
| [`@azure-tools/typespec-client-generator-core/no-operation-group-name-conflict`](../rules/no-operation-group-name-conflict.md) | Operation group names should not conflict with type names in the same namespace.                                                                                    |
| [`@azure-tools/typespec-client-generator-core/use-union-hierarchy`](../rules/use-union-hierarchy.md)                           | Named unions other than string unions should declare an extends constraint, with model variants inheriting from the base and belonging to only one union hierarchy. |
| [`@azure-tools/typespec-client-generator-core/use-valid-client-lro-result`](../rules/use-valid-client-lro-result.md)           | LRO client results should follow the operation's protocol result contract.                                                                                          |
| [`@azure-tools/typespec-client-generator-core/no-repeated-client-name`](../rules/no-repeated-client-name.md)                   | SDK method names should not repeat their owning subclient name.                                                                                                     |
| [`@azure-tools/typespec-client-generator-core/csharp-use-bool-prefix`](../rules/csharp-use-bool-prefix.md)                     | Boolean properties and parameters should start with a verb and read affirmatively for C# SDKs.                                                                      |
| [`@azure-tools/typespec-client-generator-core/no-get-lro`](../rules/no-get-lro.md)                                             | GET SDK operations must not be marked as long-running with Legacy.markAsLro.                                                                                        |
| [`@azure-tools/typespec-client-generator-core/unsupported-scope`](../rules/unsupported-scope.md)                               | Use supported scopes for TCGC decorators.                                                                                                                           |
