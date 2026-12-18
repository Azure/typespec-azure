// Human review on the page: confirm, reject or correct an AI finding, add one the AI missed,
// or exclude a library. Reviews go to the review API and are applied to the published data at
// the next update; until then they show as pending. Without a review API (a read-only copy
// such as GitHub Pages) the page links to the review site instead, if one is configured.
import type { Finding, FindingRecord, OverrideRequest, PackageRecord } from "./types.ts";
import { CATEGORIES } from "./vocabulary.ts";

export interface SiteConfig {
  reviewApi?: string;
  reviewSite?: string;
}

export interface PublicReview {
  id: string;
  submittedAt: string;
  request: OverrideRequest;
}

export interface ReviewState {
  config: SiteConfig;
  signedIn: boolean;
  name: string;
  reviewer: boolean;
  reviews: PublicReview[];
  log: Record<string, { status: "applied" | "failed"; at: string; error?: string }>;
  // Set when the API could not be reached; reviewing is then unavailable.
  error: string;
  patterns: string[];
}

const ACTION_LABELS: Record<OverrideRequest["action"], string> = {
  confirm: "Confirmed",
  reject: "Rejected",
  correct: "Corrected",
  add: "Added",
  exclude: "Excluded library",
  include: "Included library",
};

async function json<T>(url: string, fallback: T): Promise<T> {
  const response = await fetch(url, { cache: "no-store" }).catch(() => null);
  if (!response?.ok) return fallback;
  return (await response.json().catch(() => fallback)) as T;
}

export async function loadReviewState(patterns: string[] = []): Promise<ReviewState> {
  const config = await json<SiteConfig>("./config.json", {});
  const state: ReviewState = {
    config,
    signedIn: false,
    name: "",
    reviewer: false,
    reviews: [],
    log: await json("./review-log.json", {}),
    error: "",
    patterns,
  };
  if (!config.reviewApi) return state;
  try {
    const [me, reviews] = await Promise.all([
      fetch(`${config.reviewApi}/me`, { cache: "no-store" }).then((response) => {
        if (!response.ok) throw new Error(`sign-in check failed (${response.status})`);
        return response.json() as Promise<{ signedIn: boolean; name: string; reviewer: boolean }>;
      }),
      fetch(`${config.reviewApi}/reviews`, { cache: "no-store" }).then((response) => {
        if (!response.ok) throw new Error(`reviews failed to load (${response.status})`);
        return response.json() as Promise<{ reviews: PublicReview[] }>;
      }),
    ]);
    Object.assign(state, { signedIn: me.signedIn, name: me.name, reviewer: me.reviewer });
    state.reviews = reviews.reviews;
  } catch (error) {
    state.error = `Review service unavailable: ${(error as Error).message}`;
  }
  return state;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  className?: string,
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  if (children.length) node.append(...children);
  return node;
}

function btn(
  label: string,
  className: string,
  onClick: () => void,
  ariaLabel?: string,
): HTMLButtonElement {
  const button = el("button", label, className);
  button.type = "button";
  if (ariaLabel) button.setAttribute("aria-label", ariaLabel);
  button.addEventListener("click", onClick);
  return button;
}

function signInLink(): HTMLAnchorElement {
  const link = el("a", "Sign in to review");
  link.href = `/.auth/login/aad?post_login_redirect_uri=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`;
  return link;
}

export function reviewOutcome(
  review: PublicReview,
  state: Pick<ReviewState, "log">,
): { status: "applied" | "failed" | "pending"; note: string } {
  const entry = state.log[review.id];
  if (entry?.status === "applied") return { status: "applied", note: "applied" };
  if (entry?.status === "failed")
    return { status: "failed", note: `could not be applied: ${entry.error ?? "unknown reason"}` };
  return { status: "pending", note: "pending; applied at the next update" };
}

function reviewHistory(reviews: PublicReview[], state: ReviewState): HTMLElement | null {
  if (!reviews.length) return null;
  const labels = { pending: "Pending", failed: "Failed", applied: "Applied" };
  return el(
    "ul",
    undefined,
    "review-history",
    ...reviews.slice(-3).map((review) => {
      const outcome = reviewOutcome(review, state);
      return el(
        "li",
        undefined,
        `review-${outcome.status}`,
        el("span", labels[outcome.status], `pill pill-${outcome.status}`),
        ` ${ACTION_LABELS[review.request.action]} ${new Date(review.submittedAt).toLocaleDateString()} — ${review.request.reason}`,
        ...(outcome.status !== "applied" ? [el("span", ` (${outcome.note})`, "muted")] : []),
      );
    }),
  );
}

const field = (label: string, input: HTMLElement) =>
  el("label", undefined, "review-field", el("span", label), input);

function inputEl(
  tag: "input" | "textarea",
  name: string,
  value = "",
  required = true,
): HTMLInputElement | HTMLTextAreaElement {
  const node = el(tag);
  node.name = name;
  node.value = value;
  node.required = required;
  if (tag === "textarea") (node as HTMLTextAreaElement).rows = 3;
  return node;
}

