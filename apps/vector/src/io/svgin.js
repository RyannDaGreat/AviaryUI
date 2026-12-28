/**
 * SVG import: SVG text → Penguin Vector nodes. Parses with the browser's DOMParser and walks the tree top-down,
 * carrying the current transform (CTM) to the leaves, so groups never keep a matrix and each leaf decides once how to
 * take its transform (bake it into its geometry, or keep it as `m` when baking would change how it looks).
 *
 * Styles cascade as in a browser: inherited properties from the parent, then presentation attributes, then <style>
 * rules (by specificity and order), then the inline `style` attribute. Anything that cannot be imported is reported in
 * `warnings` (never silently dropped).
 */
import {parse as parseCssColor, formatHex} from "culori";
import {calculate as selectorSpecificity} from "specificity";
import {node, group, NONE, solid, pt} from "../doc/model.js";
import {fromD} from "../doc/pathdata.js";
import {IDENTITY, mul, apply, invert, translate, rotateAbout, decompose, isIdentity, applyMatrix, localBox, nodeBox, transformBox, isEmptyBox, transformSubpaths} from "../doc/geom.js";
import {FONTS, measureText, layoutLine, fontFor, letterSpacing, anchorShift, arcTable} from "../doc/fonts.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const DEFAULT_VIEWPORT = {w: 300, h: 150};  // CSS default size of a replaced element: what browsers give an svg with no size
const PX_PER_UNIT = {"": 1, px: 1, pt: 96 / 72, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6};  // CSS absolute units at 96 px per inch
const MEDIUM_FONT_SIZE = 16;  // CSS "medium": the initial font-size
const EX_PER_EM = 0.5;  // CSS fallback for 1ex when the font's x-height is unknown
const EPS = 1e-6;  // the tolerance geom.applyMatrix uses for "no skew" and "uniform scale"; must match it
const MIN_BOX = 1e-3;  // a zero-height line still needs a box to place its gradient across (as svgout does)
const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/;
const LENGTH = new RegExp(`^\\s*(${NUMBER.source})\\s*([a-zA-Z%]*)\\s*$`);

/** Inherited CSS/SVG properties we read (SVG 1.1 property index). */
const INHERITED = ["color", "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray",
  "stroke-dashoffset", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "marker-start", "marker-mid", "marker-end",
  "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "text-anchor", "visibility"];
/** Non-inherited properties we read. */
const OWN_ONLY = ["opacity", "display", "mix-blend-mode", "clip-path", "mask", "filter", "stop-color", "stop-opacity", "transform"];
const PROPERTIES = [...INHERITED, ...OWN_ONLY];

/** The initial values of the inherited properties (what an SVG with no styling draws with). */
const ROOT_STYLE = Object.freeze({
  color: "black", fill: "black", "fill-opacity": "1", "fill-rule": "nonzero", stroke: "none", "stroke-width": "1",
  "stroke-opacity": "1", "stroke-dasharray": "none", "stroke-dashoffset": "0", "stroke-linecap": "butt",
  "stroke-linejoin": "miter", "stroke-miterlimit": "4", "marker-start": "none", "marker-mid": "none", "marker-end": "none",
  "font-family": "sans-serif", "font-size": "16px", "font-weight": "400", "font-style": "normal", "letter-spacing": "normal",
  "text-anchor": "start", visibility: "visible", fontPx: MEDIUM_FONT_SIZE,
});

/** Elements that never draw by themselves (they are referenced by id, or are metadata). */
const NON_RENDERED = new Set(["defs", "symbol", "clipPath", "mask", "marker", "linearGradient", "radialGradient", "pattern", "filter",
  "style", "title", "desc", "metadata"]);
/** Namespaces of editor bookkeeping elements (Inkscape, Sodipodi, Illustrator, Sketch …): not drawing content. */
const EDITOR_NAMESPACE = /inkscape|sodipodi|adobe|sketch|figma|purl\.org|w3\.org\/1999\/02\/22-rdf|creativecommons/i;
const BLENDS = new Set(["normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light",
  "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity"]);

// ---- Small parsers (pure) ----------------------------------------------------------------------------------------

/**
 * Pure function. A CSS/SVG length in px; NaN when it cannot be read.
 *
 * Args:
 *     value (string|number|null)
 *     percentOf (number): what 100 % is
 *     fontPx (number): the font size for em/ex
 *
 * Returns:
 *     number
 *
 * Examples:
 *     >>> parseLength("12pt")
 *     16
 *     >>> parseLength("50%", 300)
 *     150
 *     >>> parseLength("2em", 0, 10)
 *     20
 */
export function parseLength(value, percentOf = 0, fontPx = MEDIUM_FONT_SIZE) {
  if (value === null || value === undefined) return NaN;
  const m = LENGTH.exec(String(value));
  if (!m) return NaN;
  const v = parseFloat(m[1]), unit = m[2].toLowerCase();
  if (unit === "%") return v / 100 * percentOf;
  if (unit === "em") return v * fontPx;
  if (unit === "ex") return v * fontPx * EX_PER_EM;
  return unit in PX_PER_UNIT ? v * PX_PER_UNIT[unit] : NaN;
}

/**
 * Pure function. A number or percentage as a fraction-or-number ("50%" → 0.5, "0.3" → 0.3); NaN when unreadable.
 *
 * Examples:
 *     >>> parseFraction("25%")
 *     0.25
 *     >>> parseFraction("0.7")
 *     0.7
 */
export function parseFraction(value) {
  const m = LENGTH.exec(String(value ?? ""));
  if (!m || (m[2] && m[2] !== "%")) return NaN;
  return parseFloat(m[1]) / (m[2] === "%" ? 100 : 1);
}

/**
 * Pure function. All numbers in a string (SVG list syntax: spaces and/or commas).
 *
 * Examples:
 *     >>> numbers("10,20 -5e1")
 *     [10, 20, -50]
 */
export function numbers(text) {
  return (String(text ?? "").match(new RegExp(NUMBER.source, "g")) ?? []).map(parseFloat);
}

/**
 * Pure function. An angle in degrees from a number with an optional CSS angle unit.
 *
 * Examples:
 *     >>> angleDeg("0.25turn")
 *     90
 *     >>> angleDeg("30")
 *     30
 */
function angleDeg(text) {
  const m = new RegExp(`(${NUMBER.source})\\s*(deg|rad|grad|turn)?`).exec(text);
  const v = parseFloat(m[1]), unit = m[2];
  return unit === "rad" ? v * 180 / Math.PI : unit === "grad" ? v * 0.9 : unit === "turn" ? v * 360 : v;
}

/**
 * Pure function. An SVG transform list (or CSS transform with px/deg units) as one matrix.
 *
 * Args:
 *     text (string): e.g. "translate(10 20) rotate(45)"
 *
 * Returns:
 *     number[] [a, b, c, d, e, f]
 *
 * Examples:
 *     >>> parseTransform("translate(10, 20) scale(2)")
 *     [2, 0, 0, 2, 10, 20]
 *     >>> parseTransform("rotate(90 10 10)").map(Math.round)
 *     [0, 1, -1, 0, 20, 0]
 */
export function parseTransform(text) {
  let m = IDENTITY;
  const re = /(matrix|translate|translateX|translateY|scale|scaleX|scaleY|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  for (const [, fn, body] of String(text ?? "").matchAll(re)) {
    const args = body.split(/[\s,]+/).filter(Boolean);
    const v = args.map(a => parseFloat(a));
    /** Pure function. Tangent of an angle string (degrees, or with a CSS unit). @example tan("45") // ≈ 1 */
    const tan = a => Math.tan(angleDeg(a) * Math.PI / 180);
    const t = {
      matrix: () => v.slice(0, 6),
      translate: () => translate(v[0], v[1] ?? 0),
      translateX: () => translate(v[0], 0),
      translateY: () => translate(0, v[0]),
      scale: () => [v[0], 0, 0, v[1] ?? v[0], 0, 0],
      scaleX: () => [v[0], 0, 0, 1, 0, 0],
      scaleY: () => [1, 0, 0, v[0], 0, 0],
      rotate: () => rotateAbout(angleDeg(args[0]), v[1] ?? 0, v[2] ?? 0),
      skewX: () => [1, 0, tan(args[0]), 1, 0, 0],
      skewY: () => [1, tan(args[0]), 0, 1, 0, 0],
    }[fn]();
    m = mul(m, t);
  }
  return m;
}

/**
 * Pure function. The viewBox → viewport matrix (SVG preserveAspectRatio rules).
 *
 * Args:
 *     vb (number[]|null): [x, y, w, h] or null (no viewBox: only the viewport offset)
 *     x, y, w, h (number): the viewport
 *     par (string): preserveAspectRatio, e.g. "xMidYMid meet"
 *
 * Returns:
 *     number[]
 *
 * Examples:
 *     >>> viewBoxMatrix([0, 0, 50, 50], 0, 0, 100, 200, "xMidYMid meet")
 *     [2, 0, 0, 2, 0, 50]
 *     >>> viewBoxMatrix([0, 0, 50, 50], 0, 0, 100, 200, "none")
 *     [2, 0, 0, 4, 0, 0]
 */
export function viewBoxMatrix(vb, x, y, w, h, par = "") {
  if (!vb || !(vb[2] > 0) || !(vb[3] > 0)) return translate(x, y);
  const [align = "xMidYMid", meetOrSlice = "meet"] = String(par || "").trim().split(/\s+/).filter(Boolean);
  let sx = w / vb[2], sy = h / vb[3];
  if (align !== "none") sx = sy = meetOrSlice === "slice" ? Math.max(sx, sy) : Math.min(sx, sy);
  /** Pure function. Offset of the scaled viewBox along an axis ("x" or "Y"): half the spare room for Mid, all of it for Max, else 0. @example // align "xMidYMid": free("x", 100, 60) // 20 */
  const free = (axis, size, scaled) => (align.includes(axis + "Mid") ? (size - scaled) / 2 : align.includes(axis + "Max") ? size - scaled : 0);
  const tx = align === "none" ? 0 : free("x", w, vb[2] * sx), ty = align === "none" ? 0 : free("Y", h, vb[3] * sy);
  return [sx, 0, 0, sy, x + tx - vb[0] * sx, y + ty - vb[1] * sy];
}

/**
 * Pure function. Splits text on a separator character outside parentheses and quotes.
 *
 * Examples:
 *     >>> splitTopLevel("a:1; b:url(data:x;y); c:'p;q'", ";")
 *     ["a:1", " b:url(data:x;y)", " c:'p;q'"]
 */
export function splitTopLevel(text, sep) {
  const out = [];
  let depth = 0, quote = null, start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) { if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === sep && depth === 0) { out.push(text.slice(start, i)); start = i + 1; }
  }
  out.push(text.slice(start));
  return out;
}

