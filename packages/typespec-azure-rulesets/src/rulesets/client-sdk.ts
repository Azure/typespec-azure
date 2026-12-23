import type { LinterRuleSet } from "@typespec/compiler";

// Rules that apply to specs configured to emit a client SDK. Enable by extending
// "@azure-tools/typespec-azure-rulesets/client-sdk" in tspconfig.yaml.
export default {
  enable: {
    "@azure-tools/typespec-client-generator-core/no-get-lro": false,
    "@azure-tools/typespec-client-generator-core/unsupported-scope": true,
    "@azure-tools/typespec-client-generator-core/csharp-no-url-suffix": true,
    "@azure-tools/typespec-client-generator-core/csharp-no-reserved-names": false,
    "@azure-tools/typespec-client-generator-core/csharp-no-banned-suffix": false,
    "@azure-tools/typespec-client-generator-core/csharp-timestamp-suffix": false,
    "@azure-tools/typespec-client-generator-core/csharp-name-availability": false,
    "@azure-tools/typespec-client-generator-core/csharp-use-bool-prefix": false,
    "@azure-tools/typespec-client-generator-core/use-union-hierarchy": true,
    "@azure-tools/typespec-client-generator-core/get-operation-name": false,
    "@azure-tools/typespec-client-generator-core/no-operation-group-name-conflict": false,
    "@azure-tools/typespec-client-generator-core/no-repeated-client-name": false,
    "@azure-tools/typespec-client-generator-core/use-correct-verb": false,
    "@azure-tools/typespec-client-generator-core/use-valid-client-lro-result": true,
  },
  disable: {
    "@azure-tools/typespec-client-generator-core/csharp-use-standard-acronyms":
      "Disabled until the C# emitter handles standard acronym casing.",
  },
} satisfies LinterRuleSet;
