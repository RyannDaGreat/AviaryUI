/*
  Editor geometry: what a part looks like to the mouse. Every part reduces to a few shapes (circles and paths); hit testing,
  the selection outline, the ghost preview and the handles all come from those shapes. Table units, y down, angles in
  degrees (as in a table file). All functions are pure.
*/
import {smoothPath, dist, closestOnSegment, DEG} from "../../game/geom.js";

export const GRID = 10;                    // table units between snap points (a ball is 26 across)
const MAGNET_CORE_R = 18;                  // the part you click on; the range ring (r) is only drawn
const MIN_SIZE = 1;                        // a radius or length of 0 makes the collider divide by zero
const TEXT_WIDTH_PER_CHAR = 0.6;           // average glyph width over font size, for the text box
const SELECT_RANK = {decor: 3, ramp: 2, light: 1};  // ties go to the part with the lowest rank: a decor text never steals a click from a bumper

/**
 * Pure function. Snaps a number to a grid (grid 0 or undefined: no snapping).
 * @example snap(23, 10) // 20
 * @example snap(25, 10) // 30
 * @example snap(23.4, 0) // 23.4
 */
export const snap = (value, grid = GRID) => (grid ? Math.round(value / grid) * grid : value);

/**
 * Pure function. Snaps a point.
 * @example snapPoint([23, 48], 10) // [20, 50]
 */
export const snapPoint = ([x, y], grid = GRID) => [snap(x, grid), snap(y, grid)];

/**
 * Pure function. The path a wall or ramp is drawn and collides along (smoothed, closed, or as clicked).
 * @example partPath({type: "wall", pts: [[0, 0], [10, 0]], smooth: false, closed: false}) // [[0, 0], [10, 0]]
 * @example partPath({type: "wall", pts: [[0, 0], [10, 0], [10, 10]], smooth: false, closed: true}).length // 4
 */
export function partPath(part) {
  if (part.pts.length < 2) return part.pts;
  if (part.smooth) return smoothPath(part.pts, Boolean(part.closed));
  return part.closed ? [...part.pts, part.pts[0]] : part.pts;
}

/** Pure function. The two end points of a part with a position and a direction (spinner: centre and angle, length across). */
const along = (x, y, angle, length) => [x + Math.cos(angle * DEG) * length, y + Math.sin(angle * DEG) * length];

/** Pure function. A rectangle outline (closed path) centred on x, y. */
const box = (x, y, w, h) => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2], [x - w / 2, y - h / 2]];

/**
 * Pure function. The tip of a flipper at an angle.
 * @example flipperTip({x: 100, y: 50, length: 10}, 0) // [110, 50]
 */
export const flipperTip = (part, angle) => along(part.x, part.y, angle, part.length);

/**
 * Pure function. The shapes of a part: {kind: "circle", x, y, r, dashed?, hit?} and {kind: "path", pts, filled?, thick?, dashed?, hit?}.
 * `hit: false` marks a shape that is drawn but not clicked (a range ring, the raised flipper).
 * @param {object} part
 * @returns {object[]}
 * @example partShapes({type: "bumper", x: 5, y: 6, r: 20}) // [{kind: "circle", x: 5, y: 6, r: 20}]
 * @example partShapes({type: "sling", a: [0, 0], b: [10, 0]})[0].kind // "path"
 */
export function partShapes(part) {
  const circle = (x, y, r, extra = {}) => ({kind: "circle", x, y, r, ...extra});
  const path = (pts, extra = {}) => ({kind: "path", pts, ...extra});
  switch (part.type) {
    case "wall": return [path(partPath(part))];
    case "ramp": return [path(partPath(part), {thick: part.width / 2})];
    case "post": case "bumper": case "rollover": case "saucer": return [circle(part.x, part.y, part.r)];
    case "magnet": return [circle(part.x, part.y, MAGNET_CORE_R), circle(part.x, part.y, part.r, {dashed: true, hit: false})];
    case "spinner": return [path([along(part.x, part.y, part.angle, -part.length / 2), along(part.x, part.y, part.angle, part.length / 2)])];
    case "sling": case "target": case "drop": case "gate": return [path([part.a, part.b])];
    case "flipper": return [
      path([[part.x, part.y], flipperTip(part, part.rest)], {thick: part.baseR}),
      path([[part.x, part.y], flipperTip(part, part.up)], {dashed: true, hit: false}),
    ];
    case "plunger": return [path(box(part.x, part.y + part.travel / 2, part.width, part.travel), {filled: true})];
    case "light": return [circle(part.x, part.y, part.size)];
    case "decor": return decorShapes(part);
    default: throw new Error(`partShapes: unknown part type "${part.type}"`);
  }
}