/**
 * Pure function. CSS declarations ("fill: red; stroke-width: 2") as an object (lower-case names, !important dropped).
 *
 * Examples:
 *     >>> parseDeclarations("fill:red; Stroke-Width: 2 !important")
 *     {fill: "red", "stroke-width": "2"}
 */
export function parseDeclarations(text) {
  const out = {};
  for (const part of splitTopLevel(String(text ?? ""), ";")) {
    const colon = part.indexOf(":");
    if (colon < 0) continue;
    const name = part.slice(0, colon).trim().toLowerCase(), value = part.slice(colon + 1).replace(/!\s*important\s*$/i, "").trim();
    if (name && value) out[name] = value;
  }
  return out;
}

/**
 * Pure function. A style sheet's plain rules as {selector, decls} (one entry per comma-separated selector), and the
 * number of @-rules (media queries, font faces …) that were not read.
 *
 * Examples:
 *     >>> parseStyleSheet(".a, rect { fill: red } @media print { .a { fill: blue } }")
 *     {rules: [{selector: ".a", decls: {fill: "red"}}, {selector: "rect", decls: {fill: "red"}}], skippedAtRules: 1}
 */
export function parseStyleSheet(css) {
  const text = String(css).replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [];
  let skippedAtRules = 0, i = 0;
  while (i < text.length) {
    const open = text.indexOf("{", i);
    if (open < 0) break;
    const prelude = text.slice(i, open).trim();
    let depth = 1, j = open + 1;
    for (; j < text.length && depth > 0; j++) depth += text[j] === "{" ? 1 : text[j] === "}" ? -1 : 0;
    const body = text.slice(open + 1, j - 1);
    if (prelude.startsWith("@")) skippedAtRules++;
    else if (prelude) for (const selector of splitTopLevel(prelude, ",")) rules.push({selector: selector.trim(), decls: parseDeclarations(body)});
    i = j;
  }
  return {rules, skippedAtRules};
}

/**
 * Pure function. The target id and fallback of a `url(#id) fallback` reference, or null.
 *
 * Examples:
 *     >>> urlRef('url("#g1") red')
 *     {id: "g1", fallback: "red"}
 */
export function urlRef(value) {
  const m = /^\s*url\(\s*["']?#([^"')]+)["']?\s*\)\s*(.*)$/.exec(String(value ?? ""));
  return m ? {id: m[1], fallback: m[2].trim() || null} : null;
}

/**
 * Pure function. A CSS colour as {color: "#rrggbb", alpha}, or null when it is not a colour.
 *
 * Args:
 *     value (string): any CSS colour, or currentColor
 *     current (string): what currentColor means here
 *
 * Examples:
 *     >>> parseColor("rgba(255, 0, 0, 0.5)")
 *     {color: "#ff0000", alpha: 0.5}
 *     >>> parseColor("currentColor", "navy")
 *     {color: "#000080", alpha: 1}
 */
export function parseColor(value, current = "black") {
  const v = String(value ?? "").trim();
  if (/^currentcolor$/i.test(v)) return parseColor(current);
  const c = parseCssColor(v);
  return c ? {color: formatHex(c), alpha: c.alpha ?? 1} : null;
}

/**
 * Pure function. A font-weight as a number.
 *
 * Examples:
 *     >>> parseWeight("bold")
 *     700
 *     >>> parseWeight("600")
 *     600
 */
export function parseWeight(value) {
  const KEYWORDS = {normal: 400, bold: 700, bolder: 700, lighter: 300};  // CSS keyword weights (bolder/lighter relative to normal)
  const v = String(value ?? "400").trim().toLowerCase();
  return KEYWORDS[v] ?? (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 400);
}

/** Pure function. The kind of a font family by its name, for mapping to a bundled family. Examples: >>> fontKind("Courier New") → "mono" */
export function fontKind(name) {
  const n = name.toLowerCase();
  if (n === "monospace" || /mono|courier|consol|menlo|code|typewriter/.test(n)) return "mono";
  if (n === "cursive" || /script|brush|hand|comic|pacifico|lobster|dancing|cursive|marker/.test(n)) return "script";
  if (n === "fantasy" || /impact|bebas|oswald|anton|league gothic|condensed|display|poster/.test(n) && !/serif/.test(n)) return "display";
  if (/sans/.test(n)) return "sans";
  if (n === "serif" || /serif|times|georgia|garamond|baskerville|didot|bodoni|cambria|caslon|minion|palatino|book|roman/.test(n)) return "serif";
  return "sans";
}

