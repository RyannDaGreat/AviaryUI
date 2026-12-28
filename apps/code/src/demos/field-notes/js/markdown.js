// A small Markdown-to-HTML converter, written by hand for this site.
// Supports: # headings, paragraphs, **bold**, *italic*, `code`, [links](url), ![images](src), - and 1. lists,
// > blockquotes, ``` fenced code blocks ```, and --- rules. Raw HTML in the source is escaped, never run.

const SAFE_URL = /^(https?:|mailto:|#|\.{0,2}\/|[\w-]+(\/|\.|#|$))/i;   // relative paths and web links; no "javascript:"

/**
 * Pure function. Escapes the five characters that matter in HTML.
 *
 * @example escapeHtml('<b>"Hi" & bye</b>') // "&lt;b&gt;&quot;Hi&quot; &amp; bye&lt;/b&gt;"
 */
export function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
}

/**
 * Pure function. A URL that is safe to put in href or src, or "#" if it is not.
 *
 * @example safeUrl("img/hero.svg")          // "img/hero.svg"
 * @example safeUrl("javascript:alert(1)")   // "#"
 */
export function safeUrl(url) {
  return SAFE_URL.test(url.trim()) ? url.trim() : "#";
}

/**
 * Pure function. Converts inline Markdown (code, images, links, bold, italic) in one line or paragraph to HTML.
 *
 * @example renderInline("Read **this** and `that`")  // "Read <strong>this</strong> and <code>that</code>"
 * @example renderInline("[home](index.html)")        // '<a href="index.html">home</a>'
 */
export function renderInline(text) {
  const codes = [];
  // code spans first, so nothing inside them is treated as Markdown; \u0000 never occurs in real text
  let html = escapeHtml(text).replace(/`([^`]+)`/g, (_, code) => `\u0000${codes.push(code) - 1}\u0000`);
  html = html
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => `<img src="${safeUrl(src)}" alt="${alt}" loading="lazy">`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => `<a href="${safeUrl(href)}">${label}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^\w*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    .replace(/(^|\W)_([^_\s][^_]*)_(?=\W|$)/g, "$1<em>$2</em>")
    .replace(/ {2}\n/g, "<br>\n");
  return html.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
}

/**
 * Pure function. Turns a heading's text into an id for links like post.html#section.
 *
 * @example slugify("The Weather Is the Boss!") // "the-weather-is-the-boss"
 */
export function slugify(text) {
  return text.toLowerCase().replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-");
}

const BLOCK_START = /^(#{1,6}\s|```|>|\s*([-*+]|\d+\.)\s|(-{3,}|\*{3,})\s*$)/;
const LIST_ITEM = /^\s*([-*+]|\d+\.)\s+(.*)$/;

/**
 * Pure function. Converts a Markdown document to HTML.
 *
 * @param {string} markdown
 * @returns {string} HTML
 *
 * @example markdownToHtml("# Hello\n\nA *short* note.") // '<h1 id="hello">Hello</h1>\n<p>A <em>short</em> note.</p>'
 * @example markdownToHtml("- one\n- two")               // "<ul><li>one</li><li>two</li></ul>"
 */
export function markdownToHtml(markdown) {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
    } else if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const code = [];
      for (i++; i < lines.length && !lines[i].startsWith("```"); i++) code.push(lines[i]);
      i++;   // skip the closing fence
      const cls = lang ? ` class="language-${escapeHtml(lang)}"` : "";
      out.push(`<pre><code${cls}>${escapeHtml(code.join("\n"))}</code></pre>`);
    } else if (/^#{1,6}\s/.test(line)) {
      const level = line.match(/^#+/)[0].length;
      const text = line.slice(level).trim();
      out.push(`<h${level} id="${slugify(text)}">${renderInline(text)}</h${level}>`);
      i++;
    } else if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      out.push("<hr>");
      i++;
    } else if (line.startsWith(">")) {
      const quote = [];
      for (; i < lines.length && lines[i].startsWith(">"); i++) quote.push(lines[i].replace(/^>\s?/, ""));
      out.push(`<blockquote>${markdownToHtml(quote.join("\n"))}</blockquote>`);
    } else if (LIST_ITEM.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items = [];
      for (; i < lines.length && lines[i].trim(); i++) {
        const m = lines[i].match(LIST_ITEM);
        if (m) items.push(m[2]);
        else items[items.length - 1] += " " + lines[i].trim();   // a wrapped line continues the item above
      }
      const tag = ordered ? "ol" : "ul";
      out.push(`<${tag}>${items.map((it) => `<li>${renderInline(it)}</li>`).join("")}</${tag}>`);
    } else {
      const para = [];
      for (; i < lines.length && lines[i].trim() && !BLOCK_START.test(lines[i]); i++) para.push(lines[i]);
      const text = para.join("\n");
      const lone = text.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);   // an image on its own line becomes a figure with a caption
      out.push(lone
        ? `<figure>${renderInline(text)}<figcaption>${escapeHtml(lone[1])}</figcaption></figure>`
        : `<p>${renderInline(text)}</p>`);
    }
  }
  return out.join("\n");
}
