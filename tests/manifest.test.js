import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const manifest = JSON.parse(await readFile(new URL("../manifest.json", import.meta.url), "utf8"));

test("declares the standard activation and disable lifecycle hooks", () => {
  assert.equal(manifest.js, "index.js");
  assert.equal(manifest.hooks?.activate, "onActivate");
  assert.equal(manifest.hooks?.disable, "onDisable");
});
