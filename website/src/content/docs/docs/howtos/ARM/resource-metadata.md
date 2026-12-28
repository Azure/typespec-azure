---
title: Authoring resource metadata
---

ARM resource metadata describes the resources exposed by a TypeSpec service to consumers such as
Bicep and provisioning libraries. Correct HTTP routes are necessary, but not sufficient: each
resource occurrence also needs a unique logical resource name.

For the API used by emitter authors to read this metadata, see
[Getting resource information from ARM specs](./getting-resource-information.md).

## Resource identity and logical names

| Value                  | Meaning                                                     | Example                                                                                |
| ---------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Resource model         | TypeSpec model describing the resource payload              | `Employee`                                                                             |
| Logical resource name  | `ResolvedResource.resourceName`, used by metadata consumers | `VmEmployee`                                                                           |
| ARM resource type      | Provider and collection segments on the wire                | `Microsoft.Contoso/employees`                                                          |
| Resource instance path | Full path, including scope and parent parameters            | `/subscriptions/{subscriptionId}/providers/Microsoft.Contoso/employees/{employeeName}` |

One resource model can describe several occurrences, such as a resource available at both tenant
and subscription scope, or an extension applied to several target resource types. Those occurrences
can have the same ARM resource type but must have distinct logical resource names.

Explicit logical names do not change HTTP paths, ARM resource type segments, serialized properties,
or scope relationships. Changing a collection segment or key parameter to resolve a logical-name
collision is not the correct fix.

## Instantiate a resource and its operations

Declare a concrete resource model using a supported resource template, include its name parameter,
and instantiate resource operation templates in an `@armResourceOperations` interface:

```typespec
import "@azure-tools/typespec-azure-resource-manager";

using Azure.ResourceManager;

@armProviderNamespace
namespace Microsoft.Contoso;

model EmployeeProperties {
  /** The employee's department. */
  department?: string;
}

model Employee is ProxyResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

@armResourceOperations
interface Employees {
  get is ArmResourceRead<Employee>;
  create is ArmResourceCreateOrReplaceSync<Employee>;
  delete is ArmResourceDeleteSync<Employee>;
  list is ArmResourceListByParent<Employee>;
}
```

The standard operations use the concrete model name, `Employee`, as the default logical resource
name. Registered read and create-or-update operations establish the primary instance paths; update
and delete operations can establish an occurrence when no matching primary operation exists.
Lists, actions, and check-existence operations do not establish resource identities. Several
operations on that same occurrence do not create several resources.

### Registration and provider operations

An operation's resource decorator must reference a registered resource model. Standard resource templates register their concrete models; `@Legacy.customAzureResource` only marks a model as custom and does not register it. The [`provider-or-resource-operation`](../../libraries/azure-resource-manager/rules/provider-or-resource-operation.md) rule checks this distinction and detects undecorated operations with ARM resource-shaped paths, including registered singletons. It is enabled in the ARM library's `all` ruleset but disabled in the shared Azure `resource-manager` ruleset.

Mark custom provider-level APIs with `@providerOperation` rather than a resource-operation decorator. The standard provider action, name availability, operation-status, and provider operations-list templates supply this marker automatically. Do not combine provider registration with a resource-model operation decorator.

### Preserve an existing nonstandard resource shape

For existing stable APIs that cannot adopt a standard resource shape without a breaking change, `@Azure.ResourceManager.Legacy.nonStandardResource` registers the model without adding properties or changing its `name` visibility or emitted schema. Its optional `isAzureResource` option controls the OpenAPI `x-ms-azure-resource` marker and defaults to false. Registration does not exempt the model from other operation-template requirements or ARM linting checks. Use `TrackedResource`, `ProxyResource`, or `ExtensionResource` for new resources.

Alternatively, instantiate `Legacy.NonStandardResource` with `is` while keeping the existing model body. `Legacy.NonStandardProxyResource`, `Legacy.NonStandardTrackedResource`, and `Legacy.NonStandardExtensionResource` retain the corresponding `Foundations` base shape. Each template accepts `IsAzureResource` and `IncludeInapplicableMetadataInPayload`, both defaulting to false. The latter controls whether metadata such as an `@path` name property is retained in the payload.

Model registration and operation association are separate: register the model first, then use resource operation templates or decorators to associate its operations. `@Legacy.nonStandardResourceOperation` corrects an operation's ARM association; it does not register an otherwise unregistered model.

### Override an occurrence's logical name

Use the corresponding ARM operation decorator to supply an explicit logical name for standard
operations. Keep the name consistent on every operation for that occurrence:

