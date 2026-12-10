#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { ModelClient, analyze } from "./analysis.ts";
import { applyReviews, fetchReviews } from "./apply-reviews.ts";
import { findDeprecations, writeDeprecations } from "./deprecation.ts";
import {
  GitRepository,
  discoverAll,
  exportInventory,
  inventoryTargets,
  readInventory,
  writeInventory,
} from "./discover.ts";
import { importLegacy } from "./legacy.ts";
import {
  backfillLineCounts,
  countLibraryLines,
  lineKey,
  readLineCounts,
  writeLineCounts,
} from "./lines.ts";
import { SPEC_REPO, applyNamespaces, resolveNamespaces } from "./namespaces.ts";
import { publishSite } from "./publish.ts";
import {
  QUALITY_METHOD,
  computeHealth,
  historyCommits,
  readHistoryBlobs,
  readQuality,
  specCommitDates,
  syncHistory,
  type QualityLibrary,
  type QualityStore,
} from "./quality.ts";
import { ExchangeClient, checkExchange, reviewScans } from "./review.ts";
import { FileReviewStore, parseReviewers } from "./reviews.ts";
import { identity, overrideSchema, scanSchema, targetSchema, validate } from "./schema.ts";
import { createReviewServer } from "./server.ts";
import { COLLECTOR_VERSION, GitHubSource, GitSource } from "./source.ts";
import { append, createOverride, exportData, readState, validateScan } from "./store.ts";
import { exportTracker } from "./tracker.ts";
import { readLinks, refreshTracking } from "./tracking.ts";
import { writeLanguageTables } from "./tracking/language-tables.ts";
import { hasHeuristicDetection } from "./web/data.ts";
import { isSkippedRoot } from "./web/languages.ts";
import type { Inventory, Scan, Target } from "./web/types.ts";

