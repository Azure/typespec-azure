// Serves the published dashboard and the review API.
//
// In Azure this runs on Container Apps behind its built-in sign-in (Easy Auth), which removes
// any client-sent X-MS-CLIENT-PRINCIPAL-* headers and sets them for signed-in users; only then
// are those headers trusted. There the site files come from the GitHub Pages copy (`upstream`),
// so new data reaches the review site without deploying anything to Azure. Locally, `cli.ts serve --dev-user NAME` signs everyone in as NAME and
// emulates the /.auth endpoints the page uses.
import { readFile, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, normalize, relative as relativePath, resolve, sep } from "node:path";
import { canReview, handleReviews, type Principal, type ReviewStore } from "./reviews.ts";

export interface ServerOptions {
  // Serve site files from this folder, or (when `upstream` is set) fetch them from that URL.
  siteDirectory: string;
  // Base URL of a published copy of the site (e.g. the GitHub Pages root). Files are cached
  // for `upstreamCacheSeconds`; every config.json is answered with `siteConfig` instead.
  upstream?: string;
  upstreamCacheSeconds?: number;
  siteConfig?: Record<string, unknown>;
  store: ReviewStore;
  reviewers: string[];
  // Trust App Service sign-in headers (set only when App Service authentication is on).
  trustAuthHeaders?: boolean;
  // Local development: treat every request as signed in as this user.
  devUser?: string;
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".db": "application/octet-stream",
};

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "same-origin",
  "x-frame-options": "DENY",
};

function send(response: ServerResponse, status: number, body: unknown, type?: string): void {
  const text = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  response.writeHead(status, {
    ...SECURITY_HEADERS,
    "content-type": type ?? "application/json; charset=utf-8",
    "cache-control": type ? "public, max-age=300" : "no-store",
  });
  response.end(text);
}

function principalOf(request: IncomingMessage, options: ServerOptions): Principal | null {
  if (options.devUser) return { id: options.devUser, name: options.devUser, provider: "dev" };
  if (!options.trustAuthHeaders) return null;
  const name = request.headers["x-ms-client-principal-name"];
  const id = request.headers["x-ms-client-principal-id"];
  const provider = request.headers["x-ms-client-principal-idp"];
  if (typeof name !== "string" || typeof id !== "string" || !name || !id) return null;
  return { id, name, provider: typeof provider === "string" ? provider : "" };
}

async function body(request: IncomingMessage, limit = 128 * 1024): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new Error("Request too large");
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function serveFile(response: ServerResponse, root: string, url: URL): Promise<void> {
  let decoded: string;
  try {
    decoded = decodeURIComponent(url.pathname);
  } catch {
    return send(response, 400, { error: "Bad path" });
  }
  let file = normalize(join(root, decoded));
  if (file !== root && !file.startsWith(root + sep))
    return send(response, 404, "Not found", "text/plain");
  try {
    if ((await stat(file)).isDirectory()) {
      if (!url.pathname.endsWith("/")) {
        const dirPath = relativePath(root, file)
          .split(sep)
          .filter(Boolean)
          .map(encodeURIComponent)
          .join("/");
        const query = url.searchParams.toString();
        response.writeHead(308, {
          ...SECURITY_HEADERS,
          location: `/${dirPath ? `${dirPath}/` : ""}${query ? `?${query}` : ""}`,
        });
        response.end();
        return;
      }
      file = join(file, "index.html");
    }
    send(response, 200, await readFile(file), TYPES[extname(file)] ?? "application/octet-stream");
  } catch {
    send(response, 404, "Not found", "text/plain; charset=utf-8");
  }
}

interface Cached {
  expires: number;
  type: string;
  body: Buffer;
}
const CACHE_LIMIT = 64 * 1024 * 1024;

