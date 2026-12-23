---
title: Creating Linter Rules
---

This guide covers the full lifecycle of adding a TypeSpec linter rule for Azure
libraries in `typespec-azure`. It is written for both human developers and AI
coding agents that need a repeatable, end-to-end workflow.

## Overview

Linter rules enforce Azure API design guidelines on TypeSpec specifications.
Rules live in one of these packages:

| Package path                               | Scope                             | npm name                                       |
| ------------------------------------------ | --------------------------------- | ---------------------------------------------- |
| `packages/typespec-client-generator-core`  | Client SDK generation rules       | `@azure-tools/typespec-client-generator-core`  |
| `packages/typespec-azure-core`             | Data-plane and shared Azure rules | `@azure-tools/typespec-azure-core`             |
| `packages/typespec-azure-resource-manager` | ARM-specific rules                | `@azure-tools/typespec-azure-resource-manager` |

### Where to put your rule

- **`typespec-client-generator-core`** — Rules that pertain to decorators in `typespec-client-generator-core`, or are only about client SDK generation
- **`typespec-azure-resource-manager`** — Rules specific to ARM APIs
- **`typespec-azure-core`** — Rules that apply to both data-plane and ARM APIs, or only to data-plane APIs

### Ruleset registration

- Rules that apply to ARM APIs → add to `resource-manager` ruleset
- Rules that apply to data-plane APIs → add to `data-plane` ruleset
- Rules can be in both rulesets if they apply to both

A complete rule usually touches **7+ files across 3+ packages**:

1. Rule implementation in `packages/<pkg>/src/rules/<rule-name>.ts`
2. Linter registration in `packages/<pkg>/src/linter.ts`
3. Tests in `packages/<pkg>/test/rules/<rule-name>.test.ts`
4. Ruleset registration in `packages/typespec-azure-rulesets`
5. Rule documentation in `packages/<pkg>/src/rules/<rule-name>.md` (referenced from the rule via `docs`)
6. Regenerated reference docs
7. A changeset in `.chronus/changes/`

:::note
For new rules, assume the work is not finished until the rule compiles, tests
pass, docs are regenerated, `pnpm validate:pr` passes, and the PR survives the
external integration run against `Azure/azure-rest-api-specs`.
:::

## Prerequisites

Before you start:

- Install **Node.js 22+**
- Enable **pnpm via corepack**
- Clone the repo **with submodules**
- Install dependencies with `pnpm install`

```bash
corepack enable
git clone --recurse-submodules https://github.com/Azure/typespec-azure.git
cd typespec-azure
pnpm install
```

## Step-by-Step Process

### Step 1: Plan the Rule

Decide the rule metadata before touching code:

| Decision            | What to choose                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------- |
| Package             | `typespec-client-generator-core`, `typespec-azure-core`, or `typespec-azure-resource-manager` |
| Rule name           | Follow the rule naming guidelines below                                                       |
| Target ruleset(s)   | Data-plane, resource-manager, or both                                                         |
| Enabled by default? | `true` or `false`                                                                             |

All linter rules use `warning` severity. This is not configurable.

#### Rule Naming Guidelines

- Use kebab-case (lowercase letters, numbers, hyphens only)
- DO NOT include the package name in the rule ID — the package is already part of
  the fully-qualified diagnostic code (e.g.,
  `@azure-tools/typespec-azure-core/no-nullable`, not
  `@azure-tools/typespec-azure-core/azure-core-no-nullable`)
- Use `no-<thing>` when the rule bans a construct or usage (e.g.,
  `no-nullable`, `no-enum`, `no-format`)
- Use `use-<preferred-thing>` when the rule points users toward a standard or
  preferred pattern (e.g., `use-standard-operations`, `use-extensible-enum`)
- Keep names short and concise — prefer `no-enum` over
  `no-enum-type-usage`

Also review existing rules in `packages/<pkg>/src/rules/` to match local
patterns for naming, visitors, diagnostics, and fixes.

:::note
AI agents should explicitly record the intended package, rule name, ruleset
entry, and whether the rule is enabled by default before scaffolding.
Severity does not need planning because all linter rules use `warning`.
That prevents follow-up churn across `linter.ts`, tests, and rulesets.
:::

### Step 2: Scaffold the Files

Use the repo scaffold command:

<!-- prettier-ignore -->
```bash
pnpm create:linter-rule <rule-name> --package <azure-core|azure-resource-manager|client-generator-core> --description "What the rule enforces"
```

