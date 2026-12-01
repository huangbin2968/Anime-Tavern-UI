import test from "node:test";
import assert from "node:assert/strict";
import { findNativeChatControls, sendThroughNativeControls, stopThroughNativeControls } from "../src/host/native-chat-controls.js";

function makeElement() {
  return {
    value: "", disabled: false, clicks: 0, events: [],
    focus() {}, click() { this.clicks += 1; },
    dispatchEvent(event) { this.events.push(event.type); },
  };
}

test("detects native host chat controls by supported feature selectors", () => {
  const input = makeElement(), send = makeElement(), stop = makeElement();
  const doc = { querySelector(selector) {
    if (selector.startsWith("#send_textarea")) return input;
    if (selector.startsWith("#send_but")) return send;
    if (selector.startsWith("#mes_stop")) return stop;
    return null;
  }};
  const controls = findNativeChatControls(doc);
  assert.equal(controls.input, input);
  assert.equal(controls.send, send);
  assert.equal(controls.stop, stop);
});

test("sends only by filling and clicking the host native send control", () => {
  const input = makeElement(), send = makeElement();
  assert.equal(sendThroughNativeControls("  hello  ", { input, send }), true);
  assert.equal(input.value, "hello");
  assert.deepEqual(input.events, ["input", "change"]);
  assert.equal(send.clicks, 1);
  assert.equal(sendThroughNativeControls(" ", { input, send }), false);
});

test("stop delegates to native stop button and fails closed when absent", () => {
  const stop = makeElement();
  assert.equal(stopThroughNativeControls({ stop }), true);
  assert.equal(stop.clicks, 1);
  assert.equal(stopThroughNativeControls({}), false);
});


test("dispatches input events using the host document window constructor", () => {
  const input = makeElement(), send = makeElement();
  const seen = [];
  class HostEvent { constructor(type, options) { this.type = type; this.bubbles = options.bubbles; } }
  input.ownerDocument = { defaultView: { Event: HostEvent } };
  input.dispatchEvent = (event) => seen.push(event.constructor);
  assert.equal(sendThroughNativeControls("hello", { input, send }), true);
  assert.deepEqual(seen, [HostEvent, HostEvent]);
});
