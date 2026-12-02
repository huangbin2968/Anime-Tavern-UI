import test from "node:test";
import assert from "node:assert/strict";
import { selectNovelCast } from "../src/ui/novel-cast.js";

test("selects up to three distinct recent assistant speakers in chat order", () => {
  const cast = selectNovelCast([
    { name: "伊莉雅", isAssistant: true, avatar: "/ilya.png" },
    { name: "玩家", isAssistant: false },
    { name: "莉莉丝", isAssistant: true, avatar: "/lilith.png" },
    { name: "伊莉雅", isAssistant: true, avatar: "/ilya.png" },
    { name: "骑士", isAssistant: true, avatar: "/knight.png" },
  ]);
  assert.deepEqual(cast.map((item) => item.name), ["莉莉丝", "伊莉雅", "骑士"]);
});

test("falls back to active character when no assistant message exists", () => {
  assert.deepEqual(selectNovelCast([], { name: "测试角色", avatar: "/test.png" }), [
    { name: "测试角色", avatar: "/test.png" },
  ]);
});

test("ignores duplicate speaker names with whitespace and case differences", () => {
  const cast = selectNovelCast([
    { name: "Ilya", isAssistant: true },
    { name: " ilya ", isAssistant: true },
  ]);
  assert.equal(cast.length, 1);
});


test("assigns supporting cast to slots that do not overlap a left-focused character", async () => {
  const { assignNovelPositions } = await import("../src/ui/novel-cast.js");
  assert.deepEqual(
    assignNovelPositions([{ name: "B" }, { name: "C" }], "left", {}),
    ["center", "right"],
  );
});

test("preserves distinct saved positions and resolves collisions deterministically", async () => {
  const { assignNovelPositions } = await import("../src/ui/novel-cast.js");
  assert.deepEqual(
    assignNovelPositions([{ name: "B" }, { name: "C" }], "center", { B: "right", C: "right" }),
    ["right", "left"],
  );
});

test("falls back safely when the focused position is invalid", async () => {
  const { assignNovelPositions } = await import("../src/ui/novel-cast.js");
  assert.deepEqual(
    assignNovelPositions([{ name: "B" }, { name: "C" }], "unknown", {}),
    ["left", "right"],
  );
});


test("only idle and speaking are persisted character actions", async () => {
  const { normalizeNovelAction } = await import("../src/ui/novel-cast.js");
  assert.equal(normalizeNovelAction("idle"), "idle");
  assert.equal(normalizeNovelAction("speaking"), "speaking");
  assert.equal(normalizeNovelAction("enter"), "idle");
  assert.equal(normalizeNovelAction("exit"), "idle");
  assert.equal(normalizeNovelAction("unexpected"), "idle");
});

test("enter and exit are recognized as transient visual actions", async () => {
  const { isTransientNovelAction } = await import("../src/ui/novel-cast.js");
  assert.equal(isTransientNovelAction("enter"), true);
  assert.equal(isTransientNovelAction("exit"), true);
  assert.equal(isTransientNovelAction("idle"), false);
  assert.equal(isTransientNovelAction("speaking"), false);
});
