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


test("keeps a manually focused speaker in the cast after newer speakers push them out", () => {
  const messages = [
    { name: "莉莉丝", isAssistant: true, avatar: "/lilith.png", text: "旧发言" },
    { name: "伊莉雅", isAssistant: true, avatar: "/ilya.png", text: "第二位" },
    { name: "骑士", isAssistant: true, avatar: "/knight.png", text: "第三位" },
    { name: "旅人", isAssistant: true, avatar: "/traveler.png", text: "最新发言" },
  ];
  const cast = selectNovelCast(messages, null, 3, "莉莉丝");
  assert.deepEqual(cast.map((speaker) => speaker.name), ["莉莉丝", "骑士", "旅人"]);
  assert.equal(cast.find((speaker) => speaker.name === "莉莉丝")?.avatar, "/lilith.png");
});

test("focused speaker matching is trimmed and case-insensitive", () => {
  const messages = [
    { name: "ALICE", isAssistant: true, avatar: "/alice.png" },
    { name: "Bob", isAssistant: true, avatar: "/bob.png" },
    { name: "Cara", isAssistant: true, avatar: "/cara.png" },
    { name: "Dora", isAssistant: true, avatar: "/dora.png" },
  ];
  const cast = selectNovelCast(messages, null, 3, " alice ");
  assert.ok(cast.some((speaker) => speaker.name === "ALICE"));
  assert.equal(cast.length, 3);
});


test("uses a dedicated speaking expression only while the character is speaking", async () => {
  const { resolveNovelExpression } = await import("../src/ui/novel-cast.js");
  const profile = {
    activeExpression: "happy",
    expressions: { happy: "/happy.png", speaking: "/speaking.png" },
  };
  assert.equal(resolveNovelExpression(profile, true), "speaking");
  assert.equal(resolveNovelExpression(profile, false), "happy");
  assert.equal(profile.activeExpression, "happy");
});

test("falls back to the saved expression when no speaking portrait exists", async () => {
  const { resolveNovelExpression } = await import("../src/ui/novel-cast.js");
  assert.equal(resolveNovelExpression({ activeExpression: "shy", expressions: {} }, true), "shy");
  assert.equal(resolveNovelExpression({}, false), "normal");
});
