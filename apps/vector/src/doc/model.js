/**
 * The Penguin Vector document model: plain JSON, edited immutably (immer), saved as `.pvec.json`.
 *
 * Document
 *   {format: "penguin-vector", version: 1, name, artboards: [Artboard], layers: [Layer], swatches: [color]}
 *   Artboard  {id, name, x, y, w, h, background: color | null}        world units (1 unit = 1 CSS px at 100 %)
 *   Layer     {id, type: "layer", name, visible, locked, children: [Node]}   children in paint order (first = bottom)
 *
 * Node (every drawable): common fields
 *   id, type, name, visible, locked, opacity (0..1), blend ("normal", "multiply", …)
 *   m: [a, b, c, d, e, f] | undefined   local → parent matrix (SVG order); absent = identity
 *   fill, stroke: Paint;  strokeWidth, dash: [numbers], cap: butt|round|square, join: miter|round|bevel, miter
 *   markerStart, markerEnd: none|arrow|open|circle|square|bar   (arrowheads, scale with the stroke width)
 *   shadow: {x, y, blur, color} | undefined;  blur: number | undefined   (SVG filters)
 *
 * Node types and their geometry (local coordinates):
 *   rect     {x, y, w, h, r}                 r: corner radius
 *   ellipse  {cx, cy, rx, ry}
 *   polygon  {cx, cy, r, sides}              first vertex straight up
 *   star     {cx, cy, r, inner, points}      inner: inner radius as a fraction of r
 *   path     {subpaths: [Subpath], fillRule: nonzero|evenodd}
 *   text     {x, y, text, font, size, weight, italic, spacing, leading, align, onPath?: {subpaths, offset}}
 *            x, y is the first baseline's anchor; align: start|middle|end; spacing in em/1000; leading as a multiple
 *   group    {children: [Node], clip: boolean}   clip: the first child clips the rest (a clipping mask)
 *
 * Subpath  {closed: boolean, pts: [Pt]}
 * Pt       {x, y, ix, iy, ox, oy, k}   anchor, incoming handle, outgoing handle (absolute); k: corner|smooth|sym
 *          A handle equal to its anchor means no handle (a straight segment end).
 *
 * Paint
 *   {type: "none"} | {type: "solid", color: "#rrggbb", alpha?: 0..1}
 *   {type: "linear", stops: [Stop], x1, y1, x2, y2}     endpoints as fractions of the node's local bounding box
 *   {type: "radial", stops: [Stop], cx, cy, r, fx, fy}  fractions of the box; r of the box size (an ellipse in a non-square box)
 *   Stop {offset: 0..1, color: "#rrggbb", alpha?: 0..1}
 */

let counter = 0;

/**
 * Near-pure function (advances a module counter and reads the clock). A new unique id, short and readable.
 *
 * Returns:
 *     string
 *
 * Examples:
 *     >>> // uid() → "n1kx3f2a7"
 */
export function uid() {
  counter += 1;
  return "n" + Date.now().toString(36).slice(-5) + counter.toString(36) + Math.floor(Math.random() * 1296).toString(36);
}

export const NONE = Object.freeze({type: "none"});

/**
 * Pure function. A solid paint.
 *
 * Args:
 *     color (string): "#rrggbb"
 *     alpha (number): 0..1
 *
 * Returns:
 *     Paint
 *
 * Examples:
 *     >>> solid("#ff0000")
 *     {type: "solid", color: "#ff0000", alpha: 1}
 */
export function solid(color, alpha = 1) {
  return {type: "solid", color, alpha};
}

/**
 * Pure function. Gradient stops from a list of colours (evenly spaced) or [offset, color, alpha?] triples.
 *
 * Examples:
 *     >>> stops(["#000", "#fff"])
 *     [{offset: 0, color: "#000", alpha: 1}, {offset: 1, color: "#fff", alpha: 1}]
 *     >>> stops([[0, "#f00"], [0.3, "#0f0", 0.5]])
 *     [{offset: 0, color: "#f00", alpha: 1}, {offset: 0.3, color: "#0f0", alpha: 0.5}]
 */
export function stops(list) {
  return list.map((s, i) => Array.isArray(s)
    ? {offset: s[0], color: s[1], alpha: s[2] ?? 1}
    : {offset: list.length === 1 ? 0 : i / (list.length - 1), color: s, alpha: 1});
}

/**
 * Pure function. A linear gradient running at `angle` degrees (0 = left to right, 90 = top to bottom) across the box.
 *
 * Args:
 *     colors (Array): as for stops()
 *     angle (number): degrees, clockwise from +x
 *
 * Returns:
 *     Paint
 *
 * Examples:
 *     >>> linear(["#000", "#fff"], 90)
 *     {type: "linear", stops: [...], x1: 0.5, y1: 0, x2: 0.5, y2: 1}
 */
