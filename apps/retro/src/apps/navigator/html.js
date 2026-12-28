/*
  Safe rendering of the offline web pages: pages are plain .htm files on the virtual disk (so anyone can edit them in
  Jotter), cleaned to an allow-list of period tags and attributes before they are shown. No scripts, no event
  attributes, no outside network: links and images resolve inside the virtual disk's /Web and /Pictures folders.
*/

const TAGS = new Set(["a", "b", "i", "u", "s", "em", "strong", "p", "br", "hr", "h1", "h2", "h3", "h4", "ul", "ol", "li", "dl", "dt", "dd",
  "table", "thead", "tbody", "tr", "td", "th", "caption", "img", "font", "center", "div", "span", "pre", "code", "blockquote", "small", "big",
  "sup", "sub", "marquee", "blink", "form", "input", "textarea", "button", "label", "tt", "address", "nobr", "select", "option"]);
const ATTRIBUTES = new Set(["href", "src", "alt", "width", "height", "align", "valign", "border", "cellpadding", "cellspacing", "bgcolor", "color", "size",
  "face", "colspan", "rowspan", "name", "type", "value", "placeholder", "rows", "cols", "direction", "behavior", "scrollamount", "data-form", "title", "class", "maxlength"]);
const DROP_WITH_CONTENT = new Set(["script", "style", "iframe", "object", "embed", "link", "meta", "noscript", "template", "svg", "math"]);

/**
 * Pure function. True if a link or image address points outside the virtual disk or runs code.
 *
 * Examples:
 *   unsafeUrl("javascript:alert(1)") // true
 *   unsafeUrl("https://example.com") // true
 *   unsafeUrl("market.htm")          // false
 *   unsafeUrl("/Pictures/a.png")     // false
 */
export function unsafeUrl(url) {
  return /^\s*([a-z][a-z0-9+.-]*:|\/\/)/i.test(url);
}

/**
 * Query (reads the DOM parser; no side effects). Cleans a page: returns {title, body (safe HTML), bgcolor, text, link}.
 * resolveImage(src) gives a data URL for an image path on the disk, or null.
 */
export function cleanPage(html, resolveImage) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const body = doc.body;
  const out = {title: doc.title || "Untitled", bgcolor: body.getAttribute("bgcolor"), text: body.getAttribute("text"), link: body.getAttribute("link"), background: null};
  const backgroundSrc = body.getAttribute("background");
  if (backgroundSrc && !unsafeUrl(backgroundSrc)) out.background = resolveImage(backgroundSrc);
  const walk = node => {
    for (const child of [...node.children]) {
      const tag = child.tagName.toLowerCase();
      if (DROP_WITH_CONTENT.has(tag)) { child.remove(); continue; }
      if (!TAGS.has(tag)) { child.replaceWith(...child.childNodes); continue; }
      for (const attribute of [...child.attributes]) {
        const name = attribute.name.toLowerCase();
        if (!ATTRIBUTES.has(name) || ((name === "href" || name === "src") && unsafeUrl(attribute.value))) child.removeAttribute(attribute.name);
      }
      if (tag === "img") {
        const data = child.getAttribute("src") ? resolveImage(child.getAttribute("src")) : null;
        if (data) child.setAttribute("src", data); else child.removeAttribute("src");
      }
      if (tag === "font") {
        const style = [child.getAttribute("color") && `color:${child.getAttribute("color")}`, child.getAttribute("face") && `font-family:${child.getAttribute("face")}`,
          child.getAttribute("size") && `font-size:${fontSize(child.getAttribute("size"))}`].filter(Boolean).join(";");
        child.setAttribute("style", style.replace(/[^#a-z0-9 ,.:;%()-]/gi, ""));
      }
      if (["td", "th", "table", "tr"].includes(tag) && child.getAttribute("bgcolor")) child.setAttribute("style", `background:${child.getAttribute("bgcolor").replace(/[^#a-z0-9]/gi, "")}`);
      walk(child);
    }
  };
  walk(body);
  out.body = body.innerHTML;
  return out;
}

/**
 * Pure function. CSS size for a <font size> (1–7, or +n / -n relative to 3).
 *
 * Examples:
 *   fontSize("3")  // "1em"
 *   fontSize("+2") // "1.5em"
 *   fontSize("1")  // "0.63em"
 */
export function fontSize(value) {
  const SIZES = [0.63, 0.82, 1, 1.13, 1.5, 2, 3];
  const n = /^[+-]/.test(value) ? 3 + Number(value) : Number(value);
  return `${SIZES[Math.min(7, Math.max(1, n || 3)) - 1]}em`;
}