/**
 * Pure function. The bundled family for a CSS font-family list: an exact (case-insensitive) match, else the first
 * bundled family of the same kind as the first listed family.
 *
 * Returns:
 *     {family: string, exact: boolean}
 *
 * Examples:
 *     >>> mapFamily("'Playfair Display', serif")
 *     {family: "Playfair Display", exact: true}
 *     >>> mapFamily("Georgia, serif")
 *     {family: "Playfair Display", exact: false}
 */
export function mapFamily(list) {
  const names = splitTopLevel(String(list ?? "sans-serif"), ",").map(s => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  for (const name of names) {
    const hit = FONTS.find(f => f.family.toLowerCase() === name.toLowerCase());
    if (hit) return {family: hit.family, exact: true};
  }
  const kind = fontKind(names[0] ?? "sans-serif");
  return {family: (FONTS.find(f => f.kind === kind) ?? FONTS[0]).family, exact: false};
}

/**
 * Pure function. Stroke dash lengths from stroke-dasharray (odd lists repeat, as SVG does; "none" or all zero → []).
 *
 * Examples:
 *     >>> parseDash("5 3 2", 0)
 *     [5, 3, 2, 5, 3, 2]
 *     >>> parseDash("none", 0)
 *     []
 */
export function parseDash(value, diag, fontPx = MEDIUM_FONT_SIZE) {
  if (!value || value === "none") return [];
  const list = splitTopLevel(value.replace(/,/g, " ").trim(), " ").filter(Boolean).map(v => parseLength(v, diag, fontPx));
  if (!list.length || list.some(v => !(v >= 0)) || list.every(v => v === 0)) return [];
  return list.length % 2 ? [...list, ...list] : list;
}

/**
 * Pure function. A rounded rectangle with different x and y corner radii as path data (SVG rect geometry).
 *
 * Examples:
 *     >>> roundedRectD(0, 0, 10, 10, 2, 1).startsWith("M2 0")
 *     true
 */
export function roundedRectD(x, y, w, h, rx, ry) {
  return `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}` +
    `H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`;
}

// ---- Context: lookups, cascade, warnings --------------------------------------------------------------------------

/**
 * Query (reads the parsed XML document). The conversion context: elements by id, sorted style rules, the viewport
 * size for percentages, and a warning collector.
 */
function makeContext(xml) {
  const byId = new Map();
  for (const el of xml.querySelectorAll("[id]")) if (!byId.has(el.getAttribute("id"))) byId.set(el.getAttribute("id"), el);
  const warnings = new Map();
  /** Command. Records a warning, counting repeats of the same message in `warnings`. */
  const warn = message => warnings.set(message, (warnings.get(message) ?? 0) + 1);
  const rules = [];
  for (const styleEl of xml.getElementsByTagNameNS(SVG_NS, "style")) {
    const sheet = parseStyleSheet(styleEl.textContent);
    if (sheet.skippedAtRules) warn(`${sheet.skippedAtRules} @-rule(s) in <style> (media queries, font faces …) were not applied`);
    for (const rule of sheet.rules) {
      if (!CSS.supports(`selector(${rule.selector})`)) { warn(`CSS selector "${rule.selector}" not understood; its rule was skipped`); continue; }
      rules.push({...rule, specificity: selectorSpecificity(rule.selector)[0].specificityArray, order: rules.length});
    }
  }
  /** Pure function. Index of the first specificity component where two rules differ, or -1 when equal. @example cmp({specificity: [0, 1, 0]}, {specificity: [0, 2, 0]}) // 1 */
  const cmp = (a, b) => a.specificity.findIndex((v, i) => v !== b.specificity[i]);
  rules.sort((a, b) => { const i = cmp(a, b); return i < 0 ? a.order - b.order : a.specificity[i] - b.specificity[i]; });
  return {byId, rules, warn, warnings, viewport: {...DEFAULT_VIEWPORT}, useStack: new Set()};
}

/** Pure function. The warning list, repeated messages counted. Examples: >>> warningList(new Map([["x", 2]])) → ["x (×2)"] */
const warningList = map => [...map].map(([message, count]) => (count > 1 ? `${message} (×${count})` : message));

/**
 * Query (reads the element and the context's style rules). The computed style of an element: inherited properties
 * from `parent`, then presentation attributes, matching <style> rules, the inline style. `fontPx` is the resolved font
 * size in px; `color` is resolved so currentColor works below it.
 *
 * Examples:
 *     >>> // computeStyle(<rect fill="red" style="stroke:blue"/>, ROOT_STYLE, ctx).stroke → "blue"
 */
function computeStyle(el, parent, ctx) {
  const own = {};
  for (const p of PROPERTIES) { const v = el.getAttribute(p); if (v !== null) own[p] = v.trim(); }
  for (const rule of ctx.rules) if (el.matches(rule.selector)) Object.assign(own, rule.decls);
  Object.assign(own, parseDeclarations(el.getAttribute("style")));
  if (own.marker) for (const k of ["marker-start", "marker-mid", "marker-end"]) own[k] ??= own.marker;  // CSS shorthand
  const style = {};
  for (const p of INHERITED) style[p] = parent[p];
  for (const [p, v] of Object.entries(own)) style[p] = v === "inherit" ? parent[p] : v;
  const size = parseLength(own["font-size"], parent.fontPx, parent.fontPx);
  if (own["font-size"] !== undefined && own["font-size"] !== "inherit" && !(size >= 0)) ctx.warn(`font-size "${own["font-size"]}" not understood; inherited size used`);
  style.fontPx = size >= 0 ? size : parent.fontPx;
  if (own.color !== undefined) style.color = parseColor(own.color, parent.color)?.color ?? parent.color;
  return style;
}

/** Query (reads the element). The layer-panel name an element carries (editor label, data-name, id), or null. */
function nameOf(el) {
  return el.getAttribute("inkscape:label") ?? el.getAttribute("data-name") ?? el.getAttribute("data-layer") ?? el.getAttribute("id");
}

/** Query (reads the element). The id an element's href / xlink:href points at, or null. */
function hrefId(el) {
  const href = el.getAttribute("href") ?? el.getAttributeNS("http://www.w3.org/1999/xlink", "href") ?? el.getAttribute("xlink:href");
  return href && href.startsWith("#") ? href.slice(1) : null;
}

/** Query (reads the element). A length attribute in px, `fallback` when absent; warns and falls back when unreadable. */
function lengthAttr(el, name, fallback, percentOf, ctx, fontPx = MEDIUM_FONT_SIZE) {
  const raw = el.getAttribute(name);
  if (raw === null || raw.trim() === "" || raw.trim() === "auto") return fallback;
  const v = parseLength(raw, percentOf, fontPx);
  if (Number.isNaN(v)) { ctx.warn(`<${el.localName}> ${name}="${raw}" not understood; ${fallback} used`); return fallback; }
  return v;
}

/** Pure function. The normalised diagonal a percentage stroke width or radius refers to (SVG rule). Examples: >>> diagonal({w: 3, h: 4}) → 3.5355 */
const diagonal = vp => Math.hypot(vp.w, vp.h) / Math.SQRT2;

// ---- Paints --------------------------------------------------------------------------------------------------------

/**
 * Query (reads the gradient elements). A gradient's attributes and stops, following href inheritance (own values
 * first, then the referenced gradient's).
 */
function gradientChain(el, ctx) {
  const names = ["gradientUnits", "gradientTransform", "spreadMethod", "x1", "y1", "x2", "y2", "cx", "cy", "r", "fx", "fy"];
  const out = {stops: null};
  const seen = new Set();
  for (let cur = el; cur && !seen.has(cur); cur = ctx.byId.get(hrefId(cur))) {
    seen.add(cur);
    for (const n of names) if (out[n] === undefined && cur.getAttribute(n) !== null) out[n] = cur.getAttribute(n);
    const stops = [...cur.children].filter(c => c.localName === "stop");
    if (!out.stops && stops.length) out.stops = stops;
  }
  out.stops ??= [];
  return out;
}

/**
 * Query (reads the stop elements). Model stops: offsets clamped to 0..1 and never decreasing (SVG rule), colours with
 * stop-opacity and the paint's opacity folded into alpha.
 */
function gradientStops(stopEls, gradEl, opacity, ctx) {
  const gradStyle = computeStyle(gradEl, ROOT_STYLE, ctx);
  let last = 0;
  return stopEls.map(s => {
    const st = computeStyle(s, gradStyle, ctx);
    const offset = Math.max(last, Math.min(1, Math.max(0, parseFraction(s.getAttribute("offset") ?? "0") || 0)));
    last = offset;
    const c = parseColor(st["stop-color"] ?? "black", st.color);
    if (!c) ctx.warn(`Gradient stop colour "${st["stop-color"]}" not understood; black used`);
    const so = parseFraction(st["stop-opacity"] ?? "1");
    return {offset, color: c?.color ?? "#000000", alpha: (c?.alpha ?? 1) * (Number.isNaN(so) ? 1 : so) * opacity};
  });
}

/**
 * Query (reads the gradient elements). A linear/radial gradient element as a model paint in fractions of `box`
 * (the node's local box). Both gradientUnits are handled; gradientTransform is folded into the end points (exact for
 * translate/scale/rotate in a square box, best effort otherwise).
 */
function gradientPaint(el, box, opacity, ctx) {
  const a = gradientChain(el, ctx);
  const stops = gradientStops(a.stops, el, opacity, ctx);
  if (!stops.length) return NONE;
  if (stops.length === 1) return solid(stops[0].color, stops[0].alpha);
  if (a.spreadMethod && a.spreadMethod !== "pad") ctx.warn(`Gradient spreadMethod="${a.spreadMethod}" drawn as "pad"`);
  const user = a.gradientUnits === "userSpaceOnUse";
  const bw = Math.max(box.x2 - box.x1, MIN_BOX), bh = Math.max(box.y2 - box.y1, MIN_BOX);
  const toFraction = user ? [1 / bw, 0, 0, 1 / bh, -box.x1 / bw, -box.y1 / bh] : IDENTITY;
  const F = mul(toFraction, a.gradientTransform ? parseTransform(a.gradientTransform) : IDENTITY);
  const vp = ctx.viewport;
  /** Pure function. A gradient coordinate in userSpaceOnUse units (a length) or objectBoundingBox units (a fraction). @example // box units: coord("50%", "0") // 0.5 */
  const coord = (v, fallback, percentOf) => {
    const raw = v ?? fallback;
    return user ? parseLength(raw, percentOf) : parseFraction(raw);
  };
  if (el.localName === "linearGradient") {
    const p1 = apply(F, coord(a.x1, "0%", vp.w), coord(a.y1, "0%", vp.h)), p2 = apply(F, coord(a.x2, "100%", vp.w), coord(a.y2, "0%", vp.h));
    return {type: "linear", stops, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y};
  }
  const cx = coord(a.cx, "50%", vp.w), cy = coord(a.cy, "50%", vp.h);
  const c = apply(F, cx, cy), f = apply(F, coord(a.fx, a.cx ?? "50%", vp.w), coord(a.fy, a.cy ?? "50%", vp.h));
  const r = coord(a.r, "50%", diagonal(vp)) * Math.sqrt(Math.abs(F[0] * F[3] - F[1] * F[2]));
  return {type: "radial", stops, cx: c.x, cy: c.y, r, fx: f.x, fy: f.y};
}

/**
 * Query (reads referenced paint servers). The model paint for a fill or stroke value.
 *
 * Args:
 *     style (object): computed style
 *     which (string): "fill" | "stroke"
 *     boxOf (() => box): the node's local box (computed only for gradients)
 */
function paintOf(style, which, boxOf, ctx) {
  const value = String(style[which] ?? "none").trim();
  const op = parseFraction(style[which + "-opacity"] ?? "1");
  const opacity = Number.isNaN(op) ? 1 : Math.min(1, Math.max(0, op));
  if (value === "none" || value === "transparent") return NONE;
  const ref = urlRef(value);
  if (ref) {
    const target = ctx.byId.get(ref.id);
    if (target && (target.localName === "linearGradient" || target.localName === "radialGradient")) {
      const box = boxOf();
      return gradientPaint(target, isEmptyBox(box) ? {x1: 0, y1: 0, x2: 1, y2: 1} : box, opacity, ctx);
    }
    ctx.warn(target ? `<${target.localName}> ${which} not supported; ${ref.fallback ? "fallback colour" : "none"} used` : `${which} points at missing #${ref.id}; ${ref.fallback ? "fallback colour" : "none"} used`);
    if (!ref.fallback || ref.fallback === "none") return NONE;
    return paintOf({...style, [which]: ref.fallback}, which, boxOf, ctx);
  }
  const c = parseColor(value, style.color);
  if (!c) { ctx.warn(`${which} "${value}" not understood; none used`); return NONE; }
  return solid(c.color, c.alpha * opacity);
}

// ---- Effects: markers, filters, opacity -------------------------------------------------------------------------

/**
 * Query (reads the marker element). The model marker kind for a marker-start/end value: the marker's first shape
 * decides (circle → circle, square rect → square, thin rect → bar, filled path → arrow, unfilled path → open).
 */
function markerKind(value, ctx) {
  const ref = urlRef(value);
  if (!ref) return "none";
  const m = ctx.byId.get(ref.id);
  if (!m || m.localName !== "marker") { ctx.warn(`marker points at missing #${ref.id}; dropped`); return "none"; }
  const shape = m.querySelector("path, polygon, polyline, line, circle, ellipse, rect");
  if (!shape) { ctx.warn(`marker #${ref.id} has no shape we recognise; dropped`); return "none"; }
  const BAR_RATIO = 2;  // a rect at least this many times taller than wide reads as a bar, otherwise as a square
  const tag = shape.localName;
  if (tag === "circle" || tag === "ellipse") return "circle";
  if (tag === "rect") {
    const w = parseLength(shape.getAttribute("width")), h = parseLength(shape.getAttribute("height"));
    return Math.max(w, h) >= BAR_RATIO * Math.min(w, h) ? "bar" : "square";
  }
  if (tag === "line" || tag === "polyline") return "open";
  const style = computeStyle(shape, computeStyle(m, ROOT_STYLE, ctx), ctx);
  return style.fill === "none" ? "open" : "arrow";
}

/**
 * Query (reads the filter element). The model blur / shadow for a filter value: <feGaussianBlur> → blur,
 * <feDropShadow> → shadow (both together as svgout writes them); CSS blur()/drop-shadow() too. Others warn.
 *
 * Returns:
 *     {blur?: number, shadow?: {x, y, blur, color, alpha}}
 */
function effectsOf(style, ctx) {
  const value = String(style.filter ?? "none").trim();
  if (value === "none") return {};
  const ref = urlRef(value);
  if (!ref) {
    const blur = /^blur\(([^)]*)\)$/.exec(value);
    if (blur) return {blur: parseLength(blur[1])};
    ctx.warn(`CSS filter "${value}" not supported; dropped`);
    return {};
  }
  const f = ctx.byId.get(ref.id);
  if (!f || f.localName !== "filter") { ctx.warn(`filter points at missing #${ref.id}; dropped`); return {}; }
  const prims = [...f.children];
  const kinds = prims.map(p => p.localName);
  const ok = kinds.length > 0 && kinds.every(k => k === "feGaussianBlur" || k === "feDropShadow") && kinds.filter(k => k === "feGaussianBlur").length <= 1 && kinds.filter(k => k === "feDropShadow").length <= 1;
  if (!ok) { ctx.warn(`filter #${ref.id} (${kinds.join(", ") || "empty"}) not supported; dropped (only blur and drop shadow import)`); return {}; }
  const out = {};
  const blurEl = prims.find(p => p.localName === "feGaussianBlur"), shadowEl = prims.find(p => p.localName === "feDropShadow");
  if (blurEl) out.blur = numbers(blurEl.getAttribute("stdDeviation"))[0] ?? 0;
  if (shadowEl) {
    const st = computeStyle(shadowEl, ROOT_STYLE, ctx);
    const c = parseColor(shadowEl.getAttribute("flood-color") ?? st["flood-color"] ?? "black", st.color) ?? {color: "#000000", alpha: 1};
    const fo = parseFraction(shadowEl.getAttribute("flood-opacity") ?? "1");
    const std = numbers(shadowEl.getAttribute("stdDeviation") ?? "2")[0];  // SVG default stdDeviation of feDropShadow is 2
    out.shadow = {x: parseFloat(shadowEl.getAttribute("dx") ?? "2"), y: parseFloat(shadowEl.getAttribute("dy") ?? "2"),  // SVG defaults dx = dy = 2
      blur: std * 2, color: c.color, alpha: c.alpha * (Number.isNaN(fo) ? 1 : fo)};
  }
  return out;
}

