#!/usr/bin/env python3
"""Deterministic validator for migration.md reports under the shared 4-section + NOTES contract."""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

EXPECTED_H2S = [
    "## 1. Scope",
    "## 2. Coverage",
    "## 3. Why diagnostic counts differ",
    "## 4. Function-level coverage",
    "## NOTES",
]

SECTION_2_HEADER_RE = re.compile(
    r"^\|\s*Count\s*\|\s*Swagger linter\s*\|\s*TypeSpec linter\s*\|$",
    re.MULTILINE,
)
SECTION_3_HEADER_RE = re.compile(
    r"^\|\s*Difference \(with evidence\)\s*\|\s*Swagger diagnostics(?:\s*\(raw / grouped\))?\s*\|\s*TypeSpec diagnostics for the same check\s*\|\s*analysis\s*\|$",
    re.MULTILINE,
)
SECTION_4_HEADER_RE = re.compile(
    r"^\|\s*Behavior\s*\|\s*Result\s*\|\s*analysis\s*\|$",
    re.MULTILINE,
)
FENCED_CODE_RE = re.compile(r"```.*?```", re.DOTALL)
INLINE_CODE_RE = re.compile(r"`[^`]+`")
MD_LINK_RE = re.compile(r"\[([^\]]+)\]\(([^)\s]+)\)")
URL_RE = re.compile(r"https?://\S+")


def _strip_non_prose(text: str) -> str:
    cleaned = FENCED_CODE_RE.sub("", text)
    cleaned = INLINE_CODE_RE.sub("", cleaned)
    cleaned = re.sub(r"\]\([^)]+\)", "]", cleaned)
    cleaned = URL_RE.sub("", cleaned)
    return cleaned


def _git_path_exists(git_repo: Path, git_ref: str, rel_posix: str) -> bool:
    res = subprocess.run(
        ["git", "-C", str(git_repo), "ls-tree", "-d", git_ref, "--", rel_posix],
        capture_output=True,
        text=True,
    )
    if res.returncode == 0 and res.stdout.strip():
        return True
    res2 = subprocess.run(
        ["git", "-C", str(git_repo), "ls-tree", git_ref, "--", rel_posix],
        capture_output=True,
        text=True,
    )
    return res2.returncode == 0 and bool(res2.stdout.strip())


