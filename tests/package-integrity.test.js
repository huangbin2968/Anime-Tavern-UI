import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8"));
const packageJson = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));

test("manifest entry points and lifecycle exports exist", async () => {
  for (const entry of [manifest.js, manifest.css]) {
    assert.equal(typeof entry, "string");
    await access(path.join(root, entry));
  }
  const source = await readFile(path.join(root, manifest.js), "utf8");
  for (const hook of Object.values(manifest.hooks ?? {})) {
    const declaration = new RegExp("export\\s+(?:async\\s+)?function\\s+" + hook + "\\s*\\(");
    assert.match(source, declaration);
  }
});

test("all local static imports from the extension entry point resolve", async () => {
  const source = await readFile(path.join(root, manifest.js), "utf8");
  const imports = [...source.matchAll(/from\s+["'](\.[^"']+)["']/g)].map((match) => match[1]);
  assert.ok(imports.length > 0, "expected local ES module imports");
  for (const specifier of imports) {
    assert.equal(existsSync(path.resolve(root, specifier)), true, "missing entry dependency: " + specifier);
  }
});

test("package allowlist includes runtime files and excludes development-only files", () => {
  assert.deepEqual(packageJson.files, ["index.js", "manifest.json", "style.css", "src/", "README.md"]);
  assert.equal(packageJson.private, true);
  assert.equal(packageJson.type, "module");
});
