---
name: csharp-name-availability
description: "Review and fix the complete C# name-availability API family from TypeSpec, including issue #4455 and csharp-name-availability diagnostics. Use for checkNameAvailability naming, resource/provider nouns, Content/Result/NameUnavailableReason names, generated-name collisions, and shipped API compatibility."
---

# C# name-availability API review

Use this workflow with the opt-in `@azure-tools/typespec-client-generator-core/csharp-name-availability` linter. A clean lint result is not proof of complete generated C# compliance. Follow the [current .NET convention](https://github.com/Azure/azure-sdk-for-net/blob/main/.github/skills/code-review/references/naming-rules.md#naming-check-name-availability) and [#4455](https://github.com/Azure/typespec-azure/issues/4455).

## 1. Establish the complete family

- Start from the requested service, not just lint diagnostics. Inspect all operations, including custom action/route names and operation aliases. Use HTTP contracts, operation documentation, standard ARM template lineage and resource associations as evidence. A substring in an identifier alone does not establish a name check.
- Identify what name is checked: a resource, a child resource, or a provider-level concept. Read the input `name`/`type` contract and service documentation. Keep distinct child-resource domains distinct. Do not select a noun merely from the parent resource, namespace, or RP prefix. Ask the author when evidence is insufficient.
- Trace the exposed request, successful result, and reason type, including inherited properties, wire-name overrides, nullable types, response envelopes and multiple response alternatives. Distinguish dedicated transport wrappers from reusable domain objects. Do not rename unrelated domain models or enums just because they occur in a payload.
- Inspect C# client customizations, alternate types, method overrides, protocol/convenience settings, access and usage. Exclude framework/third-party types merely consumed, and declarations that do not emit public/protected C# API. A protocol-only method does not expose every transport DTO.

## 2. Inspect the actual C# API

Use the owning spec's existing pinned C# generation/test workflow; discover its configuration before running it. Do not substitute a different emitter or invent a generation command. Inspect generated public/protected signatures and the configured compatibility/custom-code inputs, not only TypeSpec names or TCGC's intermediate graph.

For each established family require:

| Role                  | Required C# name                                                             |
| --------------------- | ---------------------------------------------------------------------------- |
| Method                | `Check<Resource>NameAvailability` and its normal generated async counterpart |
| Dedicated request     | `<Resource>NameAvailabilityContent`                                          |
| Dedicated result      | `<Resource>NameAvailabilityResult`                                           |
| Dedicated reason enum | `<Resource>NameUnavailableReason`                                            |

Use the same established domain noun across the family. `NameUnavailabilityReason`, generic `CheckNameAvailabilityReason`, and transport `Request`/`Response` names do not satisfy these patterns. Source `Request`/`Response` names can be valid if the actual C# projection produces the required names. Do not simulate generator casing, acronyms, suffix transformation, collision handling, or inheritance from source spelling. Preserve valid domain objects rather than coercing them into transport roles.

## 3. Propose and validate coordinated corrections

- Propose concrete alternatives grounded in the established domain. Prefer scoped `@@clientName(Target, "MeaningfulName", "csharp")` customizations in the spec's existing client customization file; respect existing overrides. Never change wire names, routes, serialization or inheritance for naming.
- Before applying, compare proposed type names with all public/protected emitted types in the actual namespace (and other proposals), and method names with the actual client/member overload scopes. Review reserved C# type names too. Reuse an equivalent framework contract only when its semantics match; do not silently replace contracts.
- If a candidate collides, select a genuinely different domain qualification, or ask the author. Never force numeric suffixes or generic `Info`/`Data`/`Type` fallbacks. Correct spelling alone does not justify a semantic rename.
- Compare the generated API against the repository's shipped baseline or release evidence. If unavailable, record release status as unknown. Do not infer newness from a PR diff or bulk-rename GA APIs. Preserve shipped names using the existing baseline or a narrowly justified rule suppression/configuration decision approved by the owner; do not hide unrelated violations.
- After applying approved changes, regenerate and run the existing API-diff/compatibility checks, the explicit naming linter, and relevant tests. Verify the complete family, no local collisions, and unchanged wire contract/other-language customization. If generation or baseline checks cannot run, report that requirement as unverified, not complete.

## Completion evidence

Return a compact table per family: operation/contract evidence, chosen domain, actual method/request/result/reason names, collision check, release/baseline status, changes and validation. Mark each unresolved item explicitly and ask only for the missing domain/release decision. Do not claim #4455 fully resolved while any relevant family or generated-surface check remains unverified.
