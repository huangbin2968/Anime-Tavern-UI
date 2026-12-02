import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = process.cwd();
const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const expected = [
  "index.js",
  "manifest.json",
  "README.md",
  "style.css",
];
const temp = mkdtempSync(join(tmpdir(), "anime-tavern-ui-pack-"));

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed:\n${result.stderr || result.stdout}`);
  }
  return result.stdout.trim();
}

try {
  const output = run("npm", ["pack", "--json", "--pack-destination", temp]);
  const metadata = JSON.parse(output);
  assert.equal(metadata.length, 1, "npm pack must produce exactly one archive");
  const archive = join(temp, metadata[0].filename);
  const entries = run("tar", ["-tzf", archive]).split("\n").filter(Boolean)
    .map((entry) => entry.replace(/^package\//, "").replace(/\/$/, ""));
  const files = new Set(entries);

  for (const file of expected) assert.ok(files.has(file), `Package is missing required file: ${file}`);
  assert.ok([...files].some((file) => file.startsWith("src/")), "Package must include runtime source modules");
  assert.ok(![...files].some((file) => file.startsWith("tests/")), "Package must not include tests");
  assert.ok(![...files].some((file) => file.startsWith("docs/")), "Package must not include development docs");

  const allowed = packageJson.files ?? [];
  assert.ok(allowed.includes("src/"), "Package allowlist must include src/");
  assert.ok(allowed.includes("index.js") && allowed.includes("manifest.json") && allowed.includes("style.css"),
    "Package allowlist must include all host entry points");

  const css = readFileSync(join(root, "style.css"), "utf8");
  const imports = [...css.matchAll(/@import\s+(?:url\()?\s*["']([^"']+)["']/gi)];
  assert.equal(imports.length, 0, "Runtime stylesheet must not depend on external CSS imports");
  const urls = [...css.matchAll(/url\(\s*["']?([^"'\)]+)["']?\s*\)/gi)].map((match) => match[1].trim());
  for (const url of urls) {
    assert.ok(
      /^(?:data:|blob:|https?:|\/\/|#|var\()/i.test(url),
      `Unexpected relative CSS asset URL (not included in package): ${url}`,
    );
  }

  console.log(`Package archive verified: ${files.size} entries, ${metadata[0].size} bytes compressed.`);
  console.log("Required entry points and runtime modules are present; tests/docs are excluded.");
  console.log("CSS has no external imports or unresolved relative asset URLs.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