/** Query (reads the style only). Opacity 0..1 from the computed style. Examples: >>> // opacityOf({opacity: "50%"}) → 0.5 */
function opacityOf(style) {
  const v = parseFraction(style.opacity ?? "1");
  return Number.isNaN(v) ? 1 : Math.min(1, Math.max(0, v));
}

/** Query (warns on unknown modes). The model blend mode from mix-blend-mode. */
function blendOf(style, ctx) {
  const v = String(style["mix-blend-mode"] ?? "normal").trim();
  if (BLENDS.has(v)) return v;
  ctx.warn(`mix-blend-mode "${v}" not supported; normal used`);
  return "normal";
}

/**
 * Pure function. Scales a node's stroke width, dashes and effects by s (after its geometry was scaled by s).
 *
 * Examples:
 *     >>> scaleStyle({strokeWidth: 2, dash: [4, 2]}, 3)
 *     {strokeWidth: 6, dash: [12, 6]}
 */
export function scaleStyle(n, s) {
  if (s === 1) return n;
  const out = {...n};
  if (n.strokeWidth !== undefined) out.strokeWidth = n.strokeWidth * s;
  if (n.dash) out.dash = n.dash.map(v => v * s);
  if (n.blur) out.blur = n.blur * s;
  if (n.shadow) out.shadow = {...n.shadow, x: n.shadow.x * s, y: n.shadow.y * s, blur: n.shadow.blur * s};
  return out;
}

