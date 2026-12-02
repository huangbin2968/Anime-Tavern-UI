import test from "node:test";
import assert from "node:assert/strict";
import { createDisposalScope } from "../src/core/disposal-scope.js";

test("disposal scope cancels pending timers and runs cleanups in reverse order", () => {
  const scheduled = [];
  const cancelled = [];
  const calls = [];
  const scope = createDisposalScope({
    schedule(callback, delay) {
      const timer = { callback, delay };
      scheduled.push(timer);
      return timer;
    },
    cancel(timer) { cancelled.push(timer); },
  });
  scope.add(() => calls.push("first"));
  scope.add(() => calls.push("second"));
  scope.timeout(() => calls.push("timer"), 25);

  scope.dispose();

  assert.equal(scope.disposed, true);
  assert.deepEqual(cancelled, [scheduled[0]]);
  assert.deepEqual(calls, ["second", "first"]);
  scheduled[0].callback();
  assert.deepEqual(calls, ["second", "first"]);
});

test("disposal is idempotent and immediately runs cleanups registered after disposal", () => {
  const calls = [];
  const scope = createDisposalScope();
  scope.add(() => calls.push("before"));
  scope.dispose();
  scope.dispose();
  scope.add(() => calls.push("after"));
  assert.deepEqual(calls, ["before", "after"]);
  assert.equal(scope.timeout(() => calls.push("late"), 1), null);
  assert.deepEqual(calls, ["before", "after"]);
});

test("cleanup can be unregistered before disposal", () => {
  const calls = [];
  const scope = createDisposalScope();
  const remove = scope.add(() => calls.push("removed"));
  scope.add(() => calls.push("kept"));
  remove();
  scope.dispose();
  assert.deepEqual(calls, ["kept"]);
});
