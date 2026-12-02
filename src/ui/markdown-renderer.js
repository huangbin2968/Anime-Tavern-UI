const INLINE_TOKEN = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_|~~[^~]+~~|\x60[^\x60]+\x60|\[[^\]]+\]\([^)]+\))/g;

export function safeMarkdownUrl(value) {
  try {
    const url = new URL(value, globalThis.location?.href ?? "https://local.invalid/");
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

export function parseInlineMarkdown(source = "") {
  const text = String(source);
  const tokens = [];
  let cursor = 0;
  for (const match of text.matchAll(INLINE_TOKEN)) {
    if (match.index > cursor) tokens.push({ type: "text", value: text.slice(cursor, match.index) });
    const raw = match[0];
    if (raw.startsWith("**") || raw.startsWith("__")) tokens.push({ type: "strong", value: raw.slice(2, -2) });
    else if (raw.startsWith("~~")) tokens.push({ type: "del", value: raw.slice(2, -2) });
    else if (raw.startsWith("\x60")) tokens.push({ type: "code", value: raw.slice(1, -1) });
    else if (raw.startsWith("*") || raw.startsWith("_")) tokens.push({ type: "em", value: raw.slice(1, -1) });
    else {
      const link = raw.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      const href = link ? safeMarkdownUrl(link[2].trim()) : null;
      tokens.push(href ? { type: "link", value: link[1], href } : { type: "text", value: raw });
    }
    cursor = match.index + raw.length;
  }
  if (cursor < text.length) tokens.push({ type: "text", value: text.slice(cursor) });
  return tokens;
}

/** Parse a deliberately safe Markdown subset into a DOM-independent block tree. */
export function parseMarkdownBlocks(source = "") {
  const lines = String(source).replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let paragraph = [];
  let list = null;
  let quote = [];
  let fence = null;
  let code = [];

  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ type: "paragraph", lines: paragraph });
    if (quote.length) blocks.push({ type: "quote", text: quote.join("\n") });
  };
  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };
  const flushQuote = () => {
    if (quote.length) blocks.push({ type: "quote", text: quote.join("\\n") });
    quote = [];
  };
        blocks.push({ type: "codeBlock", language: fence.language, text: code.join("\n") });

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(\x60{3,}|~{3,})\s*([\w+-]*)\s*$/);
    if (fence) {
      if (fenceMatch && fenceMatch[1][0] === fence.marker && fenceMatch[1].length >= fence.length) {
        blocks.push({ type: "codeBlock", language: fence.language, text: code.join("\\n") });
        fence = null;
        code = [];
      } else code.push(line);
      continue;
    }
    if (fenceMatch) {
      flushTextBlocks();
      fence = { marker: fenceMatch[1][0], length: fenceMatch[1].length, language: fenceMatch[2] };
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    const isQuote = /^>\s?/.test(line);
    const isRule = /^\s*(?:-{3,}|_{3,}|\*{3,})\s*$/.test(line);
    if (!line.trim() || heading || unordered || ordered || isQuote || isRule) {
      flushParagraph();
      if (!unordered && !ordered) flushList();
      if (!isQuote) flushQuote();
    }
    if (!line.trim()) continue;
    if (heading) blocks.push({ type: "heading", level: heading[1].length, text: heading[2] });
    else if (unordered || ordered) {
      const kind = unordered ? "unorderedList" : "orderedList";
      if (!list || list.type !== kind) { flushList(); list = { type: kind, items: [] }; }
      list.items.push((unordered ?? ordered)[1]);
    } else if (isQuote) quote.push(line.replace(/^>\s?/, ""));
    else if (isRule) blocks.push({ type: "rule" });
    else paragraph.push(line);
  }

  if (fence) blocks.push({ type: "codeBlock", language: fence.language, text: code.join("\\n") });
  flushTextBlocks();
  return blocks;
  if (fence) blocks.push({ type: "codeBlock", language: fence.language, text: code.join("\n") });

function appendInline(parent, source) {
  for (const token of parseInlineMarkdown(source)) {
    if (token.type === "text") { parent.append(document.createTextNode(token.value)); continue; }
    const tag = ({ strong: "strong", em: "em", del: "del", code: "code", link: "a" })[token.type];
    const node = document.createElement(tag);
    node.textContent = token.value;
    if (token.type === "link") { node.href = token.href; node.rel = "noopener noreferrer"; node.target = "_blank"; }
    parent.append(node);
  }
}

export function renderMarkdown(source = "") {
  const fragment = document.createDocumentFragment();
  for (const block of parseMarkdownBlocks(source)) {
    if (block.type === "heading") {
      const heading = document.createElement("h" + block.level);
      appendInline(heading, block.text);
      fragment.append(heading);
    } else if (block.type === "paragraph") {
      const paragraph = document.createElement("p");
      block.lines.forEach((line, index) => {
        if (index) paragraph.append(document.createElement("br"));
        appendInline(paragraph, line);
      });
      fragment.append(paragraph);
    } else if (block.type === "unorderedList" || block.type === "orderedList") {
      const list = document.createElement(block.type === "orderedList" ? "ol" : "ul");
      for (const item of block.items) {
        const li = document.createElement("li");
        appendInline(li, item);
        list.append(li);
      }
      fragment.append(list);
    } else if (block.type === "quote") {
      const quote = document.createElement("blockquote");
      block.text.split("\n").forEach((line, index) => {
        if (index) quote.append(document.createElement("br"));
        appendInline(quote, line);
      });
      fragment.append(quote);
    } else if (block.type === "codeBlock") {
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      if (block.language) code.dataset.language = block.language;
      code.textContent = block.text;
      pre.append(code);
      fragment.append(pre);
    } else if (block.type === "rule") {
      fragment.append(document.createElement("hr"));
    }
  }
  return fragment;
}