export function linear(colors, angle = 90) {
  const a = angle * Math.PI / 180, dx = Math.cos(a) / 2, dy = Math.sin(a) / 2;
  /** Pure function. Rounds to 4 decimals. @example round(0.123456) // 0.1235 */
  const round = v => Math.round(v * 1e4) / 1e4;
  return {type: "linear", stops: stops(colors), x1: round(0.5 - dx), y1: round(0.5 - dy), x2: round(0.5 + dx), y2: round(0.5 + dy)};
}

/**
 * Pure function. A radial gradient centred at (cx, cy) in box fractions, radius r (0.5 reaches the box sides).
 *
 * Examples:
 *     >>> radial(["#fff", "#000"])
 *     {type: "radial", stops: [...], cx: 0.5, cy: 0.5, r: 0.5, fx: 0.5, fy: 0.5}
 */
export function radial(colors, cx = 0.5, cy = 0.5, r = 0.5) {
  return {type: "radial", stops: stops(colors), cx, cy, r, fx: cx, fy: cy};
}

/** The style a new node gets unless the caller says otherwise. */
export const DEFAULT_STYLE = Object.freeze({
  visible: true, locked: false, opacity: 1, blend: "normal",
  fill: solid("#d9dde6"), stroke: solid("#1d2230"), strokeWidth: 1,
  dash: [], cap: "butt", join: "miter", miter: 4, markerStart: "none", markerEnd: "none",
});

/**
 * Near-pure function (new id). A node of `type` with the default style, then `props` on top.
 *
 * Args:
 *     type (string): rect|ellipse|polygon|star|path|text|group
 *     props (object): geometry and style overrides
 *
 * Returns:
 *     Node
 *
 * Examples:
 *     >>> node("rect", {x: 0, y: 0, w: 10, h: 10, r: 0}).type
 *     "rect"
 */
export function node(type, props = {}) {
  const base = {id: uid(), type, name: defaultName(type), ...DEFAULT_STYLE};
  if (type === "text") Object.assign(base, {fill: solid("#1d2230"), stroke: NONE, strokeWidth: 0, font: "Inter", size: 32, weight: 400, italic: false, spacing: 0, leading: 1.2, align: "start", text: "Text"});
  if (type === "group") Object.assign(base, {fill: NONE, stroke: NONE, children: [], clip: false});
  if (type === "path") Object.assign(base, {fillRule: "nonzero"});
  return {...base, ...props};
}

/**
 * Pure function. The label a new node of this type shows in the Layers panel.
 *
 * Examples:
 *     >>> defaultName("rect")
 *     "Rectangle"
 */
export function defaultName(type) {
  return {rect: "Rectangle", ellipse: "Ellipse", polygon: "Polygon", star: "Star", path: "Path", text: "Text", group: "Group", layer: "Layer"}[type] ?? type;
}

/** Near-pure function (new ids). A rectangle. Examples: >>> rect(0, 0, 100, 50, {r: 8}).w → 100 */
export const rect = (x, y, w, h, props = {}) => node("rect", {x, y, w, h, r: 0, ...props});
/** Near-pure function (new ids). An ellipse. Examples: >>> ellipse(50, 50, 20, 10).rx → 20 */
export const ellipse = (cx, cy, rx, ry, props = {}) => node("ellipse", {cx, cy, rx, ry, ...props});
/** Near-pure function (new ids). A circle (an ellipse with rx = ry). Examples: >>> circle(0, 0, 5).ry → 5 */
export const circle = (cx, cy, r, props = {}) => ellipse(cx, cy, r, r, props);
/** Near-pure function (new ids). A regular polygon. Examples: >>> polygon(0, 0, 10, 6).sides → 6 */
export const polygon = (cx, cy, r, sides, props = {}) => node("polygon", {cx, cy, r, sides, ...props});
/** Near-pure function (new ids). A star. Examples: >>> star(0, 0, 10, 5, 0.5).points → 5 */
export const star = (cx, cy, r, points, inner = 0.5, props = {}) => node("star", {cx, cy, r, points, inner, ...props});
/** Near-pure function (new ids). Point text. Examples: >>> text(0, 40, "Hi").text → "Hi" */
export const text = (x, y, content, props = {}) => node("text", {x, y, text: content, ...props});
/** Near-pure function (new ids). A group. Examples: >>> group([rect(0,0,1,1)]).children.length → 1 */
export const group = (children, props = {}) => node("group", {children, ...props});
/** Near-pure function (new ids). A path from subpaths. Examples: >>> path([]).subpaths → [] */
export const path = (subpaths, props = {}) => node("path", {subpaths, ...props});

/**
 * Pure function. An anchor point; handles default to the anchor itself (no handle).
 *
 * Args:
 *     x, y (number): anchor
 *     ix, iy, ox, oy (number): incoming and outgoing handle positions (absolute)
 *     k (string): corner|smooth|sym
 *
 * Examples:
 *     >>> pt(1, 2)
 *     {x: 1, y: 2, ix: 1, iy: 2, ox: 1, oy: 2, k: "corner"}
 */
export function pt(x, y, ix = x, iy = y, ox = x, oy = y, k) {
  return {x, y, ix, iy, ox, oy, k: k ?? (ix === x && iy === y && ox === x && oy === y ? "corner" : "smooth")};
}

