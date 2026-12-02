import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("mounts the complete inspector content, including privacy and recovery tools", async () => {
  const source = await readFile(new URL("../src/ui/mount-shell.js", import.meta.url), "utf8");
  assert.match(source, /inspector\.append\([\s\S]*?infoTitle[\s\S]*?profileArt[\s\S]*?accessPanel[\s\S]*?themeEditor[\s\S]*?\);/);
  assert.match(source, /accessPanel\.append\(accessHeading, characterAccessLabel, chatAccessLabel, backupPanel, diagnosticsPanel\)/);
  assert.match(source, /backupPanel\.append\(backupHeading, exportBackup, importBackup, backupInput, backupStatus\)/);
  assert.match(source, /diagnosticsPanel\.append\(diagnosticsHeading, diagnosticsSummary, runDiagnostics, diagnosticsList\)/);
});

test("initializes privacy state before the first diagnostics render", async () => {
  const source = await readFile(new URL("../src/ui/mount-shell.js", import.meta.url), "utf8");
  const declaration = source.indexOf("let permissions = { characterData: false");
  const firstDiagnosticsRender = source.indexOf("renderDiagnostics();");
  assert.notEqual(declaration, -1);
  assert.notEqual(firstDiagnosticsRender, -1);
  assert.ok(declaration < firstDiagnosticsRender);
});
