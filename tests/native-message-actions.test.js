import test from "node:test";
import assert from "node:assert/strict";
import {
  findNativeMessageElement,
  findNativeMessageAction,
  invokeNativeMessageAction,
  getNativeMessageActionAvailability,
} from "../src/host/native-message-actions.js";

function element(id, buttons = {}) {
  return {
    dataset: { mesid: String(id) },
    querySelector(selector) { return buttons[selector] ?? null; },
  };
}
function button(disabled = false, extra = {}) {
  return { disabled, hidden: false, clicks: 0, click() { this.clicks += 1; }, getAttribute() { return null; }, ...extra };
}
function doc(elements) {
  return { querySelectorAll() { return elements; } };
}

test("finds only the message matching the host message id", () => {
  const first = element(2), second = element(3);
  assert.equal(findNativeMessageElement(doc([first, second]), 3), second);
  assert.equal(findNativeMessageElement(doc([first, second]), 9), null);
});

test("invokes host-native edit and delete controls", () => {
  const edit = button(), del = button();
  const message = element(7, { ".mes_edit": edit, ".mes_delete": del });
  const root = doc([message]);
  assert.equal(invokeNativeMessageAction(7, "edit", root), true);
  assert.equal(invokeNativeMessageAction(7, "delete", root), true);
  assert.equal(edit.clicks, 1);
  assert.equal(del.clicks, 1);
});

test("fails closed for missing, disabled, unknown and unsafe actions", () => {
  const disabled = button(true);
  const message = element(4, { ".mes_edit": disabled });
  const root = doc([message]);
  assert.equal(findNativeMessageAction(root, 4, "edit"), null);
  assert.equal(invokeNativeMessageAction(4, "edit", root), false);
  assert.equal(invokeNativeMessageAction(4, "unknown", root), false);
  assert.equal(invokeNativeMessageAction(99, "delete", root), false);
});

test("reports per-message action availability", () => {
  const edit = button(), message = element(5, { ".mes_edit": edit });
  assert.deepEqual(getNativeMessageActionAvailability(5, doc([message])), {
    edit: true, delete: false, regenerate: false, previous: false, next: false,
  });
});

test("skips disabled or detached matching controls and uses the next available candidate", () => {
  const disabled = button(true);
  const detached = button(false, { isConnected: false });
  const usable = button();
  const message = {
    dataset: { mesid: "8" },
    querySelector() { return null; },
    querySelectorAll(selector) {
      if (selector === ".mes_edit") return [disabled, detached];
      if (selector === "[data-message-action='edit']") return [usable];
      return [];
    },
  };
  assert.equal(findNativeMessageAction(doc([message]), 8, "edit"), usable);
  assert.equal(invokeNativeMessageAction(8, "edit", doc([message])), true);
  assert.equal(usable.clicks, 1);
});

test("rejects aria-disabled and hidden controls", () => {
  const ariaDisabled = button(false, { getAttribute(name) { return name === "aria-disabled" ? "true" : null; } });
  const hidden = button(false, { hidden: true });
  const message = {
    dataset: { mesid: "9" },
    querySelector() { return null; },
    querySelectorAll(selector) {
      return selector === ".mes_edit" ? [ariaDisabled, hidden] : [];
    },
  };
  assert.equal(findNativeMessageAction(doc([message]), 9, "edit"), null);
});

test("returns false when a host control throws during click", () => {
  const broken = button(false, { click() { throw new Error("host control failed"); } });
  const message = element(10, { ".mes_edit": broken });
  assert.equal(invokeNativeMessageAction(10, "edit", doc([message])), false);
});
