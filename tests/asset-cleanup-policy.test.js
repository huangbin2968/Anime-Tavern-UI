import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("runtime never permanently deletes unreferenced assets automatically", async () => {
  const source = await readFile(new URL("../index.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /removeUnreferencedAssets/);
  assert.match(source, /movePreviewedAssetsToTrash/);
  assert.match(source, /onPrepareAssetDeletion/);
});

test("asset deletion workflow protects both recovery snapshots and quarantined settings", async () => {
  const source = await readFile(new URL("../index.js", import.meta.url), "utf8");
  assert.match(source, /lastKnownGood: await store\.loadLastKnownGood\(\)/);
  assert.match(source, /quarantined: await store\.loadQuarantinedSettings\(\)/);
});