const readJson = async (path: string): Promise<any> => JSON.parse(await readFile(path, "utf8"));
const localPath = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
const requireInventory = async (path: string): Promise<Inventory> => {
  const inventory = await readInventory(resolve(path));
  if (!inventory) throw new Error("No inventory; run discover first");
  return inventory;
};
const parseOnlyFilter = async (only?: string): Promise<Set<string> | null> => {
  if (!only) return null;
  const text = only.startsWith("@") ? await readFile(resolve(only.slice(1)), "utf8") : only;
  return new Set(
    text
      .split(/[,\n]/)
      .map((item) => item.replace(/#.*/, "").trim())
      .filter(Boolean),
  );
};
const latestScans = (scans: Scan[], accept: (scan: Scan) => boolean) => {
  const latest = new Map<string, Scan>();
  for (const scan of scans)
    if (
      accept(scan) &&
      (!latest.has(scan.identity) || latest.get(scan.identity)!.observedAt < scan.observedAt)
    )
      latest.set(scan.identity, scan);
  return latest;
};
const makeRepoCache = (reposDir: string) => {
  const cache = new Map<string, GitRepository>();
  return (repo: string) => {
    let instance = cache.get(repo);
    if (!instance) {
      instance = new GitRepository(repo, join(resolve(reposDir), repo.replace("/", "__")));
      cache.set(repo, instance);
    }
    return instance;
  };
};

export async function main(args: string[] = process.argv.slice(2)) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      state: { type: "string", default: "eng/scripts/sdk-customization-metrics/.local/state" },
      out: { type: "string", default: "eng/scripts/sdk-customization-metrics/.local/site" },
      targets: { type: "string", default: localPath("./targets.json") },
      "history-state": { type: "string" },
      tracker: { type: "string" },
      "repos-dir": {
        type: "string",
        default: "eng/scripts/sdk-customization-metrics/.local/repos",
      },
      "from-inventory": { type: "boolean", default: false },
      plane: { type: "string", default: "data" },
      reader: { type: "string", default: "github-api" },
      "skip-unchanged": { type: "boolean", default: false },
      limit: { type: "string" },
      exchange: { type: "string" },
      only: { type: "string" },
      "analyst-model": { type: "string", default: "" },
      "reviewer-model": { type: "string", default: "" },
      inventory: { type: "string", default: localPath("./inventory/libraries.json") },
      "ai-config": { type: "string" },
      analyze: { type: "boolean", default: false },
      input: { type: "string" },
      db: { type: "string" },
      sql: { type: "string" },
      reviews: { type: "string" },
      "reviews-dir": { type: "string" },
      reviewers: { type: "string", default: "*" },
      "dev-user": { type: "string" },
      site: { type: "string" },
      port: { type: "string", default: "4280" },
      "review-api": { type: "string" },
      "review-site": { type: "string" },
      links: { type: "string", default: localPath("./tracking/links.json") },
      tracking: { type: "string" },
      "latest-only": { type: "boolean", default: false },
      since: { type: "string" },
      "history-dir": {
        type: "string",
        default: "eng/scripts/sdk-customization-metrics/.local/history",
      },
    },
  });
  if (positionals.length !== 1)
    throw new Error(
      "Specify exactly one command: discover, deprecations, collect, review, validate, export, publish, override, apply-reviews, serve, track, language-tables, count-lines, quality, check-exchange, namespaces, import-legacy, query, schema",
    );
  const state = resolve(values.state);
  const repoFor = makeRepoCache(values["repos-dir"]);
  switch (positionals[0]) {
    case "collect": {
      let targets: Target[] = values["from-inventory"]
        ? inventoryTargets(
            (await requireInventory(values.inventory)).libraries.filter(
              (item) => values.plane === "all" || item.plane === values.plane,
            ),
          ).filter((target) => !isSkippedRoot(target.language, target.root))
        : await readJson(values.targets);
      const only = await parseOnlyFilter(values.only);
      if (only)
        targets = targets.filter(
          (target) => only.has(identity(target)) || only.has(target.package),
        );
      if (values.limit) targets = targets.slice(0, Number(values.limit));
      validate({ type: "array", items: targetSchema, minItems: 1 }, targets);
      if (new Set(targets.map(identity)).size !== targets.length)
        throw new Error("Duplicate target identity");
      if (values.analyze !== Boolean(values["ai-config"]))
        throw new Error("--analyze and --ai-config must be supplied together");
      const client = values.analyze
        ? new ModelClient(await readJson(values["ai-config"] as string))
        : null;
      if (!["github-api", "git"].includes(values.reader as string))
        throw new Error("--reader must be github-api or git");
      const lineCounts = await readLineCounts(state);
      const source =
        values.reader === "git"
          ? new GitSource({
              onScanned: (scan, texts) => {
                lineCounts.counts[lineKey(scan.identity, scan.commit)] = countLibraryLines(
                  scan.target,
                  texts,
                  scan.navigation ?? [],
                );
              },
              repositoryFor: repoFor,
            })
          : new GitHubSource();
      const { scans: history } = await readState(state);
      const latest = latestScans(history, (scan) => scan.coverage.status !== "failed");
      let failures = 0;
      let skipped = 0;
      for (const [index, target] of targets.entries()) {
        const packageTree = (source as { packageTree?: (target: Target) => Promise<string> })
          .packageTree;
        if (values["skip-unchanged"] && packageTree) {
          const previous = latest.get(identity(target));
          const tree = await packageTree.call(source, target);
          if (
            previous?.provenance.packageTree === tree &&
            previous.provenance.collectorVersion === COLLECTOR_VERSION
          ) {
            skipped++;
            continue;
          }
        }
        const scan = await source.collect(target);
        if (client) await analyze(scan, client, join(state, "cache"), history);
        validateScan(scan);
        await append(join(state, "records"), scan);
        if (
          scan.coverage.status === "failed" ||
          scan.coverage.errors.length ||
          scan.analysis.status === "error"
        )
          failures++;
        console.log(
          JSON.stringify({
            progress: `${index + 1}/${targets.length}`,
            identity: scan.identity,
            scanId: scan.id,
            commit: scan.commit,
            coverage: scan.coverage.status,
            evidenceFiles: scan.evidence.length,
            analysis: scan.analysis.status,
            errors: [...scan.coverage.errors, ...scan.analysis.errors],
          }),
        );
      }
      if (values.reader === "git") await writeLineCounts(state, lineCounts);
      console.log(JSON.stringify({ scanned: targets.length - skipped, skipped, failures }));
      if (failures) process.exitCode = 1;
      break;
    }
    case "review": {
      if (Boolean(values.exchange) === Boolean(values["ai-config"]))
        throw new Error("review requires exactly one of --exchange DIR or --ai-config FILE");
      if (values.exchange && (!values["analyst-model"] || !values["reviewer-model"]))
        throw new Error("--analyst-model and --reviewer-model name who answers the requests");
      const inventory = await readInventory(resolve(values.inventory));
      const libraries = (inventory?.libraries ?? []).filter(
        (item) => values.plane === "all" || item.plane === values.plane,
      );
      const wanted = new Set(libraries.map((item) => `${item.repo}:${item.root}`));
      const only = await parseOnlyFilter(values.only);
      const { scans } = await readState(state);
      const latest = latestScans(scans, (scan) => scan.provenance.origin === "public-github");
      let scanTargets = [...latest.values()].filter(
        (scan) =>
          wanted.has(`${scan.target.repo}:${scan.target.root}`) &&
          scan.analysis.status !== "complete" &&
          (!only || only.has(scan.identity) || only.has(scan.target.package)),
      );
      if (values.limit) scanTargets = scanTargets.slice(0, Number(values.limit));
      const client = values.exchange
        ? new ExchangeClient(resolve(values.exchange), {
            analystModel: values["analyst-model"] as string,
            reviewerModel: values["reviewer-model"] as string,
          })
        : new ModelClient(await readJson(values["ai-config"] as string));
      const result = await reviewScans(scanTargets, client, {
        libraries,
        cacheDirectory: join(values.exchange ? resolve(values.exchange) : state, "cache"),
        history: scans,
      });
      for (const scan of result.completed) {
        validateScan(scan);
        await append(join(state, "records"), scan);
      }
      console.log(
        JSON.stringify({
          libraries: scanTargets.length,
          completed: result.completed.length,
          pendingAnalyst: result.pending.filter((item) => item.startsWith("PENDING analyst"))
            .length,
          pendingReviewer: result.pending.filter((item) => item.startsWith("PENDING reviewer"))
            .length,
          failed: result.failed,
        }),
      );
      break;
    }
    case "discover": {
      const previous = await readInventory(resolve(values.inventory));
      const inventory = await discoverAll({
        reposDirectory: resolve(values["repos-dir"]),
        previous,
        log: (message) => console.error(message),
        specRepository: repoFor(SPEC_REPO),
      });
      await writeInventory(resolve(values.inventory), inventory);
      const count = (plane: string) =>
        inventory.libraries.filter((item) => item.plane === plane).length;
      const changes = inventory.changes!;
      console.log(
        JSON.stringify({
          libraries: inventory.libraries.length,
          data: count("data"),
          management: count("management"),
          added: changes.added.length,
          removed: changes.removed.length,
          changed: changes.changed.length,
          warnings: inventory.warnings.length,
        }),
      );
      break;
    }
    case "deprecations": {
      const inventory = await requireInventory(values.inventory);
      const store = await findDeprecations(inventory, repoFor);
      await writeDeprecations(join(dirname(resolve(values.inventory)), "deprecated.json"), store);
      console.log(JSON.stringify({ deprecated: Object.keys(store.libraries).length }));
      break;
    }
    case "namespaces": {
      const inventory = await requireInventory(values.inventory);
      const { namespaces, warnings } = await resolveNamespaces(
        inventory.libraries,
        repoFor(SPEC_REPO),
        { log: (message) => console.error(message) },
      );
      applyNamespaces(inventory.libraries, namespaces);
      await writeInventory(resolve(values.inventory), inventory);
      console.log(JSON.stringify({ folders: namespaces.size, warnings }));
      break;
    }
    case "validate": {
      const { scans, overrides } = await readState(state);
      console.log(JSON.stringify({ scans: scans.length, overrides: overrides.length }));
      break;
    }
    case "export": {
      const dataset = await exportData(state, resolve(values.out), {
        ...(values["history-state"]
          ? { historyStateDirectory: resolve(values["history-state"]) }
          : {}),
      });
      await exportInventory(resolve(values.inventory), resolve(values.out));
      if (values.tracker) {
        const tracker = await exportTracker(resolve(values.tracker), resolve(values.out));
        console.log(JSON.stringify({ trackerLibraries: tracker.libraries.length }));
      }
      console.log(JSON.stringify(dataset.summary));
      break;
    }
    case "publish": {
      if (!args.includes("--out"))
        throw new Error("publish requires --out WEBSITE_BUILD_DIRECTORY");
      const dataset = await publishSite(state, resolve(values.out), {
        ...(values.tracker ? { tracker: resolve(values.tracker) } : {}),
        inventory: resolve(values.inventory),
        config: {
          ...(values["review-api"] ? { reviewApi: values["review-api"] } : {}),
          ...(values["review-site"] ? { reviewSite: values["review-site"] } : {}),
        },
        ...(values["history-state"]
          ? { historyStateDirectory: resolve(values["history-state"]) }
          : {}),
        ...(values.tracking ? { tracking: resolve(values.tracking) } : {}),
      });
      console.log(JSON.stringify(dataset.summary));
      break;
    }
    case "track": {
      if (!args.includes("--out")) throw new Error("track requires --out tracking.json");
      const messages: string[] = [];
      const data = await refreshTracking({
        links: await readLinks(resolve(values.links)),
        token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || undefined,
        log: (message) => {
          console.error(message);
          messages.push(message);
        },
      });
      await writeFile(resolve(values.out), `${JSON.stringify(data, null, 2)}\n`);
      console.log(JSON.stringify({ items: data.items.length, errors: data.errors.length }));
      for (const error of data.errors) console.error(`  ${error}`);
      if (process.env.GITHUB_ACTIONS === "true") {
        const escape = (text: string) =>
          text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
        const lines = data.items.map(
          (item) =>
            `${item.repo}#${item.number} ${item.state}${item.sources.length ? ` [${item.sources.join(",")}]` : ""}: ${item.targets
              .map((target) =>
                Object.entries(target)
                  .map(([key, value]) => `${key}=${value}`)
                  .join(" "),
              )
              .join("; ")}`,
        );
        console.log(
          `::notice title=Issue tracking::${escape(`${data.items.length} linked issues/PRs, ${data.errors.length} errors\n${[...messages, ...lines].join("\n")}`)}`,
        );
        if (data.errors.length)
          console.log(`::warning title=Issue tracking errors::${escape(data.errors.join("\n"))}`);
      }
      break;
    }
    case "count-lines": {
      const { scans } = await readState(state);
      const inventory = await readInventory(resolve(values.inventory));
      const planeOf = new Map(
        (inventory?.libraries ?? []).map((item) => [
          `${item.language}:${item.package}`,
          item.plane,
        ]),
      );
      const selected = scans.filter(
        (scan) =>
          values.plane === "all" ||
          (planeOf.get(`${scan.target.language}:${scan.target.package}`) ?? "data") ===
            values.plane,
      );
      const store = await readLineCounts(state);
      const result = await backfillLineCounts(selected, repoFor, store, {
        latestOnly: values["latest-only"],
        log: (message) => console.error(message),
        save: () => writeLineCounts(state, store),
      });
      console.log(JSON.stringify({ ...result, failed: result.failed.length }));
      for (const item of result.failed.slice(0, 20)) console.error(`  ${item}`);
      break;
    }
    case "quality": {
      const since =
        values.since ?? new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
      const inventory = await requireInventory(values.inventory);
      const { scans } = await readState(state);
      const byPackage = new Map(
        [...latestScans(scans, (scan) => scan.coverage.status !== "failed").values()].map(
          (scan) => [`${scan.target.language}:${scan.target.package}`, scan],
        ),
      );
      const libraries: QualityLibrary[] = [];
      for (const item of inventory.libraries) {
        if (values.plane !== "all" && item.plane !== values.plane) continue;
        const scan = byPackage.get(`${item.language}:${item.package}`);
        if (!scan) continue;
        libraries.push({
          identity: scan.identity,
          target: scan.target,
          handwritten: hasHeuristicDetection(item.language)
            ? null
            : new Set((scan.navigation ?? []).map((link) => link.path)),
          javaMemberFiles: new Set(
            (scan.navigation ?? [])
              .filter((link) => link.provenance.startsWith("Java members without @Generated"))
              .map((link) => link.path),
          ),
        });
      }
      const historyDir = resolve(values["history-dir"]);
      const specDir = join(historyDir, "Azure__azure-rest-api-specs");
      const specSince = new Date(Date.parse(since) - 180 * 86400000).toISOString().slice(0, 10);
      await syncHistory(specDir, "Azure/azure-rest-api-specs", specSince);
      const previous = await readQuality(state);
      const keep =
        previous && previous.method === QUALITY_METHOD && previous.since === since
          ? previous
          : null;
      const recomputed = new Set(libraries.map((item) => item.identity));
      const store: QualityStore = {
        version: 1,
        method: QUALITY_METHOD,
        since,
        computedAt: new Date().toISOString(),
        heads: { ...(keep?.heads ?? {}) },
        libraries: Object.fromEntries(
          Object.entries(keep?.libraries ?? {}).filter(([id]) => !recomputed.has(id)),
        ),
      };
      for (const repo of [...new Set(libraries.map((item) => item.target.repo))].sort()) {
        const members = libraries.filter((item) => item.target.repo === repo);
        const directory = join(historyDir, repo.replace("/", "__"));
        const head = await syncHistory(directory, repo, since);
        store.heads[repo] = head;
        const commits = await historyCommits(
          directory,
          head,
          members.map((item) => item.target.root),
          since,
        );
        Object.assign(
          store.libraries,
          await computeHealth(
            members,
            commits,
            (shas) => readHistoryBlobs(directory, shas),
            (shas) => specCommitDates(specDir, shas),
          ),
        );
        console.error(`${repo}: ${members.length} libraries, ${commits.length} commits`);
      }
      store.libraries = Object.fromEntries(
        Object.entries(store.libraries).sort(([a], [b]) => a.localeCompare(b)),
      );
      await writeFile(join(state, "quality.json"), `${JSON.stringify(store, null, 1)}\n`);
      console.log(JSON.stringify({ libraries: Object.keys(store.libraries).length, since }));
      break;
    }
    case "language-tables":
      for (const path of await writeLanguageTables()) console.log(path);
      break;
    case "override":
      if (!values.input) throw new Error("--input override-request.json required");
      console.log(JSON.stringify(await createOverride(state, await readJson(values.input))));
      break;
    case "check-exchange": {
      if (!values.exchange) throw new Error("--exchange DIR required");
      const results = await checkExchange(resolve(values.exchange));
      const count = (status: string) => results.filter((item) => item.status === status).length;
      for (const item of results.filter((entry) => entry.status !== "ok"))
        console.log(
          item.status === "missing"
            ? `MISSING  ${item.name}`
            : `INVALID  ${item.name}\n  ${item.problems.join("\n  ")}`,
        );
      console.log(
        JSON.stringify({
          requests: results.length,
          ok: count("ok"),
          missing: count("missing"),
          invalid: count("invalid"),
        }),
      );
      if (count("invalid")) process.exitCode = 1;
      break;
    }
    case "apply-reviews": {
      if (!values.reviews) throw new Error("--reviews URL_OR_FILE required");
      console.log(JSON.stringify(await applyReviews(state, await fetchReviews(values.reviews))));
      break;
    }
    case "serve": {
      if (!values.site) throw new Error("--site PUBLISHED_SITE_DIRECTORY required");
      const store = new FileReviewStore(
        values["reviews-dir"] ? resolve(values["reviews-dir"]) : localPath("./.local/reviews"),
      );
      const port = Number(values.port);
      createReviewServer({
        siteDirectory: resolve(values.site),
        store,
        reviewers: parseReviewers(values.reviewers),
        ...(values["dev-user"] ? { devUser: values["dev-user"] } : {}),
      }).listen(port, "127.0.0.1", () =>
        console.error(
          `Serving ${values.site} on http://127.0.0.1:${port}/ (reviews: ${store.directory})`,
        ),
      );
      await new Promise(() => {});
      break;
    }
    case "import-legacy":
      if (!values.input) throw new Error("--input tracker-packages.tsv required");
      console.log(JSON.stringify(await importLegacy(values.input, state)));
      break;
    case "query": {
      if (!values.db || !values.sql) throw new Error("--db and --sql required");
      const db = new DatabaseSync(resolve(values.db), { readOnly: true });
      try {
        console.log(JSON.stringify(db.prepare(values.sql).all(), null, 2));
      } finally {
        db.close();
      }
      break;
    }
    case "schema":
      console.log(
        JSON.stringify(
          {
            $schema: "https://json-schema.org/draft/2020-12/schema",
            title: "SDK customization metrics scan v1",
            ...scanSchema,
            $defs: { override: overrideSchema },
          },
          null,
          2,
        ),
      );
      break;
    default:
      throw new Error(`Unknown command: ${positionals[0]}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error: Error) => {
    console.error(`SDK metrics: ${error.message}`);
    process.exitCode = 1;
  });
}
