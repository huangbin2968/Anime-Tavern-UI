import test from "node:test";
import assert from "node:assert/strict";
import { parseInlineMarkdown, parseMarkdownBlocks, safeMarkdownUrl } from "../src/ui/markdown-renderer.js";

test("parses common inline formatting and leaves raw HTML as text", () => {
  assert.deepEqual(parseInlineMarkdown("**bold** and *em* \x60code\x60 <img>"), [
    { type: "strong", value: "bold" },
    { type: "text", value: " and " },
    { type: "em", value: "em" },
    { type: "text", value: " " },
    { type: "code", value: "code" },
    { type: "text", value: " <img>" },
  ]);
});

test("allows only http and https markdown links", () => {
  assert.equal(safeMarkdownUrl("https://example.com"), "https://example.com/");
  assert.equal(safeMarkdownUrl("javascript:alert(1)"), null);
  assert.equal(safeMarkdownUrl("data:text/html,hello"), null);
  assert.equal(parseInlineMarkdown("[bad](javascript:alert(1))")[0].type, "text");
});

test("parses headings, paragraphs, lists, quotes, rules and fenced code blocks", () => {
  const blocks = parseMarkdownBlocks([
    "# Title", "", "Paragraph one", "continued", "",
    "1. first", "2. second", "", "- alpha", "- beta", "",
    "> quoted", "> second line", "", "---", "",
    "\x60\x60\x60js", "const x = 1;", "\x60\x60\x60",
  ].join("\n"));
  assert.deepEqual(blocks.map((block) => block.type), [
    "heading", "paragraph", "orderedList", "unorderedList", "quote", "rule", "codeBlock",
  ]);
  assert.deepEqual(blocks[1].lines, ["Paragraph one", "continued"]);
  assert.deepEqual(blocks[2].items, ["first", "second"]);
  assert.equal(blocks[4].text, "quoted\nsecond line");
  assert.equal(blocks[6].language, "js");
  assert.equal(blocks[6].text, "const x = 1;");
});

test("keeps unclosed fenced code as literal code content", () => {
  const blocks = parseMarkdownBlocks("\x60\x60\x60text\n<script>alert(1)</script>");
  assert.equal(blocks[0].type, "codeBlock");
  assert.equal(blocks[0].text, "<script>alert(1)</script>");
});
