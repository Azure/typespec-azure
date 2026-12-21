import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

import { type PlaywrightTestConfig } from "@playwright/test";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

const config: PlaywrightTestConfig = {
  forbidOnly: !!process.env.CI,
  outputDir: resolve(root, "temp/e2e"),
  // Safety net for the occasional e2e flake in CI.
  retries: process.env.CI ? 1 : 0,
  webServer: {
    // Serve the pre-built app instead of the Vite dev server (`pnpm start`).
    // The dev server transforms modules on demand and re-optimizes dependencies
    // on the first page load; discovering a new dependency mid-load triggers a
    // full page reload that aborts the in-flight `page.goto` (net::ERR_ABORTED),
    // which intermittently failed whichever test ran first. `vite preview` serves
    // the static build (the `test:e2e` task already depends on `build`), so there
    // is no on-demand transform, dependency re-optimization, or HMR reload.
    command: "vite preview --port 5174 --strictPort",
    port: 5174,
    cwd: root,
    timeout: 120 * 1000,
    reuseExistingServer: !process.env.CI,
  },
  use: {
    baseURL: resolve(root, "dist"),
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
    {
      name: "firefox",
      use: { browserName: "firefox" },
    },
  ],
  testMatch: "*.e2e.ts",
};
export default config;