function select(name: string, options: string[], value = "", prompt = ""): HTMLSelectElement {
  const node = el("select");
  node.name = name;
  if (prompt) {
    node.append(Object.assign(el("option", prompt), { value: "" }));
    node.required = true;
  }
  for (const option of options) node.append(Object.assign(el("option", option), { value: option }));
  if (value) node.value = value;
  return node;
}

function findingFields(state: ReviewState, finding?: Finding): HTMLElement {
  const pattern = Object.assign(inputEl("input", "pattern", finding?.pattern ?? "", false), {
    placeholder: "e.g. auth-audience-option",
    pattern: "[a-z0-9]+(-[a-z0-9]+)*",
  });
  const listId = "review-pattern-list";
  if (!document.getElementById(listId)) {
    const list = Object.assign(el("datalist"), { id: listId });
    for (const id of state.patterns) list.append(Object.assign(el("option"), { value: id }));
    document.body.append(list);
  }
  pattern.setAttribute("list", listId);
  return el(
    "div",
    undefined,
    "review-grid",
    field("Category", select("category", CATEGORIES, finding?.category, "Choose a category")),
    field("What it is (short)", inputEl("input", "subtype", finding?.subtype)),
    field("Pattern (reusable shape)", pattern),
    field(
      "Could the generator produce it?",
      select("generatorAddressable", ["unclear", "yes", "no"], finding?.generatorAddressable),
    ),
    field("Explanation", inputEl("textarea", "explanation", finding?.explanation)),
    field(
      "Why this is handwritten",
      inputEl("textarea", "handwrittenRationale", finding?.handwrittenRationale),
    ),
    field("Symbols (comma-separated)", inputEl("input", "symbols", finding?.symbols.join(", "))),
  );
}

function readFinding(form: HTMLFormElement, base: Pick<Finding, "key" | "evidence">): Finding {
  const value = (name: string) =>
    (form.elements.namedItem(name) as HTMLInputElement | null)?.value.trim() ?? "";
  const pattern = value("pattern");
  return {
    key: base.key,
    category: value("category"),
    subtype: value("subtype"),
    explanation: value("explanation"),
    handwrittenRationale: value("handwrittenRationale"),
    symbols: value("symbols")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
    evidence: base.evidence,
    generatorAddressable: value("generatorAddressable") as Finding["generatorAddressable"],
    ...(pattern ? { pattern } : {}),
  };
}

async function submit(state: ReviewState, request: OverrideRequest): Promise<PublicReview> {
  const response = await fetch(`${state.config.reviewApi}/reviews`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ request }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    review?: PublicReview;
    error?: string;
  };
  if (!response.ok || !body.review) throw new Error(body.error ?? `HTTP ${response.status}`);
  return body.review;
}

function reviewForm(
  state: ReviewState,
  title: string,
  build: (form: HTMLFormElement) => void,
  request: (form: HTMLFormElement, reason: string) => OverrideRequest,
  onDone: () => void,
): HTMLFormElement {
  const form = el("form", undefined, "review-form", el("h4", title));
  build(form);
  const reason = Object.assign(inputEl("textarea", "reason"), {
    minLength: 3,
    placeholder: "Why? This is published with the review.",
  });
  const send = Object.assign(el("button", "Submit review"), { type: "submit" as const });
  const status = el("p", "", "muted review-status");
  status.setAttribute("role", "status");
  form.append(
    field("Reason", reason),
    el(
      "div",
      undefined,
      "review-actions",
      send,
      btn("Cancel", "secondary", () => form.remove()),
    ),
    status,
  );
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    send.disabled = true;
    status.textContent = "Submitting…";
    try {
      state.reviews.push(await submit(state, request(form, reason.value.trim())));
      onDone();
    } catch (error) {
      status.textContent = `Not submitted: ${(error as Error).message}`;
      send.disabled = false;
    }
  });
  return form;
}

function unavailable(state: ReviewState): HTMLElement | null {
  if (!state.config.reviewApi) {
    if (!state.config.reviewSite) return null;
    const link = Object.assign(el("a", "Review this on the review site"), {
      href: `${state.config.reviewSite}${location.search}`,
    });
    return el("p", "", "muted review-note", link);
  }
  if (state.error) return el("p", state.error, "warning review-note");
  if (!state.signedIn)
    return el(
      "p",
      "",
      "muted review-note",
      signInLink(),
      " to confirm, reject or correct findings.",
    );
  if (!state.reviewer)
    return el(
      "p",
      `Signed in as ${state.name}, who is not on the reviewer list.`,
      "muted review-note",
    );
  return null;
}

