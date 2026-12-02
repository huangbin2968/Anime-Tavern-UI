import test from "node:test";
import assert from "node:assert/strict";
import {
  createSettingsBackup,
  restoreSettingsBackup,
} from "../src/storage/settings-backup.js";

const pngBytes = (text = "image") => new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...new TextEncoder().encode(text)]);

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
  const blob = new Blob([pngBytes("portrait bytes")], { type: "image/png" });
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
  const blob = new Blob([pngBytes("portrait bytes")], { type: "image/png" });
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
    const blob = new Blob([pngBytes(id)], { type: "image/png" });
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

test("rejects image bytes whose signature does not match the declared MIME type", async () => {
  const store = fakeAssetStore();
  const invalid = {
    format: "anime-tavern-ui-backup",
    formatVersion: 1,
    settings: { ui: { portrait: "asset://bad-image" } },
    assets: [{
      id: "bad-image",
      type: "image/png",
      name: "portrait.png",
      data: btoa("not a png"),
    }],
  };
  await assert.rejects(
    restoreSettingsBackup(JSON.stringify(invalid), store),
    /does not match its declared format/,
  );
  assert.equal(store.records.size, 0);
});

test("rejects duplicate image IDs before writing any assets", async () => {
  const store = fakeAssetStore();
  const data = btoa(String.fromCharCode(...pngBytes()));
  const duplicate = {
    format: "anime-tavern-ui-backup",
    formatVersion: 1,
    settings: { ui: { portrait: "asset://same" } },
    assets: [
      { id: "same", type: "image/png", data },
      { id: "same", type: "image/png", data },
    ],
  };
  await assert.rejects(restoreSettingsBackup(JSON.stringify(duplicate), store), /duplicate/);
  assert.equal(store.records.size, 0);
});

test("does not restore private-data permissions without fresh user consent", async () => {
  const store = fakeAssetStore();
  const backup = {
    format: "anime-tavern-ui-backup",
    formatVersion: 1,
    settings: {
      permissions: { characterData: true, chatContent: true },
      ui: { chatMode: "novel" },
    },
    assets: [],
  };
  const restored = await restoreSettingsBackup(JSON.stringify(backup), store);
  assert.equal(restored.permissions.characterData, false);
  assert.equal(restored.permissions.chatContent, false);
  assert.equal(restored.ui.chatMode, "novel");
});


test("refuses to export corrupted stored image bytes", async () => {
  const store = fakeAssetStore();
  const invalid = new Blob(["not a png"], { type: "image/png" });
  store.records.set("broken", {
    id: "broken", blob: invalid, type: "image/png", size: invalid.size, name: "broken.png",
  });
  await assert.rejects(
    createSettingsBackup({ ui: { portrait: "asset://broken" } }, store),
    /does not match its declared format/,
  );
});
