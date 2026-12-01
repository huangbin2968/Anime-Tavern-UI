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
  const lines = String(source).replace(/\r\n?/g, "\n").split("\n");
  let paragraph = [], list = null, quote = [];
  const flushParagraph = () => {
    if (!paragraph.length) return;
    const p = document.createElement("p");
    paragraph.forEach((line, index) => { if (index) p.append(document.createElement("br")); appendInline(p, line); });
    fragment.append(p); paragraph = [];
  };
  const flushList = () => { if (list) fragment.append(list); list = null; };
  const flushQuote = () => {
    if (!quote.length) return;
    const block = document.createElement("blockquote"); appendInline(block, quote.join("\n")); fragment.append(block); quote = [];
  };
  for (const line of lines) {
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    const item = line.match(/^\s*[-*+]\s+(.+)$/);
    if (!line.trim() || heading || item || line.startsWith(">")) {
      flushParagraph();
      if (!item) flushList();
      if (!line.startsWith(">")) flushQuote();
    }
    if (!line.trim()) continue;
    if (heading) { const h = document.createElement("h" + heading[1].length); appendInline(h, heading[2]); fragment.append(h); }
    else if (item) { if (!list) list = document.createElement("ul"); const li = document.createElement("li"); appendInline(li, item[1]); list.append(li); }
    else if (line.startsWith(">")) quote.push(line.replace(/^>\s?/, ""));
    else paragraph.push(line);
  }
  flushParagraph(); flushList(); flushQuote();
  return fragment;
}
