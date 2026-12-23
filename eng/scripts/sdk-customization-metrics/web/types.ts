// Shared data shapes. Type-only: imported with `import type`, so it adds nothing at runtime
// (Node strips the imports, and the browser build never loads this file).

export type LanguageId = string;
export type Plane = "data" | "management" | "provisioning";

export interface LanguageConfig {
  id: LanguageId;
  label: string;
  repo: string;
  // Where this language's TypeSpec emitter takes issues (offered by "File an issue").
  emitterRepo?: string;
  sourceExtensions: string[];
  manifests: string[];
  packageName: "directory" | "package.json" | "go.mod";
  rootPattern?: string;
  // Folders still discovered (so packages sharing a name keep their variant) but neither
  // scanned nor counted, e.g. Java core-v2 copies.
  skippedRoots?: string;
  planes?: Partial<Record<Plane, string>>;
  // "heuristic": the language's rule for spotting handwritten files is not settled, so its
  // scans list candidates but do not say whether a library is customized.
  detection?: "heuristic";
}

// ---- Collection ----

export interface Target {
  language: LanguageId;
  package: string;
  moduleMajor: number;
  repo: string;
  root: string;
  variant?: string;
}

export interface Evidence {
  id: string;
  path: string;
  startLine: number;
  endLine: number;
  text: string;
  contentHash: string;
  kind: "handwritten-marker" | "generated" | "unknown";
  sourceUrl: string;
  excerpt?: boolean;
}

export interface ContextFile {
  path: string;
  text: string;
  contentHash: string;
  sourceUrl: string;
}

// Code lines in a library at one commit (lines.ts): non-blank, non-comment lines of its
// eligible source files, split into handwritten and generated.
export interface LineCount {
  method: string;
  handwritten: number;
  generated: number;
  files: number;
  handwrittenFiles: number;
}

export interface NavigationLink {
  path: string;
  startLine: number;
  endLine: number;
  provenance: string;
  contentHash: string;
}

export interface Coverage {
  status: "partial" | "failed";
  discoveredFiles: number;
  eligibleFiles: number;
  capturedFiles: number;
  skipped: { path: string; reason: string }[];
  errors: string[];
  note: string;
  skippedCount?: number;
}

export interface EvidenceRef {
  id: string;
  startLine: number;
  endLine: number;
}

export type GeneratorAddressable = "yes" | "no" | "unclear";

export interface Finding {
  key: string;
  category: string;
  subtype: string;
  explanation: string;
  rootCauseHypothesis?: string;
  handwrittenRationale: string;
  symbols: string[];
  evidence: EvidenceRef[];
  pattern?: string;
  generatorAddressable?: GeneratorAddressable;
}

export type DecisionStatus = "accepted" | "revised" | "rejected" | "inconclusive";

export interface Decision {
  key: string;
  status: DecisionStatus;
  reason: string;
  finding?: Finding;
}

export interface Analysis {
  status: "missing" | "complete" | "error";
  cacheKey: string;
  analystModel: string;
  reviewerModel: string;
  analystPromptVersion: string;
  reviewerPromptVersion: string;
  proposals: Finding[];
  decisions: Decision[];
  omissions: Finding[];
  limitations: string[];
  errors: string[];
}

export interface Scan {
  schemaVersion: 1;
  id: string;
  observedAt: string;
  identity: string;
  target: Target;
  commit: string;
  provenance: {
    origin: "public-github" | "fixture";
    collectorVersion: string;
    packageTree?: string;
    reader?: "github-api" | "git";
    dotnetGeneratedRule?: "folder";
    jsGeneratedRule?: "layout";
    jsLayout?: "none" | "wrapper" | "merge";
    jsMergeGaps?: string[];
    headerRule?: "leading";
  };
  coverage: Coverage;
  evidence: Evidence[];
  generationContext: ContextFile[];
  analysis: Analysis;
  navigation?: NavigationLink[];
}

export interface OverrideRequest {
  identity: string;
  action: "confirm" | "correct" | "reject" | "add" | "exclude" | "include";
  scanId?: string;
  key?: string;
  reason: string;
  finding?: Finding;
}

export interface Override {
  schemaVersion: 1;
  id: string;
  createdAt: string;
  scanId: string;
  request: OverrideRequest;
  finding?: Finding;
  bindings: { path: string; text: string; contentHash: string }[];
}

// A file the scanner can read: from the GitHub API tree or a git clone.
export interface SourceFile {
  path: string;
  sha?: string;
  size: number;
  mode?: string;
  type?: string;
  text?: string;
}

export interface ScanLimits {
  maxFiles?: number;
  maxFileBytes?: number;
  maxTotalBytes?: number;
  navigationFiles?: number;
  navigationBytes?: number;
  review?: { budget?: number; maxChunk?: number };
}

