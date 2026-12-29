#!/usr/bin/env python3
"""Validate migration.md presentation and links under the six-section report contract."""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import unquote

EXPECTED_H2S = [
    "## Scope",
    "## Coverage",
    "## Why diagnostic counts differ",
    "## One-sided cases",
    "## Function-level coverage",
    "## Notes",
]
COVERAGE_HEADERS = [
    "Swagger valid grouped findings",
    "TypeSpec valid grouped findings",
    "Percentage",
    "TypeSpec impacted projects",
    "TypeSpec impacted spec files",
]
COMPARISON_ROWS = [
    "Equivalent cases",
    "Swagger False positives",
    "TypeSpec False Positives",
    "Functional issues",
    "TypeSpec Improvements",
    "Grouped cases (all observations)",
    "Raw diagnostics",
]
ONE_SIDED_CATEGORIES = [
    "Swagger False positives",
    "TypeSpec False Positives",
    "Functional issues - Swagger",
    "Functional issues - TypeSpec",
    "TypeSpec Improvements",
    "Needs investigation",
    "Outside comparison scope",
]
NOTE_LABELS = [
    "Count basis",
    "TypeSpec impact and files",
    "Percentage",
    "Difference",
    "Raw difference",
    "Population scope",
    "Revisions and run policy",
    "Evidence",
]
FENCED_CODE_RE = re.compile(r"```.*?```", re.DOTALL)
INLINE_CODE_RE = re.compile(r"`[^`]+`")
MD_LINK_RE = re.compile(r"\[([^\]]+)\]\(([^)\s]+)\)")
URL_RE = re.compile(r"https?://\S+")
NUMBER_PATTERN = r"(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)"
NUMBER_RE = re.compile(NUMBER_PATTERN)
METRIC_STATUSES = frozenset(("Not assessed", "Unavailable", "Not applicable", "N/A"))


def _visible_cell(cell: str) -> str:
    return MD_LINK_RE.sub(r"\1", cell).strip().strip("*`")


def _valid_coverage_value(value: str, *, percentage: bool) -> bool:
    if value in METRIC_STATUSES:
        return True
    if percentage:
        match = re.fullmatch(
            r"(\d+(?:\.\d+)?)%(?:-(\d+(?:\.\d+)?)%)?"
            r"(?: \([A-Za-z][A-Za-z0-9 /-]*\))?",
            value,
        )
        return bool(match) and 0 <= float(match[1]) <= float(match[2] or match[1]) <= 100
    if NUMBER_RE.fullmatch(value):
        return True
    if re.fullmatch(rf"{NUMBER_PATTERN} confirmed; {NUMBER_PATTERN} pending", value):
        return True
    match = re.fullmatch(rf"({NUMBER_PATTERN})-({NUMBER_PATTERN})", value)
    return bool(match) and int(match[1].replace(",", "")) <= int(match[2].replace(",", ""))


def _table(
    section: str, name: str, headers: list[str], errors: list[str]
) -> list[list[str]]:
    lines = [line.strip() for line in section.splitlines() if line.strip().startswith("|")]
    cells = [re.split(r"(?<!\\)\|", line.strip("|")) for line in lines]
    rows = [[cell.strip() for cell in row] for row in cells]
    if not rows or rows[0] != headers:
        errors.append(f"{name} missing exact {len(headers)}-column header: {headers}.")
    if len(rows) < 2 or not all(re.fullmatch(r":?-{3,}:?", cell) for cell in rows[1]):
        errors.append(f"{name} missing Markdown table separator.")
    if any(len(row) != len(headers) for row in rows):
        errors.append(f"{name} table rows must have {len(headers)} columns.")
    return rows[2:]


