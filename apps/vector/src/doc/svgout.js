/**
 * SVG output: one renderer for the editor canvas, exports, thumbnails and PNG/PDF. Each node becomes its element with
 * its own defs (gradients, markers, filters, clip) right before it, ids derived from the node id.
 */
import {localBox, subpathsToD, nodeSubpaths, isIdentity, fmt, isEmptyBox, boxesOverlap, nodeBox, mul, nodeMatrix, IDENTITY} from "./geom.js";
import {measureText, cssFamily, lines, letterSpacing} from "./fonts.js";

/** Pure function. XML-escapes text. Examples: >>> esc("a<b&c") → "a&lt;b&amp;c" */
export const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Pure function. An attribute string from pairs, skipping null/undefined. Examples: >>> attrs({a: 1, b: null}) → ' a="1"' */
export const attrs = obj => Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => ` ${k}="${esc(v)}"`).join("");

/** Pure function. "matrix(…)" or undefined. Examples: >>> matrixAttr([1,0,0,1,5,0]) → "matrix(1 0 0 1 5 0)" */
export const matrixAttr = m => (m && !isIdentity(m) ? `matrix(${m.map(fmt).join(" ")})` : undefined);

/** Pure function. A safe id fragment. Examples: >>> safeId("a b") → "a_b" */
const safeId = id => String(id).replace(/[^A-Za-z0-9_-]/g, "_");

/**
 * Query (text boxes read font metrics). Gradient element for a paint, in user space computed from the node's local box.
 *
 * Args:
 *     paint (Paint): linear or radial
 *     id (string): element id
 *     box ({x1, y1, x2, y2}): the node's local box
 *
 * Returns:
 *     string
 *
 * Examples:
 *     >>> gradientSvg(linear(["#000", "#fff"], 0), "g", {x1: 0, y1: 0, x2: 100, y2: 10}).startsWith("<linearGradient")
 *     true
 */
export function gradientSvg(paint, id, box) {
  const MIN = 1e-3;  // a zero-height line still needs a box to place its gradient across
  const bw = Math.max(box.x2 - box.x1, MIN), bh = Math.max(box.y2 - box.y1, MIN);
  const stopsSvg = paint.stops.slice().sort((a, b) => a.offset - b.offset)
    .map(s => `<stop${attrs({offset: fmt(s.offset), "stop-color": s.color, "stop-opacity": (s.alpha ?? 1) < 1 ? fmt(s.alpha) : undefined})}/>`).join("");
  if (paint.type === "linear") {
    return `<linearGradient${attrs({id, gradientUnits: "userSpaceOnUse", x1: fmt(box.x1 + paint.x1 * bw), y1: fmt(box.y1 + paint.y1 * bh), x2: fmt(box.x1 + paint.x2 * bw), y2: fmt(box.y1 + paint.y2 * bh)})}>${stopsSvg}</linearGradient>`;
  }
  const w = box.x2 - box.x1 > MIN ? bw : bh, h = box.y2 - box.y1 > MIN ? bh : bw;
  return `<radialGradient${attrs({id, gradientUnits: "userSpaceOnUse", cx: fmt(paint.cx), cy: fmt(paint.cy), r: fmt(paint.r), fx: fmt(paint.fx ?? paint.cx), fy: fmt(paint.fy ?? paint.cy), gradientTransform: `translate(${fmt(box.x1)} ${fmt(box.y1)}) scale(${fmt(w)} ${fmt(h)})`})}>${stopsSvg}</radialGradient>`;
}

/**
 * Pure function. The colour a marker takes from a stroke paint (a gradient's end stop nearest the marker).
 *
 * Examples:
 *     >>> markerColor({type: "solid", color: "#f00"}, true)
 *     "#f00"
 */
function markerColor(paint, atEnd) {
  if (paint.type === "solid") return paint.color;
  if (paint.stops) return (atEnd ? paint.stops[paint.stops.length - 1] : paint.stops[0]).color;
  return "#000000";
}

/** The marker shapes: arrowhead geometry in stroke-width units, tip at the origin pointing along +x. */
const MARKERS = {
  arrow: c => `<path d="M-7 -3.5L0.6 0L-7 3.5Z" fill="${c}"/>`,
  open: c => `<path d="M-5.5 -3.5L0 0L-5.5 3.5" fill="none" stroke="${c}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`,
  circle: c => `<circle r="2.2" fill="${c}"/>`,
  square: c => `<rect x="-2" y="-2" width="4" height="4" fill="${c}"/>`,
  bar: c => `<rect x="-0.5" y="-3.5" width="1" height="7" fill="${c}"/>`,
};
export const MARKER_NAMES = ["none", ...Object.keys(MARKERS)];

/**
 * Pure function. A marker element (arrowhead) for one end of a stroke.
 *
 * Examples:
 *     >>> markerSvg("arrow", "m", "#000", false).startsWith("<marker")
 *     true
 */