// ---- Export (metrics.json / dashboard.json) ----

export interface Snippet {
  path: string;
  startLine: number;
  endLine: number;
  text: string;
  contentHash: string;
  kind: Evidence["kind"];
  sourceUrl: string;
}

export interface CustomizationLink extends NavigationLink {
  preview?: string;
  previewStartLine?: number;
  previewEndLine?: number;
}

export interface CandidateLink extends CustomizationLink {
  identity: string;
  package: string;
  language: LanguageId;
  repo: string;
  commit: string;
}

export interface PackageRecord extends Target {
  identity: string;
  scanId: string;
  commit: string;
  observedAt: string;
  origin: string;
  coverage: Coverage;
  sourceFiles?: { id?: string; path: string; kind: string; startLine: number; endLine: number }[];
  navigationRecorded?: boolean;
  // The scan id whose review this package reuses: its evidence is identical (store.ts
  // carriedAnalysis), so the review was not rerun.
  analysisCarriedFrom?: string;
  // JavaScript scans that follow the layout rule (guidelines/javascript.md).
  jsLayout?: "none" | "wrapper" | "merge";
  jsMergeGaps?: string[];
  // Code lines at this scan's commit, when counted (state/line-counts.json).
  lines?: LineCount;
  customizationLinks: CustomizationLink[];
  analysisStatus: Analysis["status"];
  assessmentVersion: Record<string, unknown>;
  analysisErrors: string[];
  limitations: string[];
  excluded: boolean;
  overrideStatus: string;
  packageOverride?: { reason: string } | null;
}

export interface FindingRecord {
  id: string;
  key: string;
  identity: string;
  language: LanguageId;
  package: string;
  moduleMajor: number;
  finding: Finding;
  category: string;
  subtype: string;
  pattern: string;
  // Set when a reclassification file (reclassify/) moved this finding to another pattern.
  reclassified?: { from: string; reason: string; note: string; fromCategory?: string };
  generatorAddressable: GeneratorAddressable;
  explanation: string;
  rootCauseHypothesis: string;
  handwrittenRationale: string;
  symbols: string[];
  status: string;
  aiStatus: string;
  reviewReason: string;
  aiAssessment: { status: string; reason: string; finding: Finding | null } | null;
  snippets: Snippet[];
  overrideId: string;
  overrideReason: string;
  overrideStatus: string;
  counted: boolean;
}

export interface Dataset {
  schemaVersion: 1;
  generatedAt: string;
  summary: Record<string, number>;
  packages: PackageRecord[];
  findings: FindingRecord[];
  historyVersion?: number;
  observations?: Observation[];
  historySource?: string;
}

// dashboard.json/metrics.json on disk: each distinct package and finding record is stored once in
// `pool` and referenced by key from the current state and every observation (most records are
// unchanged between runs). unpoolDataset (web/data.ts) restores a Dataset.
export interface PooledDataset extends Omit<Dataset, "packages" | "findings" | "observations"> {
  pooled: 1;
  pool: { packages: Record<string, PackageRecord>; findings: Record<string, FindingRecord> };
  packages: string[];
  findings: string[];
  observations?: (Omit<Observation, "packages" | "findings"> & {
    packages: string[];
    findings: string[];
  })[];
}

export interface Observation extends Dataset {
  id: string;
  observedAt: string;
}

// ---- Inventory and tracker ----

export interface ReleaseInfo {
  latest: string;
  latestDate: string;
  firstStable: string;
  firstStableDate: string;
  stable: boolean;
}

export interface InventoryLibrary extends Target {
  plane: Plane;
  treeSha: string;
  // namespace: the service's Azure namespace (namespaces.ts), when it could be resolved.
  spec: { directory: string; commit: string; repo: string; namespace?: string } | null;
  tspLocations: string[];
  release: ReleaseInfo | null;
  firstSeen?: string;
  lastChanged?: string | null;
}

export interface Inventory {
  inventoryVersion: 1;
  generatedAt: string;
  repositories: Record<string, { language: LanguageId; commit: string }>;
  libraries: InventoryLibrary[];
  warnings: string[];
  changes?: { added: string[]; removed: string[]; changed: string[] };
}

export interface TrackerLibrary {
  key: string;
  service: string;
  language: LanguageId;
  package: string;
  repo: string;
  root: string;
  customized: boolean;
  categories: string[];
  details: string;
  notes: string;
}

export interface Tracker {
  trackerVersion: 1;
  source: string;
  sourceSha256: string;
  categories: string[];
  libraries: TrackerLibrary[];
}