function upstreamServer(options: ServerOptions) {
  const base = new URL(
    options.upstream!.endsWith("/") ? options.upstream! : `${options.upstream}/`,
  );
  const ttl = (options.upstreamCacheSeconds ?? 300) * 1000;
  const cache = new Map<string, Cached>();
  let cachedBytes = 0;
  return async (response: ServerResponse, url: URL) => {
    const pathname = url.pathname;
    if (pathname === "/config.json" || pathname.endsWith("/config.json"))
      return send(response, 200, options.siteConfig ?? {}, "application/json; charset=utf-8");
    let decoded: string;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      return send(response, 400, { error: "Bad path" });
    }
    const rawSegments = decoded.split("/").filter(Boolean);
    if (
      rawSegments.some(
        (segment) => segment === "." || segment === ".." || !/^[A-Za-z0-9._-]+$/.test(segment),
      )
    )
      return send(response, 404, "Not found", "text/plain");
    const safeSegments = rawSegments.map((segment) => encodeURIComponent(segment));
    const last = safeSegments.at(-1) ?? "";
    if (last && !last.includes(".") && !pathname.endsWith("/")) {
      // Folder without its slash: redirect, so the page's relative links resolve.
      const query = url.searchParams.toString();
      response.writeHead(301, {
        ...SECURITY_HEADERS,
        location: `/${safeSegments.join("/")}/${query ? `?${query}` : ""}`,
      });
      response.end();
      return;
    }
    const suffix = safeSegments.length
      ? `${safeSegments.join("/")}${pathname.endsWith("/") ? "/" : ""}`
      : "";
    const targetUrl = `${base.origin}${base.pathname}${suffix}`;
    const hit = cache.get(targetUrl);
    if (hit && hit.expires > Date.now()) return send(response, 200, hit.body, hit.type);
    const upstream = await fetch(targetUrl, { redirect: "follow" });
    if (!upstream.ok) {
      if (hit) return send(response, 200, hit.body, hit.type); // keep serving the last copy
      return send(
        response,
        upstream.status === 404 ? 404 : 502,
        "Not found",
        "text/plain; charset=utf-8",
      );
    }
    const body = Buffer.from(await upstream.arrayBuffer());
    const type =
      TYPES[extname(suffix || "index.html") || ".html"] ??
      upstream.headers.get("content-type") ??
      "application/octet-stream";
    if (hit) cachedBytes -= hit.body.length;
    if (cachedBytes + body.length <= CACHE_LIMIT) {
      cache.set(targetUrl, { expires: Date.now() + ttl, type, body });
      cachedBytes += body.length;
    } else cache.delete(targetUrl);
    send(response, 200, body, type);
  };
}

export function createReviewServer(options: ServerOptions): Server {
  const root = resolve(options.siteDirectory);
  const fromUpstream = options.upstream ? upstreamServer(options) : null;
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", "http://localhost");
      const principal = principalOf(request, options);
      if (url.pathname === "/healthz") return send(response, 200, { ok: true });
      if (url.pathname === "/api/reviews") {
        const result = await handleReviews(
          {
            method: request.method ?? "GET",
            body: request.method === "POST" ? await body(request) : undefined,
            principal,
            origin: request.headers.origin,
            host: request.headers.host,
            contentType: request.headers["content-type"],
          },
          options,
        );
        return send(response, result.status, result.body);
      }
      if (url.pathname === "/api/me")
        return send(response, 200, {
          signedIn: Boolean(principal),
          name: principal?.name ?? "",
          // Lets the page say "not a reviewer" before anyone types a review.
          reviewer: canReview(principal, options.reviewers),
        });
      if (options.devUser && url.pathname.startsWith("/.auth/")) {
        // Container Apps handles these in Azure; locally, signing in and out returns to the root.
        response.writeHead(302, { location: "/" });
        return response.end();
      }
      if (request.method !== "GET" && request.method !== "HEAD")
        return send(response, 405, { error: "Method not allowed" });
      if (fromUpstream) return await fromUpstream(response, url);
      return serveFile(response, root, url);
    } catch (error) {
      // Details go to the log (the container's log stream), not to the browser.
      console.error(error);
      send(response, 500, { error: "Server error; see the service log" });
    }
  });
}