def validate_report(
    md_path: Path,
    *,
    git_repo: Path | None = None,
    git_ref: str | None = None,
) -> list[str]:
    """Validate one migration.md file against the shared 4-section + NOTES contract."""
    errors: list[str] = []
    if not md_path.exists():
        return [f"File does not exist: {md_path}"]

    text = md_path.read_text(encoding="utf-8")

    h2s = re.findall(r"^## .+$", text, re.MULTILINE)
    if h2s != EXPECTED_H2S:
        errors.append(f"Expected exact H2 headings {EXPECTED_H2S}, got {h2s}")

    sections: dict[str, str] = {}
    parts = re.split(r"^(## .+)$", text, flags=re.MULTILINE)
    for i in range(1, len(parts), 2):
        sections[parts[i].strip()] = parts[i + 1]

    # Section 2 checks
    s2 = sections.get("## 2. Coverage", "")
    if re.search(r"^### ", s2, re.MULTILINE):
        errors.append("Section 2 must not contain ### subheadings.")
    if not SECTION_2_HEADER_RE.search(s2):
        errors.append(
            "Section 2 missing exact 3-column header '| Count | Swagger linter | TypeSpec linter |'."
        )
    tbl_lines = [line.strip() for line in s2.splitlines() if line.strip().startswith("|")]
    if len(tbl_lines) != 3:
        errors.append(
            f"Section 2 table must contain exactly 1 data row ('Reported diagnostics'), found {max(0, len(tbl_lines) - 2)}."
        )
    else:
        cells = [c.strip() for c in tbl_lines[2].strip("|").split("|")]
        if len(cells) != 3 or cells[0] != "Reported diagnostics":
            errors.append(
                f"Section 2 row label must be 'Reported diagnostics', got {cells[0] if cells else ''}."
            )
        else:
            for col_name, val in (("Swagger linter", cells[1]), ("TypeSpec linter", cells[2])):
                if "/" in val:
                    errors.append(
                        f"Section 2 '{col_name}' cell must be a single scoped raw count (no '/'), got {val!r}."
                    )
    if "**Assessed coverage:**" not in s2:
        errors.append("Section 2 missing required '**Assessed coverage:**' summary.")
    if "**Analysis:**" not in s2:
        errors.append("Section 2 missing required '**Analysis:**' summary.")
    if "[Why diagnostic counts differ](#3-why-diagnostic-counts-differ)" not in s2:
        errors.append(
            "Section 2 missing required link '[Why diagnostic counts differ](#3-why-diagnostic-counts-differ)'."
        )

    # Section 3 checks
    s3 = sections.get("## 3. Why diagnostic counts differ", "")
    if not SECTION_3_HEADER_RE.search(s3):
        errors.append(
            "Section 3 missing exact contract table headers: "
            "'| Difference (with evidence) | Swagger diagnostics [(raw / grouped)] | TypeSpec diagnostics for the same check | analysis |'."
        )
    if "**Raw-count reconciliation:**" not in s3:
        errors.append("Section 3 missing required '**Raw-count reconciliation:**' line.")

    # Section 4 checks
    s4 = sections.get("## 4. Function-level coverage", "")
    if not SECTION_4_HEADER_RE.search(s4):
        errors.append("Section 4 missing exact header '| Behavior | Result | analysis |'.")

    # Boilerplate stub check
    if re.search(r"unassessed separately", text, re.IGNORECASE):
        errors.append("Report contains boilerplate 'Unassessed separately' stub text.")

    # Reader-facing terminology check
    prose = _strip_non_prose(text)
    if re.search(r"\bvalidator\b", prose, re.IGNORECASE):
        errors.append("Reader-facing prose uses 'validator'; use 'Swagger linter' instead.")
    if re.search(r"\bnative\b", prose, re.IGNORECASE):
        errors.append("Reader-facing prose uses 'native'; use 'TypeSpec linter' instead.")

    # Relative link integrity checks
    for _, target in MD_LINK_RE.findall(text):
        if target.startswith("#") or target.startswith("http://") or target.startswith("https://"):
            continue
        clean = target.split("#", 1)[0]
        if not clean:
            continue
        resolved = (md_path.parent / clean).resolve()
        if not resolved.exists():
            errors.append(f"Broken relative link (missing on disk): {target}")
            continue
        if git_repo is not None and git_ref is not None:
            try:
                rel_to_repo = resolved.relative_to(git_repo.resolve()).as_posix()
            except ValueError:
                errors.append(f"Relative link escapes git repo root: {target}")
                continue
            if not _git_path_exists(git_repo, git_ref, rel_to_repo):
                errors.append(f"Relative link not committed in {git_ref}: {target} ({rel_to_repo})")

    return errors


def validate_paths(
    paths: list[Path],
    *,
    check_members: bool = False,
    git_repo: Path | None = None,
    git_ref: str | None = None,
) -> dict[str, object]:
    targets: list[Path] = []
    seen: set[Path] = set()
    for path in paths:
        resolved = path.resolve()
        if resolved not in seen:
            seen.add(resolved)
            targets.append(resolved)
        if check_members:
            members_dir = resolved.parent / "members"
            if members_dir.is_dir():
                for member_md in sorted(members_dir.glob("*/migration.md")):
                    m_res = member_md.resolve()
                    if m_res not in seen:
                        seen.add(m_res)
                        targets.append(m_res)

    results = []
    all_valid = True
    for target in targets:
        errs = validate_report(target, git_repo=git_repo, git_ref=git_ref)
        if errs:
            all_valid = False
        results.append({"file": str(target), "valid": not errs, "errors": errs})

    return {"valid": all_valid, "files": results}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Validate migration.md report(s) against the shared 4-section + NOTES contract."
    )
    parser.add_argument("reports", nargs="+", type=Path, help="Path(s) to migration.md file(s).")
    parser.add_argument(
        "--check-members",
        action="store_true",
        help="Also discover and validate members/*/migration.md beside each supplied report.",
    )
    parser.add_argument(
        "--git-repo",
        type=Path,
        default=None,
        help="Optional Git repository root to verify relative links are committed at --git-ref.",
    )
    parser.add_argument(
        "--git-ref",
        default="HEAD",
        help="Git ref to verify relative links against when --git-repo is provided (default: HEAD).",
    )
    args = parser.parse_args(argv)

    result = validate_paths(
        args.reports,
        check_members=args.check_members,
        git_repo=args.git_repo,
        git_ref=args.git_ref if args.git_repo else None,
    )
    print(json.dumps(result, indent=2))
    return 0 if result["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
