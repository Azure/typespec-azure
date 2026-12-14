---
title: 2. Defining the Service
description: Defining the ARM service
llmstxt: true
---

To define an Azure Resource Manager service, the first thing you will need to do is define the service namespace and decorate it with the `service` and `armProviderNamespace` decorators:

```typespec tryit="{"emit": ["@azure-tools/typespec-autorest"]}"
@armProviderNamespace
@service(#{ title: "<service name>" })
namespace <mynamespace>;
```

For example:

```typespec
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
```

`@versioned` selects the API versions emitted for your service. Give each enum member its actual API-version string. `@armCommonTypesVersion` independently selects the ARM `common-types` definitions used by that API version; change it if your service requires a different common-types version.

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