/** Pure function. The shapes of a decor part (text box, circle, box or polygon). */
function decorShapes(part) {
  const turn = pts => pts.map(([x, y]) => rotateAbout([x, y], [part.x, part.y], part.rotate));
  if (part.kind === "circle") return [{kind: "circle", x: part.x, y: part.y, r: part.r}];
  if (part.kind === "box") return [{kind: "path", pts: turn(box(part.x, part.y, part.w, part.h)), filled: true}];
  if (part.kind === "poly") return [{kind: "path", pts: part.pts.length > 1 ? [...part.pts, part.pts[0]] : part.pts, filled: true}];
  const width = Math.max(1, part.text.length) * part.size * TEXT_WIDTH_PER_CHAR;
  return [{kind: "path", pts: turn(box(part.x, part.y, width, part.size)), filled: true}];
}

/**
 * Pure function. Rotates a point about a centre by degrees.
 * @example rotateAbout([10, 0], [0, 0], 90) // [0, 10] (up to rounding)
 */
export function rotateAbout([x, y], [cx, cy], degrees) {
  const c = Math.cos(degrees * DEG), s = Math.sin(degrees * DEG);
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
}

/** Pure function. Whether a point lies inside a closed polygon (even-odd rule). */
function insidePolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Pure function. Distance from a point to a shape (0 inside a filled shape or a thick path's body).
 * @example shapeDistance({kind: "circle", x: 0, y: 0, r: 10}, 15, 0) // 5
 * @example shapeDistance({kind: "path", pts: [[0, 0], [10, 0]]}, 5, 3) // 3
 */
export function shapeDistance(shape, x, y) {
  if (shape.kind === "circle") return Math.max(0, Math.hypot(x - shape.x, y - shape.y) - shape.r);
  if (shape.filled && insidePolygon(x, y, shape.pts)) return 0;
  let best = Infinity;
  for (let i = 0; i + 1 < shape.pts.length; i++) {
    const [a, b] = [shape.pts[i], shape.pts[i + 1]];
    const nearest = closestOnSegment(x, y, a[0], a[1], b[0], b[1]);
    best = Math.min(best, Math.hypot(x - nearest.x, y - nearest.y));
  }
  return Math.max(0, best - (shape.thick ?? 0));
}

/**
 * Pure function. Distance from a point to a part (only its clickable shapes count).
 * @example hitDistance({type: "bumper", x: 0, y: 0, r: 10}, 0, 0) // 0
 * @example hitDistance({type: "bumper", x: 0, y: 0, r: 10}, 30, 0) // 20
 */
export function hitDistance(part, x, y) {
  return Math.min(...partShapes(part).filter(shape => shape.hit !== false).map(shape => shapeDistance(shape, x, y)));
}

/**
 * Pure function. Whether number list a sorts before b.
 * @example lexLess([0, 5], [0, 7]) // true
 * @example lexLess([1, 0], [0, 9]) // false
 */
const lexLess = (a, b) => { const i = a.findIndex((value, at) => value !== b[at]); return i >= 0 && a[i] < b[i]; };

/**
 * Pure function. The part under the pointer: within `tolerance` of its shape; ties go to the smallest rank, then the nearest, then the topmost.
 * @param {object[]} parts  in drawing order
 * @param {number} x
 * @param {number} y
 * @param {number} tolerance  table units (a few screen pixels divided by the zoom)
 * @returns {object|undefined}
 * @example pickPart([{type: "bumper", id: "a", x: 0, y: 0, r: 10}], 3, 3, 2)?.id // "a"
 * @example pickPart([{type: "bumper", id: "a", x: 0, y: 0, r: 10}], 50, 3, 2) // undefined
 */
export function pickPart(parts, x, y, tolerance) {
  let best, bestKey;
  parts.forEach((part, index) => {
    const d = hitDistance(part, x, y);
    if (d > tolerance) return;
    const key = [SELECT_RANK[part.type] ?? 0, d, -index];
    if (!bestKey || lexLess(key, bestKey)) { best = part; bestKey = key; }
  });
  return best;
}

/**
 * Pure function. A part moved by (dx, dy) (a new part).
 * @example translatePart({type: "bumper", x: 1, y: 2}, 10, 10) // {type: "bumper", x: 11, y: 12}
 */
export function translatePart(part, dx, dy) {
  const out = {...part};
  if ("x" in out) { out.x += dx; out.y += dy; }
  if (out.pts) out.pts = out.pts.map(([x, y]) => [x + dx, y + dy]);
  if (out.a) { out.a = [out.a[0] + dx, out.a[1] + dy]; out.b = [out.b[0] + dx, out.b[1] + dy]; }
  return out;
}

/**
 * Pure function. The corner points of the part's bounding box [minX, minY, maxX, maxY].
 * @example partBounds({type: "post", x: 10, y: 10, r: 5}) // [5, 5, 15, 15]
 */
export function partBounds(part) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const shape of partShapes(part)) {
    const points = shape.kind === "circle" ? [[shape.x - shape.r, shape.y - shape.r], [shape.x + shape.r, shape.y + shape.r]] : shape.pts;
    for (const [x, y] of points) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
  }
  return box;
}

