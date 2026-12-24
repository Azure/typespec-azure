# Design for `resolveArmResources`

## Expected output

`resolveArmResources(program)` should produce a complete, deterministic description of the ARM provider shape represented by the TypeSpec program.

The no-options API should preserve the declaration view represented by the `program` it receives.
For an exact version of one service, callers can pass `version`. For a program containing several
independently versioned ARM services, callers can pass `serviceVersions` with the `Namespace` and
`Version` references selected for each service. The resolver projects each selected namespace
before resolving its resources and combines the results into one provider view.

Each provider result should contain:

- `resources`: every ARM resource instance shape exposed by the provider, including tracked resources, proxy resources, extension resources, generic resources, and operation-discovered child or auxiliary resources.
- `providerOperations`: provider-level operations that belong to the ARM provider but are not associated with a specific resource, such as the standard `Operations.list` endpoint.

The API should work for every supported way a TypeSpec program can define or expose an ARM resource. This includes the recommended ARM resource templates, legacy resource templates, extension resource templates, generic resources, built-in/common resource shapes, custom resources, virtual/external resources, parent/child resources, singleton resources, and resources discovered from ARM operation templates or decorators.

Each resolved resource should include enough information for downstream emitters or analyzers to understand:

- the TypeSpec model that declared or owns the resource
- the public resource kind (`Tracked` or `Proxy`), with all non-tracked resources presented as
  `Proxy`
- the ARM provider namespace
- the resource type path, split into provider and type segments
- the canonical resource instance path
- grouped lifecycle, list, and action operations
- parent and scope relationships
- singleton metadata, when applicable

The result should not hide versioning information that is present in the input program, but
`resolveArmResources` should not require every caller to receive one result per declared service
version. A selected-version call returns only the declarations available in the requested service
versions and uses projected TypeSpec references throughout the returned graph.

Service selections use TypeSpec `Namespace` and versioning `Version` references rather than ARM
provider strings. Several independently versioned services can share one ARM provider string, as
Compute subservices share `Microsoft.Compute`.

The API should still avoid duplicate resources caused by versioning internals re-applying decorators on projected or realm-copied types.

## Output shape

The API should return an object that makes the provider dimension explicit. Version-specific views can be produced by passing version-projected programs to the same resolver, or by a helper that does that projection for callers. The exact type names can change during implementation, but the contract should include the following concepts:

```ts
interface ArmResourcesResolutionResult {
  providers: ResolvedProvider[];
}

interface ResolvedProvider {
  namespace: string;
  resources: ResolvedResource[];
  providerOperations: ArmResourceOperation[];
}

interface ResolvedResource {
  type: Model;
  kind: "Tracked" | "Proxy";
  providerNamespace: string;
  resourceType: ResourceType;
  resourceName: string;
  resourceInstancePath: string;
  operations: ArmResolvedOperationsForResource;
  parent?: ResolvedResourceReference;
  scope?: ArmResourceScope;
  singleton?: SingletonResourceInfo;
}

interface ResourceType {
  provider: string;
  types: string[];
}

type ArmResourceScope =
  | "Tenant"
  | "Subscription"
  | "ResourceGroup"
  | "ManagementGroup"
  | "ServiceGroup"
  | "Scope"
  | ResolvedResourceReference;

interface ArmResolvedOperationsForResource {
  lifecycle: ArmResourceLifecycleOperations;
  lists: ArmResourceOperation[];
  actions: ArmResourceOperation[];
}

interface ArmResourceLifecycleOperations {
  read: ArmResourceOperation[];
  createOrUpdate: ArmResourceOperation[];
  update: ArmResourceOperation[];
  delete: ArmResourceOperation[];
  checkExistence: ArmResourceOperation[];
}

interface ArmResourceOperation {
  name: string;
  kind:
    | "read"
    | "createOrUpdate"
    | "update"
    | "delete"
    | "checkExistence"
    | "list"
    | "action"
    | "other";
  operationGroup: string;
  operation: Operation;
  path: string;
  httpOperation: HttpOperation;
  resourceName?: string;
  resourceModelName?: string;
}

interface ResolvedResourceReference {
  providerNamespace: string;
  resourceType: ResourceType;
  resourceName: string;
  resourceInstancePath: string;
  kind: "Tracked" | "Proxy";
}

interface SingletonResourceInfo {
  keyValue: string | string[];
}
```