/**
 * Pure function. Puts a leaf node (in its element's own coordinates) under the matrix M. A positive uniform scale
 * (with rotation for live shapes and text, and for paths whose look does not depend on their box) is baked into the
 * geometry with the stroke scaled to match; anything else is kept as the node's matrix so it looks exactly the same.
 *
 * Examples:
 *     >>> placeLeaf({type: "rect", x: 0, y: 0, w: 10, h: 10, r: 0, strokeWidth: 1}, [2, 0, 0, 2, 5, 5])
 *     {type: "rect", x: 0, y: 0, w: 20, h: 20, r: 0, strokeWidth: 2, m: [1, 0, 0, 1, 5, 5]}
 *     >>> placeLeaf({type: "path", subpaths: [], strokeWidth: 1}, [1, 0, 0, 3, 0, 0]).m
 *     [1, 0, 0, 3, 0, 0]
 */
export function placeLeaf(n, M) {
  if (isIdentity(M)) return n;
  const d = decompose(M);
  const similar = Math.abs(d.skew) < EPS && Math.abs(d.sx - d.sy) < EPS && d.sy > 0;
  /** Pure function. Whether a paint is a gradient (its geometry is relative to the node's box). @example boxPaint({type: "linear"}) // true; boxPaint({type: "solid"}) // false */
  const boxPaint = p => p && (p.type === "linear" || p.type === "radial");
  const rotationFree = Math.abs(d.rotation) < EPS;
  const pathBakes = n.type === "path" && (rotationFree || (!boxPaint(n.fill) && !boxPaint(n.stroke) && !n.shadow));
  if (similar && (pathBakes || ["rect", "ellipse", "text"].includes(n.type))) return foldTranslation(scaleStyle(applyMatrix(n, M), d.sx));
  return {...n, m: M};
}

/**
 * Pure function. Moves a pure-translation matrix of a rect, ellipse or point text into its coordinates (imported
 * shapes then read x/y like hand-made ones). Other nodes return unchanged.
 *
 * Examples:
 *     >>> foldTranslation({type: "rect", x: 1, y: 2, w: 3, h: 4, r: 0, m: [1, 0, 0, 1, 10, 20]})
 *     {type: "rect", x: 11, y: 22, w: 3, h: 4, r: 0, m: undefined}
 */
export function foldTranslation(n) {
  const m = n.m;
  if (!m || Math.abs(m[0] - 1) > EPS || Math.abs(m[1]) > EPS || Math.abs(m[2]) > EPS || Math.abs(m[3] - 1) > EPS) return n;
  const [tx, ty] = [m[4], m[5]];
  if (n.type === "rect" || (n.type === "text" && !n.onPath)) return {...n, x: n.x + tx, y: n.y + ty, m: undefined};
  if (n.type === "ellipse") return {...n, cx: n.cx + tx, cy: n.cy + ty, m: undefined};
  return n;
}

/**
 * Pure function. Folds a group whose only child is an unnamed clip group into one clip group carrying the outer
 * group's effects (the shape svgout writes for a clip group: effects outside, clip inside). Others return unchanged.
 *
 * Examples:
 *     >>> // mergeClipWrapper(group([clipGroup], {opacity: 0.5})) → clipGroup with opacity 0.5
 */
function mergeClipWrapper(n) {
  const kid = n.children?.length === 1 ? n.children[0] : null;
  if (!kid || n.clip || kid.type !== "group" || !kid.clip || kid.name !== "Group") return n;
  const plain = (kid.opacity ?? 1) === 1 && (kid.blend ?? "normal") === "normal" && !kid.shadow && !kid.blur && kid.visible !== false;
  return plain ? {...kid, opacity: n.opacity, shadow: n.shadow, blur: n.blur, name: n.name} : n;
}

// ---- Element converters ----------------------------------------------------------------------------------------

/**
 * Query (reads the element). A basic shape element as an unplaced model node in its own coordinates, or null when
 * SVG would not draw it (zero size).
 */
