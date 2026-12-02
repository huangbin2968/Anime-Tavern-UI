import test from "node:test";
import assert from "node:assert/strict";
import { findLatestSpeakerMessage } from "../src/ui/novel-dialogue.js";

const messages = [
  { isAssistant: true, name: "莉莉丝", text: "第一句" },
  { isAssistant: true, name: "伊莉雅", text: "她的第一句" },
  { isAssistant: true, name: "莉莉丝", text: "莉莉丝最新一句" },
  { isAssistant: false, name: "你", text: "玩家消息" },
  { isAssistant: true, name: "伊莉雅", text: "   " },
];

test("returns the latest message from the selected speaker, not the latest overall", () => {
  assert.equal(findLatestSpeakerMessage(messages, "莉莉丝")?.text, "莉莉丝最新一句");
});

test("matches speaker names after trimming and case normalization", () => {
  const items = [{ isAssistant: true, name: "  Alice ", text: "Hello" }];
  assert.equal(findLatestSpeakerMessage(items, "alice")?.text, "Hello");
});

test("ignores user messages and empty assistant messages", () => {
  assert.equal(findLatestSpeakerMessage(messages, "伊莉雅")?.text, "她的第一句");
});

test("returns null when the selected speaker has no dialogue", () => {
  assert.equal(findLatestSpeakerMessage(messages, "不存在的角色"), null);
  assert.equal(findLatestSpeakerMessage(messages, ""), null);
});

test("does not mutate the original message array", () => {
  const source = [...messages];
  findLatestSpeakerMessage(source, "莉莉丝");
  assert.deepEqual(source, messages);
});
