/*
 * Markdown to safe HTML for the Markdown preview: GitHub-flavoured (tables, task lists, strikethrough, autolinks), heading
 * anchors, code blocks coloured by an injected highlighter, workspace images inlined as data: URLs, sanitised by DOMPurify.
 */
import {Marked} from "marked";
import createDOMPurify from "dompurify";
import {dirname} from "../paths.js";
import {assetUrl, resolveReference} from "../preview/assets.js";

/** Heading ids carry this prefix (as GitHub's "user-content-"), so a heading named "title" or "cookie" can never clobber a
 *  document property (DOMPurify would strip such an id); links keep the plain "#slug" and the preview finds the prefixed id. */
export const HEADING_ID_PREFIX = "md-";
const MEDIA_SELECTOR = "img[src], video[src], audio[src], source[src], video[poster]";

const purifier = createDOMPurify(window);  // our own instance: its hooks never touch other users of DOMPurify
let linkContext = null;  // {dir, files} of the render in progress; sanitize() is synchronous, so one render at a time sees it
purifier.addHook("afterSanitizeAttributes", node => {
  if (!linkContext) return;
  if (node.matches?.(MEDIA_SELECTOR)) {
    for (const name of ["src", "poster"]) {
      if (!node.hasAttribute(name)) continue;
      const {url, missing} = assetUrl(linkContext.dir, node.getAttribute(name), linkContext.files);
      if (url) node.setAttribute(name, url);
      if (missing) node.dataset.missing = missing;
    }
  }
  if (node.localName === "a" && node.hasAttribute("href")) {
    const href = node.getAttribute("href");
    if (href.startsWith("#")) return;
    const target = resolveReference(linkContext.dir, href);
    if (target) node.dataset.path = target.path + target.hash;
    else { node.setAttribute("target", "_blank"); node.setAttribute("rel", "noopener noreferrer"); }
  }
});

/**
 * Pure function. Escape text for HTML.
 *
 * @example escapeHtml('<a href="x">&</a>') // "&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;"
 */
export function escapeHtml(text) {
  return text.replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[char]);
}

/**
 * Pure function. A GitHub-style heading slug: lower case, punctuation dropped, spaces to hyphens.
 *
 * @example slugify("Getting Started!") // "getting-started"
 * @example slugify("Café & Crème — v2.0") // "café--crème--v20"
 */
export function slugify(text) {
  return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
}

/**
 * Near-pure function (async: waits for the highlighter; uses the browser's DOM to sanitise). Render Markdown to safe HTML.
 *
 * @param {string} text - Markdown source
 * @param {object} [options]
 * @param {string} [options.path] - The Markdown file's path; relative links and images resolve against its folder
 * @param {Record<string, string | Uint8Array>} [options.files] - Workspace files, for images
 * @param {(code: string, lang: string) => string | Promise<string>} [options.highlight] - Coloured HTML for a code block
 *   (the app passes Monaco's colorize); without it, code is plain escaped text
 * @returns {Promise<string>} HTML. Headings get id="md-<slug>" and an anchor link; workspace links get data-path (the
 *   resolved path, with its #hash); web links open in a new tab; images missing from the workspace get data-missing.
 *
 * @example await renderMarkdown("# Hi\n- [x] done", {path: "/README.md"})
 * // '<h1 id="md-hi"><a class="anchor" href="#hi" aria-label="Link to this section"></a>Hi</h1>\n<ul>\n<li><input checked="" disabled="" type="checkbox"> done</li>\n</ul>\n'
 */
export async function renderMarkdown(text, {path = "/README.md", files = {}, highlight = undefined} = {}) {
  const blocks = [], used = new Map();
  const marked = new Marked({gfm: true, renderer: {
    heading({tokens, depth}) {
      const inner = this.parser.parseInline(tokens);
      const base = slugify(this.parser.parseInline(tokens, this.parser.textRenderer)) || "section";
      const count = used.get(base) ?? 0;
      used.set(base, count + 1);
      const slug = count ? `${base}-${count}` : base;
      return `<h${depth} id="${HEADING_ID_PREFIX}${slug}"><a class="anchor" href="#${slug}" aria-label="Link to this section"></a>${inner}</h${depth}>\n`;
    },
    code({text: code, lang}) {
      const language = (lang ?? "").trim().split(/\s+/)[0];
      blocks.push({code, language});
      return `<pre class="code-block"${language ? ` data-lang="${escapeHtml(language)}"` : ""}><code data-block="${blocks.length - 1}"></code></pre>\n`;
    },
  }});
  let html = marked.parse(text);
  const coloured = await Promise.all(blocks.map(({code, language}) => highlight ? highlight(code, language) : escapeHtml(code)));
  html = html.replace(/<code data-block="(\d+)"><\/code>/g, (match, index) => `<code>${coloured[Number(index)]}</code>`);
  linkContext = {dir: dirname(path), files};
  try { return purifier.sanitize(html); }
  finally { linkContext = null; }
}