/**
 * Near-pure function (new ids). A layer.
 *
 * Examples:
 *     >>> layer("Background").type
 *     "layer"
 */
export function layer(name, children = [], props = {}) {
  return {id: uid(), type: "layer", name, visible: true, locked: false, children, ...props};
}

/**
 * Near-pure function (new ids). An artboard.
 *
 * Examples:
 *     >>> artboard("A4", 0, 0, 595, 842).w
 *     595
 */
export function artboard(name, x, y, w, h, background = "#ffffff") {
  return {id: uid(), name, x, y, w, h, background};
}

/**
 * Near-pure function (new ids). A document.
 *
 * Args:
 *     name (string)
 *     artboards (Artboard[])
 *     layers (Layer[])
 *     swatches (string[]): document colours shown in the swatch row
 *
 * Examples:
 *     >>> doc("Untitled", [artboard("A", 0, 0, 100, 100)], [layer("Layer 1")]).format
 *     "penguin-vector"
 */
export function doc(name, artboards, layers, swatches = DEFAULT_SWATCHES) {
  return {format: "penguin-vector", version: 1, name, artboards, layers, swatches};
}

export const DEFAULT_SWATCHES = ["#1d2230", "#ffffff", "#e8e3d9", "#f2c14e", "#f78154", "#d1495b", "#7b5ea7", "#4d9de0", "#2a9d8f", "#3bb273", "#a7c957", "#6b4f3a"];

/**
 * Near-pure function (new ids). A blank document with one 1280 × 800 artboard.
 *
 * Examples:
 *     >>> blankDoc().artboards[0].w
 *     1280
 */
export function blankDoc() {
  return doc("Untitled", [artboard("Artboard 1", 0, 0, 1280, 800)], [layer("Layer 1")]);
}

// ---- Tree helpers (pure) ---------------------------------------------------------------------------------------

/**
 * Pure function. Calls visit(node, parent, index, depth) for every node, depth first, in paint order. Layers are
 * visited too (parent null).
 *
 * Examples:
 *     >>> // walk(doc, n => ids.push(n.id))
 */
export function walk(document, visit) {
  /** Near-pure function (its only side effects are those of the caller's visit). Visits a list of nodes, then each node's children. */
  const go = (list, parent, depth) => list.forEach((n, i) => {
    visit(n, parent, i, depth);
    if (n.children) go(n.children, n, depth + 1);
  });
  go(document.layers, null, 0);
}

/**
 * Pure function. Every node by id, with its parent id and the path of ancestors (layer first).
 *
 * Returns:
 *     Map<string, {node, parent: Node|null, index: number, ancestors: string[]}>
 *
 * Examples:
 *     >>> // indexDoc(doc).get(id).parent.type → "layer"
 */
export function indexDoc(document) {
  const map = new Map();
  /** Command. Adds a list of nodes, then each node's children, to `map` (local to indexDoc). */
  const go = (list, parent, ancestors) => list.forEach((n, index) => {
    map.set(n.id, {node: n, parent, index, ancestors});
    if (n.children) go(n.children, n, [...ancestors, n.id]);
  });
  go(document.layers, null, []);
  return map;
}

/**
 * Pure function. The node with this id (layers included), or undefined.
 *
 * Examples:
 *     >>> // findNode(doc, "n1abc").type → "rect"
 */
export function findNode(document, id) {
  let found;
  walk(document, n => { if (n.id === id) found = n; });
  return found;
}

/**
 * Pure function. True when the node and all its ancestors are visible.
 *
 * Examples:
 *     >>> // isShown(index, id) → true
 */
export function isShown(index, id) {
  const entry = index.get(id);
  if (!entry || entry.node.visible === false) return false;
  return entry.ancestors.every(a => index.get(a).node.visible !== false);
}

/**
 * Pure function. True when the node or any ancestor is locked.
 *
 * Examples:
 *     >>> // isLocked(index, id) → false
 */
export function isLocked(index, id) {
  const entry = index.get(id);
  if (!entry) return true;
  return entry.node.locked === true || entry.ancestors.some(a => index.get(a).node.locked === true);
}

/**
 * Near-pure function (new ids). A deep copy of a node with fresh ids on it and every descendant.
 *
 * Examples:
 *     >>> // reid(node).id !== node.id → true
 */
export function reid(n) {
  const copy = {...n, id: uid()};
  if (n.children) copy.children = n.children.map(reid);
  return copy;
}

/**
 * Pure function. Checks that a parsed JSON value looks like a Penguin Vector document; throws with the reason if not.
 *
 * Examples:
 *     >>> validateDoc({format: "penguin-vector", version: 1, artboards: [], layers: []})
 *     true
 */
export function validateDoc(value) {
  if (!value || value.format !== "penguin-vector") throw new Error("Not a Penguin Vector document (missing format: \"penguin-vector\").");
  if (!Array.isArray(value.artboards) || !Array.isArray(value.layers)) throw new Error("Document has no artboards or layers list.");
  return true;
}
