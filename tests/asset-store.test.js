import test from "node:test";
import assert from "node:assert/strict";
import { createAssetStore, validateImageAsset, validateImageContent, MAX_IMAGE_BYTES } from "../src/storage/asset-store.js";

function imageBlob(type) {
  const signatures = {
    "image/png": [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    "image/jpeg": [0xff, 0xd8, 0xff, 0xd9],
    "image/webp": [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50],
    "image/gif": [0x47, 0x49, 0x46, 0x38, 0x39, 0x61],
  };
  return new Blob([new Uint8Array(signatures[type])], { type });
}

function memoryDatabase() {
  const records = new Map();
  const trash = new Map();
  return {
    async put(record) { records.set(record.id, record); },
    async get(id) { return records.get(id) ?? null; },
    async delete(id) { records.delete(id); },
    async list() { return [...records.values()]; },
    async moveToTrash(id, trashedAt) {
      const record = records.get(id);
      if (!record) throw new Error("Asset no longer exists");
      if (trash.has(id)) throw new Error("Asset already in recycle bin");
      trash.set(id, { ...record, trashedAt });
      records.delete(id);
      return true;
    },
    async listTrash() { return [...trash.values()]; },
    async restoreFromTrash(id) {
      const record = trash.get(id);
      if (!record) return false;
      if (records.has(id)) throw new Error("Asset identifier conflict");
      const { trashedAt, ...restored } = record;
      records.set(id, restored);
      trash.delete(id);
      return true;
    },
    async purgeFromTrash(id) { trash.delete(id); return true; },
  };
}

test("validates supported image types and the five megabyte limit", () => {
  assert.equal(validateImageAsset(new Blob(["png"], { type: "image/png" })), true);
  assert.throws(() => validateImageAsset(new Blob(["x"], { type: "text/plain" })), /Unsupported/);
  assert.throws(
    () => validateImageAsset({ type: "image/png", size: MAX_IMAGE_BYTES + 1 }),
    /size must be/,
  );
  assert.throws(() => validateImageAsset(null), /required/);
});

test("stores image blobs separately and returns a compact asset reference", async () => {
  const database = memoryDatabase();
  const store = createAssetStore({ database, idFactory: () => "asset-test-1" });
  const file = imageBlob("image/webp");
  const reference = await store.put(file, { owner: "character", name: "test" });
  assert.deepEqual(reference, {
    id: "asset-test-1",
    type: "image/webp",
    size: file.size,
    name: "",
  });
  const restored = await store.get(reference.id);
  assert.equal(restored.blob, file);
  assert.equal(restored.metadata.owner, "character");
  assert.equal((await store.list()).length, 1);
});

test("deletes assets and treats invalid identifiers safely", async () => {
  const store = createAssetStore({ database: memoryDatabase(), idFactory: () => "asset-2" });
  await store.put(imageBlob("image/gif"));
  assert.equal(await store.delete("asset-2"), true);
  assert.equal(await store.get("asset-2"), null);
  assert.equal(await store.delete(""), false);
});

test("checks image file signatures rather than trusting the MIME label", async () => {
  assert.equal(await validateImageContent(imageBlob("image/png")), true);
  await assert.rejects(
    validateImageContent(new Blob(["not really a png"], { type: "image/png" })),
    /does not match/,
  );
});


test("moves an asset into the recycle bin and restores its original blob", async () => {
  const database = memoryDatabase();
  const store = createAssetStore({ database, idFactory: () => "asset-trash-test" });
  const file = imageBlob("image/png");
  await store.put(file);
  assert.equal(await store.moveToTrash("asset-trash-test", 12345), true);
  assert.equal(await store.get("asset-trash-test"), null);
  const [trashed] = await store.listTrash();
  assert.equal(trashed.trashedAt, 12345);
  assert.equal(trashed.blob, file);
  assert.equal(await store.restoreFromTrash("asset-trash-test"), true);
  assert.equal((await store.get("asset-trash-test")).blob, file);
  assert.deepEqual(await store.listTrash(), []);
});

test("prevents recycle-bin restore from overwriting an existing asset", async () => {
  const database = memoryDatabase();
  const store = createAssetStore({ database, idFactory: () => "asset-conflict" });
  await store.put(imageBlob("image/png"));
  await store.moveToTrash("asset-conflict", 123);
  await database.put({ id: "asset-conflict", blob: imageBlob("image/gif") });
  await assert.rejects(store.restoreFromTrash("asset-conflict"), /identifier conflict/);
  assert.equal((await store.listTrash()).length, 1);
});

test("permanent deletion removes only the recycle-bin copy", async () => {
  const database = memoryDatabase();
  const store = createAssetStore({ database, idFactory: () => "asset-purge" });
  await store.put(imageBlob("image/webp"));
  await store.moveToTrash("asset-purge", 456);
  assert.equal(await store.purgeFromTrash("asset-purge"), true);
  assert.deepEqual(await store.listTrash(), []);
  assert.equal(await store.get("asset-purge"), null);
});
