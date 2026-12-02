import test from "node:test";
import assert from "node:assert/strict";
import { createSettingsStore, DEFAULT_SETTINGS } from "../src/storage/settings-store.js";

test("loads defaults and persists only in the TauriTavern extension namespace", async () => {
  let saved;
  const host = {
    kind: "tauritavern",
    api: {
      extension: {
        store: {
          tryGetJson: async () => ({ found: false }),
          setJson: async (value) => { saved = value; },
        },
      },
    },
  };
  const store = createSettingsStore(host);
  const settings = await store.load();
  assert.equal(settings.activeTheme, DEFAULT_SETTINGS.activeTheme);
  assert.equal(settings.permissions.characterData, false);
  assert.equal(settings.permissions.chatContent, false);
  await store.save({ ...settings, activeTheme: "dreamy-girl" });
  assert.equal(saved.namespace, "anime-tavern-ui");
  assert.equal(saved.key, "settings");
  assert.equal(saved.value.activeTheme, "dreamy-girl");
});

test("uses only its own SillyTavern extensionSettings key as fallback", async () => {
  let saveCount = 0;
  const context = { extensionSettings: {}, saveSettingsDebounced: () => { saveCount += 1; } };
  const store = createSettingsStore({ kind: "sillytavern", context });
  const settings = await store.load();
  await store.save({ ...settings, enabled: false });
  assert.equal(context.extensionSettings["anime-tavern-ui"].enabled, false);
  assert.equal(saveCount, 1);
});

