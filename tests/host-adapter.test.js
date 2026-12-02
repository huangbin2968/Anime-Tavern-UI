import test from "node:test";
import assert from "node:assert/strict";
import { detectHost } from "../src/host/host-adapter.js";

test("detects TauriTavern and waits for host readiness", async () => {
  let ready = false;
  const scope = {
    __TAURITAVERN__: {
      ready: Promise.resolve().then(() => { ready = true; }),
      api: { extension: { store: {} }, layout: {} },
    },
  };
  const host = await detectHost(scope);
  assert.equal(ready, true);
  assert.equal(host.kind, "tauritavern");
  assert.equal(host.capabilities.extensionStore, true);
  assert.equal(host.capabilities.layout, true);
});

test("falls back to SillyTavern frontend context", async () => {
  const context = { extensionSettings: {}, eventSource: {} };
  const host = await detectHost({ SillyTavern: { getContext: () => context } });
  assert.equal(host.kind, "sillytavern");
  assert.equal(host.context, context);
  assert.equal(host.capabilities.extensionSettings, true);
});

test("fails closed for an unknown host", async () => {
  await assert.rejects(() => detectHost({}), /Unsupported host/);
});

import { readHostSnapshot, subscribeHostEvents } from "../src/host/host-adapter.js";

test("normalizes current characters and chat messages without mutating source data", () => {
  const sourceMessage = { name: "伊莉雅", mes: "你好", is_user: false, is_system: false };
  const context = {
    characters: [{ name: "伊莉雅", description: "月神殿", avatar: "avatar.png" }],
    characterId: 0,
    groupId: null,
    chat: [sourceMessage],
    name1: "玩家",
    name2: "伊莉雅",
  };
  const snapshot = readHostSnapshot({ kind: "sillytavern", context }, {
    permissions: { characterData: true, chatContent: true },
  });
  assert.equal(snapshot.characters[0].name, "伊莉雅");
  assert.equal(snapshot.activeName, "伊莉雅");
  assert.equal(snapshot.messages[0].text, "你好");
  assert.equal(snapshot.messages[0].isAssistant, true);
  assert.equal(sourceMessage.mes, "你好");
});

test("subscribes to available host events and removes listeners on dispose", () => {
  const listeners = new Map();
  const source = {
    on(name, handler) {
      const list = listeners.get(name) ?? [];
      list.push(handler);
      listeners.set(name, list);
    },
    removeListener(name, handler) {
      listeners.set(name, (listeners.get(name) ?? []).filter((item) => item !== handler));
    },
  };
  const context = {
    eventSource: source,
    event_types: { CHAT_CHANGED: "chat_changed", MESSAGE_RECEIVED: "message_received" },
  };
  let updates = 0;
  const dispose = subscribeHostEvents({ context }, () => { updates += 1; });
  for (const handlers of listeners.values()) handlers[0]?.();
  assert.equal(updates, 2);
  dispose();
  assert.equal([...listeners.values()].flat().length, 0);
});

test("does not expose character or chat data until each permission is granted", () => {
  const context = {
    characters: [{ name: "Private Character" }],
    characterId: 0,
    chat: [{ name: "Private Character", mes: "Private message" }],
  };
  const denied = readHostSnapshot({ kind: "sillytavern", context });
  assert.deepEqual(denied.characters, []);
  assert.deepEqual(denied.messages, []);
  assert.equal(denied.activeName, "数据访问未授权");

  const characterOnly = readHostSnapshot({ kind: "sillytavern", context }, {
    permissions: { characterData: true },
  });
  assert.equal(characterOnly.characters[0].name, "Private Character");
  assert.deepEqual(characterOnly.messages, []);

  const chatOnly = readHostSnapshot({ kind: "sillytavern", context }, {
    permissions: { chatContent: true },
  });
  assert.deepEqual(chatOnly.characters, []);
  assert.equal(chatOnly.messages[0].text, "Private message");
});


test("normalizes only safe image attachment URLs", async () => {
  const { readHostSnapshot } = await import("../src/host/host-adapter.js");
  const context = {
    chat: [{
      name: "角色", mes: "看这张图",
      extra: { images: ["https://cdn.example/image.png", "javascript:alert(1)", "/user/images/a.webp"] },
    }],
  };
  const snapshot = readHostSnapshot({ kind: "sillytavern", context }, {
    permissions: { chatContent: true },
  });
  assert.deepEqual(snapshot.messages[0].images, [
    "https://cdn.example/image.png", "/user/images/a.webp",
  ]);
});


test("normalizes message edit and swipe metadata when present", async () => {
  const { readHostSnapshot } = await import("../src/host/host-adapter.js");
  const context = {
    chat: [{
      name: "角色", mes: "修改后的内容", is_user: false,
      extra: { edit_date: "2026-12-02" },
      swipe_id: 1, swipes: ["原始回复", "修改后的内容"],
    }],
  };
  const snapshot = readHostSnapshot({ kind: "sillytavern", context }, {
    permissions: { chatContent: true },
  });
  assert.equal(snapshot.messages[0].isEdited, true);
  assert.equal(snapshot.messages[0].swipeIndex, 1);
  assert.equal(snapshot.messages[0].swipeCount, 2);
});


test("exposes host generation state and subscribes to lifecycle events", () => {
  const context = {
    isGenerating: true,
    chat: [],
    eventSource: { on(name, handler) { this.last = [name, handler]; }, removeListener() {} },
    event_types: { GENERATION_STARTED: "generation_started" },
  };
  const snapshot = readHostSnapshot({ kind: "sillytavern", context }, {
    permissions: { chatContent: true },
  });
  assert.equal(snapshot.isGenerating, true);
  let notified = false;
  const dispose = subscribeHostEvents({ context }, () => { notified = true; });
  context.eventSource.last[1]();
  assert.equal(notified, true);
  dispose();
});


test("maps group chat sender names to matching character avatars", async () => {
  const { readHostSnapshot } = await import("../src/host/host-adapter.js");
  const context = {
    groupId: "g1",
    groups: [{ id: "g1", name: "冒险小队" }],
    characters: [
      { name: "伊莉雅", avatar: "ilya.png" },
      { name: "莉莉丝", avatar: "lilith.png" },
    ],
    chat: [
      { name: "伊莉雅", mes: "早上好", is_user: false },
      { name: "玩家", mes: "你好", is_user: true },
      { name: "莉莉丝", mes: "我也在", is_user: false },
    ],
  };
  const snapshot = readHostSnapshot({ kind: "sillytavern", context }, {
    permissions: { characterData: true, chatContent: true },
  });
  assert.equal(snapshot.isGroup, true);
  assert.equal(snapshot.activeName, "冒险小队");
  assert.equal(snapshot.messages[0].avatar, "ilya.png");
  assert.equal(snapshot.messages[1].avatar, "");
  assert.equal(snapshot.messages[2].avatar, "lilith.png");
});


test("matches group sender avatars despite surrounding whitespace or case differences", async () => {
  const { readHostSnapshot } = await import("../src/host/host-adapter.js");
  const context = {
    groupId: "g2",
    groups: [{ id: "g2", name: "测试小队" }],
    characters: [{ name: "Ilya", avatar: "ilya.png" }],
    chat: [{ name: " ilya ", mes: "hello", is_user: false }],
  };
  const snapshot = readHostSnapshot({ kind: "sillytavern", context }, {
    permissions: { characterData: true, chatContent: true },
  });
  assert.equal(snapshot.messages[0].avatar, "ilya.png");
});