### `ResolvedResource`

Each `ResolvedResource` describes one concrete ARM resource path in the provider view represented by the input program.

| Property               | Description                                                                                                                                                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`                 | The TypeSpec `Model` that declares or owns the resource. For operation-discovered auxiliary resources, this may be the closest owning resource model.                                                                      |
| `kind`                 | The public resource category. Tracked resources use `Tracked`; proxy, extension, built-in, virtual, custom, generic, external, and synthetic resources use `Proxy`. Broader internal resource categories are not returned. |
| `providerNamespace`    | The ARM provider namespace that owns this resolved resource. For extension resources, this is the extension provider namespace, not necessarily the namespace of the target resource.                                      |
| `resourceType`         | The ARM resource type split into provider and type segments. For `Microsoft.Foo/widgets/extensions`, `provider` is `Microsoft.Foo` and `types` is `["widgets", "extensions"]`.                                             |
| `resourceName`         | The logical resource name used by operation grouping and downstream emitters. This may come from the resource model name, a template-provided `ResourceName`, or operation metadata.                                       |
| `resourceInstancePath` | The canonical instance path for this resource in this version, including scope, provider namespace, type segments, and name segments. List association does not change this identity or the list operation's request path. |
| `operations`           | Resource lifecycle, list, and action operations grouped by operation kind. These are the operations that directly operate on this resource path.                                                                           |
| `parent`               | A reference to the parent resource when this resource is a child resource. The parent should be resolved from the path after the full resource set is known.                                                               |
| `scope`                | The scope where this resource exists. This can be a well-known ARM scope string or a structured reference to another resource used as the extension target.                                                                |
| `singleton`            | Singleton metadata when the resource has a fixed name segment, such as `default`, or a fixed set of allowed singleton names.                                                                                               |

## High-level flow

1. Find the ARM provider namespace with `resolveProviderNamespace(program)`.
2. Return `{}` if no namespace is marked with `@armProviderNamespace`.
3. Read registered ARM resource details from `listArmResources(program)`.
4. Resolve every registered ARM resource detail into one or more concrete resource-path records.
5. Post-process those records to attach `parent` and `scope`.
6. Add provider-level operations and any registered lists or actions that did not match a detected resource.
7. Return the completed `Provider`.

### Step 4: detecting concrete resources from ARM resource details

`listArmResources(program)` returns `ArmResourceDetails` records. Each record has this structure:

> Note: `ArmResourceDetails` is not really a resolved ARM resource detail. It is closer to an `ArmResourceModelDetails` record because it describes a registered TypeSpec resource model before operation paths are resolved into concrete ARM resource instances.

```ts
interface ArmResourceDetails {
  // The TypeSpec resource model name.
  name: string;

  // The resource model category inferred during registration.
  kind: ArmResourceKind;

  // The ARM provider namespace associated with the model.
  armProviderNamespace: string;

  // The key parameter name for the resource name segment, when known.
  keyName?: string;

  // The collection/type segment for this resource model, when known.
  collectionName?: string;

  // The TypeSpec model that declared the resource shape.
  typespecType: Model;

  // The operations currently associated with the model in the older resource-details API.
  operations: ArmResourceOperations;