/**
 * Pure function. The handles of a part: {key, x, y, shape} (shape: square moves a point, circle sizes, diamond turns, plus inserts a point).
 * @example partHandles({type: "bumper", x: 100, y: 50, r: 26}).map(h => h.key) // ["center", "r"]
 */
export function partHandles(part) {
  const handle = (key, [x, y], shape = "square") => ({key, x, y, shape});
  const center = () => handle("center", [part.x, part.y]);
  switch (part.type) {
    case "wall": case "ramp": {
      const n = part.pts.length;
      const mids = [];
      for (let i = 0; i + 1 < n + (part.closed ? 1 : 0); i++) { const a = part.pts[i], b = part.pts[(i + 1) % n]; mids.push(handle(`mid:${i}`, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], "plus")); }
      return [...part.pts.map((p, i) => handle(`pt:${i}`, p)), ...mids];
    }
    case "post": case "bumper": case "rollover": return [center(), handle("r", [part.x + part.r, part.y], "circle")];
    case "saucer": return [center(), handle("r", [part.x + part.r, part.y], "circle"), handle("dir", along(part.x, part.y, part.angle, part.r + 22), "diamond")];
    case "magnet": return [center(), handle("r", [part.x + part.r, part.y], "circle")];
    case "spinner": return [center(), handle("dir", along(part.x, part.y, part.angle, part.length / 2), "diamond")];
    case "sling": case "target": case "drop": case "gate": return [handle("a", part.a), handle("b", part.b)];
    case "flipper": return [center(), handle("tip", flipperTip(part, part.rest), "diamond"), handle("up", flipperTip(part, part.up), "circle")];
    case "plunger": return [center()];
    case "light": return [center(), handle("r", [part.x + part.size, part.y], "circle")];
    case "decor": return decorHandles(part, handle);
    default: throw new Error(`partHandles: unknown part type "${part.type}"`);
  }
}

/** Pure function. Handles of a decor part. */
function decorHandles(part, handle) {
  if (part.kind === "poly") return part.pts.map((p, i) => handle(`pt:${i}`, p));
  const out = [handle("center", [part.x, part.y])];
  if (part.kind === "circle") out.push(handle("r", [part.x + part.r, part.y], "circle"));
  if (part.kind === "box") out.push(handle("wh", [part.x + part.w / 2, part.y + part.h / 2], "circle"));
  return out;
}

/**
 * Pure function. A part with one handle dragged to (x, y) (a new part).
 * @param {object} part
 * @param {string} key  a handle key from partHandles
 * @param {number} x
 * @param {number} y
 * @returns {object}
 * @example dragHandle({type: "bumper", x: 0, y: 0, r: 26}, "r", 40, 0).r // 40
 * @example dragHandle({type: "bumper", x: 0, y: 0, r: 26}, "center", 7, 9).y // 9
 * @example dragHandle({type: "wall", pts: [[0, 0], [5, 5]]}, "pt:1", 8, 9).pts[1] // [8, 9]
 */
