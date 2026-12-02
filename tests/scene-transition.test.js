import test from "node:test";
import assert from "node:assert/strict";
import { isSceneTransitionEnd } from "../src/ui/scene-transition.js";

test("accepts only the stage crossfade animation end", () => {
  const stage = {};
  assert.equal(isSceneTransitionEnd(stage, stage, "atui-scene-crossfade"), true);
});

test("ignores child portrait animations bubbling through the stage", () => {
  const stage = {};
  assert.equal(isSceneTransitionEnd({}, stage, "atui-scene-crossfade"), false);
  assert.equal(isSceneTransitionEnd(stage, stage, "atui-portrait-appear"), false);
});
