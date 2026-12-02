import test from "node:test";
import assert from "node:assert/strict";
import { getGroupSpeakerHue } from "../src/ui/group-speaker.js";

test("returns a stable hue for the same group speaker", () => {
  assert.equal(getGroupSpeakerHue("伊莉雅"), getGroupSpeakerHue("伊莉雅"));
});

test("normalizes surrounding whitespace and letter case", () => {
  assert.equal(getGroupSpeakerHue("  ILYA "), getGroupSpeakerHue("ilya"));
});

test("assigns distinct hues to common group speakers", () => {
  const hues = ["伊莉雅", "莉莉丝", "黄霜焰"].map(getGroupSpeakerHue);
  assert.equal(new Set(hues).size, hues.length);
});

test("always returns an integer hue in the CSS hue range", () => {
  for (const name of ["", "角色", "玩家", "🌙", "a".repeat(200)]) {
    const hue = getGroupSpeakerHue(name);
    assert.equal(Number.isInteger(hue), true);
    assert.ok(hue >= 0 && hue < 360);
  }
});
