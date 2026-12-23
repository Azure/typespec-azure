// Container Apps entry point: the published dashboard plus the review API, backed by Cosmos DB.
// Settings (container environment variables, written by azure/main.bicep):
//   COSMOS_ENDPOINT, COSMOS_DATABASE, COSMOS_CONTAINER  where reviews are stored
//   SDK_METRICS_REVIEWERS  comma-separated sign-in names allowed to review, or "*"
//   SITE_UPSTREAM  base URL of the published site to serve (the GitHub Pages root); without it,
//     SITE_DIR  the published site folder (default: ./site next to this file)
//   SDK_METRICS_TRUST_AUTH_HEADERS  "true" when Container Apps sign-in is on; required to trust
//     its x-ms-client-principal-* headers (WEBSITE_AUTH_ENABLED does the same on App Service)
//   AZURE_CLIENT_ID  the managed identity DefaultAzureCredential uses
import { fileURLToPath } from "node:url";
import { parseReviewers } from "../reviews.ts";
import { createReviewServer } from "../server.ts";
import { CosmosReviewStore } from "./cosmos-store.ts";

function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing application setting ${name}`);
  return value;
}

const store = new CosmosReviewStore({
  endpoint: setting("COSMOS_ENDPOINT"),
  database: process.env.COSMOS_DATABASE ?? "sdkmetrics",
  container: process.env.COSMOS_CONTAINER ?? "reviews",
});
const server = createReviewServer({
  siteDirectory: process.env.SITE_DIR ?? fileURLToPath(new URL("./site", import.meta.url)),
  ...(process.env.SITE_UPSTREAM
    ? { upstream: process.env.SITE_UPSTREAM, siteConfig: { reviewApi: "/api" } }
    : {}),
  store,
  reviewers: parseReviewers(process.env.SDK_METRICS_REVIEWERS),
  trustAuthHeaders:
    process.env.SDK_METRICS_TRUST_AUTH_HEADERS?.toLowerCase() === "true" ||
    process.env.WEBSITE_AUTH_ENABLED?.toLowerCase() === "true",
});
const port = Number(process.env.PORT ?? 8080);
server.listen(port, () => console.log(`SDK customization metrics listening on ${port}`));
