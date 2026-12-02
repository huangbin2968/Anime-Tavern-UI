import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const workflow = await readFile(new URL("../.github/workflows/release-candidate.yml", import.meta.url), "utf8");

test("release candidate builds are manually triggered and read-only", () => {
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /permissions:\s*\n\s+contents:\s*read/);
  assert.match(workflow, /node-version:\s*20/);
});

test("candidate workflow runs validation before creating a package artifact", () => {
  const validation = workflow.indexOf("npm test");
  const packageCheck = workflow.indexOf("npm run pack:check");
  const pack = workflow.indexOf("npm pack --pack-destination dist");
  const upload = workflow.indexOf("actions/upload-artifact@v4");
  assert.ok(validation >= 0 && packageCheck > validation);
  assert.ok(pack > packageCheck);
  assert.ok(upload > pack);
  assert.match(workflow, /BUILD-INFO\.json/);
  assert.match(workflow, /sha256sum/);
});

test("candidate workflow cannot publish a release or create tags", () => {
  assert.doesNotMatch(workflow, /softprops\/action-gh-release|gh release create|git tag\s/);
  assert.doesNotMatch(workflow, /contents:\s*write/);
});
