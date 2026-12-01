import test from "node:test";
import assert from "node:assert/strict";
import { resolveConfig } from "../src/core/config-resolver.js";

test("merges layers from low to high precedence", () => {
  const result = resolveConfig([
    { name: "defaults", values: { panel: { width: 300, visible: true }, mode: "bubble" } },
    { name: "theme", values: { panel: { width: 360 }, mode: "novel" } },
    { name: "character", values: { panel: { visible: false } } },
  ]);
  assert.deepEqual(result.value, { panel: { width: 360, visible: false }, mode: "novel" });
});

test("mandatory constraints override user-facing configuration", () => {
  const result = resolveConfig(
    [
      { name: "theme", values: { motion: "full", touchTarget: 28 } },
      { name: "temporary", values: { motion: "extra" } },
    ],
    [
      { name: "accessibility", values: { motion: "reduced" } },
      { name: "device-safety", values: { touchTarget: 44 } },
    ],
  );
  assert.equal(result.value.motion, "reduced");
  assert.equal(result.value.touchTarget, 44);
  assert.equal(result.sources.motion, "accessibility");
  assert.equal(result.sources.touchTarget, "device-safety");
});

test("records the source of each effective leaf value", () => {
  const result = resolveConfig([
    { name: "defaults", values: { colors: { text: "#fff", accent: "#c90" } } },
    { name: "theme", values: { colors: { accent: "#e5b94c" } } },
  ]);
  assert.equal(result.sources["colors.text"], "defaults");
  assert.equal(result.sources["colors.accent"], "theme");
});

test("replaces arrays rather than merging by index", () => {
  const result = resolveConfig([
    { name: "defaults", values: { navigation: ["chat", "characters"] } },
    { name: "device", values: { navigation: ["chat", "settings"] } },
  ]);
  assert.deepEqual(result.value.navigation, ["chat", "settings"]);
});

test("rejects malformed layers", () => {
  assert.throws(() => resolveConfig([{ name: "broken", values: null }]), TypeError);
});

test("rejects prototype-pollution keys in imported configuration", () => {
  const unsafe = JSON.parse('{"__proto__":{"polluted":true}}');
  assert.throws(() => resolveConfig([{ name: "imported-theme", values: unsafe }]), /Unsafe configuration key/);
});
