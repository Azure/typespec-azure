import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("validate_migration_report.py")
SPEC = importlib.util.spec_from_file_location("validate_migration_report", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

VALID_REPORT = """# ExampleRule migration

## 1. Scope

The TypeSpec linter `@azure-tools/typespec-azure-resource-manager/example-rule` is assessed against Swagger linter [`ExampleRule`](https://github.com/Azure/azure-openapi-validator/blob/main/docs/example-rule.md). Original migration linter PR: [Azure/typespec-azure#1234](https://github.com/Azure/typespec-azure/pull/1234).

## 2. Coverage

All **490 / 490** frozen ARM projects were assessed with zero failures (`10` configured + `2` suppressed = `12`).

| Count                | Swagger linter | TypeSpec linter |
| -------------------- | -------------: | --------------: |
| Reported diagnostics |             10 |              12 |

**Assessed coverage:** **5 / 5 (100.0%)** project overlap (`0` Swagger-only; `1` TypeSpec-only).

**Analysis:** The TypeSpec linter matches all 10 Swagger occurrences and flags 2 unemitted source declarations. See [Why diagnostic counts differ](#3-why-diagnostic-counts-differ).

## 3. Why diagnostic counts differ

| Difference (with evidence) | Swagger diagnostics | TypeSpec diagnostics for the same check | analysis |
| --- | ---: | ---: | --- |
| [Unemitted source declarations](evidence-details.md) | 0 | 2 | Source-only operations absent from latest emitted Swagger. **Coverage status:** source scope. **Proposed action:** retain check. |

**Raw-count reconciliation:** **`10 - 12 = -2`** (`0` unresolved residual).

## 4. Function-level coverage

| Behavior | Result | analysis |
| --- | --- | --- |
| Flag violating pattern | Covered | Verified by `example-rule.ts:12` and `example-rule.test.ts:25` ([evidence-details.md](evidence-details.md)). |

## NOTES

- **Inputs:** Candidate `Azure/typespec-azure` `216ccf8e69`, specs `6eeeaa99a3a7`, baseline `swagger-arm-20261117-6eeeaa99`.
- **Counting evidence:** [evidence-details.md](evidence-details.md), [`runs/run-1/manifest.json`](runs/run-1/manifest.json), [`runs/native-20261118/per-project-counts.json`](runs/native-20261118/per-project-counts.json).
"""


def write_fixture(root: Path, report_text: str = VALID_REPORT, create_manifest: bool = True) -> Path:
    (root / "evidence-details.md").write_text("# Details\n", encoding="utf-8")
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

    def test_missing_manifest_link_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            md_path = write_fixture(Path(tmp), create_manifest=False)
            errs = MODULE.validate_report(md_path)
            self.assertTrue(any("runs/run-1/manifest.json" in e for e in errs))

    def test_section_2_grouped_cell_and_extra_row_fail(self):
        bad = VALID_REPORT.replace(
            "| Reported diagnostics |             10 |              12 |",
            "| Reported diagnostics |        10 / 5  |              12 |\n| Projects | 5 | 6 |",
        )
        with tempfile.TemporaryDirectory() as tmp:
            md_path = write_fixture(Path(tmp), bad)
            errs = MODULE.validate_report(md_path)
            self.assertTrue(any("exactly 1 data row" in e for e in errs))

        bad_slash = VALID_REPORT.replace(
            "| Reported diagnostics |             10 |              12 |",
            "| Reported diagnostics |         10 / 5 |              12 |",
        )
        with tempfile.TemporaryDirectory() as tmp:
            md_path = write_fixture(Path(tmp), bad_slash)
            errs = MODULE.validate_report(md_path)
            self.assertTrue(any("no '/'" in e for e in errs))

    def test_missing_assessed_coverage_analysis_and_anchor_fail(self):
        bad = (
            VALID_REPORT.replace("**Assessed coverage:**", "Coverage summary:")
            .replace("**Analysis:**", "Summary:")
            .replace("[Why diagnostic counts differ](#3-why-diagnostic-counts-differ)", "see section 3")
        )
        with tempfile.TemporaryDirectory() as tmp:
            md_path = write_fixture(Path(tmp), bad)
            errs = MODULE.validate_report(md_path)
            self.assertTrue(any("Assessed coverage" in e for e in errs))
            self.assertTrue(any("Analysis" in e for e in errs))
            self.assertTrue(any("#3-why-diagnostic-counts-differ" in e for e in errs))

    def test_prose_jargon_rejected_while_filenames_and_urls_allowed(self):
        bad = VALID_REPORT.replace(
            "The TypeSpec linter matches all 10 Swagger occurrences",
            "The native rule matches all 10 validator occurrences",
        )
        with tempfile.TemporaryDirectory() as tmp:
            md_path = write_fixture(Path(tmp), bad)
            errs = MODULE.validate_report(md_path)
            self.assertTrue(any("validator" in e for e in errs))
            self.assertTrue(any("native" in e for e in errs))

    def test_wrong_section_3_and_4_headers_fail(self):
        bad = VALID_REPORT.replace(
            "| Difference (with evidence) | Swagger diagnostics | TypeSpec diagnostics for the same check | analysis |",
            "| Difference | Swagger | TypeSpec | Analysis |",
        ).replace(
            "| Behavior | Result | analysis |",
            "| Behavior | Result | Analysis |",
        )
        with tempfile.TemporaryDirectory() as tmp:
            md_path = write_fixture(Path(tmp), bad)
            errs = MODULE.validate_report(md_path)
            self.assertTrue(any("Section 3" in e for e in errs))
            self.assertTrue(any("Section 4" in e for e in errs))

    def test_check_members_catches_boilerplate_stub(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            md_path = write_fixture(root)
            member_dir = root / "members" / "SubRuleA"
            member_dir.mkdir(parents=True)
            (member_dir / "migration.md").write_text(
                VALID_REPORT.replace("Flag violating pattern", "Unassessed separately")
                .replace("(evidence-details.md)", "(../../evidence-details.md)")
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