```typespec
@armResourceOperations
interface Employees {
  @armResourceRead(Employee, "ManagedEmployee")
  get is ArmResourceRead<Employee>;

  @armResourceCreateOrUpdate(Employee, "ManagedEmployee")
  create is ArmResourceCreateOrReplaceSync<Employee>;

  @armResourceDelete(Employee, "ManagedEmployee")
  delete is ArmResourceDeleteSync<Employee>;

  @armResourceList(Employee, "ManagedEmployee")
  list is ArmResourceListByParent<Employee>;
}
```

This interface replaces the earlier `Employees` interface; do not declare both together.

## Name specific extension resources

Specific extension operations take a target resource and an extension resource. By default their
logical name is composed from the target model name and extension model name; the generic
`Extension.ScopeParameter` target uses the extension model name alone. Alias identifiers do not
necessarily rename their underlying template models.

Expose a logical-name parameter on a shared operations interface and forward it to every operation
using `OverrideResourceName`. Supply a distinct value each time the interface is instantiated:

```typespec
import "@azure-tools/typespec-azure-resource-manager";

using Azure.ResourceManager;

@armProviderNamespace
namespace Microsoft.Contoso;

model EmployeeProperties {
  /** The employee's department. */
  department?: string;
}

model Employee is ExtensionResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

alias VirtualMachine = Extension.ExternalResource<"Microsoft.Compute", "virtualMachines", "vmName">;
alias ScaleSet = Extension.ExternalResource<
  "Microsoft.Compute",
  "virtualMachineScaleSets",
  "scaleSetName"
>;
alias ScaleSetVm = Extension.ExternalChildResource<ScaleSet, "virtualMachines", "vmName">;

interface EmployeeOperations<
  Scope extends Azure.ResourceManager.Foundations.SimpleResource,
  ResourceName extends valueof string
> {
  get is Extension.Read<Scope, Employee, OverrideResourceName = ResourceName>;
  list is Extension.ListByTarget<Scope, Employee, OverrideResourceName = ResourceName>;
}

@armResourceOperations
interface VmEmployees extends EmployeeOperations<VirtualMachine, "VmEmployee"> {}

@armResourceOperations
interface ScaleSetVmEmployees extends EmployeeOperations<ScaleSetVm, "ScaleSetVmEmployee"> {}
```

The VM and scale-set VM targets both end in `"virtualMachines", "vmName"`, but their full instance
paths are different. The Employee occurrences are explicitly named `VmEmployee` and
`ScaleSetVmEmployee`. The target resource aliases and wire paths are unchanged.

Forward the same name through `OverrideResourceName` for any create, update, delete, or action
templates added to the shared interface.

### Resources at different scopes

The same interface can describe an Employee at each supported scope. Give each occurrence its own
name rather than depending on operation interface names:

```typespec
@armResourceOperations
interface TenantEmployees extends EmployeeOperations<Extension.Tenant, "TenantEmployee"> {}

@armResourceOperations
interface SubscriptionEmployees
  extends EmployeeOperations<Extension.Subscription, "SubscriptionEmployee"> {}

@armResourceOperations
interface ResourceGroupEmployees
  extends EmployeeOperations<Extension.ResourceGroup, "ResourceGroupEmployee"> {}

@armResourceOperations
interface ManagementGroupEmployees
  extends EmployeeOperations<Extension.ManagementGroup, "ManagementGroupEmployee"> {}

@armResourceOperations
interface ServiceGroupEmployees
  extends EmployeeOperations<Extension.ServiceGroup, "ServiceGroupEmployee"> {}

@armResourceOperations
interface ScopedEmployees extends EmployeeOperations<Extension.ScopeParameter, "ScopedEmployee"> {}
```

These declarations extend the previous extension-resource example. Fixed scopes and a generic
`{scope}` path represent different occurrences even when the extension resource type is identical.

## Name resources in existing legacy templates

For existing specifications using `Azure.ResourceManager.Legacy.LegacyOperations`, set its
`ResourceName` parameter. The default derives a name from only the last two resource-type segments,
so different paths can produce the same name. For example, both
`Microsoft.Compute/virtualMachines/runCommands` and
`Microsoft.Compute/virtualMachineScaleSets/virtualMachines/runCommands` default to
`VirtualMachinesRunCommands`.

The following example supplies explicit names at subscription and tenant scope:

