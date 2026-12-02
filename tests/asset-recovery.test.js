import test from "node:test";
import assert from "node:assert/strict";
import {
  createAssetDeletionPreview,
  movePreviewedAssetsToTrash,
  permanentlyDeleteTrashedAsset,
  restoreTrashedAsset,
} from "../src/storage/asset-recovery.js";

function record(id, extra = {}) {
  return { id, name: `${id}.png`, type: "image/png", size: 12, createdAt: 100, ...extra };
}

function memoryStore(initial) {
  const assets = new Map(initial.map((item) => [item.id, { ...item }]));
  const trash = new Map();
  return {
    assets,
    trash,
    async list() { return [...assets.values()].map((item) => ({ ...item })); },
    async moveToTrash(id, trashedAt) {
      const item = assets.get(id);
      if (!item) throw new Error("Asset no longer exists");
      if (trash.has(id)) throw new Error("Already trashed");
      trash.set(id, { ...item, trashedAt });
      assets.delete(id);
    },
    async listTrash() { return [...trash.values()]; },
    async restoreFromTrash(id) {
      const item = trash.get(id);
      if (!item) return false;
      if (assets.has(id)) throw new Error("Identifier conflict");
      const { trashedAt, ...restored } = item;
      assets.set(id, restored);
      trash.delete(id);
      return true;
    },
    async purgeFromTrash(id) { return trash.delete(id); },
  };
}

test("previews only selected orphaned assets and never changes storage", () => {
  const store = memoryStore([record("used"), record("orphan")]);
  const preview = createAssetDeletionPreview({ portrait: "asset://used" }, [...store.assets.values()], ["orphan"]);
  assert.deepEqual(preview.selectedIds, ["orphan"]);
  assert.equal(preview.items[0].id, "orphan");
  assert.equal(store.assets.size, 2);
  assert.equal(store.trash.size, 0);
});

test("blocks preview when references are missing or malformed", () => {
  assert.throws(
    () => createAssetDeletionPreview({ portrait: "asset://missing" }, [record("orphan")], ["orphan"]),
    /incomplete or invalid/,
  );
  assert.throws(
    () => createAssetDeletionPreview({ portrait: "asset:// " }, [record("orphan")], ["orphan"]),
    /incomplete or invalid/,
  );
});

test("refuses referenced, unknown, duplicate, and empty selections", () => {
  const settings = { portrait: "asset://used" };
  const records = [record("used"), record("orphan")];
  assert.throws(() => createAssetDeletionPreview(settings, records, ["used"]), /referenced/);
  assert.throws(() => createAssetDeletionPreview(settings, records, ["unknown"]), /not in the current orphan list/);
  assert.throws(() => createAssetDeletionPreview(settings, records, ["orphan", "orphan"]), /duplicate/);
  assert.throws(() => createAssetDeletionPreview(settings, records, []), /at least one/);
});

test("re-audits and fingerprints assets immediately before moving to trash", async () => {
  const store = memoryStore([record("orphan")]);
  const preview = createAssetDeletionPreview({}, await store.list(), ["orphan"]);
  const result = await movePreviewedAssetsToTrash({
    assetStore: store, getSettings: async () => ({}), preview, now: () => 1234,
  });
  assert.deepEqual(result, { moved: ["orphan"], movedAt: 1234 });
  assert.equal(store.assets.has("orphan"), false);
  assert.equal(store.trash.get("orphan").trashedAt, 1234);
});

test("blocks moving if an asset became referenced after preview", async () => {
  const store = memoryStore([record("orphan")]);
  const preview = createAssetDeletionPreview({}, await store.list(), ["orphan"]);
  await assert.rejects(
    movePreviewedAssetsToTrash({
      assetStore: store, getSettings: async () => ({ portrait: "asset://orphan" }), preview,
    }),
    /referenced/,
  );
  assert.equal(store.assets.has("orphan"), true);
});

test("blocks moving if asset metadata changed after preview", async () => {
  const store = memoryStore([record("orphan")]);
  const preview = createAssetDeletionPreview({}, await store.list(), ["orphan"]);
  store.assets.set("orphan", record("orphan", { size: 99 }));
  await assert.rejects(
    movePreviewedAssetsToTrash({ assetStore: store, getSettings: async () => ({}), preview }),
    /changed after preview/,
  );
  assert.equal(store.trash.size, 0);
});

test("rolls back earlier moves if a later move fails", async () => {
  const store = memoryStore([record("one"), record("two")]);
  const preview = createAssetDeletionPreview({}, await store.list(), ["one", "two"]);
  const move = store.moveToTrash.bind(store);
  store.moveToTrash = async (id, at) => {
    if (id === "two") throw new Error("simulated storage failure");
    return move(id, at);
  };
  await assert.rejects(
    movePreviewedAssetsToTrash({ assetStore: store, getSettings: async () => ({}), preview }),
    /simulated storage failure/,
  );
  assert.equal(store.assets.size, 2);
  assert.equal(store.trash.size, 0);
});

test("restore returns an item to storage; permanent deletion requires explicit confirmation", async () => {
  const store = memoryStore([record("orphan")]);
  const preview = createAssetDeletionPreview({}, await store.list(), ["orphan"]);
  await movePreviewedAssetsToTrash({ assetStore: store, getSettings: async () => ({}), preview });
  await assert.rejects(permanentlyDeleteTrashedAsset(store, "orphan"), /explicit confirmation/);
  assert.equal(await restoreTrashedAsset(store, "orphan"), true);
  assert.equal(store.assets.has("orphan"), true);
  assert.equal(store.trash.size, 0);
});

test("permanently deletes only a trashed asset after explicit confirmation", async () => {
  const store = memoryStore([record("orphan")]);
  const preview = createAssetDeletionPreview({}, await store.list(), ["orphan"]);
  await movePreviewedAssetsToTrash({ assetStore: store, getSettings: async () => ({}), preview });
  assert.equal(await permanentlyDeleteTrashedAsset(store, "orphan", { confirm: true }), true);
  assert.equal(store.trash.size, 0);
});
