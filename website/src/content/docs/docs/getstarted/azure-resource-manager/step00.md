---
title: 1. Installing Tools
description: Creating an ARM service
llmstxt: true
---

## Installing IDE Tools

If you use Visual Studio or Visual Studio code, the TypeSpec extensions are an important tool in providing a first class experience for writing, editing, and reviewing TypeSpec. See [Installing the VS and VS Code Extensions](https://typespec.io/docs#install-the-vs-and-vscode-extensions) for details.

## Creating a Service

First follow [Creating a project](../createproject.md) to initialize an Azure Resource Manager service project and install its dependencies. Choose the standalone ARM template for a project outside the `azure-rest-api-specs` repository.

Start your service definition in `main.tsp` with these library imports:

```typespec
import "@typespec/rest";
import "@typespec/versioning";
import "@azure-tools/typespec-azure-core";
import "@azure-tools/typespec-azure-resource-manager";
```

These lines import the libraries you will need to build your first service.

**Add the following lines** to bring the models, operations, and decorators you will need into the specification:

```typespec
using Http;
using Rest;
using Versioning;
using Azure.ResourceManager;
```
