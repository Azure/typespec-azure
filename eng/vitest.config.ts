import { configDefaults, defineConfig, mergeConfig } from "vitest/config";
import { defaultTypeSpecVitestConfig } from "../core/vitest.config.js";

export default mergeConfig(
  defaultTypeSpecVitestConfig,
  defineConfig({
    test: {
      // sdk-customization-metrics tests run under node:test in sdk-customization-metrics.yml.
      exclude: [...configDefaults.exclude, "scripts/sdk-customization-metrics/**"],
    },
  }),
);