function shapeNode(el, style, ctx) {
  const vp = ctx.viewport, f = style.fontPx;
  /** Query (reads the element; warns through ctx on an unreadable value). A length attribute of the element in px. */
  const L = (name, fallback = 0, of = vp.w) => lengthAttr(el, name, fallback, of, ctx, f);
  switch (el.localName) {
    case "rect": {
      const w = L("width", 0), h = L("height", 0, vp.h);
      if (!(w > 0 && h > 0)) return null;
      let rx = L("rx", NaN), ry = L("ry", NaN, vp.h);
      if (Number.isNaN(rx)) rx = Number.isNaN(ry) ? 0 : ry;
      if (Number.isNaN(ry)) ry = rx;
      rx = Math.min(Math.max(rx, 0), w / 2); ry = Math.min(Math.max(ry, 0), h / 2);  // SVG clamps each radius to half its side
      const x = L("x"), y = L("y", 0, vp.h);
      if (Math.abs(rx - ry) < EPS) return node("rect", {x, y, w, h, r: rx});
      return node("path", {subpaths: fromD(roundedRectD(x, y, w, h, rx, ry)), name: "Rectangle"});
    }
    case "circle": {
      const r = L("r", 0, diagonal(vp));
      return r > 0 ? node("ellipse", {cx: L("cx"), cy: L("cy", 0, vp.h), rx: r, ry: r}) : null;
    }
    case "ellipse": {
      let rx = L("rx", NaN), ry = L("ry", NaN, vp.h);
      if (Number.isNaN(rx)) rx = ry;
      if (Number.isNaN(ry)) ry = rx;
      return rx > 0 && ry > 0 ? node("ellipse", {cx: L("cx"), cy: L("cy", 0, vp.h), rx, ry}) : null;
    }
    case "line":
      return node("path", {name: "Line", subpaths: [{closed: false, pts: [pt(L("x1"), L("y1", 0, vp.h)), pt(L("x2"), L("y2", 0, vp.h))]}]});
    case "polyline":
    case "polygon": {
      const v = numbers(el.getAttribute("points"));
      const pts = [];
      for (let i = 0; i + 1 < v.length; i += 2) pts.push(pt(v[i], v[i + 1]));
      if (pts.length < 2) return null;
      return node("path", {name: el.localName === "polygon" ? "Polygon" : "Polyline", subpaths: [{closed: el.localName === "polygon", pts}]});
    }
    case "path": {
      const subpaths = fromD(el.getAttribute("d") ?? "");
      return subpaths.length ? node("path", {subpaths}) : null;
    }
  }
  throw new Error(`shapeNode: unexpected <${el.localName}>`);
}

/**
 * Query (reads referenced paints and markers). Applies a computed style's paint and stroke properties to an unplaced
 * leaf node (gradients are measured against the node's own box).
 */
function paintLeaf(n, style, ctx) {
  let box = null;
  /** Query (reads font data; caches the node's local box in `box` on first call). */
  const boxOf = () => (box ??= localBox(n, measureText));
  const out = {...n, fill: paintOf(style, "fill", boxOf, ctx), stroke: paintOf(style, "stroke", boxOf, ctx)};
  const f = style.fontPx, diag = diagonal(ctx.viewport);
  const sw = parseLength(style["stroke-width"], diag, f);
  out.strokeWidth = sw >= 0 ? sw : 1;
  out.dash = parseDash(style["stroke-dasharray"], diag, f);
  if (out.dash.length && parseLength(style["stroke-dashoffset"], diag, f)) ctx.warn("stroke-dashoffset not supported; dashes start at 0");
  const cap = style["stroke-linecap"], join = style["stroke-linejoin"];
  out.cap = ["butt", "round", "square"].includes(cap) ? cap : "butt";
  out.join = ["round", "bevel"].includes(join) ? join : "miter";
  const miter = parseFloat(style["stroke-miterlimit"]);
  out.miter = miter >= 1 ? miter : 4;
  if (n.type === "path") {
    out.fillRule = style["fill-rule"] === "evenodd" ? "evenodd" : "nonzero";
    out.markerStart = markerKind(style["marker-start"], ctx);
    out.markerEnd = markerKind(style["marker-end"], ctx);
    if (urlRef(style["marker-mid"])) ctx.warn("marker-mid not supported; dropped");
  }
  if (style.visibility === "hidden" || style.visibility === "collapse") out.visible = false;
  return out;
}

/** Query (reads the element). True when an element or an ancestor has xml:space="preserve". */
function preservesSpace(el) {
  for (let e = el; e && e.getAttribute; e = e.parentNode) {
    const v = e.getAttribute("xml:space");
    if (v) return v === "preserve";
  }
  return false;
}

/**
 * Query (reads the text element). The text runs of a <text>: each character-data piece with its computed style and
 * the positioning (x/y/dx/dy, first value of each) that starts at it.
 */
function textRuns(el, style, ctx) {
  const runs = [];
  let pending = {};
  /** Command. Collects the text runs of an element and its tspans into `runs` and the pending positions (warns on unsupported features). */
  const go = (e, st) => {
    const vp = ctx.viewport;
    for (const [k, of] of [["x", vp.w], ["y", vp.h], ["dx", vp.w], ["dy", vp.h]]) {
      const raw = e.getAttribute(k);
      if (raw === null || !raw.trim()) continue;
      const first = splitTopLevel(raw.replace(/,/g, " ").trim(), " ").filter(Boolean);
      if (first.length > 1) ctx.warn(`<${e.localName}> with per-character ${k} positions: only the first is used`);
      pending[k] = parseLength(first[0], of, st.fontPx);
    }
    if (e.getAttribute("rotate")) ctx.warn("per-character rotate on text not supported; ignored");
    for (const child of e.childNodes) {
      if (child.nodeType === 3 || child.nodeType === 4) { runs.push({text: child.data, style: st, pos: pending}); pending = {}; }
      else if (child.nodeType === 1) {
        if (child.localName === "tspan" || child.localName === "a") go(child, computeStyle(child, st, ctx));
        else if (!["title", "desc"].includes(child.localName)) ctx.warn(`<${child.localName}> inside <text> not supported; skipped`);
      }
    }
  };
  go(el, style);
  // White space: newlines and tabs are spaces; unless preserved, runs of spaces collapse and the ends are trimmed.
  const preserve = preservesSpace(el);
  let lastSpace = true;
  for (const r of runs) {
    r.text = r.text.replace(/[\n\r\t]/g, " ");
    if (preserve) continue;
    r.text = r.text.replace(/ +/g, " ");
    if (lastSpace && r.text.startsWith(" ")) r.text = r.text.slice(1);
    if (r.text) lastSpace = r.text.endsWith(" ");
  }
  if (!preserve) for (let i = runs.length - 1; i >= 0; i--) { if (!runs[i].text) continue; runs[i].text = runs[i].text.replace(/ $/, ""); break; }
  return runs;
}

/** Query (warns on font replacements). The model text properties for a computed style. */
function textProps(style, ctx) {
  const fam = mapFamily(style["font-family"]);
  if (!fam.exact) ctx.warn(`font "${style["font-family"]}" replaced by bundled "${fam.family}"`);
  const size = style.fontPx;
  const ls = style["letter-spacing"] === "normal" ? 0 : parseLength(style["letter-spacing"], size, size);
  const anchor = style["text-anchor"];
  return {font: fam.family, size, weight: parseWeight(style["font-weight"]), italic: /italic|oblique/.test(style["font-style"] ?? ""),
    spacing: size > 0 && ls ? ls * 1000 / size : 0, align: ["middle", "end"].includes(anchor) ? anchor : "start"};
}