test("merges legacy partial settings while keeping data permissions disabled", async () => {
  const context = {
    extensionSettings: {
      "anime-tavern-ui": { activeTheme: "gothic-night", ui: { panelOpen: true } },
    },
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  const settings = await store.load();
  assert.equal(settings.activeTheme, "gothic-night");
  assert.equal(settings.ui.panelOpen, true);
  assert.equal(settings.ui.launcherVisible, true);
  assert.equal(settings.permissions.characterData, false);
  assert.equal(settings.permissions.chatContent, false);
});


test("defaults chat presentation to bubble and persists visual novel choice", async () => {
  let saved;
  const context = {
    extensionSettings: {},
    saveSettingsDebounced() {},
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  const defaults = await store.load();
  assert.equal(defaults.ui.chatMode, "bubble");
  await store.save({ ...defaults, ui: { ...defaults.ui, chatMode: "novel" } });
  const reloaded = await store.load();
  assert.equal(reloaded.ui.chatMode, "novel");
});

test("normalizes unsupported chat presentation values to bubble mode", async () => {
  const context = {
    extensionSettings: { "anime-tavern-ui": { ui: { chatMode: "unexpected" } } },
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  const settings = await store.load();
  assert.equal(settings.ui.chatMode, "bubble");
});


test("persists supported visual novel scenes and rejects unknown scene ids", async () => {
  const context = {
    extensionSettings: { "anime-tavern-ui": { ui: { scene: "forest" } } },
    saveSettingsDebounced() {},
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  assert.equal((await store.load()).ui.scene, "forest");
  await store.save({ ui: { scene: "remote-image-scene" } });
  assert.equal((await store.load()).ui.scene, "auto");
});


test("keeps per-character expression sets and active expression in settings", async () => {
  const context = { extensionSettings: {}, saveSettingsDebounced() {} };
  const store = createSettingsStore({ kind: "sillytavern", context });
  const initial = await store.load();
  const portraits = {
    "伊莉雅": {
      src: "data:image/png;base64,AA==",
      expressions: {
        normal: "data:image/png;base64,AA==",
        happy: "data:image/webp;base64,BB==",
      },
      activeExpression: "happy",
    },
  };
  await store.save({ ...initial, ui: { ...initial.ui, characterPortraits: portraits } });
  const restored = await store.load();
  assert.equal(restored.ui.characterPortraits["伊莉雅"].activeExpression, "happy");
  assert.equal(restored.ui.characterPortraits["伊莉雅"].expressions.happy, "data:image/webp;base64,BB==");
});


test("persists scene-specific uploaded background data", async () => {
  const context = { extensionSettings: {}, saveSettingsDebounced() {} };
  const store = createSettingsStore({ kind: "sillytavern", context });
  const initial = await store.load();
  const sceneBackgrounds = { night: "data:image/webp;base64,AA==" };
  await store.save({ ...initial, ui: { ...initial.ui, sceneBackgrounds } });
  const restored = await store.load();
  assert.equal(restored.ui.sceneBackgrounds.night, "data:image/webp;base64,AA==");
});


test("persists per-character visual novel action state", async () => {
  const context = { extensionSettings: {}, saveSettingsDebounced() {} };
  const store = createSettingsStore({ kind: "sillytavern", context });
  const initial = await store.load();
  await store.save({
    ...initial,
    ui: { ...initial.ui, characterActions: { "伊莉雅": "speaking" } },
  });
  assert.equal((await store.load()).ui.characterActions["伊莉雅"], "speaking");
});


test("migrates legacy settings to the current schema without losing user choices", async () => {
  const context = {
    extensionSettings: {
      "anime-tavern-ui": { activeTheme: "gothic-night", ui: { panelOpen: true } },
    },
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  const settings = await store.load();
  assert.equal(settings.schemaVersion, 2);
  assert.equal(settings.activeTheme, "gothic-night");
  assert.equal(settings.ui.panelOpen, true);
  assert.equal(settings.permissions.chatContent, false);
});

test("does not commit a failed TauriTavern write to the in-memory settings", async () => {
  let persisted = { activeTheme: "black-gold" };
  const host = {
    kind: "tauritavern",
    api: {
      extension: {
        store: {
          tryGetJson: async () => ({ found: true, value: persisted }),
          setJson: async () => { throw new Error("quota exceeded"); },
        },
      },
    },
  };
  const store = createSettingsStore(host);
  await store.load();
  await assert.rejects(
    store.save({ activeTheme: "dreamy-girl" }),
    /quota exceeded/,
  );
  assert.equal((await store.load()).activeTheme, "black-gold");
});

test("rejects settings written by a newer unsupported schema", async () => {
  const context = {
    extensionSettings: {
      "anime-tavern-ui": { schemaVersion: 999, activeTheme: "future-theme" },
    },
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  await assert.rejects(store.load(), /newer than supported schema/);
});


test("persists only safe custom theme colors and bounded radius tokens", async () => {
  const context = { extensionSettings: {}, saveSettingsDebounced() {} };
  const store = createSettingsStore({ kind: "sillytavern", context });
  const initial = await store.load();
  await store.save({
    ...initial,
    ui: {
      ...initial.ui,
      themeOverrides: {
        colors: { accent: "#ABCDEF", background: "url(javascript:alert(1))", unknown: "#ffffff" },
        radius: { medium: 18, large: 99, unknown: 12 },
      },
    },
  });
  const restored = await store.load();
  assert.deepEqual(restored.ui.themeOverrides, {
    colors: { accent: "#abcdef" },
    radius: { medium: "18px" },
  });
});


test("rejects malformed schema versions instead of silently treating them as legacy", async () => {
  for (const schemaVersion of ["999", 2.5, 0, -1, null]) {
    const context = {
      extensionSettings: {
        "anime-tavern-ui": { schemaVersion, activeTheme: "future-theme" },
      },
    };
    const store = createSettingsStore({ kind: "sillytavern", context });
    await assert.rejects(store.load(), /schemaVersion must be a positive integer/);
  }
});

test("does not mutate the persisted legacy settings while normalizing a load", async () => {
  const legacy = { activeTheme: "gothic-night", ui: { panelOpen: true } };
  const context = { extensionSettings: { "anime-tavern-ui": legacy } };
  const store = createSettingsStore({ kind: "sillytavern", context });
  const loaded = await store.load();
  assert.equal(loaded.schemaVersion, 2);
  assert.equal(legacy.schemaVersion, undefined);
  assert.equal(legacy.ui.launcherVisible, undefined);
  assert.equal(legacy.activeTheme, "gothic-night");
});


test("keeps a validated last-known-good snapshot before committing new settings", async () => {
  const context = { extensionSettings: {}, saveSettingsDebounced() {} };
  const store = createSettingsStore({ kind: "sillytavern", context });
  const initial = await store.load();
  await store.save({ ...initial, activeTheme: "dreamy-girl" });
  const snapshot = await store.loadLastKnownGood();
  assert.equal(snapshot.activeTheme, "black-gold");
  assert.equal(snapshot.schemaVersion, 2);
  assert.equal(context.extensionSettings["anime-tavern-ui"].activeTheme, "dreamy-girl");
});

test("does not commit settings when writing the recovery snapshot fails", async () => {
  const values = new Map();
  const host = {
    kind: "tauritavern",
    api: { extension: { store: {
      tryGetJson: async ({ key }) => ({ found: values.has(key), value: values.get(key) }),
      setJson: async ({ key, value }) => {
        if (key === "settings-rollback") throw new Error("snapshot write failed");
        values.set(key, value);
      },
    } } },
  };
  const store = createSettingsStore(host);
  const initial = await store.load();
  await assert.rejects(store.save({ ...initial, activeTheme: "gothic-night" }), /snapshot write failed/);
  assert.equal(values.has("settings"), false);
  assert.equal((await store.load()).activeTheme, "black-gold");
});


test("falls back to a valid snapshot in memory without silently overwriting corrupted settings", async () => {
  let saves = 0;
  const context = {
    extensionSettings: {
      "anime-tavern-ui": { schemaVersion: "broken", activeTheme: "corrupted" },
      "anime-tavern-ui-recovery": {
        format: "anime-tavern-ui-settings-snapshot",
        version: 1,
        savedAt: "2026-12-02T00:00:00.000Z",
        settings: { schemaVersion: 2, activeTheme: "dreamy-girl" },
      },
    },
    saveSettingsDebounced() { saves += 1; },
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  const loaded = await store.load();
  assert.equal(loaded.activeTheme, "dreamy-girl");
  assert.deepEqual(store.getRecoveryState(), {
    needed: true,
    available: true,
    reason: "Settings schemaVersion must be a positive integer.",
  });
  assert.equal(context.extensionSettings["anime-tavern-ui"].activeTheme, "corrupted");
  assert.equal(saves, 0);
});

test("restores a valid recovery snapshot only after explicit confirmation", async () => {
  let saves = 0;
  const context = {
    extensionSettings: {
      "anime-tavern-ui": { schemaVersion: "broken", activeTheme: "corrupted" },
      "anime-tavern-ui-recovery": {
        format: "anime-tavern-ui-settings-snapshot",
        version: 1,
        savedAt: "2026-12-02T00:00:00.000Z",
        settings: { schemaVersion: 2, activeTheme: "gothic-night" },
      },
    },
    saveSettingsDebounced() { saves += 1; },
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  await store.load();
  const restored = await store.restoreLastKnownGood();
  assert.equal(restored.activeTheme, "gothic-night");
  assert.equal(context.extensionSettings["anime-tavern-ui"].activeTheme, "gothic-night");
  assert.equal(context.extensionSettings["anime-tavern-ui-quarantine"].format, "anime-tavern-ui-settings-quarantine");
  assert.equal(context.extensionSettings["anime-tavern-ui-quarantine"].value.schemaVersion, "broken");
  assert.equal(context.extensionSettings["anime-tavern-ui-quarantine"].value.activeTheme, "corrupted");
  assert.equal(saves, 1);
  assert.equal(store.getRecoveryState().needed, false);
});

test("refuses corrupted settings when no valid recovery snapshot exists", async () => {
  const context = {
    extensionSettings: { "anime-tavern-ui": { schemaVersion: "broken" } },
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  await assert.rejects(store.load(), /schemaVersion must be a positive integer/);
  assert.equal(store.getRecoveryState().needed, true);
  assert.equal(store.getRecoveryState().available, false);
  assert.equal(context.extensionSettings["anime-tavern-ui"].schemaVersion, "broken");
});

test("does not overwrite settings when the recovery snapshot is malformed", async () => {
  const original = { schemaVersion: "broken", activeTheme: "future-theme" };
  const context = {
    extensionSettings: {
      "anime-tavern-ui": original,
      "anime-tavern-ui-recovery": { format: "wrong", version: 1 },
    },
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  await assert.rejects(store.load(), /schemaVersion must be a positive integer/);
  assert.equal(store.getRecoveryState().available, false);
  assert.deepEqual(context.extensionSettings["anime-tavern-ui"], original);
});


test("never falls back over a future schema even when an older snapshot exists", async () => {
  const context = {
    extensionSettings: {
      "anime-tavern-ui": { schemaVersion: 999, activeTheme: "future-theme" },
      "anime-tavern-ui-recovery": {
        format: "anime-tavern-ui-settings-snapshot",
        version: 1,
        savedAt: "2026-12-02T00:00:00.000Z",
        settings: { schemaVersion: 2, activeTheme: "old-theme" },
      },
    },
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  await assert.rejects(store.load(), /newer than supported schema/);
  assert.deepEqual(store.getRecoveryState(), {
    needed: false,
    available: false,
    blocked: true,
    reason: "Settings schema 999 is newer than supported schema 2.",
  });
  assert.equal(context.extensionSettings["anime-tavern-ui"].activeTheme, "future-theme");
});

test("does not write while recovery is pending until the explicit restore succeeds", async () => {
  let saves = 0;
  const context = {
    extensionSettings: {
      "anime-tavern-ui": { schemaVersion: "invalid", activeTheme: "bad" },
      "anime-tavern-ui-recovery": {
        format: "anime-tavern-ui-settings-snapshot",
        version: 1,
        savedAt: "2026-12-02T00:00:00.000Z",
        settings: { schemaVersion: 2, activeTheme: "black-gold" },
      },
    },
    saveSettingsDebounced() { saves += 1; },
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  const loaded = await store.load();
  await assert.rejects(store.save({ ...loaded, activeTheme: "dreamy-girl" }), /explicit confirmation/);
  assert.equal(saves, 0);
  assert.equal(context.extensionSettings["anime-tavern-ui"].activeTheme, "bad");
});

test("rejects non-object stored settings instead of replacing them with defaults", async () => {
  const context = { extensionSettings: { "anime-tavern-ui": "broken-json-value" } };
  const store = createSettingsStore({ kind: "sillytavern", context });
  await assert.rejects(store.load(), /must be an object/);
  assert.equal(context.extensionSettings["anime-tavern-ui"], "broken-json-value");
});


test("propagates host settings read failures instead of treating them as empty defaults", async () => {
  const host = {
    kind: "tauritavern",
    api: { extension: { store: {
      getJson: async () => { throw new Error("host storage unavailable"); },
    } } },
  };
  const store = createSettingsStore(host);
  await assert.rejects(store.load(), /host storage unavailable/);
  assert.equal(store.getRecoveryState().needed, false);
});


test("rejects a recovery snapshot whose settings schema is newer than supported", async () => {
  const context = {
    extensionSettings: {
      "anime-tavern-ui": { schemaVersion: "broken" },
      "anime-tavern-ui-recovery": {
        format: "anime-tavern-ui-settings-snapshot",
        version: 1,
        savedAt: "2026-12-02T00:00:00.000Z",
        settings: { schemaVersion: 999, activeTheme: "future-snapshot" },
      },
    },
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  await assert.rejects(store.load(), /schemaVersion must be a positive integer/);
  assert.equal(store.getRecoveryState().needed, true);
  assert.equal(store.getRecoveryState().available, false);
  assert.equal(context.extensionSettings["anime-tavern-ui"].schemaVersion, "broken");
});


test("does not replace damaged settings if the quarantine save fails", async () => {
  const damaged = { schemaVersion: "broken", activeTheme: "must-survive" };
  const priorQuarantine = { format: "previous-quarantine" };
  const context = {
    extensionSettings: {
      "anime-tavern-ui": damaged,
      "anime-tavern-ui-recovery": {
        format: "anime-tavern-ui-settings-snapshot",
        version: 1,
        savedAt: "2026-12-02T00:00:00.000Z",
        settings: { schemaVersion: 2, activeTheme: "black-gold" },
      },
      "anime-tavern-ui-quarantine": priorQuarantine,
    },
    saveSettingsDebounced() { throw new Error("persistence rejected"); },
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  await store.load();
  await assert.rejects(store.restoreLastKnownGood(), /persistence rejected/);
  assert.equal(context.extensionSettings["anime-tavern-ui"], damaged);
  assert.equal(context.extensionSettings["anime-tavern-ui-quarantine"], priorQuarantine);
  assert.equal(store.getRecoveryState().available, true);
});


test("loads quarantined settings so their asset references can be protected", async () => {
  const quarantined = {
    format: "anime-tavern-ui-settings-quarantine",
    version: 1,
    savedAt: "2026-12-02T00:00:00.000Z",
    value: { ui: { portrait: "asset://quarantined-portrait" } },
  };
  const context = {
    extensionSettings: {
      "anime-tavern-ui-quarantine": quarantined,
    },
  };
  const store = createSettingsStore({ kind: "sillytavern", context });
  assert.deepEqual(await store.loadQuarantinedSettings(), quarantined.value);
});

test("returns null when no quarantined settings exist", async () => {
  const store = createSettingsStore({ kind: "sillytavern", context: { extensionSettings: {} } });
  assert.equal(await store.loadQuarantinedSettings(), null);
});

test("fails closed when a stored quarantine record is malformed", async () => {
  const store = createSettingsStore({
    kind: "sillytavern",
    context: { extensionSettings: { "anime-tavern-ui-quarantine": { value: {} } } },
  });
  await assert.rejects(store.loadQuarantinedSettings(), /quarantine is invalid/);
});
