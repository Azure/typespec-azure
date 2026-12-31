import { $lib as AzureCoreLib, $linter as AzureCoreLinter } from "@azure-tools/typespec-azure-core";
import {
  $lib as ResourceManagerLib,
  $linter as ResourceManagerLinter,
} from "@azure-tools/typespec-azure-resource-manager";
import type { LinterDefinition } from "@typespec/compiler";
import { fail, ok, strictEqual } from "node:assert";
import { describe, it } from "vitest";
import { $linter } from "../src/index.js";

interface DependingLinter {
  name: string;
  linter: LinterDefinition;
}

const linters = {
  azureCore: {
    name: AzureCoreLib.name,
    linter: AzureCoreLinter,
  } satisfies DependingLinter,
  resourceManager: {
    name: ResourceManagerLib.name,
    linter: ResourceManagerLinter,
  } satisfies DependingLinter,
};

describe("expect all rules to be defined", () => {
  describe.each([
    ["data-plane", [linters.azureCore]],
    ["resource-manager", [linters.azureCore, linters.resourceManager]],
  ])("%s ruleset", (rulesetName, linters: DependingLinter[]) => {
    it.each(linters)("rules from $name", ({ name, linter }) => {
      const ruleset = $linter.ruleSets?.[rulesetName];
      ok(ruleset);

      const missing = [];
      for (const rule of linter.rules) {
        const fullName = `${name}/${rule.name}` as const;
        if (ruleset.enable?.[fullName] === undefined && ruleset.disable?.[fullName] === undefined) {
          missing.push(fullName);
        }
      }
      if (missing.length === 0) {
        ok(true, "All rules are defined");
      } else {
        const missingRuleList = missing.map((x) => `  ${x}`).join("\n");
        fail(
          `Ruleset '${name}' is missing the follow rules. They need to be explicitly defined in enabled or disabled:\n${missingRuleList}`,
        );
      }
    });
  });

  it("client-sdk configures SDK naming rules", () => {
    const ruleset = $linter.ruleSets?.["client-sdk"];
    ok(ruleset);
    ok(ruleset.enable?.["@azure-tools/typespec-client-generator-core/csharp-no-url-suffix"]);
    strictEqual(
      ruleset.enable?.["@azure-tools/typespec-client-generator-core/csharp-no-banned-suffix"],
      false,
    );
    strictEqual(
      ruleset.enable?.["@azure-tools/typespec-client-generator-core/csharp-timestamp-suffix"],
      false,
    );
    strictEqual(
      ruleset.enable?.["@azure-tools/typespec-client-generator-core/csharp-name-availability"],
      false,
    );
    strictEqual(
      ruleset.enable?.["@azure-tools/typespec-client-generator-core/csharp-use-bool-prefix"],
      false,
    );
    strictEqual(
      ruleset.enable?.["@azure-tools/typespec-client-generator-core/get-operation-name"],
      false,
    );
    strictEqual(
      ruleset.enable?.["@azure-tools/typespec-client-generator-core/use-correct-verb"],
      false,
    );
    strictEqual(
      ruleset.enable?.["@azure-tools/typespec-client-generator-core/use-valid-client-lro-result"],
      true,
    );
    ok(
      ruleset.disable?.["@azure-tools/typespec-client-generator-core/csharp-use-standard-acronyms"],
    );
  });

  it("keeps unified C# suffix guidance opt-in in general presets", () => {
    const ruleName = "@azure-tools/typespec-client-generator-core/csharp-no-banned-suffix";
    strictEqual($linter.ruleSets?.["client-sdk"].enable?.[ruleName], false);
    for (const name of ["data-plane", "resource-manager"]) {
      strictEqual($linter.ruleSets?.[name].enable?.[ruleName], undefined);
      strictEqual($linter.ruleSets?.[name].disable?.[ruleName], undefined);
    }
    for (const ruleset of Object.values($linter.ruleSets ?? {})) {
      for (const name of [
        "csharp-no-operation-suffix",
        "csharp-resource-data-suffix",
        "csharp-no-definition-suffix",
      ]) {
        strictEqual(
          ruleset.enable?.[`@azure-tools/typespec-client-generator-core/${name}`],
          undefined,
        );
        strictEqual(
          ruleset.disable?.[`@azure-tools/typespec-client-generator-core/${name}`],
          undefined,
        );
      }
    }
  });

  it("enables TCGC scope validation only in the client-sdk ruleset", () => {
    const ruleName = "@azure-tools/typespec-client-generator-core/unsupported-scope";
    strictEqual($linter.ruleSets?.["client-sdk"].enable?.[ruleName], true);
    for (const name of ["data-plane", "resource-manager"]) {
      strictEqual($linter.ruleSets?.[name].enable?.[ruleName], undefined);
      strictEqual($linter.ruleSets?.[name].disable?.[ruleName], undefined);
    }
  });

  it("keeps ARM resource metadata name conflict detection opt-in in the central ruleset", () => {
    const ruleName = "@azure-tools/typespec-azure-resource-manager/no-resource-name-conflict";
    strictEqual($linter.ruleSets?.["resource-manager"].enable?.[ruleName], false);
    strictEqual($linter.ruleSets?.["data-plane"].enable?.[ruleName], undefined);
    strictEqual(ResourceManagerLinter.ruleSets?.all.enable?.[ruleName], true);
  });

  it("keeps standard resource path validation opt-in", () => {
    const ruleName = "@azure-tools/typespec-azure-resource-manager/use-standard-resource-path";
    strictEqual(ResourceManagerLinter.ruleSets?.all.enable?.[ruleName], false);
    strictEqual($linter.ruleSets?.["resource-manager"].enable?.[ruleName], false);
    strictEqual($linter.ruleSets?.["data-plane"].enable?.[ruleName], undefined);
  });

  it("keeps provider verb validation opt-in without disabling resource decorator validation", () => {
    const enable = $linter.ruleSets?.["resource-manager"].enable;
    strictEqual(
      enable?.["@azure-tools/typespec-azure-resource-manager/use-provider-operation-verb"],
      false,
    );
    strictEqual(
      enable?.["@azure-tools/typespec-azure-resource-manager/use-operation-decorator"],
      true,
    );
  });

  it("keeps ARM resource list validation opt-in", () => {
    const ruleName = "@azure-tools/typespec-azure-resource-manager/resource-missing-list";
    strictEqual(
      ResourceManagerLinter.rules.filter((rule) => rule.name === "resource-missing-list").length,
      1,
    );
    strictEqual(ResourceManagerLinter.ruleSets?.all.enable?.[ruleName], false);
    strictEqual($linter.ruleSets?.["resource-manager"].enable?.[ruleName], false);
    strictEqual($linter.ruleSets?.["data-plane"].enable?.[ruleName], undefined);
  });

  it("keeps combined SDK naming guidance opt-in", () => {
    const ruleName = "@azure-tools/typespec-client-generator-core/use-correct-verb";
    strictEqual($linter.ruleSets?.["client-sdk"].enable?.[ruleName], false);
    for (const rulesetName of ["data-plane", "resource-manager"]) {
      strictEqual($linter.ruleSets?.[rulesetName].enable?.[ruleName], undefined);
      strictEqual($linter.ruleSets?.[rulesetName].disable?.[ruleName], undefined);
    }
    for (const oldName of ["use-create-for-put", "use-update-for-patch", "use-delete-for-delete"]) {
      for (const ruleset of Object.values($linter.ruleSets ?? {})) {
        strictEqual(
          ruleset.enable?.[`@azure-tools/typespec-client-generator-core/${oldName}`],
          undefined,
        );
        strictEqual(
          ruleset.disable?.[`@azure-tools/typespec-client-generator-core/${oldName}`],
          undefined,
        );
      }
    }
  });

  it("enables the strengthened documentation-required rule without a separate quality rule", () => {
    const ruleName = "@azure-tools/typespec-azure-core/documentation-required";
    for (const rulesetName of ["data-plane", "resource-manager"]) {
      strictEqual($linter.ruleSets?.[rulesetName].enable?.[ruleName], true);
      strictEqual(
        $linter.ruleSets?.[rulesetName].enable?.[
          "@azure-tools/typespec-azure-core/no-uninformative-doc"
        ],
        undefined,
      );
    }
    ok(!AzureCoreLinter.rules.some((rule) => rule.name === "no-uninformative-doc"));
  });

  it("keeps repeated client-name guidance opt-in", () => {
    const ruleName = "@azure-tools/typespec-client-generator-core/no-repeated-client-name";
    for (const rulesetName of ["client-sdk", "data-plane", "resource-manager"]) {
      strictEqual($linter.ruleSets?.[rulesetName].enable?.[ruleName], false);
    }
  });

  it.each(["client-sdk", "data-plane", "resource-manager"])(
    "does not enable reserved C# type-name guidance in %s",
    (rulesetName) => {
      const ruleName = "@azure-tools/typespec-client-generator-core/csharp-no-reserved-names";
      strictEqual(
        $linter.ruleSets?.[rulesetName].enable?.[ruleName],
        rulesetName === "client-sdk" ? false : undefined,
      );
      strictEqual($linter.ruleSets?.[rulesetName].disable?.[ruleName], undefined);
    },
  );

  it("enables consolidated ARM common-types version guidance", () => {
    const ruleset = $linter.ruleSets?.["resource-manager"];
    ok(ruleset);
    ok(ruleset.enable?.["@azure-tools/typespec-azure-resource-manager/arm-common-types-version"]);
    const removedRule =
      "@azure-tools/typespec-azure-resource-manager/use-latest-version-of-common-types";
    strictEqual(ruleset.enable?.[removedRule], undefined);
    strictEqual(ruleset.disable?.[removedRule], undefined);
    ok(
      !ResourceManagerLinter.rules.some(
        (rule) => rule.name === "use-latest-version-of-common-types",
      ),
    );
  });

  it("keeps RPaaS extension-routing guidance opt-in in the general Azure rulesets", () => {
    const ruleName = "@azure-tools/typespec-azure-resource-manager/use-scope-for-extension-routing";
    strictEqual($linter.ruleSets?.["resource-manager"].enable?.[ruleName], false);
    for (const ruleset of Object.values($linter.ruleSets ?? {})) {
      ok(!ruleset.enable?.[ruleName]);
    }
  });

  it("keeps ARM response status guidance opt-in", () => {
    const ruleName = "@azure-tools/typespec-azure-resource-manager/use-standard-response-codes";
    strictEqual($linter.ruleSets?.["resource-manager"].enable?.[ruleName], false);
    strictEqual($linter.ruleSets?.["data-plane"].enable?.[ruleName], undefined);
    strictEqual(
      ResourceManagerLinter.rules.filter((rule) => rule.name === "use-standard-response-codes")
        .length,
      1,
    );
    ok(
      !ResourceManagerLinter.rules.some((rule) => rule.name === "use-standard-get-response-codes"),
    );
    strictEqual(
      $linter.ruleSets?.["resource-manager"].enable?.[
        "@azure-tools/typespec-azure-resource-manager/use-standard-get-response-codes"
      ],
      undefined,
    );
  });

  it("keeps shared ARM standard-error response guidance opt-in", () => {
    const name = "missing-error-response";
    strictEqual(ResourceManagerLinter.rules.filter((rule) => rule.name === name).length, 1);
    strictEqual(
      $linter.ruleSets?.["resource-manager"].enable?.[
        `@azure-tools/typespec-azure-resource-manager/${name}`
      ],
      false,
    );
  });

  it.each(["no-query-in-post", "use-model-request-body"])(
    "enables rolled-out ARM rule %s by default",
    (name) => {
      const ruleName = `@azure-tools/typespec-azure-resource-manager/${name}` as const;
      strictEqual($linter.ruleSets?.["resource-manager"].enable?.[ruleName], true);
      strictEqual($linter.ruleSets?.["data-plane"].enable?.[ruleName], undefined);
    },
  );

  it("keeps redundant summary guidance opt-in", () => {
    const ruleName = "@azure-tools/typespec-azure-core/no-redundant-summary";
    for (const rulesetName of ["data-plane", "resource-manager"]) {
      strictEqual($linter.ruleSets?.[rulesetName].enable?.[ruleName], false);
    }
  });

  it("keeps localized documentation link guidance opt-in", () => {
    const ruleName = "@azure-tools/typespec-azure-core/no-localized-doc-links";
    for (const rulesetName of ["data-plane", "resource-manager"]) {
      strictEqual($linter.ruleSets?.[rulesetName].enable?.[ruleName], false);
    }
  });

  it.each(["data-plane", "resource-manager"])(
    "uses the existing unnamed-types rule for %s response bodies",
    (rulesetName) => {
      const ruleset = $linter.ruleSets?.[rulesetName];
      strictEqual(ruleset?.enable?.["@azure-tools/typespec-azure-core/no-unnamed-types"], true);
      strictEqual(
        ruleset?.enable?.["@azure-tools/typespec-azure-core/no-unnamed-response-bodies"],
        undefined,
      );
      ok(!AzureCoreLinter.rules.some((rule) => rule.name === "no-unnamed-response-bodies"));
    },
  );

  it("keeps Legacy GET LRO guidance opt-in in client-sdk", () => {
    const ruleName = "@azure-tools/typespec-client-generator-core/no-get-lro";
    strictEqual($linter.ruleSets?.["client-sdk"].enable?.[ruleName], false);
    for (const rulesetName of ["resource-manager", "data-plane"]) {
      strictEqual($linter.ruleSets?.[rulesetName].enable?.[ruleName], undefined);
      strictEqual($linter.ruleSets?.[rulesetName].disable?.[ruleName], undefined);
    }
    for (const ruleset of Object.values($linter.ruleSets ?? {})) {
      strictEqual(
        ruleset.enable?.["@azure-tools/typespec-azure-resource-manager/no-get-lro"],
        undefined,
      );
    }
  });

  it("keeps extensible enum default guidance opt-in", () => {
    const ruleName = "@azure-tools/typespec-azure-core/use-known-enum-default";
    for (const rulesetName of ["data-plane", "resource-manager"]) {
      strictEqual($linter.ruleSets?.[rulesetName].enable?.[ruleName], false);
    }
  });

  it("keeps GET and DELETE request body guidance opt-in in both presets", () => {
    const ruleName = "@azure-tools/typespec-azure-core/no-request-body";
    ok(AzureCoreLinter.rules.some((rule) => rule.name === "no-request-body"));
    for (const rulesetName of ["resource-manager", "data-plane"]) {
      strictEqual($linter.ruleSets?.[rulesetName].enable?.[ruleName], false);
      strictEqual(
        $linter.ruleSets?.[rulesetName].enable?.[
          "@azure-tools/typespec-azure-core/rpc-operation-request-body"
        ],
        true,
      );
    }
  });

  it("keeps private endpoint API completeness guidance opt-in", () => {
    const ruleName = "@azure-tools/typespec-azure-resource-manager/private-endpoint-apis-missing";
    strictEqual($linter.ruleSets?.["resource-manager"].enable?.[ruleName], false);
    const rule = ResourceManagerLinter.rules.find(
      (candidate) => candidate.name === "private-endpoint-apis-missing",
    );
    ok(rule);
  });

  it("keeps private link schema guidance opt-in", () => {
    const name = "private-link-resource-schema";
    const ruleName = `@azure-tools/typespec-azure-resource-manager/${name}` as const;
    strictEqual(ResourceManagerLinter.rules.filter((rule) => rule.name === name).length, 1);
    strictEqual(ResourceManagerLinter.ruleSets?.all.enable?.[ruleName], true);
    strictEqual($linter.ruleSets?.["resource-manager"].enable?.[ruleName], false);
  });

  it("keeps missing error decorators in ARM all but out of the recommended preset", () => {
    const ruleName = "@azure-tools/typespec-azure-resource-manager/require-error-decorator";
    strictEqual(ResourceManagerLinter.ruleSets?.all.enable?.[ruleName], true);
    strictEqual($linter.ruleSets?.["resource-manager"].enable?.[ruleName], false);
    strictEqual($linter.ruleSets?.["data-plane"].enable?.[ruleName], undefined);
  });

  it("keeps the combined ARM polling metadata rule disabled in the central ruleset", () => {
    const name = "lro-missing-polling-metadata";
    strictEqual(ResourceManagerLinter.rules.filter((rule) => rule.name === name).length, 1);
    strictEqual(
      $linter.ruleSets?.["resource-manager"].enable?.[
        `@azure-tools/typespec-azure-resource-manager/${name}`
      ],
      false,
    );
  });

  it("keeps combined ARM collection guidance opt-in and retires the old rule", () => {
    const name = "list-response-envelope";
    const fullName = `@azure-tools/typespec-azure-resource-manager/${name}` as const;
    const retired = "@azure-tools/typespec-azure-resource-manager/list-operation-missing-pageable";
    strictEqual(ResourceManagerLinter.rules.filter((rule) => rule.name === name).length, 1);
    strictEqual(ResourceManagerLinter.ruleSets?.all.enable?.[fullName], true);
    strictEqual($linter.ruleSets?.["resource-manager"].enable?.[fullName], false);
    ok(
      !ResourceManagerLinter.rules.some((rule) => rule.name === "list-operation-missing-pageable"),
    );
    strictEqual($linter.ruleSets?.["resource-manager"].enable?.[retired], undefined);
  });

  it("keeps ARM resource-group path guidance opt-in", () => {
    const ruleName = "@azure-tools/typespec-azure-resource-manager/use-scope-path-standard-name";
    strictEqual($linter.ruleSets?.["resource-manager"].enable?.[ruleName], false);
    strictEqual($linter.ruleSets?.["data-plane"].enable?.[ruleName], undefined);
  });

  it("keeps required tracked-resource operations opt-in", () => {
    const ruleName =
      "@azure-tools/typespec-azure-resource-manager/tracked-resource-required-operations";
    strictEqual(ResourceManagerLinter.ruleSets?.all.enable?.[ruleName], false);
    strictEqual($linter.ruleSets?.["resource-manager"].enable?.[ruleName], false);
    strictEqual($linter.ruleSets?.["data-plane"].enable?.[ruleName], undefined);
  });

  it("keeps ARM PATCH body safety guidance opt-in in the resource-manager preset", () => {
    const name = "no-unsafe-patch-body-properties";
    const ruleName = `@azure-tools/typespec-azure-resource-manager/${name}` as const;
    strictEqual(ResourceManagerLinter.rules.filter((rule) => rule.name === name).length, 1);
    strictEqual(ResourceManagerLinter.ruleSets?.all.enable?.[ruleName], true);
    strictEqual($linter.ruleSets?.["resource-manager"].enable?.[ruleName], false);
    strictEqual($linter.ruleSets?.["data-plane"].enable?.[ruleName], undefined);
  });
});
