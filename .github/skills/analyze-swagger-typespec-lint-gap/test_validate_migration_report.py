import importlib.util
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("validate_migration_report.py")
SPEC = importlib.util.spec_from_file_location("validate_migration_report", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

VALID_REPORT = """# Migration report: `example-rule`

## Scope

_If any terminology in this report is unfamiliar, refer to the [shared glossary](evidence-details.md#terminology) for definitions._

- **Swagger rules:** [`ExampleRule / R1234`](https://github.com/Azure/azure-openapi-validator/blob/main/docs/example-rule.md).
- **TypeSpec rule:** [`example-rule`](https://github.com/Azure/typespec-azure/blob/main/example-rule.ts).
- **Implementation PR:** [Azure/typespec-azure#1234](https://github.com/Azure/typespec-azure/pull/1234)

## Coverage

| Swagger valid grouped findings | TypeSpec valid grouped findings | Percentage | TypeSpec impacted projects | TypeSpec impacted spec files |
| ---: | ---: | ---: | ---: | ---: |
| 5 | 7 | 100% | 6 | 4 |

## Why diagnostic counts differ

Supporting observations use `(project, target)` keys before validity filtering.

| Comparison | Swagger | TypeSpec | Explanation |
| --- | ---: | ---: | --- |
| Equivalent cases | 5 | 5 | Source witnesses confirm the same valid violations. |
| Swagger False positives | 0 | - | All Swagger groups were assessed as valid. |
| TypeSpec False Positives | - | 0 | All TypeSpec groups were assessed as valid. |
| Functional issues | 0 | 0 | No implementation issue observed. |
| TypeSpec Improvements | - | 2 | Two valid source-only groups; see [detailed cases](evidence-details.md#cases). |
| Grouped cases (all observations) | 5 | 7 | 5 shared + 0 Swagger-only; 5 shared + 2 TypeSpec-only. |
| Raw diagnostics | 10 | 12 | Swagger emits twice per group; TypeSpec has 10 configured and 2 captured suppressed occurrences. |

Matching grouped totals do not imply individual diagnostics pair, and shared keys
do not establish operation-level, path-level, or API-version-level parity.

## One-sided cases

| Disposition | Swagger-only | TypeSpec-only |
| --- | ---: | ---: |
| **Swagger False positives** | 0 | 0 |
| **TypeSpec False Positives** | 0 | 0 |
| **Functional issues - Swagger** | 0 | 0 |
| **Functional issues - TypeSpec** | 0 | 0 |
| **TypeSpec Improvements** | 0 | [2](evidence-details.md#cases) |
| &nbsp;&nbsp;Valid source-only declarations | 0 | 2 |
| **Needs investigation** | 0 | 0 |
| **Outside comparison scope** | 0 | 0 |
| **Total (unique observed cases)** | **0** | **2** |

## Function-level coverage

| Swagger behavior | TypeSpec outcome and limit |
| --- | --- |
| Flag violating pattern | **Covered** - Violating/compliant controls and source witnesses in [evidence-details.md](evidence-details.md). |

## Notes

- **Count basis:** Distinct `(project, target)` keys with confirmed violations; no unresolved validity.
- **TypeSpec impact and files:** 6 compiling projects with observed diagnostics out of 490 assessed; 4 canonical diagnostic-bearing spec files after shared-import deduplication.
- **Percentage:** Swagger baseline recall, 5 / (5 + 0) = 100%, with equivalent valid source witnesses.
- **Difference:** Complete valid Swagger groups minus TypeSpec groups: 5 - 7 = -2.
- **Raw difference:** Swagger minus TypeSpec: 10 - 12 = -2; source-only occurrences explain the entire gap.
- **Population scope:** 490 assessed projects, no failures or exclusions.
- **Revisions and run policy:** Candidate `216ccf8e69`, specs `6eeeaa99a3a7`; configured and captured suppressed observations retained.
- **Validation:** Focused controls passed at the assessed revision.
- **Evidence:** [evidence-details.md](evidence-details.md), [`runs/run-1/manifest.json`](runs/run-1/manifest.json), [`runs/native-20261118/per-project-counts.json`](runs/native-20261118/per-project-counts.json).
"""


def write_fixture(root: Path, report_text: str = VALID_REPORT, create_manifest: bool = True) -> Path:
    (root / "evidence-details.md").write_text(
        "# Details\n\n## Terminology\n\nDefinitions.\n\n## Cases\n\nSource witnesses.\n",
        encoding="utf-8",
    )
    (root / "runs" / "native-20261118").mkdir(parents=True, exist_ok=True)
    (root / "runs" / "native-20261118" / "per-project-counts.json").write_text("{}\n", encoding="utf-8")
    if create_manifest:
        (root / "runs" / "run-1").mkdir(parents=True, exist_ok=True)
        (root / "runs" / "run-1" / "manifest.json").write_text("{}\n", encoding="utf-8")
    md_path = root / "migration.md"
    md_path.write_text(report_text, encoding="utf-8")
    return md_path


class ValidateMigrationReportTests(unittest.TestCase):
    def test_valid_report_passes(self):
        with tempfile.TemporaryDirectory() as tmp:
            md_path = write_fixture(Path(tmp))
            self.assertEqual(MODULE.validate_report(md_path), [])

    def test_retired_total_input_file_header_fails(self):
        report = VALID_REPORT.replace("TypeSpec impacted spec files", "TypeSpec spec files")
        with tempfile.TemporaryDirectory() as tmp:
            errors = MODULE.validate_report(write_fixture(Path(tmp), report))
            self.assertTrue(any("TypeSpec impacted spec files" in error for error in errors), errors)

    def test_filled_authoring_template_matches_validator(self):
        template = SCRIPT.parent / "report-authoring" / "migration.md"
        replacements = {
            "ASSESSMENT_NAME": "example-rule",
            "PUBLISHED_GUIDANCE_URL": "evidence-details.md",
            "VERIFIED_IMPLEMENTATION_PR_LINK_OR_EMPTY": "",
            "OPTIONAL_VERIFIED_ENABLEMENT_PR_BULLET_OR_OMIT": "",
            "SWAGGER_VALID_TOTAL_OR_PARTIAL_OR_STATUS": "5",
            "TYPESPEC_VALID_TOTAL_OR_PARTIAL_OR_STATUS": "5 confirmed; 2 pending",
            "PERCENTAGE_OR_BOUNDS_OR_STATUS": "80%-100% (valid-key coverage)",
            "IMPACTED_TYPESPEC_PROJECTS_OR_STATUS": "6",
            "IMPACTED_TYPESPEC_SPEC_FILES_OR_STATUS": "4",
        }

        def fill(match):
            token = match[1]
            return replacements.get(
                token,
                "Not assessed" if token.endswith(("_OR_NA", "_OR_STATUS")) else "Recorded evidence",
            )

        for rule_count in (1, 3):
            with self.subTest(rule_count=rule_count), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                rule_dir = root / "rules"
                rule_dir.mkdir()
                targets = [rule_dir / f"rule-{i}.md" for i in range(1, rule_count + 1)]
                for target in targets:
                    target.write_text("# Rule source\n", encoding="utf-8")
                replacements["LINK_EVERY_ASSESSED_TYPESPEC_RULE_TO_PINNED_SOURCE"] = ", ".join(
                    f"[`example-rule-{i}`](rules/{target.name})"
                    for i, target in enumerate(targets, 1)
                )
                filled = re.sub(
                    r"\{\{([^{}]+)\}\}", fill, template.read_text(encoding="utf-8")
                )
                md_path = write_fixture(root, filled)
                self.assertEqual(MODULE.validate_report(md_path), [])
                if rule_count > 1:
                    targets[-1].unlink()
                    errors = MODULE.validate_report(md_path)
                    self.assertTrue(any("rules/rule-3.md" in error for error in errors), errors)

    def test_missing_manifest_link_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            md_path = write_fixture(Path(tmp), create_manifest=False)
            errs = MODULE.validate_report(md_path)
            self.assertTrue(any("runs/run-1/manifest.json" in e for e in errs))

    def test_code_examples_do_not_create_relative_links(self):
        example = (
            '\n```json\n{"pattern": "^[a-zA-Z](?:[a-zA-Z0-9]*[a-zA-Z])?$"}\n```\n'
            '`[example](not-a-link.md)`\n'
        )
        with tempfile.TemporaryDirectory() as tmp:
            report = VALID_REPORT.replace("## Notes", example + "\n## Notes")
            self.assertEqual(MODULE.validate_report(write_fixture(Path(tmp), report)), [])

    def test_real_relative_link_with_code_label_still_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            report = VALID_REPORT.replace(
                "## Notes", "[`missing`](missing.md)\n\n## Notes"
            )
            errors = MODULE.validate_report(write_fixture(Path(tmp), report))
            self.assertTrue(any("missing.md" in error for error in errors), errors)

    def test_unknown_totals_and_partial_subtotals_pass(self):
        partial = (
            VALID_REPORT.replace("| 5 | 7 | 100% | 6 | 4 |", "| N/A | N/A | N/A | 6 | N/A |")
            .replace("| Equivalent cases | 5 | 5 |", "| Equivalent cases | N/A | N/A |")
            .replace("Two valid source-only groups;", "Known subtotal of two valid source-only groups; remaining cases need assessment;")
            .replace("5 - 7 = -2", "N/A because complete validity is unresolved")
            .replace("5 / (5 + 0) = 100%", "N/A because matching is unresolved")
        )
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(MODULE.validate_report(write_fixture(Path(tmp), partial)), [])

    def test_coverage_schema_and_values_fail(self):
        for replacement, expected in [
            ("| 5 | 7 | 100% | 6 | 4 |\n| 1 | 2 | N/A | 3 | 4 |", "exactly 1 data row"),
            ("| 10 / 5 | 7 | 100% | 6 | 4 |", "valid grouped findings"),
            ("| 5 | 7 | 101% | 6 | 4 |", "Percentage"),
            ("| 5 | 7 | 100% | - | 4 |", "impacted projects"),
        ]:
            with self.subTest(replacement=replacement), tempfile.TemporaryDirectory() as tmp:
                bad = VALID_REPORT.replace("| 5 | 7 | 100% | 6 | 4 |", replacement)
                errs = MODULE.validate_report(write_fixture(Path(tmp), bad))
                self.assertTrue(any(expected in e for e in errs), errs)
        bad_header = VALID_REPORT.replace("TypeSpec impacted spec files |", "Diagnostic files |")
        with tempfile.TemporaryDirectory() as tmp:
            errs = MODULE.validate_report(write_fixture(Path(tmp), bad_header))
            self.assertTrue(any("5-column" in e for e in errs), errs)

    def test_independent_valid_totals_do_not_require_completed_matching(self):
        report = VALID_REPORT.replace(
            "| 5 | 7 | 100% | 6 | 4 |", "| 5 | 7 | Not assessed | 6 | 4 |"
        ).replace(
            "5 / (5 + 0) = 100%, with equivalent valid source witnesses.",
            "Not assessed: independent validity is established, but cross-linter matching is pending.",
        )
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(MODULE.validate_report(write_fixture(Path(tmp), report)), [])

    def test_confirmed_pending_counts_and_ordered_bounds_pass(self):
        for value in ["5 confirmed; 2 pending", "5-7", "1,005-1,007"]:
            with self.subTest(value=value), tempfile.TemporaryDirectory() as tmp:
                report = VALID_REPORT.replace(
                    "| 5 | 7 | 100% | 6 | 4 |", f"| 5 | {value} | 100% | 6 | 4 |"
                )
                self.assertEqual(MODULE.validate_report(write_fixture(Path(tmp), report)), [])

    def test_named_percentage_bounds_and_explicit_statuses_pass(self):
        for percentage in [
            "80%-100% (valid-key coverage)",
            "100% (baseline recall)",
            "Not assessed",
            "Unavailable",
            "Not applicable",
        ]:
            with self.subTest(percentage=percentage), tempfile.TemporaryDirectory() as tmp:
                report = VALID_REPORT.replace(
                    "| 5 | 7 | 100% | 6 | 4 |",
                    f"| 5 | 7 | {percentage} | 6 | 4 |",
                )
                self.assertEqual(MODULE.validate_report(write_fixture(Path(tmp), report)), [])
        report = VALID_REPORT.replace(
            "| 5 | 7 | 100% | 6 | 4 |", "| 5 | 7 | Not assessed | 6 | Unavailable |"
        )
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(MODULE.validate_report(write_fixture(Path(tmp), report)), [])

    def test_inverted_or_unlabeled_partial_metrics_fail(self):
        for row, expected in [
            ("| 5 | 7-5 | 100% | 6 | 4 |", "TypeSpec valid grouped findings"),
            ("| 5 | 5 + 2 | 100% | 6 | 4 |", "TypeSpec valid grouped findings"),
            ("| 5 | 7 | 100%-80% | 6 | 4 |", "Percentage"),
            ("| 5 | 7 | 80%-101% | 6 | 4 |", "Percentage"),
        ]:
            with self.subTest(row=row), tempfile.TemporaryDirectory() as tmp:
                report = VALID_REPORT.replace("| 5 | 7 | 100% | 6 | 4 |", row)
                errors = MODULE.validate_report(write_fixture(Path(tmp), report))
                self.assertTrue(any(expected in error for error in errors), errors)

    def test_glossary_and_link_only_pr_fields(self):
        for old, new, expected in [
            ("_If any terminology", "If any terminology", "glossary"),
            ("## Coverage", "- **Enablement PR:** not approved yet\n\n## Coverage", "Enablement PR"),
            ("/pull/1234)", "/issues/1234)", "Implementation PR"),
        ]:
            with self.subTest(expected=expected), tempfile.TemporaryDirectory() as tmp:
                errs = MODULE.validate_report(write_fixture(Path(tmp), VALID_REPORT.replace(old, new)))
                self.assertTrue(any(expected in e for e in errs), errs)

    def test_scope_enablement_is_optional(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(MODULE.validate_report(write_fixture(Path(tmp))), [])

    def test_scope_enablement_requires_a_nonempty_pr_link_when_present(self):
        for value in ["", "not found", "[Issue](https://github.com/Azure/specs/issues/42)"]:
            with self.subTest(value=value), tempfile.TemporaryDirectory() as tmp:
                report = VALID_REPORT.replace(
                    "## Coverage", f"- **Enablement PR:** {value}\n\n## Coverage", 1
                )
                errors = MODULE.validate_report(write_fixture(Path(tmp), report))
                self.assertTrue(any("Enablement PR" in error for error in errors), errors)
        report = VALID_REPORT.replace(
            "## Coverage",
            "- **Enablement PR:** [Azure/specs#42](https://github.com/Azure/specs/pull/42)\n\n## Coverage",
            1,
        )
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(MODULE.validate_report(write_fixture(Path(tmp), report)), [])

    def test_scope_omits_a_separate_original_requirement_link(self):
        report = VALID_REPORT.replace(
            "- **Swagger rules:**",
            "- [original requirement](https://github.com/Azure/rules/blob/main/rule.md)\n\n- **Swagger rules:**",
            1,
        )
        with tempfile.TemporaryDirectory() as tmp:
            errors = MODULE.validate_report(write_fixture(Path(tmp), report))
            self.assertTrue(any("original requirement" in error for error in errors), errors)
        report = VALID_REPORT.replace("Flag violating pattern", "Original requirement: flag violating pattern")
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(MODULE.validate_report(write_fixture(Path(tmp), report)), [])

    def test_required_notes_and_unresolved_tokens_fail(self):
        bad = VALID_REPORT.replace("**Percentage:**", "**Metric:**").replace(
            "Flag violating pattern", "{{UNFILLED_BEHAVIOR}}"
        )
        with tempfile.TemporaryDirectory() as tmp:
            errs = MODULE.validate_report(write_fixture(Path(tmp), bad))
            self.assertTrue(any("Percentage" in e for e in errs), errs)
            self.assertTrue(any("template token" in e for e in errs), errs)

    def test_prose_jargon_rejected_while_filenames_and_urls_allowed(self):
        bad = VALID_REPORT.replace(
            "No implementation issue observed.",
            "The native rule and validator differ.",
        )
        with tempfile.TemporaryDirectory() as tmp:
            md_path = write_fixture(Path(tmp), bad)
            errs = MODULE.validate_report(md_path)
            self.assertTrue(any("validator" in e for e in errs))
            self.assertTrue(any("native" in e for e in errs))

    def test_versioned_tool_identity_is_not_reader_facing_jargon(self):
        report = VALID_REPORT.replace(
            "configured and captured suppressed observations retained.",
            "validator `2.2.4`; configured and captured suppressed observations retained.",
        )
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(MODULE.validate_report(write_fixture(Path(tmp), report)), [])

    def test_wrong_comparison_and_function_headers_fail(self):
        bad = VALID_REPORT.replace(
            "| Comparison | Swagger | TypeSpec | Explanation |",
            "| Difference | Swagger | TypeSpec | Analysis |",
        ).replace(
            "| Swagger behavior | TypeSpec outcome and limit |",
            "| Behavior | Result | Analysis |",
        )
        with tempfile.TemporaryDirectory() as tmp:
            md_path = write_fixture(Path(tmp), bad)
            errs = MODULE.validate_report(md_path)
            self.assertTrue(any("Why diagnostic counts differ" in e for e in errs), errs)
            self.assertTrue(any("Function-level coverage" in e for e in errs), errs)

    def test_comparison_row_order_and_inapplicable_cells_fail(self):
        bad_order = VALID_REPORT.replace("Equivalent cases", "Shared keys")
        bad_cell = VALID_REPORT.replace(
            "| Swagger False positives | 0 | - |", "| Swagger False positives | 0 | 0 |"
        )
        for bad, expected in [(bad_order, "row order"), (bad_cell, "inapplicable")]:
            with self.subTest(expected=expected), tempfile.TemporaryDirectory() as tmp:
                errs = MODULE.validate_report(write_fixture(Path(tmp), bad))
                self.assertTrue(any(expected in e for e in errs), errs)

    def test_equivalent_cases_require_the_same_shared_count(self):
        for swagger, typespec in [("5", "4"), ("5", "Not assessed")]:
            with self.subTest(swagger=swagger, typespec=typespec), tempfile.TemporaryDirectory() as tmp:
                report = VALID_REPORT.replace(
                    "| Equivalent cases | 5 | 5 |",
                    f"| Equivalent cases | {swagger} | {typespec} |",
                )
                errors = MODULE.validate_report(write_fixture(Path(tmp), report))
                self.assertTrue(any("same shared overlap" in error for error in errors), errors)

    def test_comparison_count_qualifiers_belong_in_explanation(self):
        for label, old, new in [
            ("Equivalent cases", "5 | 5", "5 paired keys | 5 paired keys"),
            ("Swagger False positives", "0 | -", "0 confirmed | -"),
            ("TypeSpec False Positives", "- | 0", "- | 0 confirmed; 4 pending"),
            ("Functional issues", "0 | 0", "0 issue groups | 0"),
            ("TypeSpec Improvements", "- | 2", "- | 2 (known subtotal)"),
            ("Grouped cases (all observations)", "5 | 7", "5 keys | 7"),
            ("Raw diagnostics", "10 | 12", "10 occurrences | 12"),
        ]:
            with self.subTest(label=label), tempfile.TemporaryDirectory() as tmp:
                report = VALID_REPORT.replace(f"| {label} | {old} |", f"| {label} | {new} |")
                errors = MODULE.validate_report(write_fixture(Path(tmp), report))
                self.assertTrue(any("plain count" in error for error in errors), errors)

    def test_shared_overlap_count_can_differ_from_engine_endpoint_counts(self):
        report = VALID_REPORT.replace(
            "Source witnesses confirm the same valid violations.",
            "Five shared correspondence groups contain six Swagger keys and five TypeSpec keys; "
            "engine-specific multiplicity is not the common overlap unit.",
        )
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(MODULE.validate_report(write_fixture(Path(tmp), report)), [])

    def test_matching_unassessed_overlap_and_numeric_link_pass(self):
        report = VALID_REPORT.replace(
            "| Equivalent cases | 5 | 5 |", "| Equivalent cases | Not assessed | Not assessed |"
        ).replace(
            "| TypeSpec Improvements | - | 2 |",
            "| TypeSpec Improvements | - | [2](evidence-details.md#cases) |",
        )
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(MODULE.validate_report(write_fixture(Path(tmp), report)), [])

    def test_one_sided_requires_aligned_parent_categories(self):
        report = VALID_REPORT.replace("**Swagger False positives**", "**Shared dependency definitions**")
        with tempfile.TemporaryDirectory() as tmp:
            errors = MODULE.validate_report(write_fixture(Path(tmp), report))
            self.assertTrue(any("aligned parent categories" in error for error in errors), errors)

    def test_one_sided_mechanisms_must_be_indented_under_a_category(self):
        report = VALID_REPORT.replace(
            "&nbsp;&nbsp;Valid source-only declarations", "Valid source-only declarations"
        )
        with tempfile.TemporaryDirectory() as tmp:
            errors = MODULE.validate_report(write_fixture(Path(tmp), report))
            self.assertTrue(any("under a parent category" in error for error in errors), errors)

    def test_one_sided_child_cannot_precede_its_parent(self):
        report = VALID_REPORT.replace(
            "| **Swagger False positives**",
            "| &nbsp;&nbsp;Orphan mechanism | 0 | 0 |\n| **Swagger False positives**",
            1,
        )
        with tempfile.TemporaryDirectory() as tmp:
            errors = MODULE.validate_report(write_fixture(Path(tmp), report))
            self.assertTrue(any("under a parent category" in error for error in errors), errors)

    def test_one_sided_functional_categories_identify_the_responsible_engine(self):
        report = VALID_REPORT.replace("**Functional issues - TypeSpec**", "**Functional issues**")
        with tempfile.TemporaryDirectory() as tmp:
            errors = MODULE.validate_report(write_fixture(Path(tmp), report))
            self.assertTrue(any("aligned parent categories" in error for error in errors), errors)

    def test_old_headings_and_missing_one_sided_table_fail(self):
        bad = VALID_REPORT.replace("## Scope", "## 1. Scope").replace(
            "| Disposition | Swagger-only | TypeSpec-only |", "| Disposition | Count |"
        )
        with tempfile.TemporaryDirectory() as tmp:
            errs = MODULE.validate_report(write_fixture(Path(tmp), bad))
            self.assertTrue(any("exact H2" in e for e in errs), errs)
            self.assertTrue(any("One-sided cases" in e for e in errs), errs)

    def test_relative_and_internal_fragments_are_checked(self):
        for target in ["evidence-details.md#absent", "#absent"]:
            with self.subTest(target=target), tempfile.TemporaryDirectory() as tmp:
                bad = VALID_REPORT.replace("evidence-details.md#cases", target)
                errs = MODULE.validate_report(write_fixture(Path(tmp), bad))
                self.assertTrue(any("fragment" in e for e in errs), errs)
        with tempfile.TemporaryDirectory() as tmp:
            good = VALID_REPORT.replace("evidence-details.md#cases", "#one-sided-cases")
            self.assertEqual(MODULE.validate_report(write_fixture(Path(tmp), good)), [])

    def test_check_members_catches_boilerplate_stub(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            md_path = write_fixture(root)
            member_dir = root / "members" / "SubRuleA"
            member_dir.mkdir(parents=True)
            (member_dir / "migration.md").write_text(
                VALID_REPORT.replace("Flag violating pattern", "Unassessed separately")
                .replace("(evidence-details.md)", "(../../evidence-details.md)")
                .replace("(evidence-details.md#", "(../../evidence-details.md#")
                .replace("(runs/", "(../../runs/"),
                encoding="utf-8",
            )
            result = MODULE.validate_paths([md_path], check_members=True)
            self.assertFalse(result["valid"])
            self.assertEqual(len(result["files"]), 2)
            self.assertTrue(any("Unassessed separately" in e for e in result["files"][1]["errors"]))

    def test_cli_git_ref_catches_uncommitted_link(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            md_path = write_fixture(root)
            subprocess.run(["git", "-C", str(root), "init", "--quiet"], check=True)
            subprocess.run(["git", "-C", str(root), "config", "user.email", "test@example.com"], check=True)
            subprocess.run(["git", "-C", str(root), "config", "user.name", "Test"], check=True)
            # Commit everything EXCEPT runs/run-1/manifest.json
            subprocess.run(
                ["git", "-C", str(root), "add", "migration.md", "evidence-details.md", "runs/native-20261118/per-project-counts.json"],
                check=True,
            )
            subprocess.run(["git", "-C", str(root), "commit", "-m", "init", "--quiet"], check=True)

            proc = subprocess.run(
                [sys.executable, str(SCRIPT), str(md_path), "--git-repo", str(root), "--git-ref", "HEAD"],
                capture_output=True,
                text=True,
            )
            self.assertEqual(proc.returncode, 1)
            payload = json.loads(proc.stdout)
            self.assertFalse(payload["valid"])
            self.assertTrue(any("not committed in HEAD" in e for e in payload["files"][0]["errors"]))

            # Commit manifest.json -> should now pass
            subprocess.run(["git", "-C", str(root), "add", "runs/run-1/manifest.json"], check=True)
            subprocess.run(["git", "-C", str(root), "commit", "-m", "add manifest", "--quiet"], check=True)
            proc2 = subprocess.run(
                [sys.executable, str(SCRIPT), str(md_path), "--git-repo", str(root), "--git-ref", "HEAD"],
                capture_output=True,
                text=True,
            )
            self.assertEqual(proc2.returncode, 0)


if __name__ == "__main__":
    unittest.main()
