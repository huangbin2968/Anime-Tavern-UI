import test from "node:test";
import assert from "node:assert/strict";
import { createDiagnosticsReport } from "../src/ui/diagnostics.js";

const environment = {
  indexedDB: { open() {} },
  FileReader: function FileReader() {},
  Blob: function Blob() {},
  URL: { createObjectURL() {} },
  matchMedia: () => ({ matches: false }),
};

test("reports supported host capabilities and browser APIs", () => {
  const host = {
    kind: "tauritavern",
    capabilities: { extensionStore: true },
    context: { extensionSettings: {}, eventSource: { on() {} } },
  };
  const report = createDiagnosticsReport({
    host,
    settings: { permissions: { characterData: false, chatContent: false } },
    nativeChatAvailable: true,
    environment,
  });
  assert.equal(report.checks.find((item) => item.id === "host").status, "ok");
  assert.equal(report.checks.find((item) => item.id === "storage").status, "ok");
  assert.equal(report.checks.find((item) => item.id === "indexeddb").status, "ok");
  assert.equal(report.checks.find((item) => item.id === "chat-permission").status, "info");
  assert.equal(report.summary.warnings, 0);
});

test("reports missing capabilities as warnings without treating opt-out as failure", () => {
  const report = createDiagnosticsReport({
    host: { kind: "unknown", context: {} },
    settings: { permissions: {} },
    environment: {},
  });
  assert.equal(report.checks.find((item) => item.id === "host").status, "warning");
  assert.equal(report.checks.find((item) => item.id === "indexeddb").status, "warning");
  assert.equal(report.checks.find((item) => item.id === "character-permission").status, "info");
  assert.ok(report.summary.warnings > 0);
});

test("contains only capability diagnostics and never reads chat or character content", () => {
  const host = {
    kind: "sillytavern",
    context: {
      extensionSettings: {},
      eventSource: { on() {} },
      chat: [{ mes: "secret chat text" }],
      characters: [{ name: "secret character" }],
    },
  };
  const serialized = JSON.stringify(createDiagnosticsReport({
    host,
    settings: { permissions: { characterData: false, chatContent: false } },
    environment,
  }));
  assert.equal(serialized.includes("secret chat text"), false);
  assert.equal(serialized.includes("secret character"), false);
});
