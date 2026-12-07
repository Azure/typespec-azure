---
title: 2. Defining the Service
description: Defining the ARM service
llmstxt: true
---

To define an Azure Resource Manager service, the first thing you will need to do is define the service namespace and decorate it with the `service` and `armProviderNamespace` decorators:

```typespec tryit="{"emit": ["@azure-tools/typespec-autorest"]}"
@armProviderNamespace
@service(#{ title: "Contoso User Service" })
namespace Contoso.Users;
```

For example:

```typespec
@armProviderNamespace
@service(#{ title: "Contoso User Service" })
@versioned(Versions)
@armCommonTypesVersion(Azure.ResourceManager.CommonTypes.Versions.v5)
namespace Contoso.Users;

/** Supported API versions. */
enum Versions {
  /** Initial API version. */
  v1: "2025-01-01",
}
```

`@versioned(Versions)` connects the service to its API-version enum. Give each version an ARM date value, list versions in increasing date order, and use a different date for every version. See [Versioning](../../howtos/ARM/versioning.md) when adding later versions.

If you need to use a different version of the ARM `common-types` definitions in your emitted Swagger files, change the `@armCommonTypesVersion` decorator to the version that you require. Select a version explicitly; it does not have to be the latest version. A namespace-level selection applies to all service versions unless overridden on individual version enum members.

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
