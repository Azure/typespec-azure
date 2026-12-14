---
title: 6. Complete Example and Generate OpenApi 2.0 spec
description: Complete ARM example
llmstxt: true
---

To generate an OpenAPI v2 (Swagger) specification from the service definition, run the following command inside of the project folder:

```
tsp compile . --emit @azure-tools/typespec-autorest
```

The emitter writes `openapi.json` beneath its output directory, normally `tsp-output/@azure-tools/typespec-autorest/`. The `output-file` setting in your generated `tspconfig.yaml` determines the remaining resource-manager and API-version subfolders.

You can learn more about the `typespec-autorest` emitter and its options by reading its [README.md](https://github.com/Azure/typespec-azure/blob/main/packages/typespec-autorest/README.md).

## A Complete Example

Here's a complete example `main.tsp` file based on all of the snippets in this README:

```typespec
import "@typespec/rest";
import "@typespec/versioning";
import "@azure-tools/typespec-azure-core";
import "@azure-tools/typespec-azure-resource-manager";

using Http;
using Rest;
using Versioning;
using Azure.Core;
using Azure.ResourceManager;

/** Contoso Resource Provider management API */
@armProviderNamespace
@service(#{ title: "Contoso User Service" })
@versioned(Versions)
namespace Contoso.Users;

/** The supported API versions. */
enum Versions {
  /** The 2025-01-01 API version. */
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v2025_01_01: "2025-01-01",
}

interface Operations extends Azure.ResourceManager.Operations {}

/** The resource provisioning state. */
@lroStatus
union ProvisioningState {
  ResourceProvisioningState,

  /** The resource is being provisioned. */
  Provisioning: "Provisioning",

  /** The resource is being updated. */
  Updating: "Updating",

  /** The resource is being deleted. */
  Deleting: "Deleting",

  /** The resource provisioning request has been accepted. */
  Accepted: "Accepted",

  string,
}

/** The properties of User Resource */
model UserProperties {
  /** The user's full name */
  fullName: string;

  /** The user's email address */
  emailAddress: string;

  /** The status of the last operation */
  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

/** A User Resource */
model User is TrackedResource<UserProperties> {
  ...ResourceNameParameter<User>;
}

/** The details of a user notification */
model NotificationDetails {
  /** The notification message */
  message: string;

  /** If true, the notification is urgent */
  urgent: boolean;
}

@armResourceOperations
interface Users {
  get is ArmResourceRead<User>;
  create is ArmResourceCreateOrReplaceAsync<User>;
  update is ArmCustomPatchSync<
    User,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<User, UserProperties>
  >;
  delete is ArmResourceDeleteSync<User>;
  listByResourceGroup is ArmResourceListByParent<User>;
  listBySubscription is ArmListBySubscription<User>;
  /** Send a notification to the user */
  @action("notify")
  notifyUser is ArmResourceActionNoContentSync<User, NotificationDetails>;
}

/** An address resource belonging to a user resource */
@parentResource(User)
model Address is ProxyResource<AddressProperties> {
  ...ResourceNameParameter<Address>;
}

/** The properties of Address */
model AddressProperties {
  /** The street address */
  streetAddress: string;

  /** The city of the address */
  city: string;

  /** The state of the address */
  state: string;

  /** The zip code of the address */
  zip: int32;

  /** The status of the last operation */
  @visibility(Lifecycle.Read)
  provisioningState?: ProvisioningState;
}

@armResourceOperations
interface Addresses {
  get is ArmResourceRead<Address>;
  create is ArmResourceCreateOrReplaceSync<Address>;
  update is ArmCustomPatchSync<
    Address,
    Azure.ResourceManager.Foundations.ResourceUpdateModel<Address, AddressProperties>
  >;
  delete is ArmResourceDeleteSync<Address>;
  listByParent is ArmResourceListByParent<Address>;
  checkGlobalName is checkGlobalNameAvailability;
}
```