All linter rules use `warning` severity, so the scaffold command does not
accept a severity flag.

It creates or updates the main rule artifacts:

- Rule source
- Rule test
- Rule docs page
- `linter.ts`

Concretely, expect changes like:

- `packages/<pkg>/src/rules/<rule-name>.ts`
- `packages/<pkg>/test/rules/<rule-name>.test.ts`
- `packages/<pkg>/src/rules/<rule-name>.md`
- `packages/<pkg>/src/linter.ts`

### Step 3: Write Tests First (TDD)

Write or refine tests before implementing the rule logic.

For data-plane rules, start from the Azure Core test host:

```typescript
import { TesterWithService } from "#test/test-host.js";
import { LinterRuleTester, createLinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach, describe, it } from "vitest";
import { myNewRule } from "../../src/rules/my-new-rule.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await TesterWithService.createInstance();
  tester = createLinterRuleTester(runner, myNewRule, "@azure-tools/typespec-azure-core");
});
```

For ARM rules, use the ARM tester:

```typescript
import { Tester } from "#test/tester.js";
import { LinterRuleTester, createLinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach } from "vitest";
import { myArmRule } from "../../src/rules/my-arm-rule.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await Tester.createInstance();
  tester = createLinterRuleTester(
    runner,
    myArmRule,
    "@azure-tools/typespec-azure-resource-manager",
  );
});
```

For client generator rules, start from one of the package-local testers:

```typescript
import { LinterRuleTester, createLinterRuleTester } from "@typespec/compiler/testing";
import { beforeEach } from "vitest";
import { myClientRule } from "../../src/rules/my-client-rule.js";
import { SimpleTester } from "../tester.js";

let tester: LinterRuleTester;

beforeEach(async () => {
  const runner = await SimpleTester.createInstance();
  tester = createLinterRuleTester(
    runner,
    myClientRule,
    "@azure-tools/typespec-client-generator-core",
  );
});
```

Core assertion patterns:

```typescript
await tester.expect(`model Pet { name: string; }`).toBeValid();

await tester.expect(`model BadPet { owner: string | null; }`).toEmitDiagnostics([
  {
    code: "@azure-tools/typespec-azure-core/my-new-rule",
    severity: "warning",
    message: "Expected diagnostic message",
  },
]);

await tester.expect(`enum Color { red }`).applyCodeFix("enum-to-extensible-union").toEqual(`
    union Color {
      string,
      red: "red",
    }
  `);
```

What to test:

- Valid code that must stay silent
- Invalid code that must emit the diagnostic
- Equivalence classes: group inputs by how the rule handles them
- For `ModelProperty` rules, include concrete examples such as simply defined
  properties, properties introduced through spread or `is`, and inherited
  properties
- Boundary conditions that are specific to the rule logic
- At least one test verifying that library types in `Azure.Core` and
  `Azure.ResourceManager` are not subject to the rule
- Near-misses that should **not** trigger

Verify the tests fail before implementation:

```bash
pnpm --filter "@azure-tools/typespec-<pkg>..." build
pnpm --filter "@azure-tools/typespec-<pkg>..." test
```

### Step 4: Implement the Rule

Choose the rule factory that matches the domain metadata your rule needs:

- **`createHttpRule`** (from `@azure-tools/typespec-azure-core`, or `./http-rule.js` inside `typespec-azure-core`) — Use for rules that inspect HTTP services or HTTP operations (`httpService`, `httpOperation`). It caches `getAllHttpServices(program)` per program across rules, visits only concrete service operations resolved by `getAllHttpServices` (skipping template declarations/instances outside service resolution and out-of-service operations), deduplicates nested `@service` operations under their innermost owning service, and composes with standard `SemanticNodeListener` and `exit` hooks.
- **`createArmRule`** (from `@azure-tools/typespec-azure-resource-manager`, or `./arm-rule.js` inside `typespec-azure-resource-manager`) — Use for rules that inspect resolved ARM resources, operations, or providers (`armResource`, `armResourceOperation`, `armProvider`, `armProviderOperation`). It calls `resolveArmResources(program)` only when an ARM hook is subscribed to, traverses only the subscribed metadata, and composes with standard `SemanticNodeListener` and `exit` hooks.
- **`createRule`** (from `@typespec/compiler`) — Use for general TypeSpec semantic rules (models, properties, enums, unions, namespaces, scalars) that do not need HTTP or ARM resource traversal.

#### HTTP rule example (`createHttpRule`)

