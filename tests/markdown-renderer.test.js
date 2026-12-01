import test from "node:test";
import assert from "node:assert/strict";
import { parseInlineMarkdown, safeMarkdownUrl } from "../src/ui/markdown-renderer.js";

test("parses common inline formatting and leaves raw HTML as text", () => {
  assert.deepEqual(parseInlineMarkdown("**bold** and *em* \x60code\x60 <img>"), [
    { type: "strong", value: "bold" }, { type: "text", value: " and " },
    { type: "em", value: "em" }, { type: "text", value: " " },
    { type: "code", value: "code" }, { type: "text", value: " <img>" },
  ]);
});
test("allows only http and https markdown links", () => {
  assert.equal(safeMarkdownUrl("https://example.com"), "https://example.com/");
  assert.equal(safeMarkdownUrl("javascript:alert(1)"), null);
  assert.equal(safeMarkdownUrl("data:text/html,hello"), null);
});
