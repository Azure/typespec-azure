import type { SdkCredentialType } from "@azure-tools/typespec-client-generator-core";

import { useDependencies } from "../../framework/hooks/use-dependencies.js";
import { resolveReference } from "../../framework/reference.js";

export function getCredentialExpression(type: SdkCredentialType): string {
  const dependencies = useDependencies();
  switch (type.scheme.type) {
    case "apiKey":
    case "http":
      return resolveReference(dependencies.KeyCredential);
    case "oauth2":
    case "openIdConnect":
      return resolveReference(dependencies.TokenCredential);
    default:
      // TODO: Add diagnostics about unknown credential type
      return "any";
  }
}