```typespec
import "@typespec/http";
import "@typespec/rest";
import "@azure-tools/typespec-azure-resource-manager";

using TypeSpec.Http;
using TypeSpec.Rest;
using Azure.ResourceManager;

@armProviderNamespace
namespace Microsoft.Contoso;

model EmployeeProperties {
  /** The employee's department. */
  department?: string;
}

model Employee is ProxyResource<EmployeeProperties> {
  ...ResourceNameParameter<Employee>;
}

alias SubscriptionEmployeeOperations = Legacy.LegacyOperations<
  {
    ...ApiVersionParameter;
    ...SubscriptionIdParameter;
    ...Legacy.Provider;
  },
  {
    @path
    @key
    @segment("employees")
    employeeName: string;
  },
  // Specify the logical resource name for the subscription-scoped occurrence.
  ResourceName = "SubscriptionEmployee"
>;

alias TenantEmployeeOperations = Legacy.LegacyOperations<
  {
    ...ApiVersionParameter;
    ...Legacy.Provider;
  },
  {
    @path
    @key
    @segment("employees")
    employeeName: string;
  },
  // Specify a different logical resource name for the tenant-scoped occurrence.
  ResourceName = "TenantEmployee"
>;

@armResourceOperations
interface SubscriptionEmployees {
  get is SubscriptionEmployeeOperations.Read<Employee>;
  list is SubscriptionEmployeeOperations.List<Employee>;
}

@armResourceOperations
interface TenantEmployees {
  get is TenantEmployeeOperations.Read<Employee>;
  list is TenantEmployeeOperations.List<Employee>;
}
```

Other legacy templates expose the same naming mechanism at different levels:

| Template                     | Interface-level name | Per-operation override |
| ---------------------------- | -------------------- | ---------------------- |
| `Legacy.LegacyOperations`    | `ResourceName`       | `OverrideResourceName` |
| `Legacy.RoutedOperations`    | `RoutedResourceName` | `OverrideResourceName` |
| `Legacy.ExtensionOperations` | `ResourceName`       | `OverrideResourceName` |

Forward an explicit interface-level name consistently to all operations. A per-operation
`OverrideResourceName` takes precedence for that operation, so do not accidentally give operations
for one occurrence inconsistent names. Use supported standard or specific-extension templates for
new specifications rather than introducing legacy templates solely for naming.

## Resolve name conflicts in metadata

The [`no-resource-name-conflict`](../../libraries/azure-resource-manager/rules/no-resource-name-conflict.md)
rule identifies duplicate logical resource names. Enable it explicitly because it is disabled by
default in the Azure `resource-manager` ruleset.

For existing specifications whose templates or decorators produce incorrect ARM metadata, apply
`Azure.ResourceManager.Legacy.nonStandardResourceOperation` as the outermost operation decorator. Pass the
resource model as the first argument and put the operation type and other overrides in the options
object:

```typespec
@Azure.ResourceManager.Legacy.nonStandardResourceOperation(
  Employee,
  #{
    operationType: "read",
    resourceName: "ManagedEmployee",
  }
)
```

The decorator changes ARM metadata only. It does not change the HTTP verb, route, serialized
payload, or ARM resource type.

### Register unregistered resource operations

Add `@nonStandardResourceOperation` when a resource has an instance route but no operation decorator that
registers it in ARM metadata. Register its read or create-or-update operation so the resource has
an identity path:

```typespec
@Azure.ResourceManager.Legacy.nonStandardResourceOperation(Employee, #{ operationType: "read" })
@autoRoute
@get
op getEmployee(...ResourceInstanceParameters<Employee>): ArmResponse<Employee> | ErrorResponse;
```

### Associate operations with the correct resource

If an existing decorator associates an operation with its parent resource, place
`@nonStandardResourceOperation` above it and specify the child model. The outer decorator replaces the earlier
ARM association:

```typespec
model Department is ProxyResource<{}> {
  ...ResourceNameParameter<Department>;
}

@Azure.ResourceManager.Legacy.nonStandardResourceOperation(Employee, #{ operationType: "read" })
@armResourceRead(Department)
@autoRoute
@get
op getEmployee(...ResourceInstanceParameters<Employee>): ArmResponse<Employee> | ErrorResponse;
```

Set `resourceName` in the same options object when the corrected resource occurrence also needs a
distinct logical name:

```typespec
@Azure.ResourceManager.Legacy.nonStandardResourceOperation(
  Employee,
  #{
    operationType: "read",
    resourceName: "DepartmentEmployee",
  }
)
```

### Correct the resource operation type

Use the `operationType` option when the HTTP verb does not describe the intended ARM metadata. For
example, a GET route below an existing resource can be an action rather than the resource's
lifecycle read:

```typespec
@Azure.ResourceManager.Legacy.nonStandardResourceOperation(Employee, #{ operationType: "action" })
@armResourceRead(Employee)
@autoRoute
@get
op getCommand(
  ...ResourceInstanceParameters<Employee>,

  @path
  @segment("commands")
  commandId: string,
): ArmResponse<{}> | ErrorResponse;
```

`appendActionSegment` defaults to `false`, preserving an existing route. Set it to `true` only when
the operation name should be appended as the action segment.
