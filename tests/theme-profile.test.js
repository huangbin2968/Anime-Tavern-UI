import test from "node:test";
import assert from "node:assert/strict";
import { createThemeProfile, parseThemeProfile } from "../src/themes/theme-profile.js";

test("exports and imports a normalized theme profile", () => {
  const serialized = createThemeProfile("black-gold", {
    colors: { accent: "#AABBCC", unknown: "red" },
    radius: { medium: "13px", large: "40px" },
  });
  assert.deepEqual(parseThemeProfile(serialized), {
    themeId: "black-gold",
    overrides: { colors: { accent: "#aabbcc" }, radius: { medium: "13px" } },
  });
});

test("rejects malformed, unsupported, unknown-theme and oversized profiles", () => {
  assert.throws(() => parseThemeProfile("{"), /valid JSON/);
  assert.throws(() => parseThemeProfile(JSON.stringify({ format: "other", formatVersion: 1 })), /Unsupported/);
  assert.throws(() => parseThemeProfile(JSON.stringify({
    format: "anime-tavern-ui-theme", formatVersion: 1, themeId: "unknown",
  })), /unknown theme/);
  assert.throws(() => parseThemeProfile("x".repeat(32 * 1024 + 1)), /32 KB/);
});

test("unknown override tokens are discarded on import", () => {
  const profile = {
    format: "anime-tavern-ui-theme", formatVersion: 1, themeId: "sky-fantasy",
    overrides: { colors: { accent: "#123456", injected: "url(javascript:alert(1))" } },
  };
  assert.deepEqual(parseThemeProfile(JSON.stringify(profile)), {
    themeId: "sky-fantasy", overrides: { colors: { accent: "#123456" }, radius: {} },
  });
});
