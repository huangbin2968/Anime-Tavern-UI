import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const entry = await readFile(new URL("../index.js", import.meta.url), "utf8");

test("extension startup checks its generation before mounting the UI", () => {
  assert.match(entry, /if \(!activationGuard\.isCurrent\(generation\)\) \{[\s\S]*?localRevokeAssetUrls\?\.\(\);[\s\S]*?localAssetStore\?\.close\?\.\(\);[\s\S]*?return;[\s\S]*?mounted = mountShell/);
});

test("a fresh activation can supersede a pending activation invalidated by disable", () => {
  assert.match(entry, /if \(activationPromise && activationGuard\.isCurrent\(activationGeneration\)\) return activationPromise/);
  assert.match(entry, /if \(activationPromise === pending\) \{[\s\S]*?activationPromise = null/);
  assert.match(entry, /export function onDisable\(\) \{\s*activationGuard\.invalidate\(\)/);
});
