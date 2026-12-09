import {
  DISPLAY_CATEGORIES,
  canonicalCategory,
  customizedAnswer,
  filterCodeLinks,
  filterFindings,
  filterLibraries,
  healthSummary,
  historyRows,
  languageLabel,
  libraryVariant,
  lineShare,
  mergeLibraries,
  patternLabel,
  patternResolver,
  reduciblePatterns,
  scanJudged,
  selectView,
  serviceName,
  trackerBreakdown,
  unpoolDataset,
} from "./data.ts";
import { HISTORY_EVENTS, type HistoryEvent } from "./history-events.ts";
import { findingReview, libraryReview, loadReviewState, type ReviewState } from "./human-review.ts";
import { LANGUAGES, PLANES, languageById } from "./languages.ts";
import {
  COVERAGE_LABELS,
  SUPPORT_LABELS,
  TRACKING_LABELS,
  closedAt,
  languageCapability,
  markerLine,
  newIssueUrl,
  parseIssueUrl,
  trackingStatus,
  type TrackingStatus,
} from "./tracking.ts";
import type {
  CandidateLink,
  Dataset,
  DeprecationStore,
  FeatureCoverage,
  FeatureMap,
  Filters,
  FindingRecord,
  Inventory,
  LibraryRow,
  PackageRecord,
  PatternCatalog,
  QualityStore,
  Snippet,
  TrackedItem,
  Tracker,
  TrackerLibrary,
  TrackingData,
  TrackingTarget,
} from "./types.ts";
export { filterCodeLinks, filterFindings } from "./data.ts";

type Child = Node | string | false | null | undefined;
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string | false | null | undefined,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const child of children)
    if (child !== false && child !== null && child !== undefined) node.append(child);
  return node;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  className?: string,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  return el(tag, className, text, ...children);
}

function btn(
  label: string,
  className: string,
  onClick: (event: MouseEvent) => void,
  ariaLabel?: string,
): HTMLButtonElement {
  const node = element("button", label, className);
  node.type = "button";
  if (ariaLabel) node.setAttribute("aria-label", ariaLabel);
  node.addEventListener("click", onClick);
  return node;
}

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);
const pushMap = <K, V>(map: Map<K, V[]>, key: K, value: V) => {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
};
const incMap = <K>(map: Map<K, number>, key: K, delta = 1) =>
  map.set(key, (map.get(key) ?? 0) + delta);

async function fetchJson<T>(url: string, valid?: (value: any) => boolean): Promise<T | null> {
  const res = await fetch(url, { cache: "no-store" }).catch(() => null);
  if (!res?.ok) return null;
  const parsed = await res.json();
  if (valid && !valid(parsed)) return null;
  return parsed as T;
}

function fillSelect(id: string, items: [string, string][], keepCurrent = false) {
  const select = byId<HTMLSelectElement>(id);
  const current = select.value;
  if (keepCurrent) select.replaceChildren(select.options[0]);
  for (const [value, label] of items)
    select.append(Object.assign(element("option", label), { value }));
  if (keepCurrent) select.value = items.some(([value]) => value === current) ? current : "";
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node as T;
}

// JavaScript package layouts (guidelines/javascript.md).
const JS_LAYOUT_TEXT = {
  none: "No generated folder: fully generated, no customization",
  wrapper:
    "Full wrapper: the emitter writes src/generated/ and everything else in src/ is handwritten code around it",
  merge:
    "Merge flow: generated/ holds the emitter output and a 3-way merge writes src/; customizations are what src/ changes",
} as const;
const mergeGapText = (gaps: string[]) =>
  `Generated code never reached src/ (the last generate ran without the 3-way merge): ${gaps
    .slice(0, 5)
    .map((path) => path.split("/generated/")[1] ?? path)
    .join(", ")}${gaps.length > 5 ? `, +${gaps.length - 5} more` : ""}`;

const control = (id: string) => byId<HTMLInputElement | HTMLSelectElement>(id);

let patternName = (id: string) => patternLabel(id);
let reviewState: ReviewState | null = null;
let rerender = () => {};
let tracking: TrackingData | null = null;
let quality: QualityStore | null = null;
let features: FeatureMap | null = null;
let resolvePatternId = (id: string) => id;

const linkedItems = (match: (target: TrackingTarget) => boolean): TrackedItem[] =>
  (tracking?.items ?? []).filter((item) => item.targets.some(match));
const patternItems = (id: string) =>
  linkedItems((target) => Boolean(target.pattern) && resolvePatternId(target.pattern!) === id);
const languageLimited = (finding: FindingRecord, patternId: string) =>
  languageCapability(features, patternId, finding.language)?.support === "language-limitation";

function featureFor(patternId: string) {
  const entry = features?.patterns[patternId];
  return entry ? { ...entry, feature: features!.features[entry.feature] ?? null } : null;
}

const trackingPill = (status: TrackingStatus | "untracked") =>
  element("span", TRACKING_LABELS[status], `pill tracking-${status}`);
const coveragePill = (coverage: FeatureCoverage) =>
  element("span", COVERAGE_LABELS[coverage], `pill coverage-${coverage}`);

function issueList(items: TrackedItem[]) {
  const list = element("span", undefined, "issue-list");
  for (const item of items) {
    const state =
      item.state === "unknown" ? "" : item.kind === "pull" ? `PR ${item.state}` : item.state;
    const link = Object.assign(
      externalLink(item.url, `${item.repo.split("/")[1]}#${item.number}`),
      {
        className: `issue-link issue-${item.state}`,
        title: [
          item.title,
          state,
          item.assignees.length ? `assigned to ${item.assignees.join(", ")}` : "",
        ]
          .filter(Boolean)
          .join(" · "),
      },
    );
    list.append(link);
    for (const pull of item.pullRequests.filter((entry) => entry.state !== "closed"))
      list.append(
        Object.assign(externalLink(pull.url, `PR ${pull.repo.split("/")[1]}#${pull.number}`), {
          className: `issue-link issue-${pull.state}`,
          title: `${pull.title} · ${pull.draft ? "draft" : pull.state}`,
        }),
      );
  }
  return list;
}

interface IssueDraft {
  heading: string;
  title: string;
  body: string;
  target: TrackingTarget;
  repos: { repo: string; label: string }[];
  defaultRepo: string;
}

function issueRepos(languages: string[], coverage: FeatureCoverage | null) {
  const repos = [
    { repo: "Azure/typespec-azure", label: "TCGC and Azure libraries (Azure/typespec-azure)" },
    { repo: "microsoft/typespec", label: "TypeSpec core and emitters (microsoft/typespec)" },
  ];
  for (const id of languages) {
    const language = languageById.get(id as never);
    if (language?.emitterRepo && !repos.some((item) => item.repo === language.emitterRepo))
      repos.push({
        repo: language.emitterRepo,
        label: `${language.label} emitter (${language.emitterRepo})`,
      });
  }
  repos.push({
    repo: "Azure/azure-rest-api-specs",
    label: "Spec change (Azure/azure-rest-api-specs)",
  });
  for (const id of languages) {
    const language = languageById.get(id as never);
    if (!language) continue;
    const existing = repos.find((item) => item.repo === language.repo);
    if (existing) existing.label = `${language.label} emitter and SDK (${language.repo})`;
    else repos.push({ repo: language.repo, label: `${language.label} SDK (${language.repo})` });
  }
  const sdk = languageById.get(languages[0] as never)?.repo;
  const defaultRepo =
    coverage === "exists" || coverage === "spec-fix"
      ? "Azure/azure-rest-api-specs"
      : coverage === "not-generator" && sdk
        ? sdk
        : "Azure/typespec-azure";
  return { repos, defaultRepo };
}

const dashboardLink = (params: Record<string, string>) =>
  `${location.origin}${location.pathname}?${new URLSearchParams(params)}`;

function openIssueDialog(draft: IssueDraft) {
  let dialog = document.getElementById("issue-dialog") as HTMLDialogElement | null;
  if (!dialog) {
    dialog = Object.assign(element("dialog", undefined, "issue-dialog"), {
      id: "issue-dialog",
    }) as HTMLDialogElement;
    document.body.append(dialog);
  }
  const marker = markerLine(draft.target);
  const repo = element(
    "select",
    undefined,
    undefined,
    ...draft.repos.map((item) =>
      Object.assign(element("option", item.label), { value: item.repo }),
    ),
  );
  repo.value = draft.defaultRepo;
  const title = Object.assign(element("input"), { value: draft.title });
  const body = Object.assign(element("textarea"), { rows: 12, value: draft.body });
  const open = Object.assign(externalLink("#", "Open prefilled issue on GitHub"), {
    className: "button-link",
  });
  const refresh = () => {
    const selectedRepo =
      draft.repos.find((item) => item.repo === repo.value)?.repo ?? draft.defaultRepo;
    open.href = safeHref(
      newIssueUrl({ repo: selectedRepo, title: title.value, body: body.value, marker }),
    );
  };
  for (const input of [repo, title, body]) input.addEventListener("input", refresh);
  refresh();

  const url = Object.assign(element("input"), {
    placeholder: "https://github.com/owner/repo/issues/123",
  });
  const steps = element("div", undefined, "muted");
  url.addEventListener("input", () => {
    const ref = parseIssueUrl(url.value);
    steps.replaceChildren();
    if (!url.value.trim()) return;
    if (!ref) {
      steps.append(element("p", "Paste a github.com issue or pull request link.", "warning"));
      return;
    }
    const copy = btn("Copy", "secondary small", () => {
      void navigator.clipboard?.writeText(marker).then(() => (copy.textContent = "Copied"));
    });
    const targetJson = Object.entries(draft.target)
      .map(([k, v]) => `"${k}": "${v}"`)
      .join(", ");
    steps.append(
      element("p", "Add this line in a comment (or the description) of that issue:"),
      element("code", marker, "marker-line"),
      " ",
      copy,
      " ",
      externalLink(ref.url, `Open ${ref.repo.split("/")[1]}#${ref.number}`),
      element(
        "p",
        `The dashboard finds it on its next publish. Without access to comment there, add {"url": "${ref.url}", ${targetJson}} to tracking/links.json by pull request.`,
      ),
    );
  });
  const form = Object.assign(
    element(
      "form",
      undefined,
      "issue-form",
      element("h2", draft.heading),
      element("label", "Repository", undefined, repo),
      element("label", "Title", undefined, title),
      element("label", "Description", undefined, body),
      element(
        "p",
        "GitHub opens with this text filled in; you review and submit it under your own account. The last line links the issue back here; keep it.",
        "muted",
      ),
      element(
        "div",
        undefined,
        "dialog-actions",
        open,
        Object.assign(element("button", "Close", "secondary"), { value: "close" }),
      ),
      element(
        "details",
        undefined,
        "definition",
        element("summary", "Already tracked in another issue or PR?"),
        element(
          "p",
          "Link it instead of filing a duplicate. Comments count, so this works on issues you did not write.",
        ),
        element("label", "Issue or pull request URL", undefined, url),
        steps,
      ),
    ),
    { method: "dialog" },
  );
  dialog.replaceChildren(form);
  dialog.showModal();
}

const trackButtons = (draft: () => IssueDraft) =>
  btn("File or link issue", "secondary small", () => openIssueDialog(draft()));

// The filter form: one string per control, plus the "accepted" checkbox.
type FormFilters = Required<
  Pick<
    Filters,
    | "plane"
    | "language"
    | "category"
    | "status"
    | "search"
    | "service"
    | "library"
    | "observation"
    | "customized"
    | "pattern"
  >
> & { accepted: boolean };

// A measured history point; null means "not measured", never zero.
type TrendRow = { observedAt: string } & Record<string, number | null | string | undefined>;
// A line: its row key, label, and a class or a color (per-language lines use a color).
type TrendSeries = { key: string; label: string; className?: string; color?: string };

// Line colors per language, in fixed order so a language keeps its color whatever is filtered:
// the first five slots of the validated categorical palette (adjacent CVD ΔE ≥ 9). Lines are
// direct-labelled at their ends, as three of the hues are below 3:1 contrast on white.
const LANGUAGE_COLORS: Record<string, string> = {
  python: "#2a78d6",
  java: "#eb6834",
  dotnet: "#1baf7a",
  javascript: "#eda100",
  go: "#e87ba4",
};

// diagnostics.json: per-package file inventories, fetched when the diagnostics panel opens.
type Diagnostics = {
  packages?: Record<
    string,
    {
      scanId: string;
      sourceFiles: PackageRecord["sourceFiles"];
      skipped: PackageRecord["coverage"]["skipped"];
    }
  >;
};

const repositories = new Set(LANGUAGES.map((language) => language.repo));
export function fileUrl(repo: string, commit: string, path: string, tree = false): string {
  if (
    !repositories.has(repo) ||
    !/^[a-f0-9]{40}$/.test(commit) ||
    !path ||
    path.startsWith("/") ||
    path.includes("\\") ||
    path.split("/").some((part) => !part || part === "." || part === "..")
  ) {
    throw new Error("Invalid public source location");
  }
  return `https://github.com/${repo}/${tree ? "tree" : "blob"}/${commit}/${path.split("/").map(encodeURIComponent).join("/")}`;
}
function safeHref(raw: string): string {
  if (raw === "#") return "#";
  const parsed = new URL(raw);
  if (parsed.protocol !== "https:" || parsed.hostname !== "github.com")
    throw new Error("Unsupported link target");
  const path = parsed.pathname
    .split("/")
    .map((segment) => encodeURIComponent(decodeURIComponent(segment)))
    .join("/");
  const query = parsed.searchParams.toString();
  const hash = parsed.hash
    ? `#${encodeURIComponent(decodeURIComponent(parsed.hash.slice(1)))}`
    : "";
  return `https://github.com${path}${query ? `?${query}` : ""}${hash}`;
}
function externalLink(url: string, label: string) {
  const link = el("a", "", label);
  link.href = safeHref(url);
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.setAttribute("aria-label", `${label} (opens in a new tab)`);
  return link;
}
export function coverageGroups<T extends { reason: string }>(skipped: T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of skipped) {
    if (!groups.has(item.reason)) groups.set(item.reason, []);
    groups.get(item.reason)!.push(item);
  }
  return [...groups.entries()];
}

