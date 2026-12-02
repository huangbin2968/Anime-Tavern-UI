import test from "node:test";
import assert from "node:assert/strict";
import { normalizeThemeOverrides } from "../src/themes/theme-overrides.js";

test("accepts only known hex color tokens and bounded radius values", () => {
  assert.deepEqual(normalizeThemeOverrides({
    colors: { accent: "#ABCDEF", unknown: "red", background: "url(javascript:alert(1))" },
    radius: { small: 9, medium: 16.4, large: 80, unknown: 12 },
  }), {
    colors: { accent: "#abcdef" },
    radius: { small: "9px", medium: "16px" },
  });
});

test("normalizes missing and malformed theme overrides to empty maps", () => {
  assert.deepEqual(normalizeThemeOverrides(null), { colors: {}, radius: {} });
  assert.deepEqual(normalizeThemeOverrides({ colors: ["#ffffff"] }), { colors: {}, radius: {} });
});


test("accepts pixel radius strings including decimal values", () => {
  assert.deepEqual(normalizeThemeOverrides({
    radius: { small: "8px", medium: "12.5px", large: "33px" },
  }), {
    colors: {},
    radius: { small: "8px", medium: "13px" },
  });
});

test("rejects malformed pixel radius strings", () => {
  assert.deepEqual(normalizeThemeOverrides({
    radius: { small: "-4px", medium: "12rem", large: "12px; color:red" },
  }), { colors: {}, radius: {} });
});
