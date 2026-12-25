---
applyTo: "packages/typespec-client-generator-core/**/*"
---

# @azure-tools/typespec-client-generator-core Development

These instructions supplement [`.github/copilot-instructions.md`](../copilot-instructions.md) for `packages/typespec-client-generator-core` (TCGC). Reviewers regularly ask for code that reimplements existing TCGC or compiler mechanisms to be removed; if unsure whether a mechanism already exists, note it in the PR description rather than adding a parallel one.

## References

- [`guideline.md`](../../website/src/content/docs/docs/libraries/typespec-client-generator-core/guideline.md): `SdkPackage` type-graph semantics, `UsageFlags`, `isExactName`, `additionalDecorators`, and `tcgc-output.yaml` debugging.
- [`design-docs/`](../../packages/typespec-client-generator-core/design-docs/): architecture and migration decisions (including decorator options bags). Record only final decisions in new design docs.
- [`docs/breaking-changes.md`](../../docs/breaking-changes.md): breaking-change rollout policy.
- [`.github/skills/create-linter-rule/SKILL.md`](../skills/create-linter-rule/SKILL.md): linter rule workflow (note the TCGC ruleset exception below).

## Build, Test, and Docs

- Include `--filter "./core"` when running a filtered `pnpm install` (for example `pnpm install --filter "@azure-tools/typespec-client-generator-core..." --filter "./core"`) so `core/` plugins are available during builds.
- Always build before running tests: `pnpm --filter @azure-tools/typespec-client-generator-core build` (or `pnpm -r --filter "@azure-tools/typespec-client-generator-core..." build` after editing workspace dependencies), then `pnpm --filter @azure-tools/typespec-client-generator-core test` (or `... exec vitest run <test-file>`). `createTester` loads compiled JS from `dist/`, not `src/`.
- Because `createTester` loads TCGC from `dist/`, tests verifying shared state between compiler-loaded decorators/rules and direct calls must reuse the compiler-loaded instance rather than mixing `src/` and `dist/` imports.
- After changing decorator signatures/JSDoc, emitter options, or linter registrations, run `pnpm --filter @azure-tools/typespec-client-generator-core regen-docs` to refresh `README.md` and tracked website reference docs. Update [`guideline.md`](../../website/src/content/docs/docs/libraries/typespec-client-generator-core/guideline.md) when changing public `SdkPackage` or SDK type metadata.
- Edit diagnostic and rule source Markdown files rather than generated website pages under `reference/diagnostics/` and `rules/`, which are gitignored and rebuilt by `build:web`.

## Design and Architecture Rules

- **Scoped decorators**: Use TCGC's existing scoped-decorator helpers rather than adding custom `stateMap`s, scope parsers, or decorator-specific duplicate diagnostics—let standard scope precedence handle overlapping declarations. Emitter names normalize `ts`/`typescript` to `javascript`, while decorator scopes match literally (`"javascript"` for `@azure-tools/typespec-ts`).
- **Metadata-only decorators**: When emitters only need filtered decorator metadata, keep the decorator a no-op and let emitters opt in via `additionalDecorators`. Do not pull unrelated decorator-referenced models into SDK types.
- **Caching and single-pass resolution**: Keep per-run caches on `TCGCContext` (never module-level or multi-layer caches), check `.has()` when `undefined` is a valid cached result, and resolve decorator semantics inside the existing pass that handles the type rather than adding extra traversals.
- **Templates and versioning boundaries**: Key versioned or template-derived state on semantic `Type` objects and evaluated decorator values rather than AST nodes (template instances reuse AST nodes). `createSdkContext` mutates the global namespace for `api-version`, whereas `$onValidate` and linter rules run without versioning mutation—keep `api-version`-dependent checks in the SDK context, and exclude mutated/realm namespaces when calling APIs that require unmutated services (such as `resolveArmResources`).
- **Usage, access, and naming**: Propagate `UsageFlags` and `Access` to every newly reachable SDK type (including LRO, SSE, and serialization types), and resolve SDK names through TCGC's naming helpers so exact-name markers survive.
- **Browser compatibility**: `@azure-tools/typespec-azure-playground-website` bundles TCGC for the browser—do not add unconditional `node:*` imports in `src/`.
- **Backward compatibility**: Keep TCGC changes transparent to downstream emitters. When a behavior change is breaking and needs per-service mitigation, expose an opt-out emitter option (not a separate context-only flag) and mark the Chronus entry `breaking`.

## Diagnostics, Linter Rules, and Testing Pitfalls

- **Errors vs. linter warnings**: Report structural invalidity as TCGC errors and extend existing shared diagnostics before adding a new code. Keep valid-but-discouraged authoring or compatibility overrides as suppressible linter warnings.
- **Linter ruleset and caveats**: Unlike the general guidance in [`create-linter-rule/SKILL.md`](../skills/create-linter-rule/SKILL.md), register TCGC rules in the `client-sdk` ruleset in `packages/typespec-azure-rulesets` (not `data-plane`/`resource-manager`), add C#-only rules to `best-practices:csharp`, and update ruleset registration tests. In rules, skip uninstantiated templates for endpoint checks and avoid repeated uncached `getLroMetadata` calls (which can duplicate diagnostics).
- **Testing pitfalls**: Omit redundant tests for standard decorator scope precedence. `createLinterRuleTester` runs only the rule (no `createSdkContext` errors) and bypasses `#suppress` filtering—test `#suppress` through full compilation with `linterRuleSet`.




