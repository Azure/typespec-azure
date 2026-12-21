import { expect, it } from "vitest";

import * as publicApi from "../src/index.js";

it("loads the TCGC public entry point without exposing internal helpers", () => {
  expect(publicApi.$linter).toBeDefined();
  expect(publicApi).not.toHaveProperty("AllScopes");
});
