import test from "node:test";
import assert from "node:assert/strict";
import { getTheme, listThemes } from "../src/themes/registry.js";

test("registers all six planned launch themes", () => {
  const themes = listThemes();
  assert.equal(themes.length, 6);
  assert.deepEqual(themes.map((theme) => theme.id), [
    "black-gold", "dreamy-girl", "future-tech",
    "japanese-fantasy", "gothic-night", "sky-fantasy",
  ]);
});

test("each theme contains required visual tokens", () => {
  for (const theme of listThemes()) {
    const full = getTheme(theme.id);
    assert.ok(full.name);
    assert.ok(full.appearance.colors.background);
    assert.ok(full.appearance.colors.surface);
    assert.ok(full.appearance.colors.text);
    assert.ok(full.appearance.colors.accent);
  }
});

test("unknown theme falls back to black gold", () => {
  assert.equal(getTheme("missing-theme").id, "black-gold");
});


test("six launch themes have distinct identity, palette and shape tokens", () => {
  const themes = listThemes().map((theme) => getTheme(theme.id));
  assert.equal(new Set(themes.map((theme) => theme.name)).size, 6);
  assert.equal(new Set(themes.map((theme) => theme.appearance.colors.accent)).size, 6);
  assert.equal(new Set(themes.map((theme) => theme.appearance.colors.background)).size, 6);
  assert.ok(themes.every((theme) => theme.appearance.radius?.medium));
});