/** Pure function. A key equal for runs that can share one text node. Examples: >>> // runKey(style) → '…' */
function runKey(st) {
  return JSON.stringify(["fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "font-family", "font-weight", "font-style", "letter-spacing", "visibility"].map(k => st[k] ?? null).concat(st.fontPx));
}

/**
 * Query (reads fonts for widths). A <text> as unplaced text nodes with their styles: runs are laid out in chunks
 * (a chunk starts at each absolute or relative position), same-style runs in a chunk join, and lines with the same
 * style, x and alignment at an even step join into one multi-line node.
 *
 * Returns:
 *     [{node, style}]
 */
function textItems(el, style, ctx) {
  const runs = textRuns(el, style, ctx);
  const chunks = [];
  let pen = {x: 0, y: 0}, pending = {}, chunk = null;
  /** Query (reads font data). The width in px of a text in a run style. */
  const width = (st, txt) => { const p = textProps(st, ctx); const n = {...p, text: txt}; return layoutLine(fontFor(n), txt, p.size, letterSpacing(n)).width; };
  /** Command. Ends the current chunk: moves the pen to the end of its text. */
  const close = () => {
    if (!chunk) return;
    const total = chunk.runs.reduce((s, r) => s + r.w, 0);
    pen = {x: chunk.x + anchorShift(textProps(chunk.runs[0].style, ctx).align, total) + total, y: chunk.y};
  };
  for (const r of runs) {
    Object.assign(pending, r.pos);
    if (!r.text) continue;
    if (!chunk || Object.keys(pending).length) {
      close();
      const x = (pending.x ?? pen.x) + (pending.dx ?? 0), y = (pending.y ?? pen.y) + (pending.dy ?? 0);
      chunk = {x, y, runs: []};
      chunks.push(chunk);
      pending = {};
    }
    const last = chunk.runs[chunk.runs.length - 1];
    if (last && runKey(last.style) === runKey(r.style)) { last.text += r.text; last.w = width(last.style, last.text); }
    else chunk.runs.push({text: r.text, style: r.style, w: width(r.style, r.text)});
  }
  const items = [];
  for (const c of chunks) {
    if (c.runs.length === 1) { items.push({x: c.x, y: c.y, ...c.runs[0], props: textProps(c.runs[0].style, ctx)}); continue; }
    const total = c.runs.reduce((s, r) => s + r.w, 0);
    let x = c.x + anchorShift(textProps(c.runs[0].style, ctx).align, total);
    for (const r of c.runs) { items.push({x, y: c.y, ...r, inline: true, props: {...textProps(r.style, ctx), align: "start"}}); x += r.w; }
  }
  // Join lines: same style, x and alignment, each line one even step below the previous.
  const merged = [];
  for (const it of items) {
    const prev = merged[merged.length - 1];
    const step = prev ? it.y - prev.lastY : 0;
    if (prev && !prev.inline && !it.inline && runKey(prev.style) === runKey(it.style) && Math.abs(prev.x - it.x) < EPS &&
        prev.props.align === it.props.align && step > 0 && (prev.step === undefined || Math.abs(prev.step - step) < EPS)) {
      prev.text += "\n" + it.text; prev.step = step; prev.lastY = it.y;
    } else merged.push({...it, lastY: it.y});
  }
  return merged.map(it => ({
    style: it.style,
    node: node("text", {x: it.x, y: it.y, text: it.text, ...it.props, leading: it.step && it.props.size > 0 ? it.step / it.props.size : 1.2,
      name: it.text.split("\n")[0].slice(0, 24) || "Text"}),
  }));
}

/** Query (reads the textPath and its guide). A <text> holding a <textPath> as one unplaced text-on-path node. */
function textPathItem(el, tp, style, ctx) {
  const tpStyle = computeStyle(tp, style, ctx);
  const id = hrefId(tp), guide = id && ctx.byId.get(id);
  if (!guide || guide.localName !== "path") { ctx.warn(`<textPath> points at ${guide ? "a <" + guide.localName + ">" : "missing #" + id}; skipped (only <path> guides import)`); return null; }
  const subpaths = transformSubpaths(fromD(guide.getAttribute("d") ?? ""), parseTransform(guide.getAttribute("transform")));
  const outside = [...el.childNodes].filter(c => c !== tp && (c.nodeType === 3 ? c.data.trim() : c.nodeType === 1 && !["title", "desc"].includes(c.localName)));
  if (outside.length) ctx.warn("text outside <textPath> in the same <text> not imported");
  const preserve = preservesSpace(tp);
  let content = tp.textContent.replace(/[\n\r\t]/g, " ");
  if (!preserve) content = content.replace(/ +/g, " ").trim();
  const so = tp.getAttribute("startOffset") ?? "0";
  const offset = so.trim().endsWith("%") ? parseFloat(so) : (() => { const len = arcTable(subpaths).length; return len > 0 ? parseLength(so) / len * 100 : 0; })();
  const props = textProps(tpStyle, ctx);
  return {style: tpStyle, node: node("text", {x: 0, y: 0, text: content, ...props, leading: 1.2, onPath: {subpaths, offset}, name: content.slice(0, 24) || "Text"})};
}

/**
 * Query (reads the clipPath). The clip shape of a clip-path value in the referencing element's user space (`ctm`),
 * as one node (a group when the clipPath has several shapes), or null with a warning.
 *
 * Args:
 *     bboxOf (() => box): the referencing element's box in its user space, for clipPathUnits="objectBoundingBox"
 */
function clipNode(value, ctm, bboxOf, ctx) {
  const ref = urlRef(value);
  if (!ref) { if (value && value !== "none") ctx.warn(`clip-path "${value}" not supported; not clipped`); return null; }
  const cp = ctx.byId.get(ref.id);
  if (!cp || cp.localName !== "clipPath") { ctx.warn(`clip-path points at missing #${ref.id}; not clipped`); return null; }
  let m = mul(ctm, parseTransform(cp.getAttribute("transform")));
  if (cp.getAttribute("clipPathUnits") === "objectBoundingBox") {
    const b = bboxOf();
    m = mul(m, [b.x2 - b.x1, 0, 0, b.y2 - b.y1, b.x1, b.y1]);
  }
  const style = computeStyle(cp, ROOT_STYLE, ctx);
  const kids = convertChildren(cp, ctx, style, m).map(k => ({...k, fill: k.type === "group" ? k.fill : solid("#000000"), stroke: NONE}));
  if (!kids.length) { ctx.warn(`clipPath #${ref.id} has no shapes we can import; not clipped`); return null; }
  return kids.length === 1 ? {...kids[0], name: "Clip"} : group(kids, {name: "Clip"});
}

/**
 * Query (reads the element tree). Converts an element and its subtree under the matrix `ctm`, or null when it draws
 * nothing. Leaves get paint, effects and placement; containers get effects only (their children are placed).
 */
function convertElement(el, ctx, parentStyle, ctm) {
  if (el.namespaceURI !== SVG_NS) {
    if (!EDITOR_NAMESPACE.test(el.namespaceURI ?? "")) ctx.warn(`<${el.tagName}> (not SVG) skipped`);
    return null;
  }
  const tag = el.localName;
  if (NON_RENDERED.has(tag)) return null;
  if (!CONVERTERS[tag]) { ctx.warn(`<${tag}> not supported; skipped`); return null; }
  const style = computeStyle(el, parentStyle, ctx);
  const local = style.transform && style.transform !== "none" ? mul(ctm, parseTransform(style.transform)) : ctm;
  const made = CONVERTERS[tag](el, style, ctx, local);
  if (!made) return null;
  if (style.mask && style.mask !== "none") ctx.warn(`mask on <${tag}> not supported; drawn unmasked`);
  const name = nameOf(el);
  const effects = effectsOf(style, ctx);
  let n;
  if (made.leaf) {
    n = paintLeaf(made.node, made.paintStyle ?? style, ctx);
    n = {...n, opacity: opacityOf(style), ...effects};
    const unplaced = n;
    n = placeLeaf(n, local);
    const clip = style["clip-path"] && style["clip-path"] !== "none" ? clipNode(style["clip-path"], local, () => localBox(unplaced, measureText), ctx) : null;
    if (clip) n = group([clip, n], {clip: true, name: name ?? n.name});
  } else {
    n = {...made.node, opacity: opacityOf(style)};
    if (effects.blur) n.blur = effects.blur * Math.sqrt(Math.abs(local[0] * local[3] - local[1] * local[2]));
    if (effects.shadow) {
      const s = effects.shadow, k = Math.sqrt(Math.abs(local[0] * local[3] - local[1] * local[2]));
      n.shadow = {...s, x: local[0] * s.x + local[2] * s.y, y: local[1] * s.x + local[3] * s.y, blur: s.blur * k};
    }
    if (style["clip-path"] && style["clip-path"] !== "none") {
      const content = n;
      const clip = clipNode(style["clip-path"], local, () => transformBox(nodeBox(content, measureText), invert(local)), ctx);
      if (clip) n = content.clip ? group([clip, content], {clip: true}) : {...content, children: [clip, ...content.children], clip: true};
    }
    n = mergeClipWrapper(n);
  }
  n.blend = blendOf(style, ctx);
  if (name) n.name = name;
  if (style.display === "none") n.visible = false;
  return n;
}

/** Query (reads the element tree). The converted children of an element, nulls dropped. */
function convertChildren(el, ctx, style, ctm) {
  return [...el.children].map(c => convertElement(c, ctx, style, ctm)).filter(Boolean);
}

/** Query (reads the element tree). A nested <svg> / <symbol>: its children under its viewport and viewBox. */
function viewportChildren(el, style, ctx, ctm, w, h, x = 0, y = 0) {
  const vb = numbers(el.getAttribute("viewBox"));
  const m = mul(ctm, viewBoxMatrix(vb.length === 4 ? vb : null, x, y, w, h, el.getAttribute("preserveAspectRatio")));
  return convertChildren(el, ctx, style, m);
}

/**
 * Converters by tag: (el, style, ctx, ctm) → {node, leaf, paintStyle?} | null. Leaves return nodes in their own
 * coordinates; containers return groups whose children are already placed under ctm.
 */
const CONVERTERS = {
  g: (el, style, ctx, ctm) => ({node: group(convertChildren(el, ctx, style, ctm)), leaf: false}),
  a: (el, style, ctx, ctm) => ({node: group(convertChildren(el, ctx, style, ctm), {name: "Link"}), leaf: false}),
  switch: (el, style, ctx, ctm) => {
    const first = [...el.children].find(c => c.namespaceURI === SVG_NS);
    const kid = first ? convertElement(first, ctx, style, ctm) : null;
    return {node: group(kid ? [kid] : []), leaf: false};
  },
  svg: (el, style, ctx, ctm) => {
    const vp = ctx.viewport;
    /** Query (reads the element; warns through ctx on an unreadable value). A length attribute of the element in px. */
    const L = (name, fallback, of) => lengthAttr(el, name, fallback, of, ctx);
    return {node: group(viewportChildren(el, style, ctx, ctm, L("width", vp.w, vp.w), L("height", vp.h, vp.h), L("x", 0, vp.w), L("y", 0, vp.h)), {name: "SVG"}), leaf: false};
  },
  use: (el, style, ctx, ctm) => {
    const id = hrefId(el), target = id && ctx.byId.get(id);
    if (!target) { ctx.warn(`<use> points at missing #${id}; skipped`); return null; }
    if (ctx.useStack.has(target)) { ctx.warn(`<use> reference cycle at #${id}; skipped`); return null; }
    const vp = ctx.viewport;
    const m = mul(ctm, translate(lengthAttr(el, "x", 0, vp.w, ctx), lengthAttr(el, "y", 0, vp.h, ctx)));
    ctx.useStack.add(target);
    let kids;
    if (target.localName === "symbol") {
      const w = lengthAttr(el, "width", lengthAttr(target, "width", vp.w, vp.w, ctx), vp.w, ctx);
      const h = lengthAttr(el, "height", lengthAttr(target, "height", vp.h, vp.h, ctx), vp.h, ctx);
      kids = viewportChildren(target, computeStyle(target, style, ctx), ctx, m, w, h);
    } else {
      const k = convertElement(target, ctx, style, m);
      kids = k ? [k] : [];
    }
    ctx.useStack.delete(target);
    if (!kids.length) return null;
    return {node: group(kids, {name: nameOf(target) ?? "Instance"}), leaf: false};
  },
  rect: (el, style, ctx) => leafOf(shapeNode(el, style, ctx)),
  circle: (el, style, ctx) => leafOf(shapeNode(el, style, ctx)),
  ellipse: (el, style, ctx) => leafOf(shapeNode(el, style, ctx)),
  line: (el, style, ctx) => leafOf(shapeNode(el, style, ctx)),
  polyline: (el, style, ctx) => leafOf(shapeNode(el, style, ctx)),
  polygon: (el, style, ctx) => leafOf(shapeNode(el, style, ctx)),
  path: (el, style, ctx) => leafOf(shapeNode(el, style, ctx)),
  text: (el, style, ctx, ctm) => {
    const tp = [...el.children].find(c => c.localName === "textPath");
    const items = tp ? [textPathItem(el, tp, style, ctx)].filter(Boolean) : textItems(el, style, ctx);
    if (!items.length) return null;
    if (items.length === 1) return {node: items[0].node, leaf: true, paintStyle: items[0].style};
    const kids = items.map(it => placeLeaf(paintLeaf(it.node, it.style, ctx), ctm));
    return {node: group(kids, {name: kids[0].name}), leaf: false};
  },
};

/** Pure function. Wraps a leaf node for convertElement (null stays null). Examples: >>> leafOf(null) → null */
const leafOf = n => (n ? {node: n, leaf: true} : null);

// ---- Entry point -------------------------------------------------------------------------------------------------

/**
 * Query (parses with DOMParser; text measuring reads the loaded fonts, so installFonts() must have run). Imports an
 * SVG document as Penguin Vector nodes in the outer svg's viewport coordinates (viewBox and preserveAspectRatio
 * applied). Throws when the text is not SVG.
 *
 * Args:
 *     svgText (string)
 *
 * Returns:
 *     {nodes: Node[], width: number, height: number, warnings: string[]}   warnings list everything not imported
 *
 * Examples:
 *     >>> // importSvg('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="5" height="5"/></svg>')
 *     >>> //   → {nodes: [{type: "rect", w: 5, h: 5, fill: {type: "solid", color: "#000000", alpha: 1}, …}], width: 10, height: 10, warnings: []}
 */
export function importSvg(svgText) {
  const xml = new DOMParser().parseFromString(svgText, "image/svg+xml");
  const error = xml.querySelector("parsererror");
  if (error) throw new Error("Not a valid SVG file: " + (error.querySelector("div") ?? error).textContent.trim().split("\n")[0]);  // Chromium puts the one line that says what is wrong in a <div>
  const root = xml.documentElement;
  if (root.localName !== "svg" || root.namespaceURI !== SVG_NS) throw new Error(`Not an SVG file: the root element is <${root.tagName}> (expected <svg xmlns="${SVG_NS}">).`);
  const ctx = makeContext(xml);
  const vb = numbers(root.getAttribute("viewBox"));
  const hasViewBox = vb.length === 4 && vb[2] > 0 && vb[3] > 0;
  const base = hasViewBox ? {w: vb[2], h: vb[3]} : DEFAULT_VIEWPORT;
  /** Query (reads the root's attribute). The root's width or height attribute in px when positive, else fallback. */
  const size = (name, fallback) => {
    const v = parseLength(root.getAttribute(name), fallback);
    return v > 0 ? v : fallback;
  };
  const width = size("width", base.w), height = size("height", base.h);
  ctx.viewport = hasViewBox ? base : {w: width, h: height};
  const rootStyle = computeStyle(root, ROOT_STYLE, ctx);
  let m = viewBoxMatrix(hasViewBox ? vb : null, 0, 0, width, height, root.getAttribute("preserveAspectRatio"));
  if (rootStyle.transform && rootStyle.transform !== "none") m = mul(parseTransform(rootStyle.transform), m);
  let nodes = convertChildren(root, ctx, rootStyle, m);
  const opacity = opacityOf(rootStyle);
  if (opacity < 1) nodes = [group(nodes, {name: "SVG", opacity})];
  if (rootStyle.filter && rootStyle.filter !== "none") ctx.warn("filter on the outer <svg> not imported");
  if (rootStyle["clip-path"] && rootStyle["clip-path"] !== "none") ctx.warn("clip-path on the outer <svg> not imported");
  return {nodes, width, height, warnings: warningList(ctx.warnings)};
}
