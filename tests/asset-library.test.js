import test from "node:test";
import assert from "node:assert/strict";
import { inspectAssetLibrary } from "../src/storage/asset-library.js";

function blobRecord(id, bytes = [1, 2, 3], extra = {}) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00];
  const blob = new Blob([new Uint8Array([...signature, ...bytes])], { type: "image/png" });
  return {
    id, blob, type: "image/png", size: blob.size, name: id,
    createdAt: 10, metadata: { usage: "character" }, ...extra,
  };
}

function fakeStore(records = [], trash = []) {
  return {
    async list() { return records; },
    async listTrash() { return trash; },
  };
}

const fakeCrypto = {
  subtle: {
    async digest(algorithm, data) {
      assert.equal(algorithm, "SHA-256");
      const bytes = [...new Uint8Array(data)];
      const value = bytes.reduce((sum, item) => (sum * 33 + item) >>> 0, 5381);
      return new Uint8Array(32).map((_, index) => (value >>> ((index % 4) * 8)) & 255).buffer;
    },
  },
};

test("reports storage bytes, MIME/usage categories and reference-derived usage", async () => {
  const report = await inspectAssetLibrary({
    assetStore: fakeStore([blobRecord("portrait")]),
    settings: { ui: { characterPortraits: { alice: "asset://portrait" } } },
    cryptoImpl: fakeCrypto,
    storageEstimate: async () => ({ usage: 100, quota: 1000 }),
  });
  assert.equal(report.summary.activeCount, 1);
  assert.equal(report.summary.activeBytes, 15);
  assert.equal(report.categories.byMimeType["image/png"], 1);
  assert.equal(report.categories.byMetadataUsage.character, 1);
  assert.equal(report.categories.byReferenceUsage.character, 1);
  assert.deepEqual(report.quota, { usage: 100, quota: 1000, available: 900 });
  assert.equal(report.policy.readOnly, true);
});

test("detects duplicate content by SHA-256 rather than filename or size", async () => {
  const report = await inspectAssetLibrary({
    assetStore: fakeStore([
      blobRecord("first", [7, 8, 9]),
      blobRecord("second", [7, 8, 9], { name: "different.png" }),
      blobRecord("same-size-different-content", [1, 8, 9]),
    ]),
    settings: {},
    cryptoImpl: fakeCrypto,
  });
  assert.equal(report.duplicates.groups.length, 1);
  assert.deepEqual(report.duplicates.groups[0].ids, ["first", "second"]);
});

test("does not claim duplicate detection when Web Crypto is unavailable", async () => {
  const report = await inspectAssetLibrary({
    assetStore: fakeStore([blobRecord("one"), blobRecord("two")]),
    settings: {},
    cryptoImpl: {},
  });
  assert.equal(report.duplicates.groups.length, 0);
  assert.equal(report.duplicates.available, false);
  assert.equal(report.duplicates.unverifiedCount, 2);
});

test("reports missing blobs and inconsistent size or MIME metadata without repair", async () => {
  const missingBlob = { ...blobRecord("missing"), blob: null };
  const badSize = blobRecord("bad-size", [1, 2, 3], { size: 99 });
  const report = await inspectAssetLibrary({
    assetStore: fakeStore([missingBlob, badSize]),
    settings: {},
    cryptoImpl: fakeCrypto,
  });
  assert.equal(report.complete, false);
  assert.equal(report.issues.length, 2);
  assert.equal(report.issues[0].code, "BLOB_METADATA_MISMATCH");
  assert.equal(report.issues[1].code, "BLOB_METADATA_MISMATCH");
  assert.equal(report.policy.automaticRepair, false);
});

test("detects content whose bytes do not match the declared image format", async () => {
  const corrupt = new Blob([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])], { type: "image/png" });
  const record = { id: "corrupt", blob: corrupt, type: "image/png", size: corrupt.size, createdAt: 1, metadata: {} };
  const report = await inspectAssetLibrary({
    assetStore: fakeStore([record]),
    settings: {},
    cryptoImpl: fakeCrypto,
  });
  assert.equal(report.issues[0].code, "BLOB_CONTENT_INVALID");
  assert.equal(report.complete, false);
});

test("reports invalid metadata and invalid recycle-bin records", async () => {
  const badActive = { id: "bad", type: "image/png", size: 1, createdAt: 1, metadata: null };
  const badTrash = { ...blobRecord("trash"), trashedAt: "yesterday" };
  const report = await inspectAssetLibrary({
    assetStore: fakeStore([badActive], [badTrash]),
    settings: {},
    cryptoImpl: fakeCrypto,
  });
  assert.equal(report.complete, false);
  assert.equal(report.issues[0].code, "INVALID_RECORD");
  assert.equal(report.trashIssues[0].code, "INVALID_TRASH_RECORD");
});

test("identifies recycle-bin records that cannot be restored due to ID conflicts", async () => {
  const active = blobRecord("same");
  const trashed = { ...blobRecord("same"), trashedAt: 20 };
  const report = await inspectAssetLibrary({
    assetStore: fakeStore([active], [trashed]),
    settings: {},
    cryptoImpl: fakeCrypto,
  });
  assert.equal(report.trashIssues[0].code, "RESTORE_ID_CONFLICT");
  assert.equal(report.summary.recoverableTrashBytes, 0);
});

test("fails closed when either storage listing fails", async () => {
  const assetStore = {
    async list() { throw new Error("disk read failed"); },
    async listTrash() { return []; },
  };
  await assert.rejects(
    inspectAssetLibrary({ assetStore, settings: {} }),
    /disk read failed/,
  );
});

test("yields between batches so large libraries do not monopolize the UI thread", async () => {
  let yields = 0;
  await inspectAssetLibrary({
    assetStore: fakeStore(Array.from({ length: 5 }, (_, index) => blobRecord(String(index)))),
    settings: {},
    cryptoImpl: {},
    batchSize: 2,
    yieldControl: async () => { yields += 1; },
  });
  assert.equal(yields, 2);
});

test("reports hash failures and keeps cleanup disabled", async () => {
  const cryptoImpl = { subtle: { async digest() { throw new Error("digest unavailable"); } } };
  const report = await inspectAssetLibrary({
    assetStore: fakeStore([blobRecord("hash-error")]),
    settings: {},
    cryptoImpl,
  });
  assert.equal(report.hashFailures.length, 1);
  assert.equal(report.safeToConsiderCleanup, false);
});

test("does not infer duplicate identity from same filename and size", async () => {
  const report = await inspectAssetLibrary({
    assetStore: fakeStore([
      blobRecord("a", [1, 1, 1], { name: "same.png" }),
      blobRecord("b", [2, 2, 2], { name: "same.png" }),
    ]),
    settings: {},
    cryptoImpl: fakeCrypto,
  });
  assert.equal(report.duplicates.groups.length, 0);
});