function sourceLink(snippet: Snippet) {
  const url = new URL(snippet.sourceUrl);
  if (
    url.protocol !== "https:" ||
    url.hostname !== "github.com" ||
    !/^\/Azure\/azure-sdk-for-(python|net|js|java|go)\/blob\/[a-f0-9]{40}\//.test(url.pathname)
  ) {
    throw new Error("Invalid source URL in metrics data");
  }
  return externalLink(url.href, `${snippet.path}:${snippet.startLine}-${snippet.endLine}`);
}

const BUDGET_TITLES: Record<string, string> = {
  "File-count limit": "Outside the file-count budget",
  "File-size limit": "Above the per-file size budget",
  "Total-byte limit": "Outside the total-byte budget",
};

function renderPackage(item: PackageRecord) {
  const inventory = (title: string, files: { path: string; kind?: string }[], captured: boolean) =>
    el(
      "details",
      "file-group",
      el("summary", "", `${title} (${files.length})`),
      el(
        "div",
        "table-scroll",
        el(
          "table",
          "",
          el(
            "thead",
            "",
            el(
              "tr",
              "",
              el("th", "", "Source file"),
              el("th", "", captured ? "Provenance" : "Coverage"),
            ),
          ),
          el(
            "tbody",
            "",
            ...files.map((file) => {
              const label = file.path.startsWith(`${item.root}/`)
                ? file.path.slice(item.root.length + 1)
                : file.path;
              return el(
                "tr",
                "",
                el(
                  "td",
                  "",
                  item.commit
                    ? externalLink(fileUrl(item.repo, item.commit, file.path), label)
                    : label,
                ),
                el("td", "", captured ? file.kind : "Not captured"),
              );
            }),
          ),
        ),
      ),
    );
  return el(
    "details",
    "package-card",
    el(
      "summary",
      "",
      el("span", "language-tag", item.language),
      el("strong", "", item.package),
      el(
        "span",
        item.coverage.status === "failed" ? "badge warning" : "badge",
        item.coverage.status === "failed" ? "Collection failed" : "Partial inventory",
      ),
    ),
    el(
      "div",
      "package-body",
      el(
        "p",
        "package-stats",
        `${item.coverage.capturedFiles} of ${item.coverage.eligibleFiles} eligible source files captured · ${item.coverage.discoveredFiles} files discovered · Module v${item.moduleMajor}`,
      ),
      el(
        "p",
        "",
        `Analysis: ${item.analysisStatus === "missing" ? "Not run" : item.analysisStatus}${item.excluded ? " · Excluded by human" : ""}`,
      ),
      item.commit &&
        externalLink(
          fileUrl(item.repo, item.commit, item.root, true),
          `Browse package at ${item.commit.slice(0, 7)}`,
        ),
      el("p", "muted", `Scanned ${new Date(item.observedAt).toLocaleString()}`),
      el("p", "muted", item.coverage.note),
      item.packageOverride &&
        el(
          "p",
          "override",
          `Human override (${item.overrideStatus}): ${item.packageOverride.reason}`,
        ),
      ...[...item.coverage.errors, ...item.analysisErrors].map((m) =>
        el("p", "warning", `Error: ${m}`),
      ),
      ...item.limitations.map((m) => el("p", "muted", m)),
      Boolean(item.sourceFiles?.length) &&
        inventory("Captured source files", item.sourceFiles!, true),
      Boolean(item.coverage.skippedCount && !item.coverage.skipped.length) &&
        el(
          "p",
          "muted",
          `${item.coverage.skippedCount} files outside the scan budgets. The file list is kept for the latest scan only.`,
        ),
      ...coverageGroups(item.coverage.skipped).map(([reason, files]) =>
        inventory(BUDGET_TITLES[reason] ?? reason, files, false),
      ),
    ),
  );
}

function renderFinding(item: FindingRecord, inspect?: (id: string) => void, scanId?: string) {
  const items = linkedItems((target) => target.finding === item.id);
  const track = el(
    "p",
    "tracking-line",
    items.length > 0 && trackingPill(trackingStatus(items)),
    items.length > 0 && " ",
    items.length > 0 && issueList(items),
    items.length > 0 && " ",
    trackButtons(() => {
      const pattern = item.pattern ? patternName(item.pattern) : "";
      const feature = item.pattern ? featureFor(resolvePatternId(item.pattern)) : null;
      const language = languageById.get(item.language);
      const { repos } = issueRepos([item.language], feature?.coverage ?? null);
      const toEmitter = feature && ["gap", "partial"].includes(feature.coverage);
      return {
        heading: "Track this customization",
        title: `[${item.package}] ${item.category}: ${item.subtype}`,
        body: [
          `**Library:** ${languageLabel(item.language)} \`${item.package}\``,
          item.explanation,
          item.symbols.length
            ? `**Symbols:** ${item.symbols.map((name) => `\`${name}\``).join(", ")}`
            : "",
          pattern
            ? `**Pattern:** ${pattern}${feature ? ` (${COVERAGE_LABELS[feature.coverage].toLowerCase()}${feature.feature && feature.coverage !== "not-generator" ? `: ${feature.feature.name}` : ""})` : ""}`
            : "",
          item.snippets.length
            ? `**Source:**\n${item.snippets
                .slice(0, 5)
                .map(
                  (snippet) =>
                    `- [${snippet.path}#L${snippet.startLine}-L${snippet.endLine}](${snippet.sourceUrl})`,
                )
                .join("\n")}`
            : "",
          `Dashboard: ${dashboardLink({ library: item.identity, instance: item.id })}`,
        ]
          .filter(Boolean)
          .join("\n\n"),
        target: { finding: item.id, library: item.identity },
        repos,
        defaultRepo: toEmitter
          ? (language?.emitterRepo ?? "Azure/typespec-azure")
          : (language?.repo ?? repos[0].repo),
      };
    }),
  );
  return el(
    "article",
    "",
    el(
      "h3",
      "",
      `${item.package} (module v${item.moduleMajor}) - ${item.category}: ${item.subtype}`,
    ),
    el(
      "p",
      "badge",
      `${item.status} | ${item.counted ? "Included in headline metrics" : "Not counted"}`,
    ),
    el("p", "", item.explanation),
    el("p", "", `Affected symbols: ${item.symbols.join(", ")}`),
    item.pattern &&
      el(
        "p",
        "muted",
        `Pattern: ${patternName(item.pattern)} · generator-addressable: ${item.generatorAddressable ?? "unclear"}`,
      ),
    item.pattern &&
      item.reclassified &&
      el(
        "p",
        "muted",
        `Reclassified from "${patternName(item.reclassified.from)}": ${item.reclassified.note}`,
      ),
    el("p", "", `Handwritten evidence rationale: ${item.handwrittenRationale}`),
    el("p", "", `AI assessment: ${item.aiStatus}. ${item.reviewReason}`),
    inspect &&
      btn(
        "Inspect instance",
        "secondary",
        () => inspect(item.id),
        `Inspect instance ${item.package}: ${item.category} / ${item.subtype}`,
      ),
    item.overrideId &&
      el(
        "p",
        "override",
        `Human override ${item.overrideId}: ${item.overrideStatus}. ${item.overrideReason}`,
      ),
    item.overrideId &&
      item.aiAssessment?.finding &&
      el(
        "p",
        "",
        `Current AI interpretation (before override): ${item.aiAssessment.finding.category} / ${item.aiAssessment.finding.subtype}. ${item.aiAssessment.finding.explanation}. Review: ${item.aiAssessment.reason}`,
      ),
    item.rootCauseHypothesis &&
      el("p", "", `Root-cause hypothesis (not a measured fact): ${item.rootCauseHypothesis}`),
    ...item.snippets.map((snippet) =>
      el(
        "details",
        "",
        el(
          "summary",
          "",
          `Measured source evidence (${snippet.kind}, SHA-256 ${snippet.contentHash.slice(0, 12)})`,
        ),
        sourceLink(snippet),
        el("pre", "", el("code", "", snippet.text)),
      ),
    ),
    track,
    reviewState && findingReview(item, reviewState, rerender, scanId),
  );
}

// Code health section: figures, monthly churn, and a per-language table.
// Two or more shares on one 0-100% scale, labelled, so they compare at a glance.
function compareMeters(rows: [string, number, number][]) {
  const shown = rows.filter(([, , whole]) => whole);
  if (shown.length < 2) return null;
  const figure = element("div", undefined, "compare");
  shown.forEach(([label, part, whole], index) => {
    const row = element("div", undefined, "compare-row");
    row.append(
      element("span", label, "compare-label"),
      meter(part, whole, label, index ? "neutral" : "custom")!,
      element("span", percent(part, whole), "compare-value"),
    );
    figure.append(row);
  });
  return figure;
}

// A table cell: the figure, with a thin meter under it.
function cellWithMeter(text: string, part: number, whole: number) {
  const cell = element("td", undefined, "num meter-cell");
  cell.append(element("span", text));
  const bar = whole ? meter(part, whole, text) : null;
  if (bar) cell.append(bar);
  return cell;
}

function renderHealth(entries: Parameters<typeof healthSummary>[0]) {
  const section = byId("health-title").closest("section")!;
  section.hidden = !quality;
  if (!quality) return;
  const all = healthSummary(entries);
  const pct = (part: number, whole: number) => (whole ? percent(part, whole) : "—");
  byId("health-status").textContent = entries.length
    ? `${number.format(all.libraries)} libraries in view, history since ${quality.since} (computed ${formatDate(quality.computedAt)} UTC).`
    : "No library in view has history computed yet.";
  byId("health-kpis").replaceChildren(
    kpi(
      "Regeneration lead time",
      all.leadDays === null ? "—" : `${all.leadDays.toFixed(1)} days`,
      `Median from spec commit to SDK commit · ${number.format(all.regenerations)} regenerations`,
      "featured",
    ),
    kpi(
      "Regenerations with handwritten edits",
      pct(all.handwrittenInCommit, all.judgedRegenerations),
      `Handwritten files changed in the same pull request${all.handwrittenFollowUp ? ` · another ${pct(all.handwrittenFollowUp, all.judgedRegenerations)} within ${14} days` : ""}`,
      "",
      splitBar([
        { label: "Same PR", value: all.handwrittenInCommit, tone: "custom" },
        { label: "Within 14 days", value: all.handwrittenFollowUp, tone: "neutral" },
        {
          label: "No edits",
          value: all.judgedRegenerations - all.handwrittenInCommit - all.handwrittenFollowUp,
          tone: "generated",
        },
      ]),
    ),
    kpi(
      "Handwritten churn",
      all.churnPerKloc === null ? "—" : number.format(Math.round(all.churnPerKloc)),
      `Lines changed per 1,000 handwritten lines · ${compact.format(all.handwrittenLines)} lines in ${number.format(all.handwrittenCommits)} commits`,
    ),
    kpi(
      "Bug fixes in handwritten code",
      pct(all.bugFixesHandwritten, all.bugFixes),
      `${number.format(all.bugFixesHandwritten)} of ${number.format(all.bugFixes)} bug-fix commits${all.codeShare !== null ? ` · ${percent(all.codeShare * 100, 100)} of code is handwritten` : ""}`,
      "",
      compareMeters([
        ["Bug fixes", all.bugFixesHandwritten, all.bugFixes],
        [
          "Code",
          all.codeShare === null ? 0 : all.codeShare * 100,
          all.codeShare === null ? 0 : 100,
        ],
      ]),
    ),
  );
  byId("health-chart").replaceChildren(
    renderTrendChart(
      // The month the history was computed in is partial, so it is left off the chart.
      all.months
        .filter((item) => item.month < quality!.computedAt.slice(0, 7))
        .map((item) => ({
          observedAt: `${item.month}-01T00:00:00Z`,
          candidates: null,
          accepted: null,
          share: item.handwrittenLines,
        })),
      {
        series: [
          { key: "share", label: "Handwritten lines changed", className: "series-accepted" },
        ],
        format: (value) => compact.format(value),
      },
    ),
  );
  const languages = [...new Set(entries.map((item) => item.language))].sort();
  byId("health-rows").replaceChildren(
    ...languages.map((language) => {
      const langEntries = entries.filter((item) => item.language === language);
      const summary = healthSummary(langEntries);
      const judged = langEntries.every((item) => scanJudged(item));
      const share = judged && summary.codeShare !== null ? summary.codeShare * 100 : null;
      return el(
        "tr",
        "",
        el("td", "", languageLabel(language)),
        el("td", "num", number.format(summary.libraries)),
        el("td", "num", number.format(summary.regenerations)),
        el("td", "num", summary.leadDays === null ? "—" : summary.leadDays.toFixed(1)),
        cellWithMeter(
          judged ? pct(summary.handwrittenInCommit, summary.judgedRegenerations) : "Not judged",
          judged ? summary.handwrittenInCommit : 0,
          judged ? summary.judgedRegenerations : 0,
        ),
        el(
          "td",
          "num",
          judged && summary.churnPerKloc !== null
            ? number.format(Math.round(summary.churnPerKloc))
            : "—",
        ),
        cellWithMeter(
          judged
            ? `${pct(summary.bugFixesHandwritten, summary.bugFixes)} of ${number.format(summary.bugFixes)}`
            : "Not judged",
          judged ? summary.bugFixesHandwritten : 0,
          judged ? summary.bugFixes : 0,
        ),
        cellWithMeter(
          share !== null ? percent(share, 100) : "—",
          share ?? 0,
          share !== null ? 100 : 0,
        ),
      );
    }),
  );
}

const SVG = "http://www.w3.org/2000/svg";
function svg(tag: string, attributes: Record<string, string | number> = {}, text?: string) {
  const node = document.createElementNS(SVG, tag) as SVGElement;
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}
const number = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const percent = (part: number, whole: number) =>
  whole ? `${((part / whole) * 100).toFixed(1)}%` : "N/A";
function formatDate(value: string) {
  return `${value.slice(0, 10)} ${value.slice(11, 16)}`;
}
function niceMax(value: number) {
  if (value <= 4) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((item) => item * magnitude * 4 >= value)! * magnitude;
  return step * 4;
}

export function renderTrendChart(
  rows: TrendRow[],
  {
    showCandidates = true,
    series: custom,
    format = (value: number) => number.format(value),
    endLabels = false,
    events = [],
  }: {
    showCandidates?: boolean;
    series?: TrendSeries[];
    format?: (value: number) => string;
    endLabels?: boolean;
    events?: HistoryEvent[];
  } = {},
) {
  const width = 640;
  const height = 240;
  const left = 44;
  const right = endLabels ? 84 : 16;
  const top = 14;
  const bottom = 34;
  const series: TrendSeries[] =
    custom ??
    [
      {
        key: "candidates" as const,
        label: "Entry points",
        className: "series-candidates",
        show: showCandidates,
      },
      {
        key: "accepted" as const,
        label: "Reviewed customizations",
        className: "series-accepted",
        show: true,
      },
    ].filter((item) => item.show);
  const value = (row: TrendRow, key: string): number | null =>
    typeof row[key] === "number" ? (row[key] as number) : null;
  const values = rows
    .flatMap((row) => series.map((item) => value(row, item.key)))
    .filter((item): item is number => item !== null);
  const chart = svg("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": values.length
      ? `History of ${series.map((item) => item.label.toLowerCase()).join(" and ")} across ${rows.length} observations`
      : "No measured history for this scope",
    class: "trend-svg",
  });
  const max = niceMax(Math.max(1, ...values));
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const x = (index: number) =>
    left + (rows.length < 2 ? plotWidth / 2 : (index / (rows.length - 1)) * plotWidth);
  const y = (value: number) => top + plotHeight - (value / max) * plotHeight;
  for (let tick = 0; tick <= 4; tick++) {
    const level = (max / 4) * tick;
    chart.append(
      svg("line", { x1: left, x2: width - right, y1: y(level), y2: y(level), class: "grid" }),
      svg(
        "text",
        { x: left - 8, y: y(level) + 4, class: "axis-label", "text-anchor": "end" },
        format(level),
      ),
    );
  }
  const labelIndexes = [0, rows.length - 1].filter(
    (index, position, all) => index >= 0 && index < rows.length && all.indexOf(index) === position,
  );
  for (const index of labelIndexes) {
    chart.append(
      svg(
        "text",
        {
          x: x(index),
          y: height - 10,
          class: "axis-label",
          "text-anchor": rows.length < 2 ? "middle" : index === 0 ? "start" : "end",
        },
        formatDate(rows[index].observedAt),
      ),
    );
  }
  // Scan or review changes: a dashed marker just before the first observation on or after the
  // date, so a step caused by a re-run isn't read as a change in the SDKs.
  for (const event of events) {
    const index = rows.findIndex((row) => row.observedAt.slice(0, 10) >= event.date);
    if (index <= 0) continue;
    const at = rows.length < 2 ? x(index) : (x(index - 1) + x(index)) / 2;
    const marker = svg("g", { class: "event-marker" });
    marker.append(
      svg("line", { x1: at, x2: at, y1: top, y2: top + plotHeight, class: "event-line" }),
      svg(
        "text",
        { x: at - 4, y: top + 10, class: "event-label", "text-anchor": "end" },
        event.label,
      ),
      svg("title", {}, `${event.date} · ${event.label}: ${event.note}`),
    );
    chart.append(marker);
  }
  for (const item of series) {
    // Missing measurements break the line; they are never drawn as zero.
    let path = "";
    rows.forEach((row, index) => {
      const current = value(row, item.key);
      if (current === null) return;
      const previous = index > 0 ? value(rows[index - 1], item.key) : null;
      path += `${previous === null ? "M" : "L"}${x(index).toFixed(1)},${y(current).toFixed(1)}`;
    });
    // Presentation attributes, not inline style (the page's CSP blocks style attributes).
    const tone: Record<string, string> = item.color ? { fill: item.color } : {};
    if (path)
      chart.append(
        svg("path", {
          d: path,
          class: `line ${item.className ?? ""}`,
          ...(item.color ? { stroke: item.color } : {}),
        }),
      );
    rows.forEach((row, index) => {
      const current = value(row, item.key);
      if (current === null) return;
      const point = svg("circle", {
        cx: x(index),
        cy: y(current),
        r: 4,
        class: `point ${item.className ?? ""}`,
        ...tone,
      });
      point.append(
        svg("title", {}, `${formatDate(row.observedAt)} UTC · ${item.label}: ${format(current)}`),
      );
      chart.append(point);
    });
  }
  // Direct labels at each line's last point, nudged apart so they don't overlap.
  if (endLabels) {
    const labels = series
      .map((item) => {
        const last = [...rows.keys()]
          .reverse()
          .find((index) => value(rows[index], item.key) !== null);
        return last === undefined
          ? null
          : { label: item.label, x: x(last), y: y(value(rows[last], item.key)!) };
      })
      .filter((item): item is { label: string; x: number; y: number } => item !== null)
      .sort((a, b) => a.y - b.y);
    for (let index = 1; index < labels.length; index++)
      labels[index].y = Math.max(labels[index].y, labels[index - 1].y + 13);
    for (const item of labels)
      chart.append(svg("text", { x: item.x + 8, y: item.y + 4, class: "line-label" }, item.label));
  }
  if (!values.length) {
    chart.append(
      svg(
        "text",
        {
          x: left + plotWidth / 2,
          y: top + plotHeight / 2,
          class: "empty-label",
          "text-anchor": "middle",
        },
        "No measured values in this range",
      ),
    );
  }
  return chart;
}

function kpi(label: string, value: string, note: string, variant = "", figure?: Node | null) {
  return el(
    "article",
    `kpi metric-card ${variant}`.trim(),
    el("span", "metric-label", label),
    el("strong", `metric-value${value.length > 9 ? " metric-value-text" : ""}`, value),
    figure,
    el("span", "metric-note", note),
  );
}

type Part = { label: string; value: number; tone: "custom" | "generated" | "neutral" | "faint" };
function splitBar(parts: Part[]): HTMLElement | null {
  const shown = parts.filter((part) => part.value > 0);
  const total = shown.reduce((sum, part) => sum + part.value, 0);
  if (!total || shown.length < 2) return null;
  const bar = el("div", "split-bar");
  bar.setAttribute("role", "img");
  bar.setAttribute(
    "aria-label",
    shown
      .map((p) => `${p.label}: ${number.format(p.value)} (${percent(p.value, total)})`)
      .join("; "),
  );
  const legend = el("div", "split-legend");
  legend.setAttribute("aria-hidden", "true");
  for (const part of shown) {
    const seg = el("span", `split-part tone-${part.tone}`);
    seg.style.flexGrow = String(part.value);
    seg.title = `${part.label}: ${number.format(part.value)} (${percent(part.value, total)})`;
    bar.append(seg);
    legend.append(
      el("span", "split-key", el("span", `split-swatch tone-${part.tone}`), part.label),
    );
  }
  return el("div", "split", bar, legend);
}

function meter(part: number, whole: number, label: string, tone: Part["tone"] = "custom") {
  if (!whole) return null;
  const fill = el("span", "meter-fill");
  fill.style.width = `${Math.min(100, (part / whole) * 100)}%`;
  const track = Object.assign(el("div", `meter tone-${tone}`, fill), {
    title: `${label}: ${percent(part, whole)}`,
  });
  track.setAttribute("role", "img");
  track.setAttribute("aria-label", `${label}: ${percent(part, whole)}`);
  return track;
}

function renderCodeLink(item: CandidateLink, inspect: (id: string) => void, selected: boolean) {
  const parts = item.path.split("/");
  const button = btn(
    selected ? "Showing" : "Preview code",
    "secondary small",
    () => inspect(`candidate:${item.identity}:${item.path}`),
    `Preview code ${item.package}: ${item.path}`,
  );
  button.setAttribute("aria-pressed", String(Boolean(selected)));
  return el(
    "li",
    `code-link-row${selected ? " selected" : ""}`,
    el(
      "div",
      "code-file",
      externalLink(
        `${fileUrl(item.repo, item.commit, item.path)}#L${item.startLine}-L${item.endLine}`,
        parts.at(-1)!,
      ),
      el(
        "span",
        "code-path",
        `${parts.slice(-4, -1).join("/")} · lines ${item.startLine}–${item.endLine}`,
      ),
    ),
    button,
  );
}

