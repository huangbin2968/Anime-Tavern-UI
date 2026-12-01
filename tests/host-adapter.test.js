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