export function dragHandle(part, key, x, y) {
  const out = {...part};
  const [name, index] = key.split(":");
  const angleTo = () => Math.atan2(y - part.y, x - part.x) / DEG;
  const reach = () => Math.max(MIN_SIZE, Math.hypot(x - part.x, y - part.y));
  if (name === "center") return translatePart(part, x - part.x, y - part.y);
  if (name === "pt") { out.pts = part.pts.map((p, i) => (i === Number(index) ? [x, y] : p)); return out; }
  if (name === "a" || name === "b") { out[name] = [x, y]; return out; }
  if (name === "r") { if (part.type === "light") out.size = reach(); else out.r = reach(); return out; }
  if (name === "dir") {
    out.angle = angleTo();
    if (part.type === "spinner") out.length = reach() * 2;
    return out;
  }
  if (name === "tip") { const swing = part.up - part.rest; out.rest = angleTo(); out.up = out.rest + swing; out.length = reach(); return out; }
  if (name === "up") { out.up = angleTo(); return out; }
  if (name === "wh") { out.w = Math.max(MIN_SIZE, 2 * Math.abs(x - part.x)); out.h = Math.max(MIN_SIZE, 2 * Math.abs(y - part.y)); return out; }
  throw new Error(`dragHandle: unknown handle "${key}" for a ${part.type}`);
}

/**
 * Pure function. A wall or ramp with a point inserted after index i (a new part).
 * @example insertPoint({pts: [[0, 0], [10, 0]]}, 0, [5, 1]).pts.length // 3
 */
export function insertPoint(part, i, point) {
  return {...part, pts: [...part.pts.slice(0, i + 1), point, ...part.pts.slice(i + 1)]};
}

/**
 * Pure function. A wall or ramp without point i (a new part), or the same part when too few points would remain.
 * @example removePoint({pts: [[0, 0], [5, 5], [9, 9]]}, 1).pts.length // 2
 * @example removePoint({pts: [[0, 0], [5, 5]]}, 0).pts.length // 2
 */
export function removePoint(part, i) {
  return part.pts.length <= 2 ? part : {...part, pts: part.pts.filter((_, at) => at !== i)};
}

/**
 * Pure function. The next free id for a type: "bumper3" when bumper1 and bumper2 exist.
 * @example nextId([{id: "bumper1"}, {id: "bumper2"}], "bumper") // "bumper3"
 * @example nextId([], "post") // "post1"
 */
export function nextId(parts, type) {
  const used = new Set(parts.map(part => part.id));
  let n = 1;
  while (used.has(`${type}${n}`)) n++;
  return `${type}${n}`;
}

/**
 * Pure function. Whether two points are within a distance of each other.
 * @example near([0, 0], [3, 4], 5) // true
 */
export const near = (a, b, within) => dist(a, b) <= within;

/**
 * Pure function. The viewport ({zoom, panX, panY}, as PanZoom keeps it) that centres a world rectangle in a box with a margin.
 * @param {number} boxW  pixels
 * @param {number} boxH  pixels
 * @param {number} worldW  table units
 * @param {number} worldH  table units
 * @param {number} margin  pixels kept free on every side
 * @example fitViewport(600, 1100, 520, 1050, 25) // {zoom: 1.0, panX: 40, panY: 25}
 */
export function fitViewport(boxW, boxH, worldW, worldH, margin) {
  const zoom = Math.max(Math.min((boxW - 2 * margin) / worldW, (boxH - 2 * margin) / worldH), Number.EPSILON);
  return {zoom, panX: (boxW - worldW * zoom) / 2, panY: (boxH - worldH * zoom) / 2};
}

/**
 * Pure function. The viewport zoomed by a factor about a screen point (that point stays put).
 * @example zoomAbout({zoom: 1, panX: 0, panY: 0}, 2, 100, 100) // {zoom: 2, panX: -100, panY: -100}
 */
export function zoomAbout(vp, factor, sx, sy) {
  const zoom = vp.zoom * factor;
  return {zoom, panX: sx - ((sx - vp.panX) / vp.zoom) * zoom, panY: sy - ((sy - vp.panY) / vp.zoom) * zoom};
}

/**
 * Pure function. Whether two boxes [minX, minY, maxX, maxY] overlap.
 * @example boxesOverlap([0, 0, 10, 10], [5, 5, 20, 20]) // true
 * @example boxesOverlap([0, 0, 10, 10], [11, 0, 20, 5]) // false
 */
export const boxesOverlap = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/**
 * Pure function. The box [minX, minY, maxX, maxY] spanned by two corner points.
 * @example boxFrom([10, 20], [4, 30]) // [4, 20, 10, 30]
 */
export const boxFrom = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
