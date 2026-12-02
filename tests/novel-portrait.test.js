import test from "node:test";
import assert from "node:assert/strict";
import { removeCharacterPortraitOverride } from "../src/ui/novel-portrait.js";

test("removes only the requested character portrait override", () => {
  const original = {
    "伊莉雅": { src: "custom.png" },
    "莉莉丝": { src: "lilith.png" },
  };
  const next = removeCharacterPortraitOverride(original, "伊莉雅");
  assert.deepEqual(next, { "莉莉丝": { src: "lilith.png" } });
  assert.equal(original["伊莉雅"].src, "custom.png");
});

test("keeps settings when the character name is blank", () => {
  const original = { "伊莉雅": { src: "custom.png" } };
  assert.deepEqual(removeCharacterPortraitOverride(original, "  "), original);
});

test("handles invalid settings safely", () => {
  assert.deepEqual(removeCharacterPortraitOverride(null, "伊莉雅"), {});
  assert.deepEqual(removeCharacterPortraitOverride([], "伊莉雅"), {});
});