// One dashboard row per library, joining inventory, tracker and the latest scan.
export interface LibraryRow {
  id: string;
  language: LanguageId;
  package: string;
  service: string;
  repo: string;
  root: string;
  plane: Plane;
  typespec: boolean | null;
  spec: InventoryLibrary["spec"];
  release: ReleaseInfo | null;
  lastChanged: string | null;
  tracker: TrackerLibrary | null;
  scan: PackageRecord | null;
  // Set when the library's own files say it is deprecated (inventory/deprecated.json).
  deprecated: Deprecation | null;
}

// cli.ts deprecations: deprecated libraries keyed by "<repo>:<root>" (published as deprecated.json).
export interface Deprecation {
  file: string;
  evidence: string;
}
export interface DeprecationStore {
  version: 1;
  method: string;
  checkedAt: string;
  libraries: Record<string, Deprecation>;
}

export interface PatternCatalog {
  catalogVersion?: number;
  patterns: { id: string; name?: string; description?: string; aliases?: string[] }[];
}

// Issues and pull requests that track customizations (tracking.ts; published as tracking.json).
// A target is a pattern (canonical id), a library (identity) or a single finding (id).
export interface TrackingTarget {
  pattern?: string;
  library?: string;
  finding?: string;
}

export interface TrackingLink extends TrackingTarget {
  url: string;
  note?: string;
}

export interface TrackedPullRequest {
  url: string;
  repo: string;
  number: number;
  title: string;
  state: "open" | "closed" | "merged";
  draft: boolean;
}

export interface TrackedItem {
  url: string;
  repo: string;
  number: number;
  kind: "issue" | "pull";
  title: string;
  // "unknown" when the status could not be read (offline publish, or an API error).
  state: "open" | "closed" | "merged" | "unknown";
  // GitHub's reason for a closed issue: "completed" or "not_planned".
  stateReason?: string;
  draft?: boolean;
  assignees: string[];
  labels: string[];
  updatedAt?: string;
  closedAt?: string;
  // Pull requests that mention the issue (GitHub cross-references).
  pullRequests: TrackedPullRequest[];
  targets: TrackingTarget[];
  // Where the link came from: tracking/links.json, or a marker line in the issue or a comment.
  sources: ("file" | "marker")[];
  error?: string;
}

export interface TrackingData {
  trackingVersion: 1;
  refreshedAt: string | null;
  items: TrackedItem[];
  errors: string[];
}

export type FeatureCoverage = "exists" | "partial" | "gap" | "spec-fix" | "not-generator";

// Whether one language's generator could produce a feature (guidelines/capabilities.md).
export type LanguageSupport =
  "supported" | "partial" | "emitter-gap" | "language-limitation" | "not-applicable";

export interface LanguageCapability {
  support: LanguageSupport;
  confidence: "high" | "medium" | "low";
  note?: string;
  source?: string;
}

// tracking/features.json: which TypeSpec/TCGC/emitter feature would remove each pattern.
export interface FeatureMap {
  version: 1;
  features: Record<
    string,
    {
      name: string;
      kind: string;
      coverage: FeatureCoverage;
      what?: string;
      closestExisting?: string;
      whyShort?: string;
      doc?: string;
      languages?: Partial<Record<LanguageId, LanguageCapability>>;
    }
  >;
  patterns: Record<
    string,
    {
      feature: string;
      coverage: FeatureCoverage;
      note?: string;
      // Overrides the feature's entry for languages where this pattern differs.
      languages?: Partial<Record<LanguageId, LanguageCapability>>;
    }
  >;
}

// Code health from SDK repository history (quality.ts; published as quality.json).
export interface Regeneration {
  sha: string;
  date: string;
  specCommit: string;
  leadDays: number | null;
  // Handwritten files changed in the regeneration commit itself (the same PR, as SDK repos
  // squash-merge), and in later commits before the next regeneration within FRICTION_DAYS.
  handwrittenInCommit: boolean;
  handwrittenFollowUp: boolean;
}

export interface LibraryHealth {
  commits: number;
  handwrittenCommits: number;
  handwrittenLines: number;
  generatedCommits: number;
  bugFixes: number;
  bugFixesTouchingHandwritten: number;
  regenerations: Regeneration[];
  // Month (YYYY-MM) -> counts, for trends.
  months: Record<
    string,
    {
      handwrittenCommits: number;
      handwrittenLines: number;
      bugFixes: number;
      bugFixesHandwritten: number;
    }
  >;
}

export interface QualityStore {
  version: 1;
  method: string;
  since: string;
  computedAt: string;
  heads: Record<string, string>;
  libraries: Record<string, LibraryHealth>;
}

// Shared filter state (URL parameters).
export interface Filters {
  language?: string;
  category?: string;
  status?: string;
  search?: string;
  service?: string;
  library?: string;
  observation?: string;
  customized?: string;
  plane?: string;
  pattern?: string;
  accepted?: boolean;
  identities?: Set<string>;
}