```typescript
import { createHttpRule } from "@azure-tools/typespec-azure-core";
import { fileRef, paramMessage } from "@typespec/compiler";

export const noExampleHeaderRule = createHttpRule({
  name: "no-example-header",
  description: "Disallow the X-Example request header.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-example-header",
  docs: fileRef.fromPackageRoot("src/rules/no-example-header.md"),
  messages: {
    default: paramMessage`Operation '${"opName"}' must not define the X-Example header.`,
  },
  create(context) {
    return {
      httpOperation(httpOperation) {
        const header = httpOperation.parameters.parameters.find(
          (p) => p.type === "header" && p.name.toLowerCase() === "x-example",
        );
        if (header) {
          context.reportDiagnostic({
            target: header.param,
            format: { opName: httpOperation.operation.name },
          });
        }
      },
    };
  },
});
```

#### ARM rule example (`createArmRule`)

Use `armResource(resource, provider)` for each `ResolvedResource` from `resolveArmResources`, with `resource.type` for its TypeSpec model and `resource.resourceName` for its logical name. Use `armResourceOperation(operation, resource)` to inspect each lifecycle, list, action, or associated operation with its owning resource; `operation.kind` distinguishes operation types such as `"read"` or `"list"`. `armProvider(provider)` visits the provider, and `armProviderOperation(operation, provider)` visits operations not associated with a resource.

Each resource represents a concrete instance path. The same model or operation can occur under several resolved resources, so resource operation callbacks run per resource occurrence rather than once per TypeSpec operation across the provider. See [Getting resource information from ARM specs](../ARM/getting-resource-information.md) for the resolved metadata shape.

```typescript
import { fileRef } from "@typespec/compiler";
import { createArmRule } from "./arm-rule.js"; // or "@azure-tools/typespec-azure-resource-manager"

export const myArmResourceRule = createArmRule({
  name: "my-arm-resource-rule",
  description: "Validate an ARM resource guideline.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-resource-manager/rules/my-arm-resource-rule",
  docs: fileRef.fromPackageRoot("src/rules/my-arm-resource-rule.md"),
  messages: {
    default: "ARM resource violates the guideline.",
  },
  create(context) {
    return {
      armResource(resource) {
        if (resource.resourceName === "BadResource") {
          context.reportDiagnostic({
            target: resource.type,
          });
        }
      },
    };
  },
});
```

#### General semantic rule example (`createRule`)

For rules that only need standard TypeSpec semantic visitors, use `createRule()`:

```typescript
import {
  ModelProperty,
  Namespace,
  createRule,
  defineCodeFix,
  fileRef,
  getService,
  getSourceLocation,
  paramMessage,
} from "@typespec/compiler";

function createReadOnlyFix(property: ModelProperty) {
  return defineCodeFix({
    id: "add-readonly",
    label: "Add @visibility(Lifecycle.Read)",
    fix: (fixContext) => {
      if (property.node === undefined) return [];
      return fixContext.prependText(
        getSourceLocation(property.node),
        "@visibility(Lifecycle.Read)\n",
      );
    },
  });
}

export const myNewRule = createRule({
  name: "my-new-rule",
  description: "Require a specific Azure shape.",
  severity: "warning",
  url: "https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/my-new-rule",
  docs: fileRef.fromPackageRoot("src/rules/my-new-rule.md"),
  messages: {
    default: "This type violates the rule.",
    withName: paramMessage`Property '${"propertyName"}' must meet the Azure guideline.`,
  },
  create(context) {
    return {
      modelProperty(property: ModelProperty) {
        if (property.node === undefined) return;
        if (property.model?.namespace) {
          const service = getService(context.program, property.model.namespace as Namespace);
          if (service === undefined) return;
        }

        if (property.name === "badName") {
          context.reportDiagnostic({
            target: property,
            messageId: "withName",
            format: { propertyName: property.name },
            codefixes: [createReadOnlyFix(property)],
          });
        }
      },
    };
  },
});
```

Common visitor hooks:

- `model`
- `modelProperty`
- `operation`
- `interface`
- `enum`
- `enumMember`
- `union`
- `unionVariant`
- `namespace`
- `scalar`

Common implementation patterns:

- Use `context.reportDiagnostic({ target })` to report on the exact symbol
- Use `paramMessage` for interpolated messages
- Use `defineCodeFix` when a deterministic fix exists
- Skip template declarations or template signatures when the declaration itself
  is not the real target
