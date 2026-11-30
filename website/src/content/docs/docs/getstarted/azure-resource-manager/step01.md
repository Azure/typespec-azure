---
title: 2. Defining the Service
description: Defining the ARM service
llmstxt: true
---

To define an Azure Resource Manager service, the first thing you will need to do is define the service namespace and decorate it with the `service` and `armProviderNamespace` decorators:

```typespec
@armProviderNamespace
@service(#{ title: "Contoso User Service" })
namespace Contoso.Users;
```

For example:

```typespec
@armProviderNamespace
@service(#{ title: "Contoso User Service" })
@versioned(Versions)
namespace Contoso.Users;

/** The service API versions. */
enum Versions {
  @armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
  v1: "2026-01-01",
}
```

`@versioned` associates the service with its API versions. Select an ARM common-types version explicitly with `@armCommonTypesVersion` on each version member, or on the service namespace when every version uses the same common types. Choose the version your contract requires; the latest common-types version is not mandatory. See [Versioning](../../howtos/ARM/versioning.md) for evolving this service.

## The `using` keyword

Just after the `namespace` declaration, you will also need to include a few `using` statements to pull in symbols from the namespaces of libraries you will for your specification.

For example, these lines pull in symbols from the `@typespec/rest` and `@azure-tools/typespec-azure-resource-manager`:

```
using Http;
using Rest;
using Azure.ResourceManager;
```

## The `operations` interface

All Resource Providers are required to provide operations that list the available operations for their resources. If you are using ProviderHub (RPaaS: RP as a Service), this functionality can be provided for you, but you will still need to include these operations in your api description. You can include these operations in your API description automatically using the following code:

```typespec
interface Operations extends Azure.ResourceManager.Operations {}
```