export function markerSvg(kind, id, color, atStart) {
  const BOX = 16;  // marker viewport in stroke widths: holds every shape above with room to spare
  const shape = MARKERS[kind](color);
  return `<marker${attrs({id, viewBox: `${-BOX / 2} ${-BOX / 2} ${BOX} ${BOX}`, markerWidth: BOX, markerHeight: BOX, markerUnits: "strokeWidth", orient: "auto", overflow: "visible"})}>${atStart ? `<g transform="rotate(180)">${shape}</g>` : shape}</marker>`;
}

/**
 * Query (text boxes read font metrics). Defs and paint attributes for a node's fill, stroke, markers and filters.
 *
 * Returns:
 *     {defs: string, attrs: object}
 */
function styleOf(n, id, opts) {
  let defs = "";
  const a = {};
  let box = null;
  /** Query (reads font data; caches the node's local box in `box` on first call). */
  const boxOf = () => (box ??= localBox(n, measureText));
  for (const [key, paint] of [["fill", n.fill], ["stroke", n.stroke]]) {
    if (!paint || paint.type === "none") { a[key] = "none"; continue; }
    if (paint.type === "solid") {
      a[key] = paint.color;
      if ((paint.alpha ?? 1) < 1) a[key + "-opacity"] = fmt(paint.alpha);
      continue;
    }
    const gid = `${id}-${key[0]}`;
    const b = boxOf();
    defs += gradientSvg(paint, gid, isEmptyBox(b) ? {x1: 0, y1: 0, x2: 1, y2: 1} : b);
    a[key] = `url(#${gid})`;
  }
  const stroked = n.stroke && n.stroke.type !== "none" && n.strokeWidth > 0;
  if (stroked) {
    a["stroke-width"] = fmt(n.strokeWidth);
    if (n.dash?.length) a["stroke-dasharray"] = n.dash.map(fmt).join(" ");
    if (n.cap && n.cap !== "butt") a["stroke-linecap"] = n.cap;
    if (n.join && n.join !== "miter") a["stroke-linejoin"] = n.join;
    if (n.join === "miter" && n.miter && n.miter !== 4) a["stroke-miterlimit"] = fmt(n.miter);
    for (const [end, kind] of [["start", n.markerStart], ["end", n.markerEnd]]) {
      if (!kind || kind === "none" || !MARKERS[kind] || n.type === "text") continue;
      const mid = `${id}-m${end[0]}`;
      defs += markerSvg(kind, mid, markerColor(n.stroke, end === "end"), end === "start");
      a[`marker-${end}`] = `url(#${mid})`;
    }
  } else if (n.type !== "group") a["stroke-width"] = undefined;
  if (n.fillRule === "evenodd") a["fill-rule"] = "evenodd";
  if (n.shadow || n.blur) {
    const fid = `${id}-fx`;
    let inner = "";
    if (n.blur) inner += `<feGaussianBlur stdDeviation="${fmt(n.blur)}"${n.shadow ? ' result="b"' : ""}/>`;
    if (n.shadow) inner += `<feDropShadow${attrs({in: n.blur ? "b" : undefined, dx: fmt(n.shadow.x), dy: fmt(n.shadow.y), stdDeviation: fmt(n.shadow.blur / 2), "flood-color": n.shadow.color, "flood-opacity": fmt(n.shadow.alpha ?? 1)})}/>`;
    defs += `<filter id="${fid}" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">${inner}</filter>`;
    a.filter = `url(#${fid})`;
  }
  if ((n.opacity ?? 1) < 1) a.opacity = fmt(n.opacity);
  if (n.blend && n.blend !== "normal") a.style = `mix-blend-mode:${n.blend}`;
  a.transform = matrixAttr(n.m);
  if (opts.editor) a["data-id"] = n.id;
  return {defs, attrs: a};
}

/**
 * Query (text reads font metrics). The SVG markup of one node and its descendants.
 *
 * Args:
 *     n (Node)
 *     opts ({editor?: boolean, hidden?: Set<string>, prefix?: string}): editor adds data-id attributes and wide
 *         invisible hit strokes for unfilled shapes; hidden lists node ids not to draw (text being typed);
 *         prefix makes defs ids unique when one page shows a node twice
 *
 * Returns:
 *     string
 *
 * Examples:
 *     >>> nodeSvg(rect(0, 0, 10, 10, {id: "r"}), {}).startsWith("<path")
 *     true
 */
export function nodeSvg(n, opts = {}) {
  if (n.visible === false || opts.hidden?.has(n.id)) return "";
  const id = (opts.prefix ?? "") + safeId(n.id);
  const {defs, attrs: a} = styleOf(n, id, opts);
  if (n.type === "group") {
    const kids = n.children;
    if (n.clip && kids.length > 1) {
      const cid = `${id}-clip`;
      const clip = `<clipPath id="${cid}">${clipShape(kids[0], opts)}</clipPath>`;
      const body = kids.slice(1).map(c => nodeSvg(c, opts)).join("");  // the mask shape itself is not painted
      return `${defs}${clip}<g${attrs({...a, fill: undefined, stroke: undefined})}><g clip-path="url(#${cid})">${body}</g></g>`;
    }
    return `${defs}<g${attrs({...a, fill: undefined, stroke: undefined})}>${kids.map(c => nodeSvg(c, opts)).join("")}</g>`;
  }
  if (n.type === "text") return defs + textSvg(n, id, a, opts);
  const d = subpathsToD(nodeSubpaths(n));
  let hit = "";
  if (opts.editor && (!n.fill || n.fill.type === "none")) {
    // An unfilled shape is clicked on its outline: a transparent 10-pixel band (any zoom) makes thin lines easy to hit.
    hit = `<path${attrs({d, fill: "none", stroke: "transparent", "stroke-width": 10, "vector-effect": "non-scaling-stroke", "data-id": n.id, transform: a.transform, "pointer-events": "stroke"})}/>`;
  }
  return `${defs}<path${attrs({...a, d})}/>${hit}`;
}

