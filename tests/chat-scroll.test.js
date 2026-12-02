import test from "node:test";
import assert from "node:assert/strict";
import { shouldAutoScrollToLatest } from "../src/ui/chat-scroll.js";

test("keeps the view pinned when already at the latest message", () => {
  assert.equal(shouldAutoScrollToLatest(900, 500, 1400), true);
});

test("treats a small distance from the bottom as the latest position", () => {
  assert.equal(shouldAutoScrollToLatest(810, 500, 1400), true);
});

test("does not pull a reader away from message history", () => {
  assert.equal(shouldAutoScrollToLatest(400, 500, 1400), false);
});

test("uses the default behavior for non-finite layout measurements", () => {
  assert.equal(shouldAutoScrollToLatest(Number.NaN, 500, 1400), true);
});

test("supports a custom near-bottom threshold", () => {
  assert.equal(shouldAutoScrollToLatest(790, 500, 1400, 120), true);
  assert.equal(shouldAutoScrollToLatest(700, 500, 1400, 120), false);
});
