import test from "node:test";
import assert from "node:assert/strict";
import {
  dehydrateAssetUrls,
  hydrateAssetUrls,
  migrateInlineImages,
  collectAssetReferences,
  removeUnreferencedAssets,
} from "../src/storage/asset-settings.js";

function fakeAssetStore() {
  const records = new Map();
  let sequence = 0;
  return {
    records,
    async put(blob, metadata) {
      const id = `image-${++sequence}`;
      records.set(id, { id, blob, metadata });
      return { id };
    },
    async get(id) { return records.get(id) ?? null; },
    async delete(id) { records.delete(id); },
    async list() { return [...records.values()]; },
  };
}

test("migrates legacy data URLs into asset references and reuses cached images", async () => {
  const store = fakeAssetStore();
  const cache = new Map();
  const dataUrl = "data:image/png;base64,aGVsbG8=";
  const original = { ui: { characterPortraits: { Alice: { src: dataUrl } }, sceneBackgrounds: { night: dataUrl } } };
  const result = await migrateInlineImages(original, store, cache);
  assert.equal(result.created.length, 1);
  assert.equal(result.settings.ui.characterPortraits.Alice.src, "asset://image-1");
  assert.equal(result.settings.ui.sceneBackgrounds.night, "asset://image-1");
  assert.equal(store.records.size, 1);
  assert.equal(original.ui.sceneBackgrounds.night, dataUrl);
});

test("hydrates stored references to temporary URLs and dehydrates them for persistence", async () => {
  const store = fakeAssetStore();
  const blob = new Blob(["portrait"], { type: "image/png" });
  store.records.set("saved-portrait", { id: "saved-portrait", blob });
  const urls = {
    createObjectURL: () => "blob:session-portrait",
    revokeObjectURL: () => {},
  };
  const hydrated = await hydrateAssetUrls(
    { ui: { characterPortraits: { Alice: { src: "asset://saved-portrait" } } } },
    store,
    urls,
  );
  assert.equal(hydrated.settings.ui.characterPortraits.Alice.src, "blob:session-portrait");
  const durable = dehydrateAssetUrls(hydrated.settings, hydrated.urlToReference);
  assert.equal(durable.ui.characterPortraits.Alice.src, "asset://saved-portrait");
  hydrated.revoke();
});

test("rolls back newly created assets when migration fails", async () => {
  const store = fakeAssetStore();
  let calls = 0;
  const failingStore = {
    ...store,
    async put(blob, metadata) {
      calls += 1;
      if (calls === 2) throw new Error("disk full");
      return store.put(blob, metadata);
    },
  };
  const image = "data:image/png;base64,aGVsbG8=";
  await assert.rejects(
    migrateInlineImages({ first: image, second: "data:image/jpeg;base64,d29ybGQ=" }, failingStore),
    /disk full/,
  );
  assert.equal(store.records.size, 0);
});


test("collects referenced asset IDs and removes only orphaned records", async () => {
  const store = fakeAssetStore();
  store.records.set("keep", { id: "keep", blob: new Blob(["keep"]) });
  store.records.set("orphan", { id: "orphan", blob: new Blob(["orphan"]) });
  const settings = {
    ui: {
      portrait: "asset://keep",
      nested: [{ background: "asset://keep" }],
    },
  };
  assert.deepEqual([...collectAssetReferences(settings)], ["keep"]);
  const result = await removeUnreferencedAssets(settings, store);
  assert.deepEqual(result, { removed: 1, failed: 0 });
  assert.equal(store.records.has("keep"), true);
  assert.equal(store.records.has("orphan"), false);
});


test("invalidates data URL cache entries when the referenced asset is collected", async () => {
  const store = fakeAssetStore();
  store.records.set("old-image", { id: "old-image", blob: new Blob(["old"]) });
  const cache = new Map([["data:image/png;base64,b2xk", "asset://old-image"]]);
  await removeUnreferencedAssets({ ui: {} }, store, cache);
  assert.equal(cache.size, 0);
  assert.equal(store.records.has("old-image"), false);
});


test("keeps cache references for orphan assets whose deletion fails", async () => {
  const store = fakeAssetStore();
  store.records.set("orphan", { id: "orphan", blob: new Blob(["orphan"]) });
  const cache = new Map([["data:image/png;base64,b3JwaGFu", "asset://orphan"]]);
  store.delete = async () => { throw new Error("storage unavailable"); };
  const result = await removeUnreferencedAssets({ ui: {} }, store, cache);
  assert.deepEqual(result, { removed: 0, failed: 1 });
  assert.equal(cache.get("data:image/png;base64,b3JwaGFu"), "asset://orphan");
  assert.equal(store.records.has("orphan"), true);
});
