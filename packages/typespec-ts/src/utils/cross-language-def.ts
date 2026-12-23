// Copyright (c) Microsoft Corporation.
// Licensed under the MIT License.

import { UsageFlags } from "@azure-tools/typespec-client-generator-core";
import { transformModularEmitterOptions } from "../modular/build-modular-options.js";
import type { SdkContext } from "./interfaces.js";
import { NameType, normalizeName } from "./name-utils.js";
import { getPublicMethodHierarchiesMap } from "./operation-util.js";

export function generateCrossLanguageDefinitionFile(dpgContext: SdkContext): {
  CrossLanguagePackageId: string;
  CrossLanguageDefinitionId: Record<string, string>;
} {
  const modularSourcesRoot = dpgContext.generationPathDetail?.sourcesDir ?? "src";
  const emitterOptions = transformModularEmitterOptions(dpgContext, modularSourcesRoot, {
    casing: "camel",
  });
  const packageName = emitterOptions.options?.packageDetails?.name ?? "package-name";
  const CrossLanguageDefinitionId: Record<string, string> = {};

  for (const model of dpgContext.sdkPackage.models) {
    if (model.access === "internal") {
      continue;
    }
    CrossLanguageDefinitionId[`${packageName}!${model.name}:interface`] =
      model.crossLanguageDefinitionId;
  }
  for (const enm of dpgContext.sdkPackage.enums) {
    const isApiVersionEnum = enm.usage === UsageFlags.ApiVersionEnum;
    // Skip api version enum for multi-service scenarios since each service may have different versions
    if (dpgContext.emitterOptions?.isMultiService && isApiVersionEnum) {
      continue;
    }
    if (enm.access === "internal" && !isApiVersionEnum) {
      continue;
    }
    CrossLanguageDefinitionId[`${packageName}!Known${enm.name}:enum`] =
      enm.crossLanguageDefinitionId;
  }
  for (const union of dpgContext.sdkPackage.unions) {
    if (union.access === "internal") {
      continue;
    }
    CrossLanguageDefinitionId[`${packageName}!${union.name}:type`] =
      union.crossLanguageDefinitionId;
  }

  for (const subClient of dpgContext.sdkPackage.clients) {
    const clientName = emitterOptions.options?.typespecTitleMap?.[subClient.name] ?? subClient.name;
    const methodMap = getPublicMethodHierarchiesMap(dpgContext, subClient);
    for (const [prefixKey, operations] of methodMap) {
      const prefixes = prefixKey.split("/");
      if (prefixKey === "") {
        for (const operation of operations) {
          const { name } = operation;
          const operationName = `${packageName}!${clientName}#${name}:member(1)`;
          CrossLanguageDefinitionId[operationName] = operation.crossLanguageDefinitionId;
        }
      } else {
        // e,g., @azure/ai-client!ConnectionsOperations#getConnectionWithSecrets:member": "Azure.AI.Projects.Connections.getConnectionWithSecrets"
        const propertyType = `${normalizeName(prefixes[0] ?? "", NameType.OperationGroup)}Operations`;
        for (const operation of operations) {
          const { name } = operation;
          const operationName = `${packageName}!${propertyType}#${name}:member`;
          CrossLanguageDefinitionId[operationName] = operation.crossLanguageDefinitionId;
        }
      }
    }
  }

  return {
    CrossLanguagePackageId: dpgContext.sdkPackage.crossLanguagePackageId,
    CrossLanguageDefinitionId,
  };
}
