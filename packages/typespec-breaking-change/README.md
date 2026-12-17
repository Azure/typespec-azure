# @azure-tools/typespec-breaking-change

TypeSpec breaking change detection tool for Azure HTTP APIs.

The tool compiles a TypeSpec project and reports breaking changes:

- **Same-version** comparisons check each API version that exists in both a base and a head revision of the project.
- **Cross-version** comparisons check new and changed API versions against earlier versions.

Findings are traced back to their TypeSpec source. Approved breaking changes can be justified in code with the Azure.Core `@breakingChangeJustification` decorator.

## Install

```bash
npm install --save-dev @azure-tools/typespec-breaking-change
```

The following packages are peer dependencies and must also be installed:

- `@typespec/compiler`
- `@typespec/http`
- `@typespec/http-canonicalization`
- `@typespec/versioning`
- `@azure-tools/typespec-azure-core`

## Usage

Run the `typespec-breaking-change` CLI against a TypeSpec project folder:

```bash
# Cross-version analysis of a single project
npx typespec-breaking-change ./specification/widget/Microsoft.Widget/Widget

# Compare against a base revision resolved from git
npx typespec-breaking-change ./specification/widget/Microsoft.Widget/Widget --base-ref origin/main

# Compare two entry points
npx typespec-breaking-change --entry ./head/main.tsp --base ./base/main.tsp

# Write JSON and Markdown reports
npx typespec-breaking-change ./spec --json-output report.json --markdown-output report.md --fail-on-breaking
```

When a base is provided with `--base` or `--base-ref`, the tool runs both same-version and cross-version comparisons. Otherwise, it only runs cross-version comparisons.

### Options

| Option                     | Description                                                                                                      |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `-e, --entry <path>`       | Path to the head TypeSpec entry point. Can also be passed as a positional argument.                              |
| `-b, --base <path>`        | Path to the base TypeSpec entry point.                                                                           |
| `--base-ref <revision>`    | Git revision to check out into a temporary worktree and use as the base. Ignored if `--base` is set.             |
| `-f, --format <format>`    | Console output format: `console`, `json`, or `github`. Defaults to `console`.                                    |
| `--json-output <path>`     | Write a JSON report to a file.                                                                                   |
| `--markdown-output <path>` | Write a Markdown summary to a file.                                                                              |
| `--github-annotations`     | Emit GitHub Actions error annotations for unsuppressed breaking changes.                                         |
| `--fail-on-breaking`       | Also exit with code `1` when findings are suppressed by a justification.                                         |
| `-p, --phase <phase>`      | Restrict analysis to `same-version` or `cross-version` comparisons.                                              |
| `-s, --service <name>`     | Only analyze the named service.                                                                                  |
| `--show-suppressed`        | Include suppressed findings in the console output.                                                               |
| `--show-ignored`           | Include ignored findings in the console output.                                                                  |
| `--report-title <title>`   | Custom title for the Markdown summary. Defaults to `Breaking Change Analysis`.                                   |
| `--omit-title`             | Omit the title from the Markdown summary, for example when a CI workflow combines summaries for several folders. |
| `-h, --help`               | Show help.                                                                                                       |

### Exit codes

| Code | Meaning                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------ |
| `0`  | No unsuppressed breaking changes were found.                                                           |
| `1`  | Unsuppressed breaking changes were found, or `--fail-on-breaking` is set and findings were suppressed. |
| `2`  | The analysis failed, for example because the project did not compile or no entry point was specified.  |

## Justifying approved breaking changes

Use the [`@breakingChangeJustification`](https://azure.github.io/typespec-azure/docs/libraries/azure-core/reference/decorators/#@Azure.Core.breakingChangeJustification) decorator from `@azure-tools/typespec-azure-core` to record why an approved breaking change is acceptable. The decorator does not grant approval. When comparing different API versions, the tool uses the justification to suppress matching findings.

```typespec
import "@azure-tools/typespec-azure-core";
import "@typespec/versioning";

using Azure.Core;
using Versioning;

model Widget {
  @breakingChangeJustification(
    "Approved removal of the unused color property.",
    #{ kind: "ResponsePropertyRemoved" }
  )
  @removed(Versions.v2)
  color?: string;
}
```

The optional `kind`, `since`, and `path` options limit which findings the justification applies to.

## Programmatic usage

The package also exports its analysis pipeline, for example `analyzeProgram`, `analyzeBaseAndHead`, and the console, JSON, Markdown, and GitHub reporters:

```ts
import {
  analyzeProgram,
  compileService,
  formatConsoleReport,
} from "@azure-tools/typespec-breaking-change";

const program = await compileService("./specification/widget/Microsoft.Widget/Widget");
const result = analyzeProgram(program);
console.log(formatConsoleReport(result));
```
