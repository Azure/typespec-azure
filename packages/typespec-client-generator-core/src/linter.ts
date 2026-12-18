import { defineLinter } from "@typespec/compiler";
import { csharpNameAvailabilityRule } from "./rules/csharp-name-availability.js";
import { csharpNoBannedSuffixRule } from "./rules/csharp-no-banned-suffix.js";
import { csharpNoReservedNamesRule } from "./rules/csharp-no-reserved-names.js";
import { csharpNoUrlSuffixRule } from "./rules/csharp-no-url-suffix.js";
import { csharpTimestampSuffixRule } from "./rules/csharp-timestamp-suffix.js";
import { csharpUseBoolPrefixRule } from "./rules/csharp-use-bool-prefix.js";
import { csharpUseStandardAcronymsRule } from "./rules/csharp-use-standard-acronyms.js";
import { getOperationNameRule } from "./rules/get-operation-name.rule.js";
import { noGetLroRule } from "./rules/no-get-lro.js";
import { noOperationGroupNameConflictRule } from "./rules/no-operation-group-name-conflict.rule.js";
import { noRepeatedClientNameRule } from "./rules/no-repeated-client-name.js";
import { propertyNameConflictRule } from "./rules/property-name-conflict.rule.js";
import { requireClientSuffixRule } from "./rules/require-client-suffix.rule.js";
import { unsupportedScopeRule } from "./rules/unsupported-scope.js";
import { useCorrectVerbRule } from "./rules/use-correct-verb.js";
import { useUnionHierarchyRule } from "./rules/use-union-hierarchy.js";
import { useValidClientLroResultRule } from "./rules/use-valid-client-lro-result.js";

const rules = [
  useCorrectVerbRule,
  requireClientSuffixRule,
  propertyNameConflictRule,
  csharpNoUrlSuffixRule,
  csharpNoReservedNamesRule,
  csharpNoBannedSuffixRule,
  csharpTimestampSuffixRule,
  csharpNameAvailabilityRule,
  csharpUseStandardAcronymsRule,
  getOperationNameRule,
  noOperationGroupNameConflictRule,
  useUnionHierarchyRule,
  useValidClientLroResultRule,
  noRepeatedClientNameRule,
  csharpUseBoolPrefixRule,
  noGetLroRule,
  unsupportedScopeRule,
];

const csharpRules = [
  propertyNameConflictRule,
  csharpNoUrlSuffixRule,
  csharpNoReservedNamesRule,
  csharpNoBannedSuffixRule,
  csharpNameAvailabilityRule,
  csharpTimestampSuffixRule,
  csharpUseBoolPrefixRule,
  csharpUseStandardAcronymsRule,
];

export const $linter = defineLinter({
  rules,
  ruleSets: {
    all: {
      enable: Object.fromEntries(
        rules.map((rule) => [
          `@azure-tools/typespec-client-generator-core/${rule.name}`,
          rule !== csharpNoReservedNamesRule,
        ]),
      ),
    },
    "best-practices:csharp": {
      enable: {
        ...Object.fromEntries(
          csharpRules.map((rule) => [
            `@azure-tools/typespec-client-generator-core/${rule.name}`,
            true,
          ]),
        ),
      },
    },
  },
});