export function findingReview(
  item: FindingRecord,
  state: ReviewState,
  rerender: () => void,
  scanId?: string,
): HTMLElement {
  const box = el("div", undefined, "review-box");
  const history = reviewHistory(
    state.reviews.filter(
      (review) => review.request.identity === item.identity && review.request.key === item.key,
    ),
    state,
  );
  if (history) box.append(history);
  const blocked = unavailable(state);
  if (blocked || !state.config.reviewApi) {
    if (blocked) box.append(blocked);
    return box;
  }
  const titles = {
    confirm: "Confirm this is a customization",
    reject: "Reject: this is not a customization",
    correct: "Correct this finding",
  };
  const open = (action: "confirm" | "reject" | "correct") => {
    box.querySelector(".review-form")?.remove();
    box.append(
      reviewForm(
        state,
        titles[action],
        (form) => {
          if (action === "correct") form.append(findingFields(state, item.finding));
        },
        (form, reason) => ({
          identity: item.identity,
          action,
          ...(scanId ? { scanId } : {}),
          key: item.key,
          reason,
          ...(action === "correct"
            ? { finding: readFinding(form, { key: item.key, evidence: item.finding.evidence }) }
            : {}),
        }),
        rerender,
      ),
    );
    box.querySelector<HTMLElement>(".review-form textarea, .review-form select")?.focus();
  };
  box.append(
    el(
      "div",
      undefined,
      "review-actions",
      ...(
        [
          ["confirm", "Confirm"],
          ["reject", "Reject"],
          ["correct", "Correct…"],
        ] as const
      ).map(([action, label]) =>
        btn(
          label,
          "secondary small",
          () => open(action),
          `${label.replace("…", "")} ${item.package}: ${item.subtype}`,
        ),
      ),
    ),
  );
  return box;
}

type SourceFile = NonNullable<PackageRecord["sourceFiles"]>[number];
let diagnostics: Promise<Record<string, { sourceFiles?: SourceFile[] }>> | null = null;
function sourceFiles(identity: string): Promise<SourceFile[]> {
  diagnostics ??= json<{ packages?: Record<string, { sourceFiles?: SourceFile[] }> }>(
    "./diagnostics.json",
    {},
  ).then((value) => value.packages ?? {});
  return diagnostics.then((packages) => packages[identity]?.sourceFiles ?? []);
}

export function libraryReview(
  pkg: PackageRecord,
  state: ReviewState,
  rerender: () => void,
): HTMLElement {
  const box = el("section", undefined, "review-box library-review", el("h4", "Human review"));
  const history = reviewHistory(
    state.reviews.filter(
      (review) =>
        review.request.identity === pkg.identity &&
        ["add", "exclude", "include"].includes(review.request.action),
    ),
    state,
  );
  if (history) box.append(history);
  const blocked = unavailable(state);
  if (blocked || !state.config.reviewApi) {
    box.append(
      blocked ?? el("p", "Reviewing is not enabled on this copy of the dashboard.", "muted"),
    );
    return box;
  }
  box.append(
    el("p", `Signed in as ${state.name}.`, "muted"),
    el(
      "div",
      undefined,
      "review-actions",
      btn("Add a missed customization…", "secondary small", async () => {
        box.querySelector(".review-form")?.remove();
        const files = (await sourceFiles(pkg.identity)).filter((file) => file.id);
        if (!files.length) {
          box.append(el("p", "No captured source files to point at for this library.", "warning"));
          return;
        }
        box.append(
          reviewForm(
            state,
            "Add a customization the AI missed",
            (form) => {
              const file = select(
                "evidence",
                files.map((item) => `${item.path}:${item.startLine}-${item.endLine}`),
              );
              const start = Object.assign(
                inputEl("input", "startLine", String(files[0].startLine)),
                {
                  type: "number",
                  min: "1",
                },
              );
              const end = Object.assign(inputEl("input", "endLine", String(files[0].endLine)), {
                type: "number",
                min: "1",
              });
              file.addEventListener("change", () => {
                const chosen = files[file.selectedIndex];
                start.value = String(chosen.startLine);
                end.value = String(chosen.endLine);
              });
              form.append(
                el(
                  "div",
                  undefined,
                  "review-grid",
                  field("Source file", file),
                  field("First line", start),
                  field("Last line", end),
                ),
                findingFields(state),
              );
            },
            (form, reason) => {
              const chosen =
                files[(form.elements.namedItem("evidence") as HTMLSelectElement).selectedIndex];
              const line = (name: string) =>
                Number((form.elements.namedItem(name) as HTMLInputElement).value);
              return {
                identity: pkg.identity,
                action: "add",
                scanId: pkg.scanId,
                reason,
                finding: readFinding(form, {
                  key: "new",
                  evidence: [
                    { id: chosen.id!, startLine: line("startLine"), endLine: line("endLine") },
                  ],
                }),
              };
            },
            rerender,
          ),
        );
      }),
      btn(
        pkg.excluded ? "Include in metrics again…" : "Exclude from metrics…",
        "secondary small",
        () => {
          box.querySelector(".review-form")?.remove();
          const action = pkg.excluded ? "include" : "exclude";
          box.append(
            reviewForm(
              state,
              pkg.excluded ? "Count this library again" : "Exclude this library from the metrics",
              () => {},
              (_, reason) => ({ identity: pkg.identity, action, scanId: pkg.scanId, reason }),
              rerender,
            ),
          );
        },
      ),
    ),
  );
  return box;
}
