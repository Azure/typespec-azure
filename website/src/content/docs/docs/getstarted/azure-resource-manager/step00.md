---
title: 1. Installing Tools
description: Creating an ARM service
llmstxt: true
---

## Installing IDE Tools

If you use Visual Studio or Visual Studio code, the TypeSpec extensions are an important tool in providing a first class experience for writing, editing, and reviewing TypeSpec. See [Installing the VS and VS Code Extensions](https://typespec.io/docs#install-the-vs-and-vscode-extensions) for details.

## Creating a Service

First, [create a TypeSpec project](../createproject.md) and select the **standalone Azure Resource Manager Service Project** template for a local project, or the ARM template for `azure-rest-api-specs` when contributing there. Install the project dependencies with `tsp install` for a standalone project, or `npm ci` in `azure-rest-api-specs`.

The Azure Resource Manager Service Project will create a very basic TypeSpec file in `main.tsp`:

```typespec
import "@typespec/rest";
import "@typespec/versioning";
import "@azure-tools/typespec-autorest";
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
