import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("mounts the complete inspector content, including privacy and recovery tools", async () => {
  const source = await readFile(new URL("../src/ui/mount-shell.js", import.meta.url), "utf8");
  assert.match(source, /inspector\.append\([\s\S]*?infoTitle[\s\S]*?profileArt[\s\S]*?accessPanel[\s\S]*?themeEditor[\s\S]*?\);/);
  assert.match(source, /diagnosticsPanel\.append\(diagnosticsHeading, diagnosticsSummary, runDiagnostics, diagnosticsList, assetHealthButton, assetHealthStatus, assetHealthList, auditAssetsButton, assetAuditStatus, assetAuditList, prepareAssetDeletionButton, assetDeletionStatus, assetDeletionPreviewList, moveAssetsToTrashButton, viewAssetTrashButton, assetTrashStatus, assetTrashList\)/);
  assert.match(source, /检查本地素材完整性/);
  assert.match(source, /检查素材库与存储健康/);
  assert.match(source, /onInspectAssetLibrary/);
  assert.match(source, /SHA-256 内容重复/);
  assert.match(source, /本次仅检查，没有执行任何修复或删除/);
  assert.match(source, /生成删除预览/);
  assert.match(source, /确认移入回收站/);
  assert.match(source, /查看回收站/);
  assert.match(source, /onRestoreAssetTrash/);
  assert.match(source, /确认永久删除/);
  assert.match(source, /onPurgeAssetTrash/);
  const indexSource = await readFile(new URL("../index.js", import.meta.url), "utf8");
  assert.match(indexSource, /inspectAssetLibrary\(/);
  assert.match(indexSource, /onInspectAssetLibrary/);

  assert.match(source, /backupPanel\.append\(backupHeading, exportBackup, importBackup, backupInput, backupStatus\)/);
});

test("initializes privacy state before the first diagnostics render", async () => {
  const source = await readFile(new URL("../src/ui/mount-shell.js", import.meta.url), "utf8");
  const declaration = source.indexOf("let permissions = { characterData: false");
  const firstDiagnosticsRender = source.indexOf("renderDiagnostics();");
  assert.notEqual(declaration, -1);
  assert.notEqual(firstDiagnosticsRender, -1);
  assert.ok(declaration < firstDiagnosticsRender);
});


test("permission controls expose save feedback and roll back failed changes", async () => {
  const source = await readFile(new URL("../src/ui/mount-shell.js", import.meta.url), "utf8");
  assert.match(source, /const updatePermission = async \(key, checkbox\)/);
  assert.match(source, /accessStatus\.textContent = "正在保存权限设置…"/);
  assert.match(source, /if \(saved === false\) throw new Error\("权限设置未能保存。"\)/);
  assert.match(source, /permissions = previous;[\s\S]*?characterAccess\.checked = previous\.characterData === true/);
  assert.match(source, /accessStatus\.dataset\.state = "saved"/);
});

test("permission persistence reports success and failure to the settings panel", async () => {
  const source = await readFile(new URL("../index.js", import.meta.url), "utf8");
  assert.match(source, /mounted\?\.update\(getSnapshot\(\)\);\s*return true/);
  assert.match(source, /mounted\?\.update\(getSnapshot\(\)\);\s*return false/);
});


test("backup restore synchronizes permission controls, status, and privacy diagnostics", async () => {
  const source = await readFile(new URL("../src/ui/mount-shell.js", import.meta.url), "utf8");
  const applyStart = source.indexOf("function applyImportedSettings(nextSettings)");
  const applyEnd = source.indexOf("\n  return {", applyStart);
  const apply = source.slice(applyStart, applyEnd);
  assert.match(apply, /permissions = \{ characterData: false, chatContent: false, \.\.\.\(settings\.permissions \?\? \{\}\) \}/);
  assert.match(apply, /characterAccess\.checked = permissions\.characterData === true/);
  assert.match(apply, /chatAccess\.checked = permissions\.chatContent === true/);
  assert.match(apply, /accessStatus\.dataset\.state = "saved"/);
  assert.match(apply, /renderDiagnostics\(\)/);
});
