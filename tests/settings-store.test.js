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