def _markdown_anchors(text: str) -> set[str]:
    anchors = set(re.findall(r'<a\s+(?:id|name)=["\']([^"\']+)["\']', text))
    for heading in re.findall(
        r"^#{1,6}\s+(.+?)\s*#*\s*$", FENCED_CODE_RE.sub("", text), re.MULTILINE
    ):
        heading = MD_LINK_RE.sub(r"\1", heading).lower()
        slug = re.sub(r"[^\w\- ]", "", heading).replace(" ", "-")
        anchor = slug
        suffix = 0
        while anchor in anchors:
            suffix += 1
            anchor = f"{slug}-{suffix}"
        anchors.add(anchor)
    return anchors


def _strip_non_prose(text: str) -> str:
    cleaned = FENCED_CODE_RE.sub("", text)
    cleaned = re.sub(
        r"\bvalidator[ \t]+`\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?`", "", cleaned
    )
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
    """Check presentation, shared-overlap symmetry and links, not semantic validity."""
    errors: list[str] = []
    if not md_path.exists():
        return [f"File does not exist: {md_path}"]

    text = md_path.read_text(encoding="utf-8")

    report = FENCED_CODE_RE.sub("", text)
    h2s = re.findall(r"^## .+$", report, re.MULTILINE)
    if h2s != EXPECTED_H2S:
        errors.append(f"Expected exact H2 headings {EXPECTED_H2S}, got {h2s}")

    sections: dict[str, str] = {}
    parts = re.split(r"^(## .+)$", report, flags=re.MULTILINE)
    for i in range(1, len(parts), 2):
        sections[parts[i].strip()] = parts[i + 1]

    scope = sections.get("## Scope", "")
    if not re.match(
        r"\s*([_*])If any terminology in this report is unfamiliar, refer to the "
        r"\[shared glossary\]\([^)\s]+#terminology\) for definitions\.\1(?:\n|$)",
        scope,
    ):
        errors.append("Scope must start with the italic shared glossary sentence.")
    for label in ["Implementation PR", "Enablement PR"]:
        field = re.search(rf"^- \*\*{label}:\*\*[ \t]*(.*)$", scope, re.MULTILINE)
        if label == "Enablement PR" and field is None:
            continue
        if label == "Enablement PR" and not field[1]:
            errors.append("Omit Scope 'Enablement PR' when no verified PR exists; do not leave it empty.")
            continue
        if field is None or (
            field[1]
            and not re.fullmatch(
                r"\[[^\]]+\]\(https://github\.com/[^/\s]+/[^/\s]+/pull/\d+\)",
                field[1],
            )
        ):
            if label == "Enablement PR":
                errors.append("Scope 'Enablement PR' must contain only a verified PR link; omit it when none exists.")
            else:
                errors.append(f"Scope '{label}' field must contain only a verified PR link or be empty.")
    if re.search(r"\boriginal requirement\b", _strip_non_prose(scope), re.IGNORECASE):
        errors.append("Scope must omit a separate 'original requirement' link; retain evidence in behavior analysis.")

    coverage = sections.get("## Coverage", "")
    if re.search(r"^### ", coverage, re.MULTILINE):
        errors.append("Coverage must not contain ### subheadings.")
    rows = _table(coverage, "Coverage", COVERAGE_HEADERS, errors)
    if len(rows) != 1:
        errors.append(f"Coverage table must contain exactly 1 data row, found {len(rows)}.")
    elif len(rows[0]) == len(COVERAGE_HEADERS):
        for label, cell in zip(COVERAGE_HEADERS, rows[0]):
            value = _visible_cell(cell)
            if not _valid_coverage_value(value, percentage=label == "Percentage"):
                errors.append(
                    f"Coverage '{label}' must be an exact value, labeled confirmed/pending count, "
                    f"ordered range or explicit status, got {cell!r}."
                )

    comparison = _table(
        sections.get("## Why diagnostic counts differ", ""),
        "Why diagnostic counts differ",
        ["Comparison", "Swagger", "TypeSpec", "Explanation"],
        errors,
    )
    labels = [_visible_cell(row[0]) for row in comparison if row]
    if labels != COMPARISON_ROWS:
        errors.append(
            f"Why diagnostic counts differ must use exact seven-row order: {COMPARISON_ROWS}."
        )
    inapplicable = {
        "Swagger False positives": 2,
        "TypeSpec False Positives": 1,
        "TypeSpec Improvements": 1,
    }
    for row in comparison:
        if len(row) == 4:
            label = _visible_cell(row[0])
            col = inapplicable.get(label)
            if col is not None and row[col] != "-":
                errors.append(
                    f"'{row[0]}' inapplicable linter cell must be '-', not {row[col]!r}."
                )
            for index in (1, 2):
                if index == col:
                    continue
                value = _visible_cell(row[index])
                if not NUMBER_RE.fullmatch(value) and value not in METRIC_STATUSES:
                    errors.append(
                        f"'{label}' linter cells must contain a plain count or explicit unknown "
                        f"status; put qualifiers in Explanation, got {row[index]!r}."
                    )
            if label == "Equivalent cases":
                values = [_visible_cell(cell) for cell in row[1:3]]
                comparable = [
                    int(value.replace(",", "")) if NUMBER_RE.fullmatch(value) else value
                    for value in values
                ]
                if comparable[0] != comparable[1]:
                    errors.append(
                        "Equivalent cases must show the same shared overlap count or status "
                        "in both linter columns, not separate engine endpoint totals."
                    )

    one_sided = _table(
        sections.get("## One-sided cases", ""),
        "One-sided cases",
        ["Disposition", "Swagger-only", "TypeSpec-only"],
        errors,
    )
    if not one_sided or _visible_cell(one_sided[-1][0]) != "Total (unique observed cases)":
        errors.append("One-sided cases must end with 'Total (unique observed cases)'.")
    parents = []
    current_category = None
    for row in one_sided:
        if len(row) != 3:
            continue
        label = _visible_cell(row[0])
        if label == "Total (unique observed cases)":
            continue
        if row[0].lstrip().startswith("&nbsp;&nbsp;"):
            if current_category is None:
                errors.append("One-sided mechanisms must appear under a parent category.")
        else:
            parents.append(label)
            current_category = label if label in ONE_SIDED_CATEGORIES else None
            if current_category is None:
                errors.append(
                    "One-sided mechanisms must be indented under a parent category; "
                    "functional parents must identify Swagger or TypeSpec responsibility."
                )
    if parents != ONE_SIDED_CATEGORIES:
        errors.append(
            f"One-sided cases must use aligned parent categories in order: {ONE_SIDED_CATEGORIES}."
        )
    behavior = _table(
        sections.get("## Function-level coverage", ""),
        "Function-level coverage",
        ["Swagger behavior", "TypeSpec outcome and limit"],
        errors,
    )
    if not behavior:
        errors.append("Function-level coverage must include assessed behaviors and limits.")

    notes = sections.get("## Notes", "")
    for label in NOTE_LABELS:
        if f"**{label}:**" not in notes:
            errors.append(f"Notes missing required '**{label}:**' explanation.")
    if re.search(r"\{\{[^{}\n]+\}\}", text):
        errors.append("Report contains an unresolved template token.")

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
    link_text = FENCED_CODE_RE.sub(lambda match: " " * len(match[0]), text)
    link_text = INLINE_CODE_RE.sub(lambda match: " " * len(match[0]), link_text)
    for _, target in MD_LINK_RE.findall(link_text):
        if target.startswith("http://") or target.startswith("https://"):
            continue
        clean, _, fragment = target.partition("#")
        resolved = (md_path.parent / unquote(clean)).resolve() if clean else md_path.resolve()
        if not resolved.exists():
            errors.append(f"Broken relative link (missing on disk): {target}")
            continue
        if fragment and resolved.suffix.lower() == ".md":
            if unquote(fragment) not in _markdown_anchors(resolved.read_text(encoding="utf-8")):
                errors.append(f"Broken relative link fragment: {target}")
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
        description="Validate migration.md presentation and links against the shared six-section contract."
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
