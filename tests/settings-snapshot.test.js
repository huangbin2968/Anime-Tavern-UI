import test from "node:test";
import assert from "node:assert/strict";
import { createSettingsSnapshot, readSettingsSnapshot } from "../src/storage/settings-snapshot.js";

test("creates detached, versioned settings snapshots", () => {
  const settings = { schemaVersion: 2, activeTheme: "black-gold", ui: { panelOpen: true } };
  const snapshot = createSettingsSnapshot(settings, new Date("2026-12-02T00:00:00.000Z"));
  settings.ui.panelOpen = false;
  assert.equal(snapshot.format, "anime-tavern-ui-settings-snapshot");
  assert.equal(readSettingsSnapshot(snapshot).ui.panelOpen, true);
});

test("rejects malformed snapshot metadata and settings", () => {
  assert.throws(() => readSettingsSnapshot(null), /not supported/);
  assert.throws(() => readSettingsSnapshot({
    format: "anime-tavern-ui-settings-snapshot", version: 1,
    savedAt: "not-a-date", settings: { schemaVersion: 2 },
  }), /timestamp/);
  assert.throws(() => readSettingsSnapshot({
    format: "anime-tavern-ui-settings-snapshot", version: 1,
    savedAt: "2026-12-02T00:00:00.000Z", settings: { schemaVersion: "2" },
  }), /invalid settings/);
});

test("does not accept a snapshot format from a future version", () => {
  assert.throws(() => readSettingsSnapshot({
    format: "anime-tavern-ui-settings-snapshot", version: 99,
    savedAt: "2026-12-02T00:00:00.000Z", settings: { schemaVersion: 2 },
  }), /not supported/);
});
