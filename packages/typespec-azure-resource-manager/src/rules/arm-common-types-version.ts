import { createHttpRule } from "@azure-tools/typespec-azure-core";
import { fileRef } from "@typespec/compiler";
import { getVersion } from "@typespec/versioning";
import { getArmProviderNamespace } from "../namespace.js";

/**
 * The @armCommonTypesVersion decorator should be used to set the ARM
 * common-types version used by the service.
 */
export const armCommonTypesVersionRule = createHttpRule({
  name: "arm-common-types-version",
  docs: fileRef.fromPackageRoot("src/rules/arm-common-types-version.md"),
  severity: "warning",
  description: "Specify the ARM common-types version using @armCommonTypesVersion.",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/arm-common-types-version",
  messages: {
    default:
      "Specify the ARM common-types version using the @armCommonTypesVersion decorator on the service namespace or on each version of the service version enum.",
  },
  create(context) {
    return {
      httpService: (service) => {
        const program = context.program;
        if (!getArmProviderNamespace(program, service.namespace)) {
          return;
        }

        const versionMap = getVersion(program, service.namespace);
        // If the namespace is versioned and not all versions have the
        // common-types version and if the service namespace doesn't have a
        // common-types version, raise a diagnostic.
        if (
          !(
            versionMap &&
            versionMap
              .getVersions()
              .every(
                (version) =>
                  !!version.enumMember.decorators.find(
                    (x) => x.definition?.name === "@armCommonTypesVersion",
                  ),
              )
          ) &&
          !service.namespace.decorators.find((x) => x.definition?.name === "@armCommonTypesVersion")
        ) {
          context.reportDiagnostic({
            target: service.namespace,
          });
        }
      },
    };
  },
});
