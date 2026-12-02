import test from "node:test";
import assert from "node:assert/strict";
import {
  createSettingsBackup,
  restoreSettingsBackup,
} from "../src/storage/settings-backup.js";

function fakeAssetStore() {
  const records = new Map();
  let sequence = 0;
  return {
    records,
    async put(blob, metadata = {}) {
      const id = `restored-${++sequence}`;
      records.set(id, { id, blob, type: blob.type, size: blob.size, name: metadata.name || "" });
      return { id };
    },
    async get(id) { return records.get(id) ?? null; },
    async delete(id) { records.delete(id); },
  };
}

test("exports settings and referenced image assets into a portable JSON backup", async () => {
  const store = fakeAssetStore();
  const blob = new Blob(["portrait bytes"], { type: "image/png" });
  store.records.set("portrait-1", { id: "portrait-1", blob, type: "image/png", size: blob.size, name: "portrait.png" });
  const settings = { schemaVersion: 2, ui: { portrait: "asset://portrait-1" } };
  const backup = JSON.parse(await createSettingsBackup(settings, store));
  assert.equal(backup.format, "anime-tavern-ui-backup");
  assert.equal(backup.formatVersion, 1);
  assert.equal(backup.assets.length, 1);
  assert.equal(backup.assets[0].id, "portrait-1");
  assert.deepEqual(backup.settings, settings);
});

test("restores image assets and remaps IDs to the destination asset store", async () => {
  const source = fakeAssetStore();
  const blob = new Blob(["portrait bytes"], { type: "image/png" });
  source.records.set("portrait-1", { id: "portrait-1", blob, type: "image/png", size: blob.size, name: "portrait.png" });
  const serialized = await createSettingsBackup({ ui: { portrait: "asset://portrait-1" } }, source);
  const destination = fakeAssetStore();
  const restored = await restoreSettingsBackup(serialized, destination);
  assert.equal(restored.ui.portrait, "asset://restored-1");
  assert.equal((await destination.get("restored-1")).blob.size, blob.size);
});

test("rejects unsupported backups and missing referenced images", async () => {
  const store = fakeAssetStore();
  await assert.rejects(restoreSettingsBackup('{"format":"other","formatVersion":1}', store), /supported/);
  const incomplete = JSON.stringify({
    format: "anime-tavern-ui-backup",
    formatVersion: 1,
    settings: { ui: { portrait: "asset://missing" } },
    assets: [],
  });
  await assert.rejects(restoreSettingsBackup(incomplete, store), /missing referenced image/);
  assert.equal(store.records.size, 0);
});

test("rolls back all restored assets if a later image write fails", async () => {
  const source = fakeAssetStore();
  for (const id of ["one", "two"]) {
    const blob = new Blob([id], { type: "image/png" });
    source.records.set(id, { id, blob, type: "image/png", size: blob.size, name: "" });
  }
  const serialized = await createSettingsBackup({
    ui: { first: "asset://one", second: "asset://two" },
  }, source);
  const destination = fakeAssetStore();
  const originalPut = destination.put;
  let calls = 0;
  destination.put = async (...args) => {
    calls += 1;
    if (calls === 2) throw new Error("quota exceeded");
    return originalPut(...args);
  };
  await assert.rejects(restoreSettingsBackup(serialized, destination), /quota exceeded/);
  assert.equal(destination.records.size, 0);
});
