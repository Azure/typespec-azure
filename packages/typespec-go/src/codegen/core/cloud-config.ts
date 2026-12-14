/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as go from "../../codemodel/index.js";
import * as helpers from "./helpers.js";

/**
 * generates the contents for the cloud_config.go file.
 * if cloud config info isn't required, the empty string is returned.
 *
 * @param module the module for which to generate the file
 * @returns the text for the file or the empty string
 */
export function generateCloudConfig(module: go.Module): string {
  if (!module.cloudConfig) {
    return "";
  }

  let cloudConfig = helpers.contentPreamble(module);
  cloudConfig += 'import "github.com/Azure/azure-sdk-for-go/sdk/azcore/cloud"\n\n';

  cloudConfig +=
    "// ServiceName is the [cloud.ServiceName] for this module, used to identify the respective [cloud.ServiceConfiguration].\n";
  cloudConfig += `const ServiceName cloud.ServiceName = "${module.cloudConfig.serviceName}"\n\n`;

  const customClouds = new Array<{ varName: string; entry: go.ServiceConfiguration }>();
  const wellKnownClouds = new Array<{
    cloudName: go.WellKnownCloudName;
    entry: go.ServiceConfiguration;
  }>();
  for (const entry of module.cloudConfig.configurations) {
    if (entry.target.kind === "wellKnown") {
      wellKnownClouds.push({ cloudName: entry.target.cloudName, entry });
    } else {
      customClouds.push({ varName: entry.target.exportedVarName, entry });
    }
  }

  const indent = new helpers.Indentation();
  for (const { varName, entry } of customClouds.sort((a, b) => a.varName.localeCompare(b.varName))) {
    cloudConfig += `// ${varName} is the [cloud.Configuration] for the "${entry.name}" service configuration.\n`;
    cloudConfig += `var ${varName} = cloud.Configuration{\n`;
    cloudConfig += `${indent.get()}Services: map[cloud.ServiceName]cloud.ServiceConfiguration{\n`;
    cloudConfig += `${indent.push().get()}ServiceName: {\n`;
    cloudConfig += `${indent.push().get()}Audience: ${JSON.stringify(entry.audience)},\n`;
    if (entry.endpoint !== undefined) {
      cloudConfig += `${indent.get()}Endpoint: ${JSON.stringify(entry.endpoint)},\n`;
    }
    cloudConfig += `${indent.pop().get()}},\n`;
    cloudConfig += `${indent.pop().get()}},\n`;
    cloudConfig += `}\n\n`;
  }

  if (wellKnownClouds.length > 0) {
    cloudConfig += `func init() {\n`;
    for (const { cloudName, entry } of wellKnownClouds.sort((a, b) =>
      a.cloudName.localeCompare(b.cloudName),
    )) {
      cloudConfig += `${indent.get()}cloud.${cloudName}.Services[ServiceName] = cloud.ServiceConfiguration{\n`;
      cloudConfig += `${indent.push().get()}Audience: ${JSON.stringify(entry.audience)},\n`;
      if (entry.endpoint !== undefined) {
        cloudConfig += `${indent.get()}Endpoint: ${JSON.stringify(entry.endpoint)},\n`;
      }
      cloudConfig += `${indent.pop().get()}}\n`;
    }
    cloudConfig += `}\n\n`;
  }

  return cloudConfig;
}