  // A legacy resource type path derived from one representative operation path, when available.
  resourceTypePath?: string;
}
```

For each ARM resource detail returned by `listArmResources(program)`:

1. Treat the detail as a candidate resource model detail.
2. Find operations registered as `Read`, `CreateOrUpdate`, `Update`, or `Delete` for that resource.
3. Use each of those operation paths as a candidate ARM resource instance path.
   - Do not re-check HTTP verb or response model in the resolver.
   - Protocol and response-model correctness should be handled by linters.
4. Validate and parse each candidate path as an ARM resource instance path.
   - A normal ARM resource instance path must contain a literal `/providers/{providerNamespace}` segment.
   - Providerless paths should be accepted only for known exceptions, such as tenant, subscription, resource group, and explicit generic resource-id parameter paths.
   - List, action, and other non-instance operation paths should not be converted into resource IDs.
5. Group candidate paths by normalized resource identity.
6. Create one concrete `ResolvedResource` record for each group.
   - Operations with the same normalized identity produce one resource with all matching operations attached.
   - Operations with distinct valid identities produce separate resources.
   - A single qualifying lifecycle operation suffices. Prefer the path and naming metadata from `Read` or `CreateOrUpdate` when an `Update` or `Delete` matches an existing identity.
7. Derive resource facts from the grouped instance path.
   - This includes `resourceInstancePath`, `resourceType`, `scope`, resource name parameter or singleton name, `providerNamespace`, parent candidate information, and the canonical grouping key.
   - These facts should come from the canonical instance path, not independently from each operation.
   - Singleton information should be path-based. If the resource name segment in the canonical path is a literal value, that value is the singleton key. If the name segment is a parameter with a closed set of literal values, those values are the singleton keys.
   - The canonical path is also what later steps use to attach remaining operations and resolve parent/scope relationships.
8. Append other lifecycle, list, and action operations to the detected resource.
   - Append lifecycle operations when the operation's normalized instance path matches the detected resource identity.
   - Append list operations using the list association rules below. Lists never create resource identities.
   - Append action operations when the operation's normalized path is under the detected resource instance path.
   - Keep protocol correctness as linting, not detection. The expected HTTP verb for each lifecycle kind should be enforced by a linter, not by the resolver.
   - Preserve unmatched registered lists and actions in `providerOperations` with their registered operation kind and resource metadata. Do not also include operations that attached to a resource.
9. A list, action, or check-existence operation alone does not establish an instance identity.

#### List operation association

Resolve list associations independently for every detected identity of the registered resource model:

1. A nonempty explicit resource name supplied through `@armResourceList` or an operation template selects identities with that logical name, regardless of scope. This overrides automatic path matching; an unmatched explicit name does not fall back to a path match. Empty or omitted name parameters retain automatic matching.
2. Without an explicit name, every resource kind accepts its immediate parent collection: the normalized identity path with only its final resource-name segment removed. An ancestor collection does not match a deeper child or auxiliary resource.
3. Resource-group-scoped tracked resources additionally accept the corresponding subscription collection, formed by removing the resource-group scope segment from their parent collection path. This preserves the concrete provider, complete resource-type path, and any parent identities. Matching only the final type segment is insufficient. Other resource kinds do not automatically match across scopes.
4. Attach the list to every matching identity, including equivalent-path records produced by mixed standard and legacy templates. This does not merge identities with different logical names.
5. Preserve unmatched registered lists in `providerOperations`, once per operation, with their list metadata. A matched list does not also appear as a provider operation.

Extension resource occurrences at tenant, subscription, resource group, management group, service group, and external-resource scopes each match their own parent collections. Provider/type suffix equality alone does not associate lists across extension targets or scopes. Variable providers or resource-type segments cannot establish concrete cross-scope matches; supported generic parent paths and explicit-name overrides do not require guessing a concrete resource type.

These rules use structural metadata and original logical names before consumer naming callbacks run. Names used for grouping never change HTTP paths or ARM resource types.

#### Normalized resource identity comparison

Whenever the resolver compares resource paths or resource identities, it should use a normalized comparison:

1. Provider namespace is compared case-insensitively.
2. Resource type segments are compared case-insensitively.
3. Literal path segments are compared case-insensitively.
4. Variable path segments are compared by position only; the parameter name is ignored.
   - `{subscriptionId}` and `{subscription}` are equivalent.
   - `{resourceGroupName}` and `{rgName}` are equivalent.
5. Path structure must still match. A variable segment is not equivalent to a literal segment unless the design explicitly treats the literal as a singleton value.
6. The resolver should keep one canonical display path in the output, but use normalized identity for matching and grouping.

One ARM resource detail can produce more than one `ResolvedResource` when its `Read` or `CreateOrUpdate` operations resolve to different paths or scopes.

### Step 5: attaching parent and scope information

After all `ResolvedResource` records are created:

1. Find each resource's parent by comparing its resource type segments with the other resolved resources.
2. If a parent path is implied by the resource type but no matching resource exists, skip the parent instead of synthesizing an empty parent resource.
3. Determine the resource scope from the path prefix before the last `/providers` segment.
4. Use well-known scope names for tenant, subscription, resource group, management group, and generic scope paths.
5. For extension resources whose target is another concrete resource, attach a structured resource reference as the scope.
6. Let child resources inherit scope from their parent when appropriate.
