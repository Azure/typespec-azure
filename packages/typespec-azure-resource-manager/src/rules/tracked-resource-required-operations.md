Tracked ARM resources must define both create-or-replace (PUT) and partial update (PATCH) operations. Private endpoint connection proxy resources do not require a PATCH operation.

## Impact

- **Area:** API

Without create-or-replace (PUT) and partial update (PATCH) operations, clients cannot provision or update the tracked resource using standard ARM lifecycle patterns.

## ❌ Incorrect

Adapted from the [Tracked Resource sample](https://azure.github.io/typespec-azure/docs/samples/resource-manager/resource-types/tracked/), assuming an `Employee` tracked resource model with `EmployeeProperties`.

Missing a PATCH operation:

```tsp
@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
}
```

Missing a PUT operation:

```tsp
@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  update is ArmCustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
}
```

## ✅ Correct

Define both PUT and PATCH lifecycle operations for the tracked resource:

```tsp
@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
  update is ArmCustomPatchSync<
    Employee,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Employee, EmployeeProperties>
  >;
}
```

These examples assume the standard ARM namespace and `model Employee is TrackedResource<EmployeeProperties> { ...ResourceNameParameter<Employee>; }` from the [Tracked Resource sample](https://azure.github.io/typespec-azure/docs/samples/resource-manager/resource-types/tracked/).

## Suppression

Prefer adding the missing operation. Suppress this rule on the resource operations interface only for an intentional exception approved by an ARM reviewer:

```tsp
#suppress "@azure-tools/typespec-azure-resource-manager/tracked-resource-required-operations" "Approved by ARM reviewer for legacy compatibility."
@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  createOrUpdate is ArmResourceCreateOrReplaceAsync<Employee>;
}
```

## LintDiff Equivalent

This rule covers [TrackedResourcesMustHavePut](https://github.com/Azure/azure-openapi-validator/blob/main/docs/tracked-resources-must-have-put.md) and [TrackedResourcePatchOperation](https://github.com/Azure/azure-openapi-validator/blob/main/docs/tracked-resource-patch-operation.md).
