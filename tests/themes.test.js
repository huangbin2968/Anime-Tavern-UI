import test from "node:test";
import assert from "node:assert/strict";
import { THEMES, getTheme, listThemes } from "../src/themes/registry.js";

const REQUIRED_COLORS = [
  "background", "surface", "surfaceRaised", "text",
  "muted", "accent", "accentStrong", "border",
];

test("registers exactly the six planned launch themes with unique ids", () => {
  assert.equal(THEMES.length, 6);
  assert.equal(new Set(THEMES.map((theme) => theme.id)).size, 6);
  assert.deepEqual(THEMES.map((theme) => theme.id), [
    "black-gold", "dreamy-girl", "future-tech",
    "japanese-fantasy", "gothic-night", "sky-fantasy",
  ]);
});

test("every theme provides a complete appearance token set", () => {
  for (const theme of THEMES) {
    assert.ok(theme.name);
    assert.ok(theme.description);
    assert.ok(["light", "dark"].includes(theme.appearance.colorScheme));
    for (const token of REQUIRED_COLORS) {
      assert.equal(typeof theme.appearance.colors[token], "string", theme.id + ": " + token);
      assert.ok(theme.appearance.colors[token].length > 0);
    }
    for (const size of ["small", "medium", "large"]) {
      assert.equal(typeof theme.appearance.radius?.[size], "string", theme.id + ": radius " + size);
    }
  }
});

test("theme lookup falls back safely and selector data exposes all themes", () => {
  assert.equal(getTheme("not-a-theme").id, "black-gold");
  const options = listThemes();
  assert.equal(options.length, 6);
  assert.deepEqual(options.map(({ id }) => id), THEMES.map(({ id }) => id));
  assert.ok(options.every((theme) => theme.name && theme.description));
  assert.ok(options.every((theme) => theme.colors?.background && theme.colors?.accent));
});
