import test from "node:test";
import assert from "node:assert/strict";
import { disposeActivationResources } from "../src/core/dispose-activation.js";

test("continues releasing resources when an earlier cleanup throws", () => {
  const calls = [];
  const errors = [];
  disposeActivationResources({
    disposeUi() { calls.push("ui"); throw new Error("ui teardown failed"); },
    revokeAssets() { calls.push("assets"); },
    closeAssetStore() { calls.push("store"); },
    onError(error) { errors.push(error.message); },
  });
  assert.deepEqual(calls, ["ui", "assets", "store"]);
  assert.deepEqual(errors, ["ui teardown failed"]);
});

test("reports asynchronous store-close failures without interrupting teardown", async () => {
  const calls = [];
  const errors = [];
  disposeActivationResources({
    disposeUi() { calls.push("ui"); },
    revokeAssets() { calls.push("assets"); },
    closeAssetStore() {
      calls.push("store");
      return Promise.reject(new Error("store close failed"));
    },
    onError(error) { errors.push(error.message); },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ["ui", "assets", "store"]);
  assert.deepEqual(errors, ["store close failed"]);
});

test("ignores missing cleanup handlers and protects against a faulty error reporter", () => {
  assert.doesNotThrow(() => disposeActivationResources({
    disposeUi() { throw new Error("cleanup failed"); },
    onError() { throw new Error("reporter failed"); },
  }));
});
