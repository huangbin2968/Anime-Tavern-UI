import test from "node:test";
import assert from "node:assert/strict";
import { auditAssetIntegrity } from "../src/storage/asset-integrity.js";

function record(id, extra = {}) {
  return { id, name: `${id}.png`, type: "image/png", size: 12, ...extra };
}

test("reports valid, repeated, missing, and orphaned references with JSON-pointer paths", () => {
  const report = auditAssetIntegrity({
    ui: {
      characterPortraits: { Alice: { src: "asset://portrait-1" } },
      scenes: [{ background: "asset://scene-1" }, { background: "asset://portrait-1" }],
    },
  }, [record("portrait-1"), record("unused-1")]);

  assert.deepEqual(report.summary, {
    stored: 2, referenced: 2, missing: 1, orphaned: 1,
    invalidReferences: 0, repeatedReferences: 1,
  });
  assert.deepEqual(report.references, [
    {
      id: "portrait-1",
      count: 2,
      paths: ["/ui/characterPortraits/Alice/src", "/ui/scenes/1/background"],
    },
    { id: "scene-1", count: 1, paths: ["/ui/scenes/0/background"] },
  ]);
  assert.deepEqual(report.missing, [
    { id: "scene-1", count: 1, paths: ["/ui/scenes/0/background"] },
  ]);
  assert.deepEqual(report.orphaned, [
    { id: "unused-1", name: "unused-1.png", type: "image/png", size: 12, createdAt: null },
  ]);
  assert.equal(report.safeToConsiderCleanup, false);
});

test("ignores external URLs, blob URLs, and inline data URLs", () => {
  const report = auditAssetIntegrity({
    remote: "https://example.com/image.png",
    inline: "data:image/png;base64,AAAA",
    temporary: "blob:https://example.com/session",
  }, [record("stored")]);

  assert.equal(report.summary.referenced, 0);
  assert.equal(report.summary.orphaned, 1);
  assert.equal(report.safeToConsiderCleanup, true);
});

test("reports malformed empty and whitespace-padded asset references without treating them as IDs", () => {
  const report = auditAssetIntegrity({
    empty: "asset://",
    padded: "asset:// bad-id ",
  }, [record("bad-id")]);

  assert.equal(report.summary.invalidReferences, 2);
  assert.equal(report.summary.referenced, 0);
  assert.equal(report.summary.orphaned, 1);
  assert.equal(report.safeToConsiderCleanup, false);
});

test("traverses nested arrays and objects and escapes path segments", () => {
  const report = auditAssetIntegrity({
    "theme/name": [{ "portrait~large": "asset://one" }],
  }, [record("one")]);

  assert.deepEqual(report.references[0].paths, ["/theme~1name/0/portrait~0large"]);
});

test("rejects incomplete, malformed, or ambiguous asset-store listings", () => {
  assert.throws(() => auditAssetIntegrity({}, null), /complete asset-store/);
  assert.throws(() => auditAssetIntegrity({}, [{ id: "" }]), /invalid identifier/);
  assert.throws(() => auditAssetIntegrity({}, [record("same"), record("same")]), /duplicate identifier/);
});

test("stops on cyclic settings rather than returning a potentially unsafe cleanup report", () => {
  const cyclic = {};
  cyclic.self = cyclic;
  assert.throws(() => auditAssetIntegrity(cyclic, []), /circular structure/);
});
