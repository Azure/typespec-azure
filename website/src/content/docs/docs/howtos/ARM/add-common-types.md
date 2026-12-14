---
title: Adding Common Types to Azure Resource Manager (ARM)
---

Common types are reusable definitions shared across ARM service specifications. This guide explains how to contribute common-type definitions and their OpenAPI references to the ARM library.

The TypeSpec common-types files are located in the [typespec-azure repository](https://github.com/Azure/typespec-azure/tree/main/packages/typespec-azure-resource-manager/lib/common-types). The generated Swagger files can be found in the [common-types/openapi directory](https://github.com/Azure/typespec-azure/tree/main/packages/samples/common-types/openapi).

There are two main approaches to editing common types:

1. **Creating a New Version of an Existing Common Type**: This involves updating an existing common type with new versioning information and making necessary changes.
2. **Creating a Completely New Common Type**: This involves defining a new common type from scratch and integrating it into the existing system.

Follow the steps outlined in this guide to ensure that your common types are correctly added and documented.

## Create a New Version of an Existing Common Type

[Pull Request Example](https://github.com/Azure/typespec-azure/pull/1689/files)

Creating a new version of an existing common type mostly involves editing what is already there and adding the new version of the common type.

1. Make all the necessary versioning changes in the common-type file, mostly using `@added(Versions.vX)`, `@removed(Versions.vX)`, and `@typeChangedFrom(Versions.vX, PreviousType)` decorators.
2. Update the common-type-ref file by adding the new version of the common type using the `@@armCommonDefinition` decorator. This needs to be done for all the definitions present in the new version, not only the newly added definitions.
   ```typespec
   @@armCommonDefinition(
     ExtensionResource,
     "ProxyResource",
     Azure.ResourceManager.CommonTypes.Versions.v6
   );
   ```
3. If it is a completely new version, add the version to [versions.tsp](https://github.com/Azure/typespec-azure/blob/main/packages/typespec-azure-resource-manager/lib/common-types/versions.tsp)
4. Generate the Swagger updates from the repository root:
   ```bash
   cd packages/samples
   pnpm regen-common-types
   ```
5. Generate the documentation from the repository root:
   ```bash
   pnpm --filter @azure-tools/typespec-azure-resource-manager regen-docs
   ```

## Create a new common type

[Example of a pull request](https://github.com/Azure/typespec-azure/pull/1505/files)

1. Create a new file in the [common-types folder](https://github.com/Azure/typespec-azure/tree/main/packages/typespec-azure-resource-manager/lib/common-types) with your common type name, e.g., `managed-identity-with-delegation.tsp`.
1. Write the common type in the `managed-identity-with-delegation.tsp` file:
   - Use the `@added(Versions.vX)` decorator in all models to specify in which version the model is added.
1. Create a new reference file in the [common-types folder](https://github.com/Azure/typespec-azure/tree/main/packages/typespec-azure-resource-manager/lib/common-types) with the common type name and the `-ref` suffix, e.g., `managed-identity-with-delegation-ref.tsp`
1. Edit the `-ref` file:
   - Start by importing the common type TypeSpec file.
     ```typespec
     import "./managed-identity-with-delegation.tsp";

     using Azure.ResourceManager.CommonTypes.Private;
     namespace Azure.ResourceManager.CommonTypes;
     ```
   - In the `-ref` file write the reference to all the definitions you just created using the `@@armCommonDefinition` decorator. Expose every version in which the definition is available. Specify the emitted JSON filename when it is not the default `types.json`.

     ```typespec
     @@armCommonDefinition(
       ManagedServiceIdentityWithDelegation,
       "ManagedServiceIdentityWithDelegation",
       Azure.ResourceManager.CommonTypes.Versions.v4,
       "managedidentitywithdelegation.json"
     );
     @@armCommonDefinition(
       ManagedServiceIdentityWithDelegation,
       "ManagedServiceIdentityWithDelegation",
       Azure.ResourceManager.CommonTypes.Versions.v5,
       "managedidentitywithdelegation.json"
     );
     @@armCommonDefinition(
       ManagedServiceIdentityWithDelegation,
       "ManagedServiceIdentityWithDelegation",
       Azure.ResourceManager.CommonTypes.Versions.v6,
       "managedidentitywithdelegation.json"
     );
     ```

1. Import the new `-ref.tsp` file from [common-types.tsp](https://github.com/Azure/typespec-azure/blob/main/packages/typespec-azure-resource-manager/lib/common-types/common-types.tsp)
1. Create an equivalent file of the common type in [samples/common-types/src](https://github.com/Azure/typespec-azure/tree/main/packages/samples/common-types/src) (`managed-identity-with-delegation.tsp`)
1. In that file, import the TypeSpec file you created before: `import "../../node_modules/@azure-tools/typespec-azure-resource-manager/lib/common-types/managed-identity-with-delegation.tsp";`
1. Indicate that you want to emit the common types Swagger by updating [gen.ts](https://github.com/Azure/typespec-azure/blob/main/packages/samples/common-types/gen.ts), adding a line like the following:
   ```ts
   await emitCommonTypesSwagger("managed-identity-with-delegation");
   ```
1. Generate the Swagger updates from the repository root:
   ```bash
   cd packages/samples
   pnpm regen-common-types
   ```
1. Finally, generate the documentation from the repository root:
   ```bash
   pnpm --filter @azure-tools/typespec-azure-resource-manager regen-docs
   ```