- Check whether a type belongs to a service namespace before reporting
- Walk hierarchy when needed, such as `model.baseModel` or derived types

A minimal diagnostic looks like this:

```typescript
context.reportDiagnostic({
  target: property,
});
```

A parameterized diagnostic looks like this:

```typescript
context.reportDiagnostic({
  target: property,
  messageId: "withName",
  format: { propertyName: property.name },
});
```

A code-fix-enabled diagnostic looks like this:

```typescript
context.reportDiagnostic({
  target: property,
  codefixes: [createReadOnlyFix(property)],
});
```

:::caution
Keep the rule narrow. A broadly written rule may pass local unit tests and still
break dozens of real specs in external integration.
:::

### Step 5: Verify Tests Pass

Once the rule is implemented, rebuild and rerun tests:

```bash
pnpm --filter "@azure-tools/typespec-<pkg>..." build
pnpm --filter "@azure-tools/typespec-<pkg>..." test
```

Do not move on until the new tests pass and existing tests for that package stay
green.

### Step 6: Register in Rulesets

Add the rule to the appropriate ruleset file or files:

- Data-plane: `packages/typespec-azure-rulesets/src/rulesets/data-plane.ts`
- ARM: `packages/typespec-azure-rulesets/src/rulesets/resource-manager.ts`

Ruleset guidance:

- `typespec-client-generator-core` rules generally go in **both** rulesets
- `typespec-azure-core` rules intended for both ARM and data-plane also go in
  **both** rulesets
- Only rules that are truly ARM-specific go exclusively in the resource-manager
  ruleset
- Data-plane-only rules go only in the data-plane ruleset

Entry format:

```typescript
"@azure-tools/typespec-<pkg>/<rule-name>": true,
```

Use `false` instead of `true` when the rule should ship but stay disabled by
default.

The test `validate-rules-defined.test.ts` catches missing ruleset entries.

Verify ruleset registration:

```bash
pnpm --filter "@azure-tools/typespec-azure-rulesets..." build
pnpm --filter "@azure-tools/typespec-azure-rulesets..." test
```

### Step 7: Write Documentation

Each rule's extended documentation lives in a markdown file next to the rule
implementation and is referenced from the rule via the `docs` field
(`docs: fileRef.fromPackageRoot("src/rules/<rule-name>.md")`):

- `packages/<pkg>/src/rules/<rule-name>.md`

`tspd` renders one reference page per rule at
`website/src/content/docs/docs/libraries/<pkg>/rules/<rule-name>.md`.
The generated page starts with the rule id and its `description`, followed by
the content of the `docs` markdown file. The `docs` file therefore contains only
the **extended** documentation (no frontmatter and no `Full name` code block —
those are generated):

- A plain-language explanation
- An **`## Impact`** section (required) — see below
- `#### ❌ Incorrect` examples
- `#### ✅ Correct` examples
- A **`## Suppression`** section (required) — see below
- A **`## LintDiff Equivalent`** section (when applicable) — see below

#### Required sections

Every rule's `docs` file must include an **Impact** statement and a
**Suppression** statement, and must include a **LintDiff Equivalent** section
whenever an equivalent LintDiff (azure-openapi-validator) rule exists.

- **`## Impact`** — Describe the practical consequence of a violation. Start with
  a bulleted `**Area:**` line listing the affected areas (for example `API`,
  `SDK`, `Emitters`), followed by a short paragraph explaining what breaks or
  degrades when the rule is violated.
