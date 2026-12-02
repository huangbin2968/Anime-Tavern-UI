import test from "node:test";
import assert from "node:assert/strict";
import { createActivationGuard } from "../src/core/activation-guard.js";

test("activation guard accepts only the current activation generation", () => {
  const guard = createActivationGuard();
  const first = guard.begin();
  assert.equal(guard.isCurrent(first), true);
  const second = guard.begin();
  assert.equal(guard.isCurrent(first), false);
  assert.equal(guard.isCurrent(second), true);
});

test("disabling invalidates an activation that is still awaiting startup", () => {
  const guard = createActivationGuard();
  const pending = guard.begin();
  guard.invalidate();
  assert.equal(guard.isCurrent(pending), false);
  const restarted = guard.begin();
  assert.equal(guard.isCurrent(restarted), true);
});