const chips = (categories: string[], onPick: (category: string) => void) =>
  el(
    "span",
    "chip-list",
    ...categories.map((category) =>
      btn(
        category,
        "tag",
        (event) => {
          event.stopPropagation();
          onPick(category);
        },
        `Filter by ${category}`,
      ),
    ),
  );

export async function start() {
  const loadStatus = byId("load-status");
  try {
    let response: Response | null = await fetch("./dashboard.json", { cache: "no-store" }).catch(
      () => null,
    );
    if (!response?.ok) response = await fetch("./metrics.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`Metrics download failed: HTTP ${response.status}`);
    const data: Dataset = unpoolDataset(await response.json());
    if (
      data.schemaVersion !== 1 ||
      (data.historyVersion !== undefined && data.historyVersion !== 1) ||
      !Array.isArray(data.packages) ||
      !Array.isArray(data.findings)
    )
      throw new Error("Unsupported metrics data schema");
    for (const set of [data, ...(data.observations ?? [])])
      for (const item of set.findings ?? []) item.category = canonicalCategory(item.category);

    const [
      trackerRaw,
      inventoryRaw,
      catalogRaw,
      trackingRaw,
      deprecations,
      qualityRaw,
      featuresRaw,
    ] = await Promise.all([
      fetchJson<Tracker>("./tracker.json"),
      fetchJson<Inventory>("./inventory.json"),
      fetchJson<PatternCatalog>("./guidelines/patterns.json"),
      fetchJson<TrackingData>(
        "./tracking.json",
        (c) => c.trackingVersion === 1 && Array.isArray(c.items),
      ),
      fetchJson<DeprecationStore>(
        "./deprecated.json",
        (c) => c.version === 1 && Boolean(c.libraries),
      ),
      fetchJson<QualityStore>("./quality.json", (c) => c.version === 1 && Boolean(c.libraries)),
      fetchJson<FeatureMap>(
        "./tracking-features.json",
        (c) => c.version === 1 && Boolean(c.patterns),
      ),
    ]);
    let tracker: Tracker | null = null;
    if (trackerRaw) {
      if (trackerRaw.trackerVersion !== 1 || !Array.isArray(trackerRaw.libraries))
        throw new Error("Unsupported tracker data schema");
      tracker = trackerRaw;
      for (const library of tracker.libraries)
        library.categories = [...new Set(library.categories.map(canonicalCategory))];
      tracker.categories = DISPLAY_CATEGORIES;
    }
    let inventory: Inventory | null = null;
    if (inventoryRaw) {
      if (inventoryRaw.inventoryVersion !== 1 || !Array.isArray(inventoryRaw.libraries))
        throw new Error("Unsupported inventory data schema");
      inventory = inventoryRaw;
    }
    const catalog: PatternCatalog = catalogRaw ?? { patterns: [] };
    const resolvePattern = patternResolver(catalog);
    patternName = (id) => resolvePattern(id).name;
    resolvePatternId = (id) => resolvePattern(id).id;
    tracking = trackingRaw;
    quality = qualityRaw;
    features = featuresRaw;
    reviewState = await loadReviewState(catalog.patterns.map((item) => item.id));

    const allLibraries = mergeLibraries(tracker, data.packages, inventory, deprecations);
    fillSelect(
      "plane",
      PLANES.map((plane) => [plane.id, plane.label]),
    );
    const defaultPlane = inventory ? "data" : "";
    if (!inventory) byId("plane").closest("label")!.hidden = true;
    const languageItems = LANGUAGES.map((l): [string, string] => [l.id, languageLabel(l.id)]);
    const categoryItems = DISPLAY_CATEGORIES.map((v): [string, string] => [v, v]);
    const serviceItems = [...new Set(allLibraries.map((item) => item.service))]
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
      .map((v): [string, string] => [v, v]);
    for (const id of ["language", "q-language"]) fillSelect(id, languageItems);
    for (const id of ["category", "q-category"]) fillSelect(id, categoryItems);
    for (const id of ["service", "q-service"]) fillSelect(id, serviceItems);
    fillSelect(
      "library",
      [...allLibraries]
        .sort((a, b) => a.language.localeCompare(b.language) || a.package.localeCompare(b.package))
        .map((item) => [item.id, `${languageLabel(item.language)} · ${item.package}`]),
    );
    fillSelect(
      "observation",
      [...(data.observations ?? [])]
        .reverse()
        .map((obs) => [
          obs.observedAt,
          `${formatDate(obs.observedAt)} UTC · ${obs.id.slice(0, 7)}`,
        ]),
    );
    if (!tracker) {
      byId("customized").closest("label")!.hidden = true;
      byId<HTMLSelectElement>("measure").value = "candidates";
      for (const option of byId<HTMLSelectElement>("measure").options)
        option.hidden = option.value === "share" || option.value === "libraries";
    }

    const params = new URLSearchParams(location.search);
    const fields = [
      "plane",
      "language",
      "category",
      "status",
      "search",
      "service",
      "library",
      "observation",
      "customized",
      "pattern",
    ];
    for (const id of ["from", "group", "measure"])
      if (params.has(id)) control(id).value = params.get(id)!;
    for (const id of fields) control(id).value = params.get(id) ?? "";
    if (params.get("service")?.includes("/"))
      control("service").value = serviceName(params.get("service"));
    control("plane").value = params.has("plane") ? params.get("plane")! : defaultPlane;
    if (params.get("category") && !control("category").value)
      control("category").value = canonicalCategory(params.get("category")!);
    byId<HTMLInputElement>("accepted").checked = params.get("accepted") === "true";
    byId<HTMLInputElement>("fixed").checked = params.get("fixed") !== "false";
    byId<HTMLInputElement>("deprecated").checked = params.get("deprecated") === "true";
    let instance = params.get("instance") ?? "";
    const legacyStatus: Record<string, string> = {
      "one-off": "service-specific",
      "spec-candidate": "reducible",
    };
    const requestedStatus = params.get("patterns") ?? "reducible";
    let patternStatus = legacyStatus[requestedStatus] ?? requestedStatus;
    let trackingFilter = params.get("tracking") ?? "";
    let sort = params.get("sort") ?? (tracker ? "customized" : "package");
    let descending = params.has("descending")
      ? params.get("descending") === "true"
      : sort === "customized";
    let codeScope = "";
    let codeLimit = 10;
    let findingScope = "";
    let findingLimit = 20;
    const expandedLibraries = new Set<string>();
    rerender = () => update();

    let choicesFor = "";
    const fillChoices = () => {
      const plane = control("plane").value;
      const language = control("language").value;
      const key = `${plane}|${language}`;
      if (key === choicesFor) return;
      choicesFor = key;
      const scoped = allLibraries.filter(
        (item) => (!plane || item.plane === plane) && (!language || item.language === language),
      );
      const scopedServices = [...new Set(scoped.map((item) => item.service))]
        .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
        .map((value): [string, string] => [value, value]);
      fillSelect("service", scopedServices, true);
      fillSelect("q-service", scopedServices, true);
      fillSelect(
        "library",
        [...scoped]
          .sort(
            (a, b) => a.language.localeCompare(b.language) || a.package.localeCompare(b.package),
          )
          .map((item) => [item.id, `${languageLabel(item.language)} · ${item.package}`]),
        true,
      );
    };
    const update = () => {
      fillChoices();
      const filters = Object.fromEntries(
        fields.map((id) => [id, control(id).value]),
      ) as unknown as FormFilters;
      filters.accepted = byId<HTMLInputElement>("accepted").checked;
      const snapshot =
        data.observations?.find((item) => item.observedAt === filters.observation) ?? data;
      // Libraries come from the tracker (always current) joined to the selected scan observation.
      const merged = mergeLibraries(tracker, snapshot.packages, inventory, deprecations);
      const staleTracker = tracker
        ? tracker.libraries.length - merged.filter((row) => row.tracker).length
        : 0;
      // Deprecated libraries are left out of every count unless asked for.
      const includeDeprecated = byId<HTMLInputElement>("deprecated").checked;
      const deprecatedCount = merged.filter((row) => row.deprecated).length;
      const libraries = includeDeprecated ? merged : merged.filter((row) => !row.deprecated);
      const rows = filterLibraries(libraries, snapshot.findings, filters, resolvePattern);
      const identities = new Set(rows.filter((row) => row.scan).map((row) => row.scan!.identity));
      const scanFilters = {
        language: filters.language,
        category: filters.category,
        status: filters.status,
        accepted: filters.accepted,
        identities,
      };
      const view = selectView(snapshot, scanFilters);
      const beforePattern = filterFindings(view.findings, { search: filters.search });
      const findings = beforePattern.filter(
        (item) => !filters.pattern || resolvePattern(item.pattern).id === filters.pattern,
      );
      // Code links belong to matching libraries; they are files, not classified instances.
      const codeLinks = filterCodeLinks(view.scope, { language: filters.language });
      const semantic = Boolean(filters.status || filters.accepted);
      const libraryLevel = Boolean(filters.category);
      const failures = view.scope.filter(
        (item) =>
          item.coverage.status === "failed" ||
          item.coverage.errors.length ||
          item.analysisErrors.length,
      );
      loadStatus.textContent = failures.length
        ? `${failures.length} libraries have collection or assessment errors. Open collection diagnostics; results are incomplete.`
        : "Metrics loaded.";
      loadStatus.setAttribute("role", failures.length ? "alert" : "status");
      loadStatus.className = failures.length ? "status alert" : "status visually-hidden";

      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(filters)) if (value) query.set(key, String(value));
      if (!filters.plane && defaultPlane) query.set("plane", "");
      for (const id of ["from", "group", "measure"])
        if (control(id).value) query.set(id, control(id).value);
      if (!byId<HTMLInputElement>("fixed").checked) query.set("fixed", "false");
      if (includeDeprecated) query.set("deprecated", "true");
      if (instance) query.set("instance", instance);
      if (patternStatus !== "reducible") query.set("patterns", patternStatus);
      if (trackingFilter) query.set("tracking", trackingFilter);
      query.set("sort", sort);
      query.set("descending", String(descending));
      history.replaceState(null, "", `${location.pathname}${query.size ? `?${query}` : ""}`);

      control("q-language").value = filters.language;
      control("q-service").value = filters.service;
      control("q-category").value = filters.category;
      control("q-review").value = filters.accepted ? "counted" : "";

      const inspect = (id: string) => {
        instance = id;
        update();
        byId("instance-detail").focus({ preventScroll: true });
        if (matchMedia("(max-width: 900px)").matches)
          byId("instance-detail").scrollIntoView({ block: "start" });
      };
      const pickCategory = (category: string) => {
        control("category").value = category;
        control("library").value = "";
        instance = "";
        update();
      };

      // Overview
      const tracked = rows.filter((row): row is LibraryRow & { tracker: TrackerLibrary } =>
        Boolean(row.tracker),
      );
      const customized = tracked.filter((row) => row.tracker.customized);
      // Libraries the tracker doesn't list are answered from their code scan where the
      // language's rule is settled (customizedAnswer), so new libraries still count.
      const answered = rows.filter((row) => customizedAnswer(row) !== null);
      const customizedAll = answered.filter((row) => customizedAnswer(row) === true);
      const fromScans = answered.length - tracked.length;
      // With a category filter, how many libraries in the plane have that category at all.
      const planeTotal = filters.category
        ? filterLibraries(
            libraries,
            snapshot.findings,
            { ...filters, category: "" },
            resolvePattern,
          ).length
        : rows.length;
      const categoryCard = filters.category
        ? kpi(
            `Libraries with ${filters.category}`,
            number.format(rows.length),
            `${percent(rows.length, planeTotal)} of ${number.format(planeTotal)} libraries in view without the category filter`,
            "featured",
            meter(rows.length, planeTotal, `Share of libraries with ${filters.category}`),
          )
        : null;
      const repos = new Set(rows.map((row) => row.repo));
      const scanned = rows.filter((row) => row.scan);
      const latest = scanned
        .map((row) => row.scan!.observedAt)
        .sort()
        .at(-1);
      byId("observation-meta").textContent = [
        `${number.format(rows.length)} ${rows.length === 1 ? "library" : "libraries"} across ${repos.size} Azure SDK ${repos.size === 1 ? "repository" : "repositories"}`,
        tracker
          ? `Manual tracker: ${number.format(tracker.libraries.length)} libraries (${tracker.source})${staleTracker ? `, ${number.format(staleTracker)} no longer in the SDK repositories and left out` : ""}`
          : "No manual tracker loaded",
        deprecatedCount
          ? includeDeprecated
            ? `${number.format(deprecatedCount)} deprecated included`
            : `${number.format(deprecatedCount)} deprecated left out`
          : "",
        `${scanned.length} with scanned code${filters.observation ? ` as of ${formatDate(filters.observation)} UTC` : latest ? `, latest ${formatDate(latest)} UTC` : ""}`,
      ]
        .filter(Boolean)
        .join(" | ");
      // Share of code lines that are handwritten, across scanned libraries with a line count.
      const share = lineShare(scanned.map((row) => row.scan!));
      const shareCard = kpi(
        "Handwritten code",
        share.total ? percent(share.handwritten, share.total) : "—",
        share.total
          ? `${compact.format(share.handwritten)} of ${compact.format(share.total)} code lines in ${number.format(share.counted)} ${share.counted === 1 ? "library" : "libraries"}${share.missing ? ` · ${number.format(share.missing)} not counted yet` : ""}${scanned.some((row) => !scanJudged(row.scan)) ? " · JavaScript scans from before its layout rule not counted" : ""}`
          : "Line counts appear once libraries are counted",
        "",
        meter(share.handwritten, share.total, "Handwritten share of code lines"),
      );
      // The manual tracker drives the overview on the data plane, which it covers; elsewhere
      // (management, provisioning, all planes) the cards come from the code scans.
      // Only when every library in view is on the data plane: with all planes selected the
      // tracker covers a small part of the view, so the scan-based cards describe it better.
      if (tracked.length && rows.every((row) => row.plane === "data")) {
        const counts = new Map<string, number>();
        for (const row of customized)
          for (const category of row.tracker.categories)
            counts.set(category, (counts.get(category) ?? 0) + 1);
        const [top, topCount] =
          [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ??
          (["N/A", 0] as [string, number]);
        // The pattern on the most libraries among reviewed customizations in view: the reason
        // behind the code, where the tracker's categories only say where it sits.
        const libraryCount = new Map<string, Set<string>>();
        for (const item of view.accepted) {
          const id = resolvePattern(item.pattern).id;
          if (id === "unpatterned") continue;
          if (!libraryCount.has(id)) libraryCount.set(id, new Set());
          libraryCount.get(id)!.add(item.identity);
        }
        const [topId, topLibraries] = [...libraryCount].sort(
          (a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]),
        )[0] ?? ["", new Set<string>()];
        const topReason = topId
          ? { name: resolvePattern(topId).name, libraries: topLibraries.size }
          : null;
        const services = new Set(rows.map((row) => row.service)).size;
        const langs = new Set(rows.map((row) => row.language)).size;
        byId("metric-cards").replaceChildren(
          categoryCard ??
            kpi(
              "Customized libraries",
              percent(customizedAll.length, answered.length),
              `${number.format(customizedAll.length)} of ${number.format(answered.length)} libraries${fromScans > 0 ? ` · ${number.format(fromScans)} not in the tracker, answered from their code scan` : ""}`,
              "featured",
              splitBar([
                { label: "Customized", value: customizedAll.length, tone: "custom" },
                {
                  label: "Fully generated",
                  value: answered.length - customizedAll.length,
                  tone: "generated",
                },
                { label: "Not known", value: rows.length - answered.length, tone: "faint" },
              ]),
            ),
          shareCard,
          kpi(
            "Libraries in view",
            number.format(rows.length),
            `${services} ${services === 1 ? "service" : "services"} · ${langs} ${langs === 1 ? "language" : "languages"}`,
          ),
          topReason
            ? kpi(
                filters.category ? `Most common in ${filters.category}` : "Most common reason",
                topReason.name,
                `${number.format(topReason.libraries)} ${topReason.libraries === 1 ? "library" : "libraries"} (reviewed customizations)${filters.category ? "" : ` · tracker's top category: ${top} (${number.format(topCount)})`}`,
              )
            : kpi(
                "Most common customization",
                top,
                `${number.format(topCount)} ${topCount === 1 ? "library" : "libraries"} · ${percent(topCount, tracked.length)} of tracked`,
              ),
          ...(filters.category
            ? []
            : [
                kpi(
                  "Fully generated",
                  number.format(answered.length - customizedAll.length),
                  `${percent(answered.length - customizedAll.length, answered.length)} need no handwritten code`,
                  "generated",
                ),
              ]),
        );
      } else {
        // Only languages with settled detection rules can say a library is customized.
        const judged = scanned.filter((row) => scanJudged(row.scan));
        const judgedIds = new Set(judged.map((row) => row.scan!.identity));
        const withCode = new Set(
          codeLinks.filter((item) => judgedIds.has(item.identity)).map((item) => item.identity),
        ).size;
        const unsettled = scanned.length - judged.length;
        const notScanned = rows.length - scanned.length;
        const reviewed = view.assessed.length || view.accepted.length;
        byId("metric-cards").replaceChildren(
          categoryCard ??
            kpi(
              "Libraries with handwritten code",
              judged.length
                ? percent(withCode, judged.length)
                : scanned.length
                  ? "—"
                  : "Not scanned",
              judged.length
                ? `${number.format(withCode)} of ${number.format(judged.length)} scanned libraries${unsettled ? ` · ${number.format(unsettled)} JavaScript not judged` : ""}${notScanned ? ` · ${number.format(notScanned)} not scanned` : ""}`
                : scanned.length
                  ? "Detection rules for these languages are not settled yet"
                  : rows.length
                    ? "No library in this view has been scanned yet"
                    : "No library matches these filters",
              "featured",
              splitBar([
                { label: "Handwritten code", value: withCode, tone: "custom" },
                { label: "Fully generated", value: judged.length - withCode, tone: "generated" },
                { label: "JavaScript not judged", value: unsettled, tone: "neutral" },
                { label: "Not scanned", value: notScanned, tone: "faint" },
              ]),
            ),
          shareCard,
          kpi(
            "Customization entry points",
            semantic ? "—" : number.format(codeLinks.length),
            "Handwritten files found by the language guidelines",
          ),
          kpi(
            "Reviewed customizations",
            reviewed ? number.format(view.accepted.length) : "Not reviewed",
            reviewed
              ? `${number.format(view.unassessed.filter((item) => item.customizationLinks?.length && scanJudged(item)).length)} libraries with handwritten code awaiting review`
              : `None of these ${number.format(view.scope.length)} libraries has an AI review yet`,
          ),
          kpi(
            "Fully generated",
            judged.length ? number.format(judged.length - withCode) : "—",
            judged.length
              ? `${percent(judged.length - withCode, judged.length)} of judged libraries have no handwritten code`
              : "Shown once libraries are scanned",
            "generated",
          ),
        );
      }

      // Reducible customizations: statuses are decided across all libraries in the plane;
      // the table lists patterns that occur in the libraries matching the other filters and,
      // when a category is chosen, only patterns with reviewed findings in that category.
      const planeRows = libraries.filter((row) => !filters.plane || row.plane === filters.plane);
      const planeIds = new Set(
        planeRows.filter((row) => row.scan).map((row) => row.scan!.identity),
      );
      const patterns = reduciblePatterns(
        snapshot.findings.filter((item) => planeIds.has(item.identity)),
        planeRows,
        catalog,
        undefined,
        undefined,
        languageLimited,
      );
      const inScope = new Set(rows.filter((row) => row.scan).map((row) => row.scan!.identity));
      // Counts (instances, libraries, services, languages) cover only the libraries in view, so
      // a language or service filter doesn't compare against every language; the status
      // (reducible, service-specific…) is still decided across the whole plane.
      const planeStatus = new Map(patterns.map((pattern) => [pattern.id, pattern]));
      const viewPatterns = reduciblePatterns(
        snapshot.findings.filter((item) => inScope.has(item.identity)),
        rows,
        catalog,
        undefined,
        undefined,
        languageLimited,
      ).map((pattern) => {
        const plane = planeStatus.get(pattern.id);
        return plane ? { ...pattern, status: plane.status, recurring: plane.recurring } : pattern;
      });
      const scopedPatterns = viewPatterns.filter((pattern) =>
        snapshot.findings.some(
          (item) =>
            item.counted &&
            inScope.has(item.identity) &&
            (!filters.category || canonicalCategory(item.category) === filters.category) &&
            resolvePattern(item.pattern).id === pattern.id,
        ),
      );
      const reducible = scopedPatterns.filter((pattern) => pattern.status === "reducible");
      const patternTracking = new Map(
        scopedPatterns.map((pattern) => [pattern.id, trackingStatus(patternItems(pattern.id))]),
      );
      const reviewedLibraries = rows.filter(
        (row) =>
          row.scan &&
          row.scan.analysisStatus === "complete" &&
          (row.scan.customizationLinks?.length ?? 0) > 0,
      ).length;
      // Fully generated libraries need no review, so coverage counts libraries with code.
      const scannedLibraries = rows.filter(
        (row) => row.scan && (row.scan.customizationLinks?.length ?? 0) > 0,
      ).length;
      byId("reducible-kpis").replaceChildren(
        kpi(
          "Reducible patterns",
          reviewedLibraries ? number.format(reducible.length) : "—",
          reviewedLibraries
            ? `${number.format(reducible.filter((pattern) => pattern.recurring).length)} recur across services · of ${number.format(scopedPatterns.length)} patterns found`
            : "No libraries reviewed yet",
          "featured",
          reviewedLibraries
            ? meter(reducible.length, scopedPatterns.length, "Reducible share of patterns found")
            : null,
        ),
        kpi(
          "Reducible instances",
          reviewedLibraries
            ? number.format(reducible.reduce((sum, pattern) => sum + pattern.instances, 0))
            : "—",
          "Reviewed customizations that follow a reducible pattern",
        ),
        kpi(
          "Libraries affected",
          reviewedLibraries
            ? number.format(
                new Set(
                  snapshot.findings
                    .filter(
                      (item) =>
                        item.counted &&
                        inScope.has(item.identity) &&
                        !languageLimited(item, resolvePattern(item.pattern).id) &&
                        reducible.some((pattern) => pattern.id === resolvePattern(item.pattern).id),
                    )
                    .map((item) => item.identity),
                ).size,
              )
            : "—",
          "Libraries that would lose a customization",
        ),
        kpi(
          "Tracked in an issue",
          reducible.length
            ? percent(
                reducible
                  .filter((pattern) => patternTracking.get(pattern.id) !== "untracked")
                  .reduce((sum, pattern) => sum + pattern.instances, 0),
                reducible.reduce((sum, pattern) => sum + pattern.instances, 0),
              )
            : "—",
          `of reducible instances · ${number.format(reducible.filter((pattern) => patternTracking.get(pattern.id) !== "untracked").length)} of ${number.format(reducible.length)} patterns have an issue, ${number.format(reducible.filter((pattern) => patternTracking.get(pattern.id) === "in-progress").length)} with a PR open`,
        ),
        kpi(
          "Review coverage",
          percent(reviewedLibraries, scannedLibraries),
          `${number.format(reviewedLibraries)} of ${number.format(scannedLibraries)} libraries with handwritten code reviewed`,
          "generated",
        ),
      );
      const statuses: [string, string][] = [
        ["reducible", "Reducible"],
        ["needs-judgment", "Needs a human call"],
        ["service-specific", "Service-specific"],
        ["dormant", "Dormant only"],
        ["language-limitation", "Language limitation"],
        ["all", "All patterns"],
      ];
      const chipGroup = (
        hostId: string,
        choices: [string, string, number, boolean][],
        active: string,
        onPick: (id: string) => void,
      ) =>
        byId(hostId).replaceChildren(
          ...choices
            .filter(([id, , count, hideEmpty]) => !hideEmpty || count > 0 || active === id)
            .map(([id, label, count]) => {
              const chip = btn(`${label} (${count})`, "chip", () => {
                onPick(id);
                update();
              });
              chip.setAttribute("aria-pressed", String(active === id));
              return chip;
            }),
        );
      chipGroup(
        "reducible-filters",
        statuses.map(([id, label]) => [
          id,
          label,
          id === "all"
            ? scopedPatterns.length
            : scopedPatterns.filter((pattern) => pattern.status === id).length,
          id === "language-limitation",
        ]),
        patternStatus,
        (id) => (patternStatus = id),
      );
      const statusListed = scopedPatterns.filter(
        (pattern) => patternStatus === "all" || pattern.status === patternStatus,
      );
      const trackingChoices: [string, string][] = [
        ["", "Any tracking"],
        ["untracked", TRACKING_LABELS.untracked],
        ["open", TRACKING_LABELS.open],
        ["in-progress", TRACKING_LABELS["in-progress"]],
        ["done", TRACKING_LABELS.done],
        ["not-planned", TRACKING_LABELS["not-planned"]],
        ["unknown", TRACKING_LABELS.unknown],
      ];
      chipGroup(
        "reducible-tracking",
        trackingChoices.map(([id, label]) => [
          id,
          label,
          id
            ? statusListed.filter((pattern) => patternTracking.get(pattern.id) === id).length
            : statusListed.length,
          ["not-planned", "unknown"].includes(id),
        ]),
        trackingFilter,
        (id) => (trackingFilter = id),
      );
      const listed = statusListed.filter(
        (pattern) => !trackingFilter || patternTracking.get(pattern.id) === trackingFilter,
      );
      const statusLabel = Object.fromEntries(statuses);
      byId("reducible-status").replaceChildren(
        element(
          "span",
          reviewedLibraries
            ? `Based on ${number.format(reviewedLibraries)} AI-reviewed libraries in view. Unreviewed libraries are not counted either way. Counts cover the libraries in view; each pattern's status is decided across the whole ${filters.plane ? "plane" : "dashboard"}.${filters.category ? ` Showing patterns with reviewed “${filters.category}” findings.` : ""}`
            : "No library has been AI-reviewed yet, so no patterns are known.",
        ),
        element(
          "span",
          tracking?.refreshedAt
            ? ` Issue status as of ${formatDate(tracking.refreshedAt)} UTC.`
            : tracking?.items.length
              ? " Issue status was not refreshed for this publish; linked issues show as Linked."
              : "",
        ),
      );
      if (filters.pattern) {
        byId("reducible-status").append(
          " ",
          btn(
            `Pattern: ${resolvePattern(filters.pattern).name} ✕`,
            "chip",
            () => {
              control("pattern").value = "";
              update();
            },
            "Clear pattern filter",
          ),
        );
      }
      const identityRows = new Map(
        planeRows.filter((row) => row.scan).map((row) => [row.scan!.identity, row]),
      );
      const patternFindings = (id: string) =>
        snapshot.findings.filter(
          (item) =>
            item.counted && planeIds.has(item.identity) && resolvePattern(item.pattern).id === id,
        );
      const selectPattern = (id: string) => {
        control("pattern").value = id;
        control("library").value = "";
        instance = "";
        update();
        byId("explorer-title").scrollIntoView({ behavior: "smooth", block: "start" });
      };
      // Generator support, linked issues, and an action to file or link one.
      const patternTrackingCell = (pattern: (typeof scopedPatterns)[number]) => {
        const cell = element("td", undefined, "tracking-cell");
        const feature = featureFor(pattern.id);
        if (feature) {
          cell.append(coveragePill(feature.coverage));
          if (feature.feature && feature.coverage !== "not-generator")
            cell.append(
              Object.assign(element("div", feature.feature.name, "muted pattern-description"), {
                title: [feature.feature.whyShort, feature.note].filter(Boolean).join(" "),
              }),
            );
        }
        const items = patternItems(pattern.id);
        const state = patternTracking.get(pattern.id) ?? "untracked";
        cell.append(
          element(
            "div",
            undefined,
            "tracking-line",
            trackingPill(state),
            ...(items.length ? [" ", issueList(items)] : []),
          ),
        );
        const closed = state === "done" ? closedAt(items) : null;
        if (closed) {
          const since = new Set(
            patternFindings(pattern.id)
              .filter((item) => (identityRows.get(item.identity)?.scan?.observedAt ?? "") > closed)
              .map((item) => item.identity),
          ).size;
          if (since)
            cell.append(
              element(
                "div",
                `Still in ${since} ${plural(since, "library", "libraries")} scanned after it closed`,
                "pill pill-pending",
              ),
            );
        }
        cell.append(
          trackButtons(() => {
            const perLibrary = new Map<string, number>();
            for (const item of patternFindings(pattern.id)) incMap(perLibrary, item.identity);
            const libraryLines = [...perLibrary]
              .sort((a, b) => b[1] - a[1])
              .map(([identity, count]) => {
                const row = identityRows.get(identity);
                const label = row
                  ? `${languageLabel(row.language)} \`${row.package}\``
                  : `\`${identity}\``;
                const link = dashboardLink({
                  plane: filters.plane ?? "",
                  library: row?.id ?? "",
                  pattern: pattern.id,
                });
                return `- [${label}](${link}): ${count} ${plural(count, "instance")}`;
              });
            const shown = libraryLines.slice(0, 15);
            if (libraryLines.length > shown.length)
              shown.push(`- …and ${libraryLines.length - shown.length} more (see the dashboard)`);
            const info = feature?.feature;
            const support = feature
              ? `**Generator support:** ${COVERAGE_LABELS[feature.coverage]}${info && feature.coverage !== "not-generator" ? `: ${info.name}` : ""}.${info?.whyShort ? ` ${info.whyShort.replace(/([^.])$/, "$1.")}` : ""}${feature.note ? `\n\n${feature.note}` : ""}`
              : "";
            const { repos, defaultRepo } = issueRepos(pattern.languages, feature?.coverage ?? null);
            const planeStat = planeStatus.get(pattern.id) ?? pattern;
            return {
              heading: `Track “${pattern.name}”`,
              title:
                feature?.coverage === "gap" && info
                  ? `[Feature] ${info.name}: removes handwritten “${pattern.name}” code`
                  : `Handwritten “${pattern.name}” customizations in ${perLibrary.size} ${plural(perLibrary.size, "library", "libraries")}`,
              body: [
                `**Customization pattern:** ${pattern.name} (\`${pattern.id}\`)`,
                pattern.description,
                `**Where it shows up:** ${planeStat.instances} reviewed instances in ${planeStat.activeLibraries} active libraries across ${planeStat.services} ${plural(planeStat.services, "service")} (${planeStat.languages.map(languageLabel).join(", ")}). Dashboard status: ${statusLabel[pattern.status] ?? pattern.status}${pattern.status === "reducible" ? (pattern.recurring ? ", recurring" : ", one service so far") : ""}.`,
                support,
                pattern.languages
                  .concat(pattern.limitedLanguages ?? [])
                  .map((language) => {
                    const capability = languageCapability(features, pattern.id, language);
                    return capability
                      ? `- ${languageLabel(language)}: ${SUPPORT_LABELS[capability.support]}${capability.note ? ` (${capability.note})` : ""}`
                      : "";
                  })
                  .filter(Boolean)
                  .join("\n")
                  .replace(/^(?=.)/, "**By language:**\n"),
                `**Libraries**\n${shown.join("\n")}`,
                `Details, evidence and source links: ${dashboardLink({ plane: filters.plane ?? "", pattern: pattern.id })}`,
              ]
                .filter(Boolean)
                .join("\n\n"),
              target: { pattern: pattern.id },
              repos,
              defaultRepo,
            };
          }),
        );
        return cell;
      };
      byId("reducible-rows").replaceChildren(
        ...listed.map((pattern) => {
          const shownLimited = pattern.status === "language-limitation";
          const languageTag = (language: string, limitedHere: boolean) => {
            const capability = languageCapability(features, pattern.id, language);
            const tag = el(
              "span",
              `language-tag lang-${language}${limitedHere ? " lang-limited" : ""}${capability ? ` support-${capability.support}` : ""}`,
              languageLabel(language),
            );
            if (capability)
              tag.title = `${languageLabel(language)}: ${SUPPORT_LABELS[capability.support]} (${capability.confidence} confidence)${capability.note ? `. ${capability.note}` : ""}`;
            return tag;
          };
          return el(
            "tr",
            pattern.id === filters.pattern && "selected",
            el(
              "td",
              "",
              btn(
                pattern.name,
                "library-link library-select",
                () => selectPattern(pattern.id),
                `Show libraries with pattern ${pattern.name}`,
              ),
              pattern.description && el("div", "muted pattern-description", pattern.description),
            ),
            el("td", "", pattern.category),
            el("td", "num", String(pattern.services)),
            el(
              "td",
              "",
              ...pattern.languages.map((l) => languageTag(l, shownLimited)),
              ...(shownLimited ? [] : pattern.limitedLanguages.map((l) => languageTag(l, true))),
            ),
            el("td", "num", String(pattern.activeLibraries)),
            el("td", "num", String(pattern.instances)),
            el(
              "td",
              "",
              el(
                "span",
                `pill status-${pattern.status}`,
                statusLabel[pattern.status] ?? pattern.status,
              ),
              pattern.status === "reducible" && " ",
              pattern.status === "reducible" &&
                el(
                  "span",
                  pattern.recurring ? "pill pill-ok" : "pill pill-muted",
                  pattern.recurring ? "Recurring" : "One service so far",
                ),
              pattern.status === "reducible" && pattern.specFix && " ",
              pattern.status === "reducible" &&
                pattern.specFix &&
                el("span", "pill status-spec-candidate", "Spec fix"),
              el("div", "muted pattern-description", pattern.reason),
            ),
            patternTrackingCell(pattern),
          );
        }),
      );
      if (!listed.length) {
        const td = Object.assign(
          el(
            "td",
            "muted",
            reviewedLibraries
              ? `No ${statusLabel[patternStatus]?.toLowerCase() ?? ""} patterns${filters.category ? ` in “${filters.category}”` : ""} in the current filters. `
              : "Patterns appear once libraries are AI-reviewed.",
            reviewedLibraries > 0 &&
              patternStatus !== "all" &&
              scopedPatterns.length > 0 &&
              btn(
                `Show all ${scopedPatterns.length} ${plural(scopedPatterns.length, "pattern")}`,
                "secondary small",
                () => {
                  patternStatus = "all";
                  update();
                },
              ),
          ),
          { colSpan: 8 },
        );
        byId("reducible-rows").append(el("tr", "", td));
      }

      const catalogIds = new Set(catalog.patterns.map((item) => item.id));
      const uncatalogued = scopedPatterns
        .filter((pattern) => pattern.id !== "unpatterned" && !catalogIds.has(pattern.id))
        .sort((a, b) => b.instances - a.instances || a.name.localeCompare(b.name));
      byId("uncatalogued").hidden = !uncatalogued.length;
      byId("uncatalogued-title").textContent =
        `Patterns not in the catalog (${number.format(uncatalogued.length)})`;
      byId("uncatalogued-list").replaceChildren(
        ...uncatalogued.map((pattern) =>
          el(
            "li",
            "",
            btn(pattern.name, "library-link library-select", () => selectPattern(pattern.id)),
            el(
              "span",
              "muted",
              ` ${pattern.id} · ${pattern.instances} ${plural(pattern.instances, "finding")} in ${pattern.libraries} ${plural(pattern.libraries, "library", "libraries")} · ${statusLabel[pattern.status] ?? pattern.status}`,
            ),
          ),
        ),
      );

      // Breakdown
      const group = control("group").value;
      const measure = control("measure").value;
      const label = (key: string) => (group === "language" ? languageLabel(key) : key);
      const portfolio = new Map(trackerBreakdown(rows, group).map((row) => [row.key, row]));
      // Scanned measures follow the same group keys as the tracker (its service names win).
      const scannedGroups = new Map<string, { candidates: number; accepted: number }>();
      const addScanned = (key: string, field: "candidates" | "accepted", amount = 1) => {
        if (!scannedGroups.has(key)) scannedGroups.set(key, { candidates: 0, accepted: 0 });
        scannedGroups.get(key)![field] += amount;
      };
      const rowByIdentity = new Map(
        rows.filter((row) => row.scan).map((row) => [row.scan!.identity, row]),
      );
      const keyFor = (identity: string, fallback: { language: string; service?: string }) => {
        const row = rowByIdentity.get(identity);
        return group === "service"
          ? (row?.service ?? fallback.service)!
          : (row?.language ?? fallback.language);
      };
      for (const link of codeLinks)
        addScanned(
          group === "category" ? "Unclassified candidate" : keyFor(link.identity, link),
          "candidates",
        );
      for (const item of findings.filter((finding) => finding.counted))
        addScanned(
          group === "category" ? canonicalCategory(item.category) : keyFor(item.identity, item),
          "accepted",
        );
      const keys = [...new Set([...portfolio.keys(), ...scannedGroups.keys()])];
      const table = keys.map((key) => ({
        key,
        libraries: portfolio.get(key)?.libraries ?? 0,
        tracked: portfolio.get(key)?.tracked ?? 0,
        customized: portfolio.get(key)?.customized ?? 0,
        candidates: scannedGroups.get(key)?.candidates ?? 0,
        accepted: scannedGroups.get(key)?.accepted ?? 0,
      }));
      const totalTracked = tracked.length;
      const valueOf = (row: (typeof table)[number]): number =>
        measure === "share"
          ? group === "category"
            ? row.libraries / Math.max(1, totalTracked)
            : row.tracked
              ? row.customized / row.tracked
              : -1
          : measure === "libraries"
            ? row.libraries
            : row[measure as "candidates" | "accepted"];
      table.sort(
        (a, b) =>
          valueOf(b) - valueOf(a) || b.libraries - a.libraries || a.key.localeCompare(b.key),
      );
      const stacked = (measure === "share" || measure === "libraries") && group !== "category";
      const anyUntracked = table.some((row) => row.libraries > row.tracked);
      const legend = byId("breakdown-legend");
      legend.replaceChildren(
        ...(stacked
          ? [
              element("span", "Has customizations", "key key-custom"),
              element("span", "Fully generated", "key key-generated"),
              ...(anyUntracked
                ? [element("span", "Not in tracker or scanned", "key key-untracked")]
                : []),
            ]
          : [
              element(
                "span",
                measure === "candidates"
                  ? "Code entry points (scanned libraries only)"
                  : measure === "accepted"
                    ? "Reviewed customizations"
                    : measure === "share"
                      ? "Share of tracked libraries in view"
                      : "Libraries with this customization",
                `key ${measure === "candidates" ? "key-candidates" : "key-custom"}`,
              ),
            ]),
      );
      const plotted = table.filter((row) =>
        measure === "share" || measure === "libraries" ? row.libraries > 0 : valueOf(row) > 0,
      );
      const scaleMax =
        measure === "share"
          ? 1
          : Math.max(1, ...plotted.map((row) => (stacked ? row.libraries : valueOf(row))));
      byId("breakdown").classList.toggle("percent-scale", measure === "share");
      byId("breakdown").replaceChildren(
        ...plotted.map((row) => {
          const button = element("button", undefined, "bar-row");
          button.type = "button";
          button.dataset.value = row.key;
          const unclassified = row.key === "Unclassified candidate";
          if (unclassified) button.disabled = true;
          const track = element("span", undefined, "bar-track");
          let text: string;
          if (stacked) {
            // Segments are shares of all libraries in the group (share) or counts (libraries).
            const scale = measure === "share" ? row.libraries || 1 : scaleMax;
            const segments: [string, number][] = [
              ["fill-custom", row.customized],
              ["fill-generated", row.tracked - row.customized],
              ["fill-untracked", row.libraries - row.tracked],
            ];
            for (const [className, count] of segments) {
              if (!count) continue;
              const fill = element("span", undefined, `bar-fill ${className}`);
              fill.style.setProperty("--size", `${(count / scale) * 100}%`);
              track.append(fill);
            }
            text =
              measure === "share"
                ? row.tracked
                  ? percent(row.customized, row.tracked)
                  : "Unknown"
                : `${row.customized} / ${row.libraries}`;
          } else {
            const fill = element(
              "span",
              undefined,
              `bar-fill ${measure === "candidates" ? "fill-candidates" : "fill-custom"}`,
            );
            fill.style.setProperty("--size", `${(valueOf(row) / scaleMax) * 100}%`);
            track.append(fill);
            text =
              measure === "share"
                ? percent(row.libraries, totalTracked)
                : number.format(valueOf(row));
          }
          button.setAttribute(
            "aria-label",
            `${label(row.key)}: ${text}${unclassified ? "" : ". Filter to this group"}`,
          );
          button.append(
            element("span", label(row.key), "bar-label"),
            track,
            element("span", text, "bar-value"),
          );
          button.addEventListener("click", () => {
            control(group).value = row.key;
            control("library").value = "";
            instance = "";
            update();
          });
          return button;
        }),
      );
      if (!plotted.length)
        byId("breakdown").append(
          element(
            "p",
            measure === "accepted"
              ? view.assessed.length
                ? "No reviewed customizations match these filters."
                : "No library has been through AI/human review yet, so there are no reviewed instances to chart. The tracker and code entry points still show where customizations are."
              : measure === "candidates"
                ? "None of the matching libraries have scanned code yet. Discovery is incomplete; this is not proof of absence."
                : "No tracked libraries match these filters.",
            "empty-chart",
          ),
        );
      byId("breakdown-group-heading").textContent =
        group === "category" ? "Category" : group === "service" ? "Service" : "Language";
      byId("breakdown-rows").replaceChildren(
        ...table.map((row) =>
          el(
            "tr",
            "",
            el("td", "", label(row.key)),
            el("td", "num", number.format(row.libraries)),
            el("td", "num", group === "category" ? "—" : number.format(row.customized)),
            el(
              "td",
              "num",
              group === "category"
                ? percent(row.libraries, totalTracked)
                : row.tracked
                  ? percent(row.customized, row.tracked)
                  : "N/A",
            ),
            el("td", "num", row.candidates ? number.format(row.candidates) : "—"),
          ),
        ),
      );

      // Library explorer
      const accepted = findings.filter((item) => item.counted);
      const libraryRows = rows
        .map((row) => ({
          ...row,
          customized: row.tracker ? (row.tracker.customized ? 1 : 0) : -1,
          accepted: row.scan
            ? accepted.filter((item) => item.identity === row.scan!.identity).length
            : -1,
          candidates: row.scan ? (row.scan.customizationLinks?.length ?? 0) : -1,
          reviewed: Boolean(
            row.scan && view.assessed.some((item) => item.identity === row.scan!.identity),
          ),
        }))
        .sort((a, b) => {
          const sortValue = (row: typeof a): string | number =>
            (row as unknown as Record<string, string | number | undefined>)[sort] ?? row.package;
          const left = sortValue(a);
          const right = sortValue(b);
          return (
            (typeof left === "number"
              ? left - (right as number)
              : String(left).localeCompare(String(right))) * (descending ? -1 : 1) ||
            a.package.localeCompare(b.package)
          );
        });
      for (const button of document.querySelectorAll<HTMLElement>("[data-sort]"))
        button.parentElement!.setAttribute(
          "aria-sort",
          button.dataset.sort === sort ? (descending ? "descending" : "ascending") : "none",
        );
      // Say which filters the list follows, each with a way to clear it.
      const libraryCount = byId("library-count");
      libraryCount.replaceChildren(
        `${number.format(libraryRows.length)} matching ${libraryRows.length === 1 ? "library" : "libraries"}. Select one for its details and code.`,
      );
      const active: [string, string, () => void][] = [];
      const clearControl = (id: string) => () => {
        control(id).value = "";
        update();
      };
      for (const [label, value, clear] of [
        [
          "Plane",
          filters.plane
            ? (PLANES.find((item) => item.id === filters.plane)?.label ?? filters.plane)
            : "",
          clearControl("plane"),
        ],
        [
          "Language",
          filters.language ? languageLabel(filters.language) : "",
          clearControl("language"),
        ],
        ["Service", filters.service, clearControl("service")],
        ["Category", filters.category, clearControl("category")],
        ["Customized", filters.customized, clearControl("customized")],
        [
          "Pattern",
          filters.pattern ? resolvePattern(filters.pattern).name : "",
          clearControl("pattern"),
        ],
        ["Review status", filters.status, clearControl("status")],
        ["Search", filters.search, clearControl("search")],
      ] as [string, string, () => void][]) {
        if (value) active.push([label, value, clear]);
      }
      if (filters.accepted)
        active.push([
          "Only counted customizations",
          "",
          () => {
            byId<HTMLInputElement>("accepted").checked = false;
            update();
          },
        ]);
      if (active.length) {
        libraryCount.append(element("span", " Filtered by: ", "muted"));
        for (const [label, value, clear] of active)
          libraryCount.append(
            btn(
              `${label}${value ? `: ${value}` : ""} ✕`,
              "chip",
              clear,
              `Clear ${label.toLowerCase()} filter`,
            ),
            " ",
          );
      }
      // The pattern table's status and issue chips choose patterns, not libraries.
      if (patternStatus !== "reducible" || trackingFilter)
        libraryCount.append(
          element(
            "span",
            " The pattern table's status and issue filters don't narrow this list; select a pattern to see its libraries.",
            "muted",
          ),
        );
      const chooseLibrary = (id: string) => {
        control("library").value = id;
        instance = "";
        update();
        byId("code-title").scrollIntoView({ behavior: "smooth", block: "start" });
      };
      const emptyNote = byId("library-empty");
      emptyNote.replaceChildren();
      emptyNote.hidden = libraryRows.length > 0;
      if (!libraryRows.length) {
        const relaxed = filters.accepted
          ? filterLibraries(libraries, snapshot.findings, { ...filters, accepted: false })
          : [];
        emptyNote.append(
          element(
            "p",
            filters.accepted
              ? "No libraries have reviewed (counted) customizations that match yet."
              : "No libraries match these filters.",
          ),
        );
        if (relaxed.length) {
          emptyNote.append(
            element(
              "p",
              `The manual tracker lists ${relaxed.length} matching ${plural(relaxed.length, "library", "libraries")}${filters.category ? ` tagged “${filters.category}”` : ""}.`,
              "muted",
            ),
            btn(
              `Show the ${relaxed.length} tracked ${plural(relaxed.length, "library", "libraries")} instead`,
              "",
              () => {
                byId<HTMLInputElement>("accepted").checked = false;
                update();
              },
            ),
          );
        }
      }
      const packageCounts = new Map<string, number>();
      for (const row of libraries) incMap(packageCounts, `${row.language}:${row.package}`);
      const sharedPackages = new Set(
        [...packageCounts].filter(([, count]) => count > 1).map(([key]) => key),
      );
      byId("library-rows").replaceChildren(
        ...libraryRows.map((item) => {
          const variant = sharedPackages.has(`${item.language}:${item.package}`)
            ? libraryVariant(item)
            : null;
          const pill = (text: string, cls: string, title: string) =>
            Object.assign(el("span", cls, text), { title });
          const answer = customizedAnswer(item);
          const statusPill = item.tracker
            ? el(
                "span",
                `pill ${item.tracker.customized ? "pill-custom" : "pill-generated"}`,
                item.tracker.customized ? "Yes" : "No",
              )
            : answer !== null
              ? el(
                  "span",
                  `pill ${answer ? "pill-custom" : "pill-generated"}`,
                  answer ? "Yes · scan" : "No · scan",
                )
              : el("span", "pill pill-muted", item.scan ? "Not judged" : "Not scanned");
          return el(
            "tr",
            item.id === filters.library && "selected",
            el(
              "td",
              "",
              btn(item.package, "library-link library-select", () => chooseLibrary(item.id)),
              variant && el("span", "muted variant", ` sdk/${variant}`),
              item.deprecated && " ",
              item.deprecated &&
                pill("Deprecated", "pill pill-muted deprecated-tag", item.deprecated.evidence),
              item.scan?.jsLayout === "wrapper" && " ",
              item.scan?.jsLayout === "wrapper" &&
                pill("Full wrapper", "pill pill-muted", JS_LAYOUT_TEXT.wrapper),
              Boolean(item.scan?.jsMergeGaps?.length) && " ",
              Boolean(item.scan?.jsMergeGaps?.length) &&
                pill("Merge not run", "pill pill-pending", mergeGapText(item.scan!.jsMergeGaps!)),
            ),
            el("td", "", languageLabel(item.language)),
            el("td", "", item.service),
            el("td", "", statusPill),
            el(
              "td",
              "what-cell",
              item.tracker?.categories.length
                ? chips(item.tracker.categories, pickCategory)
                : el("span", "muted", item.tracker?.details || "—"),
            ),
            el(
              "td",
              "num",
              item.scan
                ? btn(
                    `${item.candidates} ${plural(item.candidates, "file")}`,
                    "library-link",
                    () => chooseLibrary(item.id),
                    `${item.package}: ${item.candidates} customization files`,
                  )
                : el("span", "muted", "Not scanned"),
            ),
            el(
              "td",
              "num",
              !item.scan
                ? "—"
                : item.reviewed
                  ? String(item.accepted)
                  : item.accepted > 0
                    ? `${item.accepted} (partial)`
                    : "N/A",
            ),
          );
        }),
      );

      // Library detail
      const selectedLibrary = filters.library
        ? rows.find((row) => row.id === filters.library)
        : null;
      const detailHost = byId("library-detail");
      detailHost.replaceChildren();
      if (selectedLibrary) {
        const facts = el("dl", "facts");
        const fact = (term: string, value: string | Node) =>
          facts.append(el("div", "", el("dt", "", term), el("dd", "", value)));
        fact(
          "Source",
          externalLink(
            `https://github.com/${selectedLibrary.repo}/tree/main/${selectedLibrary.root
              .split("/")
              .map(encodeURIComponent)
              .join("/")}`,
            `${selectedLibrary.repo}/${selectedLibrary.root}`,
          ),
        );
        fact(
          "Plane",
          PLANES.find((item) => item.id === selectedLibrary.plane)?.label ?? selectedLibrary.plane,
        );
        if (selectedLibrary.scan?.jsLayout)
          fact("JavaScript layout", JS_LAYOUT_TEXT[selectedLibrary.scan.jsLayout]);
        if (selectedLibrary.scan?.jsMergeGaps?.length)
          fact("Merge not run", mergeGapText(selectedLibrary.scan.jsMergeGaps));
        if (selectedLibrary.deprecated)
          fact(
            "Deprecated",
            `${selectedLibrary.deprecated.evidence} (${selectedLibrary.deprecated.file})`,
          );
        if (selectedLibrary.spec?.directory) {
          const specRepo = /^Azure\/[A-Za-z0-9._-]+$/.test(selectedLibrary.spec.repo)
            ? selectedLibrary.spec.repo
            : "Azure/azure-rest-api-specs";
          const ref = /^[a-f0-9]{40}$/.test(selectedLibrary.spec.commit)
            ? selectedLibrary.spec.commit
            : "main";
          fact(
            "TypeSpec",
            externalLink(
              `https://github.com/${specRepo}/tree/${ref}/${selectedLibrary.spec.directory
                .split("/")
                .map(encodeURIComponent)
                .join("/")}`,
              selectedLibrary.spec.directory,
            ),
          );
        } else if (selectedLibrary.typespec === false)
          fact("TypeSpec", "No tsp-location.yaml found — not generated from TypeSpec today");
        if (selectedLibrary.tracker) {
          fact(
            "Customized (tracker)",
            selectedLibrary.tracker.customized ? "Yes" : "No — fully generated",
          );
          if (selectedLibrary.tracker.categories.length)
            fact("Categories", chips(selectedLibrary.tracker.categories, pickCategory));
          fact("What was customized", selectedLibrary.tracker.details || "—");
          if (selectedLibrary.tracker.notes) fact("Notes", selectedLibrary.tracker.notes);
        } else fact("Tracker", "Not in the manual tracker");
        fact(
          "Code scan",
          selectedLibrary.scan
            ? `${selectedLibrary.scan.customizationLinks?.length ?? 0} entry points at ${selectedLibrary.scan.commit.slice(0, 7)} · ${formatDate(selectedLibrary.scan.observedAt)} UTC`
            : "Not scanned yet — add it to targets.json to get pinned code links",
        );
        const identity = selectedLibrary.id;
        const libraryFindings = snapshot.findings.filter(
          (item) => item.identity === identity && item.counted,
        );
        const findingIds = new Set(libraryFindings.map((item) => item.id));
        const libraryPatterns = new Set(
          libraryFindings.map((item) => resolvePattern(item.pattern).id),
        );
        const direct = linkedItems(
          (target) =>
            target.library === identity ||
            Boolean(target.finding && findingIds.has(target.finding)),
        );
        const viaPatterns = linkedItems(
          (target) =>
            Boolean(target.pattern) &&
            !target.library &&
            !target.finding &&
            libraryPatterns.has(resolvePatternId(target.pattern!)),
        ).filter((item) => !direct.includes(item));
        fact(
          "Tracking",
          el(
            "div",
            "tracking-line",
            direct.length > 0 && trackingPill(trackingStatus(direct)),
            direct.length > 0 && " ",
            direct.length > 0 && issueList(direct),
            viaPatterns.length > 0 &&
              el("span", "muted", direct.length ? " · Its patterns: " : "Its patterns: "),
            viaPatterns.length > 0 && issueList(viaPatterns),
            !direct.length && !viaPatterns.length && el("span", "muted", "No linked issues "),
            " ",
            trackButtons(() => {
              const language = languageById.get(selectedLibrary.language);
              const lines = libraryFindings.slice(0, 25).map((item) => {
                const pattern = resolvePattern(item.pattern);
                const feature = featureFor(pattern.id);
                const source = item.snippets[0];
                return `- **${item.category}: ${item.subtype}** (pattern “${pattern.name}”${feature ? `, ${COVERAGE_LABELS[feature.coverage].toLowerCase()}` : ""})${source ? ` [source](${source.sourceUrl})` : ""}`;
              });
              if (libraryFindings.length > lines.length)
                lines.push(
                  `- …and ${libraryFindings.length - lines.length} more (see the dashboard)`,
                );
              const { repos } = issueRepos([selectedLibrary.language], null);
              return {
                heading: `Track ${selectedLibrary.package}`,
                title: `[${selectedLibrary.package}] Handwritten customizations to remove`,
                body: [
                  `**Library:** ${languageLabel(selectedLibrary.language)} \`${selectedLibrary.package}\` (${selectedLibrary.service})`,
                  libraryFindings.length
                    ? `**Reviewed customizations (${libraryFindings.length})**\n${lines.join("\n")}`
                    : "No reviewed customizations yet.",
                  `Dashboard: ${dashboardLink({ plane: selectedLibrary.plane, library: identity })}`,
                ].join("\n\n"),
                target: { library: identity },
                repos,
                defaultRepo: language?.repo ?? repos[0].repo,
              };
            }),
          ),
        );
        const variant = libraryVariant(selectedLibrary);
        const titleText =
          variant && sharedPackages.has(`${selectedLibrary.language}:${selectedLibrary.package}`)
            ? `${selectedLibrary.package} (sdk/${variant})`
            : selectedLibrary.package;
        detailHost.append(
          el(
            "article",
            "library-card",
            el(
              "div",
              "code-card-head",
              el(
                "span",
                `language-tag lang-${selectedLibrary.language}`,
                languageLabel(selectedLibrary.language),
              ),
              el("h3", "", titleText),
              el("span", "muted", selectedLibrary.service),
              btn("Show all libraries", "secondary small", () => {
                control("library").value = "";
                instance = "";
                update();
              }),
            ),
            facts,
            selectedLibrary.scan &&
              reviewState &&
              libraryReview(selectedLibrary.scan, reviewState, rerender),
          ),
        );
      }

      // Customization code
      const byLibrary = new Map<string, CandidateLink[]>();
      for (const item of codeLinks) pushMap(byLibrary, item.identity, item);
      const scopeKey = JSON.stringify(filters);
      if (scopeKey !== codeScope) {
        codeScope = scopeKey;
        codeLimit = 10;
        expandedLibraries.clear();
      }
      const groups = [...byLibrary.values()].sort(
        (a, b) => b.length - a.length || a[0].package.localeCompare(b[0].package),
      );
      byId("code-links").replaceChildren(
        ...groups.slice(0, filters.library ? groups.length : codeLimit).map((items) => {
          const item = items[0];
          const pkg = snapshot.packages.find((entry) => entry.identity === item.identity);
          const showAll =
            filters.library ||
            expandedLibraries.has(item.identity) ||
            items.findIndex((link) => instance === `candidate:${link.identity}:${link.path}`) >= 8;
          return el(
            "article",
            "code-link-card",
            el(
              "div",
              "code-card-head",
              el("span", `language-tag lang-${item.language}`, languageLabel(item.language)),
              el("h3", "", item.package),
              el("span", "muted", `${items.length} ${plural(items.length, "entry point")}`),
            ),
            el(
              "p",
              "muted card-meta",
              `${item.provenance} · Candidate; AI review pending · `,
              pkg?.commit &&
                externalLink(
                  fileUrl(pkg.repo, pkg.commit, pkg.root, true),
                  `browse at ${pkg.commit.slice(0, 7)}`,
                ),
            ),
            el(
              "ul",
              "code-link-list",
              ...items
                .slice(0, showAll ? items.length : 8)
                .map((link) =>
                  renderCodeLink(
                    link,
                    inspect,
                    instance === `candidate:${link.identity}:${link.path}`,
                  ),
                ),
            ),
            !showAll &&
              items.length > 8 &&
              btn(`Show all ${items.length} files`, "secondary small", () => {
                expandedLibraries.add(item.identity);
                update();
              }),
          );
        }),
      );
      if (!filters.library && groups.length > codeLimit)
        byId("code-links").append(
          btn(
            `Show more libraries (${groups.length - codeLimit} remaining)`,
            "secondary show-more",
            () => {
              codeLimit += 10;
              update();
            },
          ),
        );
      const unscanned = rows.filter((row) => !row.scan).length;
      byId("code-link-status").textContent = codeLinks.length
        ? `${codeLinks.length} handwritten customization files in ${byLibrary.size} scanned ${plural(byLibrary.size, "library", "libraries")}, pinned to the scanned commit.${libraryLevel ? ` They belong to libraries tagged “${filters.category}”; individual files are not classified yet.` : ""}${unscanned ? ` ${number.format(unscanned)} matching libraries are not scanned yet.` : ""}`
        : selectedLibrary && !selectedLibrary.scan
          ? "This library has not been scanned yet, so there are no pinned code links. Use the source link above."
          : `No scanned customization files match.${unscanned ? ` ${number.format(unscanned)} matching libraries are not scanned yet.` : ""} Discovery is incomplete; this is not proof of absence.`;

      if (scopeKey !== findingScope) {
        findingScope = scopeKey;
        findingLimit = 20;
      }
      const shownFindings = Math.max(
        findingLimit,
        findings.findIndex((item) => item.id === instance) + 1,
      );
      const scanIdFor = (identity: string) =>
        snapshot.packages.find((pkg) => pkg.identity === identity)?.scanId;
      byId("findings").replaceChildren(
        ...findings
          .slice(0, shownFindings)
          .map((item) => renderFinding(item, inspect, scanIdFor(item.identity))),
      );
      if (findings.length > shownFindings)
        byId("findings").append(
          btn(
            `Show more customizations (${findings.length - shownFindings} remaining)`,
            "secondary show-more",
            () => {
              findingLimit = shownFindings + 20;
              update();
            },
          ),
        );
      document.querySelector<HTMLDetailsElement>(".reviewed-results")!.open =
        findings.length > 0 ||
        Boolean(filters.status || filters.accepted) ||
        (Boolean(filters.pattern) && beforePattern.length > 0);
      byId("result-count").textContent = filters.pattern
        ? `(${findings.length} of ${beforePattern.length})`
        : `(${findings.length})`;
      const filterNote = byId("findings-filter");
      filterNote.replaceChildren();
      filterNote.hidden = !filters.pattern;
      if (filters.pattern) {
        filterNote.append(
          element(
            "span",
            undefined,
            undefined,
            `Showing ${findings.length} of ${beforePattern.length} customizations${filters.library ? " in this library" : ""}: filtered to pattern `,
            element("strong", resolvePattern(filters.pattern).name),
            ".",
          ),
          btn(`Show all ${beforePattern.length}`, "secondary small", () => {
            control("pattern").value = "";
            update();
          }),
        );
      }
      byId("findings").classList.toggle("empty-state", findings.length === 0);
      if (!findings.length)
        byId("findings").append(
          element(
            "h3",
            view.unassessed.length
              ? "No reviewed customizations yet."
              : "No customizations match your filters.",
          ),
          element(
            "p",
            "Use the tracker and code links above. Review is bounded, so an empty result does not establish absence.",
          ),
        );

      // Instance detail
      const detail = byId("instance-detail");
      detail.replaceChildren();
      const finding = instance && findings.find((item) => item.id === instance);
      const candidate =
        instance &&
        codeLinks.find((item) => `candidate:${item.identity}:${item.path}` === instance);
      detail.classList.toggle("placeholder", !instance);
      detail.hidden = !codeLinks.length && !instance;
      detail.append(element("h3", "Instance detail"));
      if (!instance) {
        detail.append(element("p", "Select “Preview code” on a file to read it here.", "muted"));
      } else if (finding) {
        const item = snapshot.packages.find((pkg) => pkg.identity === finding.identity)!;
        detail.append(renderFinding(finding, undefined, item.scanId));
        detail.append(
          element(
            "p",
            `Scan ${item.scanId} · ${item.observedAt} · revision ${item.commit}`,
            "muted",
          ),
          element("p", `Assessment version: ${JSON.stringify(item.assessmentVersion)}`, "muted"),
        );
      } else if (candidate) {
        detail.append(
          element(
            "p",
            `${languageLabel(candidate.language)} · ${candidate.package}`,
            "detail-eyebrow",
          ),
          externalLink(
            `${fileUrl(candidate.repo, candidate.commit, candidate.path)}#L${candidate.startLine}-L${candidate.endLine}`,
            `${candidate.path.split("/").slice(-3).join("/")} (lines ${candidate.startLine}–${candidate.endLine})`,
          ),
          element(
            "p",
            `${candidate.provenance}. Content checked; category, subtype and explanation are not assessed yet.`,
          ),
        );
        if (candidate.preview) {
          const pre = element("pre", undefined, "code-preview");
          pre.append(element("code", candidate.preview));
          detail.append(
            element(
              "p",
              `Captured preview: lines ${candidate.previewStartLine ?? 1}–${candidate.previewEndLine}. Open GitHub for the complete entry point.`,
              "muted",
            ),
            pre,
          );
        } else
          detail.append(
            element("p", "No preview was captured for this file; open it on GitHub.", "muted"),
          );
        detail.append(
          element("p", `Evidence SHA-256 ${candidate.contentHash.slice(0, 16)}…`, "muted hash"),
        );
      } else
        detail.append(
          element(
            "p",
            "This instance is outside the current observation or filter scope. Clear filters or choose its observation.",
          ),
        );

      // Code health for the libraries in view (quality.json).
      renderHealth(
        rows.flatMap((row) =>
          row.scan && quality?.libraries[row.scan.identity]
            ? [
                {
                  language: row.language,
                  health: quality.libraries[row.scan.identity],
                  ...(row.scan.lines ? { lines: row.scan.lines } : {}),
                  // quality.json still holds JavaScript handwritten files from before the layout
                  // rule, so JavaScript stays out of the health splits until it is recomputed.
                },
              ]
            : [],
        ),
      );

      // History (scan observations; the tracker is a single snapshot)
      const historyFilters = {
        ...scanFilters,
        observation: filters.observation,
        identities: tracker ? identities : undefined,
      };
      const observationRows = historyRows(
        data.observations ?? [],
        historyFilters,
        byId<HTMLInputElement>("fixed").checked,
        control("from").value,
      );
      const comparable = observationRows.filter((row) => row.accepted !== null);
      const sameVersion = new Set(comparable.map((row) => row.version)).size <= 1;
      const showCandidates = !semantic && !filters.category;
      const measured = observationRows.filter((row) => row.candidates !== null).length;
      byId("history-status").textContent = [
        `${observationRows.length} scan observations${byId<HTMLInputElement>("fixed").checked ? " · fixed cohort" : ""}.`,
        tracker ? "The manual tracker is a single snapshot, so history comes from code scans." : "",
        showCandidates && measured < observationRows.length
          ? `${observationRows.length - measured} early scans predate entry-point discovery and are gaps, not zeros.`
          : "",
        comparable.length < 2
          ? "Reviewed customizations stay N/A until libraries are assessed."
          : !sameVersion
            ? "Assessment versions or cohort changed; no continuous trend is inferred."
            : "",
      ]
        .filter(Boolean)
        .join(" ");
      byId("history-rows").replaceChildren(
        ...[...observationRows].reverse().map((row) =>
          el(
            "tr",
            "",
            el(
              "td",
              "",
              btn(
                formatDate(row.observedAt),
                "library-link library-select",
                () => {
                  control("observation").value = row.observedAt;
                  instance = "";
                  update();
                },
                `Show observation ${row.observedAt}`,
              ),
            ),
            el("td", "num", String(row.libraries)),
            el(
              "td",
              "num",
              !showCandidates || row.candidates === null ? "N/A" : String(row.candidates),
            ),
            el("td", "num", row.accepted === null ? "N/A — not assessed" : String(row.accepted)),
            el(
              "td",
              "num",
              row.totalLines
                ? `${percent(row.handwrittenLines!, row.totalLines)} (${compact.format(row.handwrittenLines!)})`
                : "N/A",
            ),
            el("td", "num", `+${row.added} / −${row.removed}`),
          ),
        ),
      );
      // With two or more languages in view, one line per language (reviewed customizations,
      // and the handwritten share below), each in its language's color.
      const languagesInView = new Set(rows.map((row) => row.language));
      const byLanguage =
        filters.language || languagesInView.size < 2
          ? []
          : LANGUAGES.map((language) => language.id)
              .filter((id) => rows.some((row) => row.language === id))
              .map((id) => ({
                id,
                rows: historyRows(
                  data.observations ?? [],
                  { ...historyFilters, language: id },
                  byId<HTMLInputElement>("fixed").checked,
                  control("from").value,
                ),
              }));
      const perLanguage = (pick: (row: (typeof observationRows)[number]) => number | null) =>
        observationRows.map((row) => {
          const merged: TrendRow = { observedAt: row.observedAt };
          for (const language of byLanguage) {
            const match = language.rows.find((item) => item.observedAt === row.observedAt);
            merged[`lang:${language.id}`] = match ? pick(match) : null;
          }
          return merged;
        });
      const languageSeries = byLanguage.map((language) => ({
        key: `lang:${language.id}`,
        label: languageLabel(language.id),
        color: LANGUAGE_COLORS[language.id],
      }));
      const trendLegend = byId("trend-legend");
      trendLegend.replaceChildren();
      if (byLanguage.length) {
        for (const item of languageSeries) {
          const key = element("span", item.label, "key key-line");
          key.style.setProperty("--key-color", item.color ?? "");
          trendLegend.append(key);
        }
        byId("trend-chart").replaceChildren(
          renderTrendChart(
            perLanguage((row) => (comparable.length >= 2 && sameVersion ? row.accepted : null)),
            { series: languageSeries, endLabels: true, events: HISTORY_EVENTS },
          ),
        );
      } else {
        trendLegend.append(
          ...(showCandidates ? [element("span", "Entry points", "key key-candidates")] : []),
          element("span", "Customizations", "key key-accepted"),
        );
        byId("trend-chart").replaceChildren(
          renderTrendChart(
            observationRows.map((row) => ({
              ...row,
              accepted: comparable.length >= 2 && sameVersion ? row.accepted : null,
            })),
            { showCandidates, events: HISTORY_EVENTS },
          ),
        );
      }
      // Handwritten share of code lines, where every library in scope was counted.
      const shareRows = observationRows.map((row) => ({
        observedAt: row.observedAt,
        candidates: null,
        accepted: null,
        share: row.totalLines ? (100 * row.handwrittenLines!) / row.totalLines : null,
      }));
      const shareMeasured = shareRows.filter((row) => row.share !== null).length;
      byId("share-status").textContent = shareMeasured
        ? `Handwritten share of code lines (non-blank, non-comment; tests and samples excluded; JavaScript not counted).${shareMeasured < shareRows.length ? ` ${shareRows.length - shareMeasured} observations are gaps: not every library in them was counted.` : ""} Generated code size also moves with emitter versions, so read it with the line counts in the table.`
        : "Handwritten share of code lines appears once the libraries in view are counted.";
      const shareFormat = (value: number) => `${value.toFixed(value < 10 ? 1 : 0)}%`;
      byId("share-chart").replaceChildren(
        byLanguage.length
          ? renderTrendChart(
              perLanguage((row) =>
                row.totalLines ? (100 * row.handwrittenLines!) / row.totalLines : null,
              ),
              {
                // A language's line appears once its scans can judge handwritten code
                // (JavaScript from its layout rule on); earlier points are gaps, not zero.
                series: languageSeries,
                format: shareFormat,
                endLabels: true,
                events: HISTORY_EVENTS,
              },
            )
          : renderTrendChart(shareRows, {
              series: [{ key: "share", label: "Handwritten code", className: "series-share" }],
              format: shareFormat,
              events: HISTORY_EVENTS,
            }),
      );

      // Diagnostics
      byId("summary").textContent =
        `${view.scope.length} scanned libraries in scope; ${view.accepted.length} accepted matching instances; ${view.unassessed.length} unassessed libraries; ${failures.length} collection/assessment errors. Excluded or stale findings never count.`;
      byId("provenance").textContent =
        `Observation ${filters.observation || "latest available"}; schema ${snapshot.schemaVersion}, history v${data.historyVersion ?? 0}. Export ${data.generatedAt}.${tracker ? ` Tracker ${tracker.source}, SHA-256 ${tracker.sourceSha256.slice(0, 12)}.` : ""} Human overrides apply as of the observation timestamp, not retroactively.`;
      // Package cards (with file inventories) render only while diagnostics are open.
      const withFiles = (item: PackageRecord): PackageRecord => {
        const files = diagnostics?.packages?.[item.identity];
        if (!files || files.scanId !== item.scanId) return item;
        return {
          ...item,
          sourceFiles: files.sourceFiles,
          coverage: { ...item.coverage, skipped: files.skipped },
        };
      };
      byId("packages").replaceChildren(
        ...(byId<HTMLDetailsElement>("diagnostics").open
          ? [
              ...new Map(
                [...view.scope, ...failures].map((item): [string, PackageRecord] => [
                  item.identity,
                  item,
                ]),
              ).values(),
            ].map((item) => renderPackage(withFiles(item)))
          : []),
      );
      byId("package-count").textContent =
        `${view.scope.length} scanned libraries. Technical inventory is not a customization count.`;
    };

    let diagnostics: Diagnostics | null = null;
    byId("diagnostics").addEventListener("toggle", async () => {
      if (byId<HTMLDetailsElement>("diagnostics").open && !diagnostics)
        diagnostics = (await fetchJson<Diagnostics>("./diagnostics.json")) ?? { packages: {} };
      update();
    });
    const controls = [...fields, "accepted", "deprecated", "from", "fixed", "group", "measure"];
    for (const id of controls)
      control(id).addEventListener(id === "search" || id === "from" ? "input" : "change", () => {
        if (fields.includes(id) || id === "accepted") instance = "";
        update();
      });
    byId("filters").addEventListener("submit", (event) => event.preventDefault());
    for (const button of document.querySelectorAll<HTMLElement>("[data-sort]"))
      button.addEventListener("click", () => {
        const numeric = ["candidates", "accepted", "customized"].includes(button.dataset.sort!);
        descending = sort === button.dataset.sort ? !descending : numeric;
        sort = button.dataset.sort!;
        update();
      });
    const reset = () => {
      for (const id of [...fields, "from"]) control(id).value = "";
      control("plane").value = defaultPlane;
      byId<HTMLInputElement>("accepted").checked = false;
      instance = "";
    };
    const jump = (id: string) => byId(id).scrollIntoView({ behavior: "smooth", block: "start" });
    byId("clear-filters").addEventListener("click", () => {
      reset();
      update();
    });
    byId("query").addEventListener("submit", (event) => {
      event.preventDefault();
      const values = {
        language: control("q-language").value,
        service: control("q-service").value,
        category: control("q-category").value,
        counted: control("q-review").value === "counted",
      };
      reset();
      control("language").value = values.language;
      control("service").value = values.service;
      control("category").value = values.category;
      byId<HTMLInputElement>("accepted").checked = values.counted;
      update();
      jump("explorer-title");
    });
    byId("java-lro").addEventListener("click", () => {
      reset();
      control("language").value = "java";
      control("category").value = "Long-running operations";
      update();
      jump("explorer-title");
    });
    for (const button of document.querySelectorAll<HTMLElement>("[data-preset]"))
      button.addEventListener("click", () => {
        reset();
        for (const [key, value] of new URLSearchParams(button.dataset.preset))
          control(key).value = value;
        update();
        jump(button.dataset.preset!.includes("group=") ? "summary-title" : "explorer-title");
      });
    update();
  } catch (error) {
    loadStatus.textContent = `Unable to display metrics: ${(error as Error).message}`;
    loadStatus.setAttribute("role", "alert");
    loadStatus.className = "status alert";
  }
}

if (typeof document !== "undefined") start();