- **`## Suppression`** — State whether suppression is acceptable and why. If the
  rule should never be suppressed, say so and point to the correct fix. If
  suppression is acceptable in narrow cases, describe exactly when. Suppressions
  use the `#suppress "<rule-id>" "<justification>"` directive (see
  [Step 10](#step-10-external-integration-check)).
- **`## LintDiff Equivalent`** — If this rule corresponds to one or more LintDiff
  rules from
  [azure-openapi-validator](https://github.com/Azure/azure-rest-api-specs/blob/main/documentation/openapi-authoring-automated-guidelines.md),
  link them here (deep-link to the specific rule id, e.g. `#r2007`). This tells
  spec authors which Swagger-era check the TypeSpec rule replaces. Omit the
  section only when no LintDiff equivalent exists.

Example `docs` markdown (`packages/<pkg>/src/rules/my-new-rule.md`):

````markdown
Brief description of the rule.

## Impact

- **Area:** API, SDK

Explain what breaks or degrades when this rule is violated.

#### ❌ Incorrect

```tsp
model BadThing {
  badName: string;
}
```

#### ✅ Correct

```tsp
model GoodThing {
  goodName: string;
}
```

## LintDiff Equivalent

This rule corresponds to the LintDiff rule
[RuleName](https://github.com/Azure/azure-rest-api-specs/blob/main/documentation/openapi-authoring-automated-guidelines.md#r2007).

## Suppression

Do not suppress. Use `goodName` instead of `badName`.
````

After editing the rule docs, regenerate package docs:

```bash
pnpm --filter "@azure-tools/typespec-<pkg>..." build
pnpm --filter "@azure-tools/typespec-<pkg>" regen-docs
```

### Step 8: Create a Changeset

Create a changelog entry:

```bash
pnpm change add
```

Choose:

- `feature` for a new rule
- `fix` for a bug fix to an existing rule
- Package: `@azure-tools/typespec-<pkg>`

### Step 9: Local Validation

Run the repo validation flow:

```bash
pnpm validate:pr
```

This checks:

- Branch sync
- Build
- Tests
- Lint
- Format
- `cspell` spelling
- `regen-docs` freshness
- Changeset presence
- Diff cleanliness

Use `--fix` when you want auto-fixes for formatting and lint:

```bash
pnpm validate:pr --fix
```

### Step 10: External Integration Check

This step is critical for linter rules. New diagnostics must not break existing
Azure service specs in `Azure/azure-rest-api-specs`.

After opening the PR:

1. Apply the `int:azure-specs` label. An agent can do this with `gh pr edit --add-label "int:azure-specs"`.
2. If the agent cannot apply the label, instruct the user to apply it manually.
3. Monitor the workflow with `gh run list --workflow=external-integration.yml` and wait for the External Integration run.
4. Review any failures before requesting review.

The workflow:

1. Builds and packs all `typespec-azure` packages from your PR
2. Checks out `azure-rest-api-specs` main
3. Patches the packages into that repo
4. Runs `tsp-integration azure-specs --stage validate`
5. Checks for unexpected changes

If the External Integration check fails, your rule produces diagnostics on
existing specs in `Azure/azure-rest-api-specs`. To resolve this:

1. **Apply an API-neutral fix to the spec** (preferred) — If the fix doesn't
   change API behavior (for example, adding a decorator or renaming a type to
   follow conventions), submit a PR to `Azure/azure-rest-api-specs` on the
   **main** branch.
2. **Suppress the rule** — If the spec cannot be fixed without changing API
   behavior, add a `#suppress` directive. Suppressions can always go to the
   **main** branch.

   Suppressions use the `#suppress` **directive**, not a `// suppress` comment.
   Place it on the line directly above the target, passing the fully-qualified
   rule id and a justification string:

   ```tsp
   #suppress "@azure-tools/typespec-azure-core/no-openapi-client-extensions" "Emitter-only annotation with no TypeSpec construct."
   @OpenAPI.extension("x-ms-example-annotation", true)
   op example(): void;
   ```

3. **Fix on typespec-next branch** — If the fix requires unreleased TypeSpec
   APIs, types, or behavior that aren't yet available in the published
   packages, submit the fix to the **typespec-next** branch, which uses nightly
   TypeSpec builds.
4. **Link your spec fix PR** — Always link the PR that fixes the spec failures
   in your linter rule PR description. Reviewers need to see both together.

For local experimentation, see
[Testing a change in azure-rest-api-specs](https://github.com/Azure/typespec-azure?tab=contributing-ov-file#testing-a-change-in-repo-azure-rest-api-specs).

## Reference

### Naming Conventions

| Item             | Convention                                                                      | Example                                                                                  |
| ---------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Rule name        | kebab-case; omit package names; prefer `no-*` and `use-*` prefixes              | `no-nullable-key`                                                                        |
| Export variable  | camelCase + `Rule`                                                              | `noNullableKeyRule`                                                                      |
| Import extension | Always `.js`                                                                    | `from "./rules/no-nullable-key.js"`                                                      |
| Diagnostic code  | `@azure-tools/typespec-<pkg>/<rule-name>`                                       | `@azure-tools/typespec-azure-core/no-nullable-key`                                       |
| Rule URL         | `https://azure.github.io/typespec-azure/docs/libraries/<pkg>/rules/<rule-name>` | `https://azure.github.io/typespec-azure/docs/libraries/azure-core/rules/no-nullable-key` |

**Rule Naming Guidelines:**

- Use kebab-case (lowercase letters, numbers, hyphens only)
- DO NOT include the package name in the rule ID — the package is already part of
  the fully-qualified diagnostic code (e.g.,
  `@azure-tools/typespec-azure-core/no-nullable`, not
  `@azure-tools/typespec-azure-core/azure-core-no-nullable`)
- Use `no-<thing>` when the rule bans a construct or usage (e.g.,
  `no-nullable`, `no-enum`, `no-format`)
- Use `use-<preferred-thing>` when the rule points users toward a standard or
  preferred pattern (e.g., `use-standard-operations`, `use-extensible-enum`)
- Keep names short and concise — prefer `no-enum` over
  `no-enum-type-usage`

### File Locations

```text
packages/
├── typespec-client-generator-core/
│   ├── src/
│   │   ├── linter.ts
│   │   └── rules/
│   │       ├── <rule-name>.ts
│   │       └── <rule-name>.md
│   └── test/
│       ├── tester.ts
│       └── rules/
│           └── <rule-name>.test.ts
├── typespec-azure-core/
│   ├── src/
│   │   ├── linter.ts
│   │   └── rules/
│   │       ├── <rule-name>.ts
│   │       └── <rule-name>.md
│   └── test/
│       ├── test-host.ts
│       └── rules/
│           └── <rule-name>.test.ts
├── typespec-azure-resource-manager/
│   ├── src/
│   │   ├── linter.ts
│   │   └── rules/
│   │       ├── <rule-name>.ts
│   │       └── <rule-name>.md
│   └── test/
│       ├── tester.ts
│       └── rules/
│           └── <rule-name>.test.ts
├── typespec-azure-rulesets/
│   ├── src/rulesets/data-plane.ts
│   └── src/rulesets/resource-manager.ts
website/
└── src/content/docs/docs/libraries/
    └── <pkg>/rules/<rule-name>.md   # generated by `regen-docs`
```

### Test Hosts

| Package                           | Import                                                   | Notes                                                                 |
| --------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------- |
| `typespec-client-generator-core`  | `import { SimpleTester } from "../tester.js"`            | Client SDK generation context; other local testers are also available |
| `typespec-azure-core`             | `import { TesterWithService } from "#test/test-host.js"` | Wraps in `@service namespace`                                         |
| `typespec-azure-resource-manager` | `import { Tester } from "#test/tester.js"`               | ARM context                                                           |

### Common Rule & Compiler APIs

- `createHttpRule` (`@azure-tools/typespec-azure-core`)
- `createArmRule` (`@azure-tools/typespec-azure-resource-manager`)
- `createRule`
- `paramMessage`
- `defineCodeFix`
- `getService`
- `Model`
- `ModelProperty`
- `Operation`
- `Namespace`
- `Type`

### Useful Patterns from Existing Rules

- Check decorators
- Walk model hierarchy
- Check whether the symbol is in a service namespace
- Inspect property type details
- Skip template declarations or uninstantiated template signatures

## Troubleshooting

| Problem                        | Cause                     | Fix                                                               |
| ------------------------------ | ------------------------- | ----------------------------------------------------------------- |
| `validate-rules-defined` fails | Rule not in ruleset       | Add to `data-plane.ts` or `resource-manager.ts`                   |
| Tests can't find rule          | Import path wrong         | Check the `.js` extension and `linter.ts`                         |
| `pnpm format` fails            | Prettier plugin not built | Run `pnpm --filter "@typespec/prettier-plugin-typespec..." build` |
| External Integration fails     | Rule flags existing specs | Fix the spec, suppress the rule, or use `typespec-next` as needed |
| `regen-docs` shows changes     | Forgot `regen-docs`       | Run it and commit the output                                      |
| Changeset missing              | `pnpm change add` not run | Run it and select the package                                     |

## Checklist

- [ ] Rule implementation complete, handles edge cases
- [ ] Tests cover valid, invalid, edge cases (≥95% branch coverage)
- [ ] Rule registered in `linter.ts`
- [ ] Rule listed in appropriate ruleset(s)
- [ ] Documentation has realistic examples
- [ ] Documentation has an `## Impact` section
- [ ] Documentation has a `## Suppression` section
- [ ] Documentation has a `## LintDiff Equivalent` section (if a LintDiff equivalent exists)
- [ ] Reference docs regenerated
- [ ] Changeset created
- [ ] `pnpm validate:pr` passes
- [ ] `int:azure-specs` External Integration check passes
- [ ] PR diff contains only expected files
