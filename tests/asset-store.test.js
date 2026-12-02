import test from "node:test";
import assert from "node:assert/strict";
import { createAssetStore, validateImageAsset, MAX_IMAGE_BYTES } from "../src/storage/asset-store.js";

function memoryDatabase() {
  const records = new Map();
  return {
    async put(record) { records.set(record.id, record); },
    async get(id) { return records.get(id) ?? null; },
    async delete(id) { records.delete(id); },
    async list() { return [...records.values()]; },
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
  const file = new Blob(["image bytes"], { type: "image/webp" });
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
  await store.put(new Blob(["x"], { type: "image/gif" }));
  assert.equal(await store.delete("asset-2"), true);
  assert.equal(await store.get("asset-2"), null);
  assert.equal(await store.delete(""), false);
});