/**
 * Query (text reads font metrics). The geometry of a node for use inside a clipPath (no paint).
 */
function clipShape(n, opts, parent = IDENTITY) {
  const m = mul(parent, nodeMatrix(n));  // a clipPath holds shapes only, no <g>: a group's matrix passes down to its children
  if (n.type === "group") return n.children.map(c => clipShape(c, opts, m)).join("");
  if (n.type === "text") return textSvg(n, safeId(n.id) + "-c", {transform: matrixAttr(m)}, opts);
  return `<path${attrs({d: subpathsToD(nodeSubpaths(n)), transform: matrixAttr(m)})}/>`;
}

/**
 * Query (reads font metrics only through cssFamily's table). A text element: one tspan per line, or a textPath along
 * its own guide.
 */
function textSvg(n, id, a, opts) {
  const ls = letterSpacing(n);
  const textAttrs = {...a, "font-family": cssFamily(n.font), "font-size": fmt(n.size), "font-weight": n.weight !== 400 ? n.weight : undefined,
    "font-style": n.italic ? "italic" : undefined, "letter-spacing": ls ? fmt(ls) : undefined, "text-anchor": n.align !== "start" ? n.align : undefined,
    "xml:space": "preserve"};
  if (n.onPath) {
    const gid = `${id}-guide`;
    const guide = `<defs><path id="${gid}" d="${subpathsToD(n.onPath.subpaths)}"/></defs>`;
    const content = esc(lines(n).join(" "));
    const showGuide = opts.editor ? `<path${attrs({d: subpathsToD(n.onPath.subpaths), fill: "none", stroke: "transparent", "stroke-width": 10, "vector-effect": "non-scaling-stroke", "data-id": n.id, transform: a.transform, "pointer-events": "stroke"})}/>` : "";
    return `${guide}${showGuide}<text${attrs(textAttrs)}><textPath${attrs({href: `#${gid}`, "xlink:href": `#${gid}`, startOffset: `${fmt(n.onPath.offset ?? 0)}%`})}>${content}</textPath></text>`;
  }
  const spans = lines(n).map((line, i) => `<tspan${attrs({x: fmt(n.x), y: fmt(n.y + i * n.size * n.leading)})}>${esc(line) || " "}</tspan>`).join("");
  return `<text${attrs(textAttrs)}>${spans}</text>`;
}

/**
 * Query (text reads font metrics). A standalone SVG document of one artboard (or of the given world rectangle): its
 * background and every visible node that overlaps it.
 *
 * Args:
 *     document (Document)
 *     area ({x, y, w, h, background?}): an artboard or any rectangle in world units
 *     opts ({fontCss?: string, scale?: number, transparent?: boolean}): fontCss embeds @font-face rules (needed when
 *         the SVG is drawn as an image); scale sets the output width/height multiplier
 *
 * Returns:
 *     string
 *
 * Examples:
 *     >>> docToSvg(doc, doc.artboards[0]).startsWith("<svg")
 *     true
 */
export function docToSvg(document, area, opts = {}) {
  const scale = opts.scale ?? 1;
  const clipBox = {x1: area.x, y1: area.y, x2: area.x + area.w, y2: area.y + area.h};
  const body = document.layers.filter(l => l.visible !== false).map(l => {
    const kids = l.children.filter(c => c.visible !== false && overlaps(c, clipBox)).map(c => nodeSvg(c, {prefix: opts.prefix})).join("");
    return kids ? `<g${attrs({id: safeId(l.name), "data-layer": l.name})}>${kids}</g>` : "";
  }).join("");
  const background = area.background && !opts.transparent ? `<rect${attrs({x: fmt(area.x), y: fmt(area.y), width: fmt(area.w), height: fmt(area.h), fill: area.background})}/>` : "";
  const style = opts.fontCss ? `<style>${opts.fontCss}</style>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"${attrs({width: fmt(area.w * scale), height: fmt(area.h * scale), viewBox: `${fmt(area.x)} ${fmt(area.y)} ${fmt(area.w)} ${fmt(area.h)}`})}>${style}${background}${body}</svg>`;
}

/** Query (text reads font metrics). True if a node's box overlaps the area (nodes without a box are kept). */
function overlaps(n, area) {
  const b = nodeBox(n, measureText);
  return isEmptyBox(b) || boxesOverlap(b, area);
}
