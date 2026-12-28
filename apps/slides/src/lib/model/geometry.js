/**
 * Editor geometry: rotated boxes, hit tests, resize and rotate maths, snapping, align and distribute, image crop frames.
 * Every function is pure. Boxes are {x, y, w, h} in slide units; angles are degrees clockwise (screen y points down).
 * Tested by agents/.scratchpad/slides/canvas/test_geometry.mjs (runs every @example below).
 */
import {boxOf} from "./deck.js";

const RAD = Math.PI / 180;  // degrees to radians
export const MIN_SIZE = 1;  // smallest box side a resize leaves: a zero side makes the scale factors that map children and crops infinite

/** The eight resize handles: name -> position as fractions of the box (x, y). */
export const HANDLES = {nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5]};

/**
 * Pure function. Round to 2 decimals, so model values stay short and examples exact.
 *
 * @param {number} v
 * @returns {number}
 *
 * @example round2(1.23456) // 1.23
 * @example round2(-0.004) // 0
 */
export function round2(v) {
  return Math.round(v * 100) / 100 + 0;  // + 0 turns -0 into 0
}

/**
 * Pure function. Rotate a point about a centre by an angle in degrees (clockwise on screen).
 *
 * @param {{x: number, y: number}} p
 * @param {{x: number, y: number}} c
 * @param {number} deg
 * @returns {{x: number, y: number}}
 *
 * @example rotatePoint({x: 10, y: 0}, {x: 0, y: 0}, 90) // {x: 0, y: 10}
 * @example rotatePoint({x: 5, y: 5}, {x: 5, y: 5}, 33) // {x: 5, y: 5}
 */
export function rotatePoint(p, c, deg) {
  if (!deg) return {x: p.x, y: p.y};
  const a = deg * RAD, cos = Math.cos(a), sin = Math.sin(a), dx = p.x - c.x, dy = p.y - c.y;
  return {x: round2(c.x + dx * cos - dy * sin), y: round2(c.y + dx * sin + dy * cos)};
}

/**
 * Pure function. The centre of a box.
 *
 * @param {{x: number, y: number, w: number, h: number}} box
 * @returns {{x: number, y: number}}
 *
 * @example centerOf({x: 10, y: 20, w: 100, h: 50}) // {x: 60, y: 45}
 */
export function centerOf(box) {
  return {x: box.x + box.w / 2, y: box.y + box.h / 2};
}

/**
 * Pure function. A point at box fractions (fx, fy) of an element, rotation included.
 *
 * @param {{x, y, w, h, rot?: number}} el
 * @param {number} fx - 0 left … 1 right
 * @param {number} fy - 0 top … 1 bottom
 * @returns {{x: number, y: number}}
 *
 * @example pointAt({x: 0, y: 0, w: 100, h: 50, rot: 0}, 1, 1) // {x: 100, y: 50}
 * @example pointAt({x: 0, y: 0, w: 100, h: 100, rot: 90}, 0, 0) // {x: 100, y: 0}
 */
export function pointAt(el, fx, fy) {
  return rotatePoint({x: el.x + fx * el.w, y: el.y + fy * el.h}, centerOf(el), el.rot ?? 0);
}

/**
 * Pure function. An element's four corners (top-left, top-right, bottom-right, bottom-left), rotation included.
 *
 * @param {object} el - element with x, y, w, h, rot (a connector gives its end points' box)
 * @returns {{x: number, y: number}[]}
 *
 * @example cornersOf({x: 0, y: 0, w: 10, h: 20, rot: 0}) // [{x: 0, y: 0}, {x: 10, y: 0}, {x: 10, y: 20}, {x: 0, y: 20}]
 */
export function cornersOf(el) {
  const box = el.type === "connector" ? {...boxOf(el), rot: 0} : el;
  return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([fx, fy]) => pointAt(box, fx, fy));
}

/**
 * Pure function. The axis-aligned box around points.
 *
 * @param {{x: number, y: number}[]} points
 * @returns {{x: number, y: number, w: number, h: number}}
 *
 * @example pointsBounds([{x: 5, y: 1}, {x: -5, y: 9}]) // {x: -5, y: 1, w: 10, h: 8}
 */
export function pointsBounds(points) {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return {x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y};
}

/**
 * Pure function. The axis-aligned bounds of an element as drawn (rotation included).
 *
 * @param {object} el
 * @returns {{x: number, y: number, w: number, h: number}}
 *
 * @example visualBounds({x: 0, y: 0, w: 100, h: 20, rot: 90}) // {x: 40, y: -40, w: 20, h: 100}
 * @example visualBounds({type: "connector", start: {x: 0, y: 30}, end: {x: 40, y: 0}}) // {x: 0, y: 0, w: 40, h: 30}
 */
export function visualBounds(el) {
  return pointsBounds(cornersOf(el));
}

/**
 * Pure function. The bounds of several boxes.
 *
 * @param {{x, y, w, h}[]} boxes - at least one
 * @returns {{x: number, y: number, w: number, h: number}}
 *
 * @example unionBounds([{x: 0, y: 0, w: 10, h: 10}, {x: 20, y: 5, w: 10, h: 10}]) // {x: 0, y: 0, w: 30, h: 15}
 */
export function unionBounds(boxes) {
  return pointsBounds(boxes.flatMap(b => [{x: b.x, y: b.y}, {x: b.x + b.w, y: b.y + b.h}]));
}

/**
 * Pure function. The box spanned by two points (a marquee drag).
 *
 * @param {{x, y}} a
 * @param {{x, y}} b
 * @returns {{x: number, y: number, w: number, h: number}}
 *
 * @example rectFromPoints({x: 50, y: 10}, {x: 20, y: 40}) // {x: 20, y: 10, w: 30, h: 30}
 */
export function rectFromPoints(a, b) {
  return pointsBounds([a, b]);
}

/**
 * Pure function. Whether box `inner` lies completely inside box `outer` (marquee selection).
 *
 * @param {{x, y, w, h}} outer
 * @param {{x, y, w, h}} inner
 * @returns {boolean}
 *
 * @example rectContains({x: 0, y: 0, w: 100, h: 100}, {x: 10, y: 10, w: 20, h: 20}) // true
 * @example rectContains({x: 0, y: 0, w: 100, h: 100}, {x: 90, y: 10, w: 20, h: 20}) // false
 */
export function rectContains(outer, inner) {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

/**
 * Pure function. A slide point in an element's own unrotated frame, as box fractions (0–1 inside the box).
 *
 * @param {{x, y}} p
 * @param {{x, y, w, h, rot?: number}} el
 * @returns {{x: number, y: number}}
 *
 * @example localFraction({x: 50, y: 25}, {x: 0, y: 0, w: 100, h: 50, rot: 0}) // {x: 0.5, y: 0.5}
 * @example localFraction({x: 100, y: 0}, {x: 0, y: 0, w: 100, h: 100, rot: 90}) // {x: 0, y: 0}
 */
export function localFraction(p, el) {
  const q = rotatePoint(p, centerOf(el), -(el.rot ?? 0));
  return {x: round2((q.x - el.x) / el.w), y: round2((q.y - el.y) / el.h)};
}

/**
 * Pure function. Resize a (possibly rotated) box by dragging one of its handles to a pointer. The opposite handle stays
 * put (or the centre, with fromCenter). Dragging past the opposite side flips the box (flipX / flipY report it).
 * keepAspect keeps w/h: corners follow the larger change; side handles grow the other side about the centre.
 *
 * @param {{x, y, w, h}} box - the box when the drag started
 * @param {number} rot - its rotation in degrees
 * @param {string} handle - a key of HANDLES
 * @param {{x, y}} pointer - slide point of the pointer
 * @param {{keepAspect?: boolean, fromCenter?: boolean}} [opts]
 * @returns {{x: number, y: number, w: number, h: number, flipX: boolean, flipY: boolean}}
 *
 * @example resizeBox({x: 0, y: 0, w: 100, h: 50}, 0, "se", {x: 200, y: 100}) // {x: 0, y: 0, w: 200, h: 100, flipX: false, flipY: false}
 * @example resizeBox({x: 0, y: 0, w: 100, h: 50}, 0, "w", {x: 40, y: 0}) // {x: 40, y: 0, w: 60, h: 50, flipX: false, flipY: false}
 * @example resizeBox({x: 0, y: 0, w: 100, h: 50}, 0, "e", {x: 150, y: 9}, {fromCenter: true}) // {x: -50, y: 0, w: 200, h: 50, flipX: false, flipY: false}
 * @example resizeBox({x: 0, y: 0, w: 100, h: 50}, 0, "se", {x: 300, y: 60}, {keepAspect: true}) // {x: 0, y: 0, w: 300, h: 150, flipX: false, flipY: false}
 * @example resizeBox({x: 0, y: 0, w: 100, h: 50}, 0, "e", {x: -50, y: 0}) // {x: -50, y: 0, w: 50, h: 50, flipX: true, flipY: false}
 */
export function resizeBox(box, rot, handle, pointer, opts = {}) {
  const [hx, hy] = HANDLES[handle];
  const c = centerOf(box);
  const local = rotatePoint(pointer, c, -rot);
  const lp = {x: local.x - c.x, y: local.y - c.y};
  const k = opts.fromCenter ? 2 : 1;
  const axis = (h, size, p) => {  // signed new size and new local centre along one axis
    if (h === 0.5) return {size, mid: 0, moving: false};
    const dir = h > 0.5 ? 1 : -1, anchor = opts.fromCenter ? 0 : -dir * size / 2;
    const signed = k * (p - anchor) * dir;
    return {size: signed, mid: opts.fromCenter ? 0 : anchor + dir * signed / 2, moving: true};
  };
  const ax = axis(hx, box.w, lp.x), ay = axis(hy, box.h, lp.y);
  if (opts.keepAspect && box.h > 0 && box.w > 0) {
    const ratio = box.w / box.h;
    if (ax.moving && ay.moving) {
      if (Math.abs(ax.size) / box.w >= Math.abs(ay.size) / box.h) fixAxis(ay, hy, Math.sign(ay.size || 1) * Math.abs(ax.size) / ratio, box.h, opts.fromCenter);
      else fixAxis(ax, hx, Math.sign(ax.size || 1) * Math.abs(ay.size) * ratio, box.w, opts.fromCenter);
    } else if (ax.moving) { ay.size = Math.abs(ax.size) / ratio; ay.mid = 0; }
    else if (ay.moving) { ax.size = Math.abs(ay.size) * ratio; ax.mid = 0; }
  }
  const w = Math.max(MIN_SIZE, Math.abs(ax.size)), h = Math.max(MIN_SIZE, Math.abs(ay.size));
  const mid = rotatePoint({x: c.x + ax.mid, y: c.y + ay.mid}, c, rot);
  return {x: round2(mid.x - w / 2), y: round2(mid.y - h / 2), w: round2(w), h: round2(h), flipX: ax.size < 0, flipY: ay.size < 0};
}

/**
 * Pure function (mutates only its own fresh `axis` record). Set an axis of resizeBox to a signed size, keeping its anchor.
 *
 * @param {{size: number, mid: number}} axis
 * @param {number} h - handle fraction on this axis
 * @param {number} signed - new signed size
 * @param {number} size - size when the drag started
 * @param {boolean} fromCenter
 *
 * @example // fixAxis(a, 1, 120, 50, false) sets a.size = 120 and a.mid = 35
 */
function fixAxis(axis, h, signed, size, fromCenter) {
  const dir = h > 0.5 ? 1 : -1, anchor = fromCenter ? 0 : -dir * size / 2;
  axis.size = signed;
  axis.mid = fromCenter ? 0 : anchor + dir * signed / 2;
}

/**
 * Pure function. The angle of a rotation handle dragged to a pointer: 0 when the pointer is straight above the centre.
 *
 * @param {{x, y}} center
 * @param {{x, y}} pointer
 * @returns {number} degrees in [0, 360)
 *
 * @example angleFromPointer({x: 0, y: 0}, {x: 10, y: 0}) // 90
 * @example angleFromPointer({x: 0, y: 0}, {x: 0, y: -5}) // 0
 */
export function angleFromPointer(center, pointer) {
  return normalizeAngle(Math.atan2(pointer.y - center.y, pointer.x - center.x) / RAD + 90);
}

/**
 * Pure function. An angle in [0, 360), rounded to 0.1 degree.
 *
 * @param {number} deg
 * @returns {number}
 *
 * @example normalizeAngle(-90) // 270
 * @example normalizeAngle(725.04) // 5
 */
export function normalizeAngle(deg) {
  return (Math.round((((deg % 360) + 360) % 360) * 10) / 10) % 360;
}

/**
 * Pure function. Snap an angle: to multiples of `step` when stepping, else to a right angle when within `magnet` degrees.
 *
 * @param {number} deg
 * @param {{step?: number, magnet?: number}} opts - step: hard step (Shift); magnet: soft pull to 0/90/180/270
 * @returns {number}
 *
 * @example snapAngle(52, {step: 15}) // 45
 * @example snapAngle(88, {magnet: 3}) // 90
 * @example snapAngle(80, {magnet: 3}) // 80
 */
export function snapAngle(deg, {step = 0, magnet = 0} = {}) {
  if (step) return normalizeAngle(Math.round(deg / step) * step);
  const right = Math.round(deg / 90) * 90;
  return normalizeAngle(Math.abs(deg - right) <= magnet ? right : deg);
}

/**
 * Pure function. An element moved by (dx, dy): its box, a group's children, a connector's ends.
 *
 * @param {object} el
 * @param {number} dx
 * @param {number} dy
 * @returns {object} a new element
 *
 * @example translateElement({x: 1, y: 2, w: 5, h: 5}, 10, 20) // {x: 11, y: 22, w: 5, h: 5}
 * @example translateElement({type: "connector", start: {x: 0, y: 0}, end: {x: 5, y: 5, elementId: "a"}}, 1, 1).end // {x: 6, y: 6, elementId: "a"}
 */
export function translateElement(el, dx, dy) {
  if (el.type === "connector") return {...el, start: {...el.start, x: round2(el.start.x + dx), y: round2(el.start.y + dy)}, end: {...el.end, x: round2(el.end.x + dx), y: round2(el.end.y + dy)}};
  const moved = {...el, x: round2(el.x + dx), y: round2(el.y + dy)};
  if (el.type === "group") moved.children = el.children.map(child => translateElement(child, dx, dy));
  return moved;
}

/**
 * Pure function. A point mapped from one box to another (same relative position).
 *
 * @param {{x, y}} p
 * @param {{x, y, w, h}} from
 * @param {{x, y, w, h}} to
 * @returns {{x: number, y: number}}
 *
 * @example mapPoint({x: 5, y: 5}, {x: 0, y: 0, w: 10, h: 10}, {x: 100, y: 0, w: 20, h: 40}) // {x: 110, y: 20}
 */
export function mapPoint(p, from, to) {
  const sx = from.w ? to.w / from.w : 1, sy = from.h ? to.h / from.h : 1;
  return {x: round2(to.x + (p.x - from.x) * sx), y: round2(to.y + (p.y - from.y) * sy)};
}

/**
 * Pure function. An element mapped from one box to another: used to scale a multi-selection or a group's children with
 * its box. A rotated element keeps its angle; its centre maps exactly and its sides scale by the box ratios (swapped
 * near 90°), which is exact for right angles and close otherwise.
 *
 * @param {object} el
 * @param {{x, y, w, h}} from
 * @param {{x, y, w, h}} to
 * @returns {object} a new element
 *
 * @example mapElement({x: 10, y: 10, w: 10, h: 10, rot: 0}, {x: 0, y: 0, w: 100, h: 100}, {x: 0, y: 0, w: 200, h: 50}) // {x: 20, y: 5, w: 20, h: 5, rot: 0}
 */
export function mapElement(el, from, to) {
  if (el.type === "connector") return {...el, start: {...el.start, ...mapPoint(el.start, from, to)}, end: {...el.end, ...mapPoint(el.end, from, to)}};
  const sx = from.w ? to.w / from.w : 1, sy = from.h ? to.h / from.h : 1;
  const sideways = Math.round(normalizeAngle(el.rot ?? 0) / 90) % 2 === 1;
  const w = round2(el.w * (sideways ? sy : sx)), h = round2(el.h * (sideways ? sx : sy));
  const c = mapPoint(centerOf(el), from, to);
  const mapped = {...el, x: round2(c.x - w / 2), y: round2(c.y - h / 2), w, h};
  if (el.type === "group") mapped.children = el.children.map(child => mapElement(child, el, mapped));
  return mapped;
}

/**
 * Pure function. An element rotated by `deg` about a centre: its centre moves round the circle and its angle grows.
 * A connector's ends move round the circle.
 *
 * @param {object} el
 * @param {{x, y}} c
 * @param {number} deg
 * @returns {object}
 *
 * @example rotateElementAbout({x: 10, y: -5, w: 10, h: 10, rot: 0}, {x: 0, y: 0}, 90) // {x: -5, y: 10, w: 10, h: 10, rot: 90}
 */
export function rotateElementAbout(el, c, deg) {
  if (el.type === "connector") return {...el, start: {...el.start, ...rotatePoint(el.start, c, deg)}, end: {...el.end, ...rotatePoint(el.end, c, deg)}};
  const mid = rotatePoint(centerOf(el), c, deg);
  return translateElement({...el, rot: normalizeAngle((el.rot ?? 0) + deg)}, round2(mid.x - el.w / 2 - el.x), round2(mid.y - el.h / 2 - el.y));
}

/**
 * Pure function. A group's children as free elements, its rotation and flips baked into each child.
 *
 * @param {object} group
 * @returns {object[]}
 *
 * @example ungroupChildren({type: "group", x: 0, y: 0, w: 20, h: 10, rot: 0, children: [{x: 0, y: 0, w: 5, h: 5, rot: 0}]}) // [{x: 0, y: 0, w: 5, h: 5, rot: 0}]
 * @example ungroupChildren({type: "group", x: 0, y: 0, w: 20, h: 20, rot: 90, children: [{x: 0, y: 0, w: 10, h: 10, rot: 0}]})[0] // {x: 10, y: 0, w: 10, h: 10, rot: 90}
 */
export function ungroupChildren(group) {
  const c = centerOf(group);
  return group.children.map(child => {
    let el = child;
    if (group.flipH || group.flipV) el = flipElementIn(el, c, group.flipH, group.flipV);
    return group.rot ? rotateElementAbout(el, c, group.rot) : el;
  });
}

/**
 * Pure function. An element mirrored across vertical (h) and/or horizontal (v) lines through `c`: its box moves to the
 * mirrored place, its flip flags toggle and its angle mirrors. A connector's ends mirror.
 *
 * @param {object} el
 * @param {{x, y}} c
 * @param {boolean} h - mirror left-right
 * @param {boolean} v - mirror top-bottom
 * @returns {object}
 *
 * @example flipElementIn({x: 0, y: 0, w: 10, h: 10, rot: 30, flipH: false}, {x: 50, y: 50}, true, false) // {x: 90, y: 0, w: 10, h: 10, rot: 330, flipH: true}
 */
export function flipElementIn(el, c, h, v) {
  const mirror = p => ({x: h ? round2(2 * c.x - p.x) : p.x, y: v ? round2(2 * c.y - p.y) : p.y});
  if (el.type === "connector") return {...el, start: {...el.start, ...mirror(el.start)}, end: {...el.end, ...mirror(el.end)}};
  const mid = mirror(centerOf(el));
  const rot = h !== v ? normalizeAngle(-(el.rot ?? 0)) : el.rot ?? 0;
  const inner = el.type === "group" ? {...el, rot, children: el.children.map(child => flipElementIn(child, centerOf(el), h, v))} : {...el, rot};
  const flipped = translateElement(inner, round2(mid.x - el.w / 2 - el.x), round2(mid.y - el.h / 2 - el.y));
  if (el.type === "group") return flipped;  // the children carry the mirror; the group's own flags stay
  if (h) flipped.flipH = !el.flipH;
  if (v) flipped.flipV = !el.flipV;
  return flipped;
}

/**
 * Pure function. The three lines of a box along an axis: start, centre, end.
 *
 * @param {{x, y, w, h}} box
 * @param {"x"|"y"} axis
 * @returns {number[]}
 *
 * @example boxLines({x: 10, y: 0, w: 100, h: 20}, "x") // [10, 60, 110]
 */
export function boxLines(box, axis) {
  const start = axis === "x" ? box.x : box.y, size = axis === "x" ? box.w : box.h;
  return [start, start + size / 2, start + size];
}

/**
 * Pure function. The lines a moving box can snap to: the slide's edges and centre, and every other box's edges and
 * centre. Each line remembers the box it came from (for drawing the guide's extent).
 *
 * @param {{x, y, w, h}[]} others - boxes of elements that are not moving
 * @param {{w: number, h: number}} slide
 * @returns {{x: {v: number, box: object}[], y: {v: number, box: object}[]}}
 *
 * @example snapTargets([], {w: 100, h: 50}).x.map(t => t.v) // [0, 50, 100]
 */
export function snapTargets(others, slide) {
  const slideBox = {x: 0, y: 0, w: slide.w, h: slide.h};
  const all = [slideBox, ...others];
  return {
    x: all.flatMap(box => boxLines(box, "x").map(v => ({v, box}))),
    y: all.flatMap(box => boxLines(box, "y").map(v => ({v, box}))),
  };
}

/**
 * Pure function. Positions the box's start could take so that its gaps to neighbours along an axis are equal to each
 * other or to a gap already between two neighbours. Only boxes that overlap the moving box across the axis count.
 *
 * @param {{x, y, w, h}} box
 * @param {{x, y, w, h}[]} others
 * @param {"x"|"y"} axis
 * @returns {{start: number, gaps: {a: number, b: number, at: number}[]}[]} each gap runs a → b along the axis, drawn at `at` across it
 *
 * @example spacingTargets({x: 45, y: 0, w: 10, h: 10}, [{x: 0, y: 0, w: 10, h: 10}, {x: 90, y: 0, w: 10, h: 10}], "x")[0].start // 45
 */
export function spacingTargets(box, others, axis) {
  const t = axis === "x" ? b => b : b => ({x: b.y, y: b.x, w: b.h, h: b.w});
  const me = t(box);
  const across = b => Math.min(b.y + b.h, me.y + me.h) - Math.max(b.y, me.y) > 0;
  const row = others.map(t).filter(across);
  const mid = me.x + me.w / 2;
  const lefts = row.filter(b => b.x + b.w <= mid).sort((a, b) => (b.x + b.w) - (a.x + a.w));
  const rights = row.filter(b => b.x >= mid).sort((a, b) => a.x - b.x);
  const at = (a, b) => (Math.max(a.y, b.y) + Math.min(a.y + a.h, b.y + b.h)) / 2;
  const out = [];
  const [l1, r1] = [lefts[0], rights[0]];
  if (l1 && r1) {
    const start = (l1.x + l1.w + r1.x - me.w) / 2;
    if (start >= l1.x + l1.w) out.push({start, gaps: [{a: l1.x + l1.w, b: start, at: at(l1, me)}, {a: start + me.w, b: r1.x, at: at(r1, me)}]});
  }
  if (l1) {
    const l2 = row.filter(b => b !== l1 && b.x + b.w <= l1.x).sort((a, b) => (b.x + b.w) - (a.x + a.w))[0];
    if (l2) { const gap = l1.x - (l2.x + l2.w), start = l1.x + l1.w + gap; out.push({start, gaps: [{a: l2.x + l2.w, b: l1.x, at: at(l2, l1)}, {a: l1.x + l1.w, b: start, at: at(l1, me)}]}); }
  }
  if (r1) {
    const r2 = row.filter(b => b !== r1 && b.x >= r1.x + r1.w).sort((a, b) => a.x - b.x)[0];
    if (r2) { const gap = r2.x - (r1.x + r1.w), start = r1.x - gap - me.w; out.push({start, gaps: [{a: r1.x + r1.w, b: r2.x, at: at(r1, r2)}, {a: start + me.w, b: r1.x, at: at(r1, me)}]}); }
  }
  return out;
}

/**
 * Pure function. The best snap of a moving box along one axis: the smallest shift (within `threshold`) that puts one of
 * its lines on a target line, an equal-spacing position, or a grid line.
 *
 * @param {{x, y, w, h}} box
 * @param {"x"|"y"} axis
 * @param {{v: number}[]} lines - snapTargets(...)[axis]
 * @param {{start: number}[]} spacings - spacingTargets(...)
 * @param {number} threshold - slide units
 * @param {number} [grid] - grid spacing, or 0 for none
 * @returns {number} the shift (0 when nothing is close)
 *
 * @example snapShift({x: 47, y: 0, w: 10, h: 10}, "x", [{v: 50}], [], 4) // -2
 * @example snapShift({x: 30, y: 0, w: 10, h: 10}, "x", [{v: 50}], [], 4) // 0
 * @example snapShift({x: 38, y: 0, w: 10, h: 10}, "x", [], [], 4, 40) // 2
 */
export function snapShift(box, axis, lines, spacings, threshold, grid = 0) {
  let best = 0, bestDistance = threshold;
  const consider = shift => { if (Math.abs(shift) < bestDistance) { best = shift; bestDistance = Math.abs(shift); } };
  const own = boxLines(box, axis);
  for (const line of lines) for (const v of own) consider(line.v - v);
  const start = own[0];
  for (const s of spacings) consider(s.start - start);
  if (grid) for (const v of [own[0], own[2]]) consider(Math.round(v / grid) * grid - v);
  return round2(best);
}

/**
 * Pure function. A single coordinate (a dragged handle or a drawing pointer) pulled onto the nearest target line or grid
 * line within `threshold`.
 *
 * @param {number} v
 * @param {{v: number}[]} lines
 * @param {number} threshold - slide units
 * @param {number} [grid] - grid spacing, or 0 for none
 * @returns {number}
 *
 * @example snapValue(98, [{v: 100}, {v: 0}], 4) // 100
 * @example snapValue(90, [{v: 100}], 4) // 90
 * @example snapValue(83, [], 4, 40) // 80
 */
export function snapValue(v, lines, threshold, grid = 0) {
  let best = v, distance = threshold;
  const consider = target => { if (Math.abs(target - v) < distance) { best = target; distance = Math.abs(target - v); } };
  for (const line of lines) consider(line.v);
  if (grid) consider(Math.round(v / grid) * grid);
  return best;
}

/**
 * Pure function. The guide lines to draw for a box that has snapped: every target line one of its lines lies on (spanning
 * the box and the target's box), and the equal-spacing gaps it matches.
 *
 * @param {{x, y, w, h}} box
 * @param {{x: {v, box}[], y: {v, box}[]}} targets - snapTargets(...)
 * @param {{x: object[], y: object[]}} spacings - spacingTargets(...) for each axis
 * @returns {{x1: number, y1: number, x2: number, y2: number, kind: "line"|"gap"}[]}
 *
 * @example snapGuides({x: 0, y: 10, w: 10, h: 10}, {x: [{v: 0, box: {x: 0, y: 50, w: 5, h: 5}}], y: []}, {x: [], y: []}) // [{x1: 0, y1: 10, x2: 0, y2: 55, kind: "line"}]
 */
export function snapGuides(box, targets, spacings) {
  const EPS = 0.01;  // slide units: lines this close count as the same line
  const guides = [];
  for (const axis of ["x", "y"]) {
    const own = boxLines(box, axis);
    for (const t of targets[axis]) {
      if (!own.some(v => Math.abs(v - t.v) < EPS)) continue;
      const lo = axis === "x" ? Math.min(box.y, t.box.y) : Math.min(box.x, t.box.x);
      const hi = axis === "x" ? Math.max(box.y + box.h, t.box.y + t.box.h) : Math.max(box.x + box.w, t.box.x + t.box.w);
      guides.push(axis === "x" ? {x1: t.v, y1: lo, x2: t.v, y2: hi, kind: "line"} : {x1: lo, y1: t.v, x2: hi, y2: t.v, kind: "line"});
    }
    for (const s of spacings[axis]) {
      if (Math.abs(s.start - own[0]) >= EPS) continue;
      for (const g of s.gaps) guides.push(axis === "x" ? {x1: g.a, y1: g.at, x2: g.b, y2: g.at, kind: "gap"} : {x1: g.at, y1: g.a, x2: g.at, y2: g.b, kind: "gap"});
    }
  }
  return guides;
}

/**
 * Pure function. Shifts that align boxes: to their common bounds (or to `target`, e.g. the slide, for one box).
 *
 * @param {{x, y, w, h}[]} boxes
 * @param {"left"|"center"|"right"|"top"|"middle"|"bottom"} mode
 * @param {{x, y, w, h}} [target] - default: the boxes' bounds
 * @returns {{dx: number, dy: number}[]}
 *
 * @example alignShifts([{x: 0, y: 0, w: 10, h: 10}, {x: 20, y: 5, w: 10, h: 10}], "left") // [{dx: 0, dy: 0}, {dx: -20, dy: 0}]
 * @example alignShifts([{x: 0, y: 0, w: 10, h: 10}], "center", {x: 0, y: 0, w: 100, h: 50}) // [{dx: 45, dy: 0}]
 */
export function alignShifts(boxes, mode, target = unionBounds(boxes)) {
  return boxes.map(b => {
    const dx = {left: target.x - b.x, center: target.x + target.w / 2 - (b.x + b.w / 2), right: target.x + target.w - (b.x + b.w)}[mode] ?? 0;
    const dy = {top: target.y - b.y, middle: target.y + target.h / 2 - (b.y + b.h / 2), bottom: target.y + target.h - (b.y + b.h)}[mode] ?? 0;
    return {dx: round2(dx), dy: round2(dy)};
  });
}

/**
 * Pure function. Shifts that space boxes evenly along an axis: the outermost two stay, the gaps between all become equal.
 * With one box, it centres on `target` instead (distributing one object on the slide).
 *
 * @param {{x, y, w, h}[]} boxes
 * @param {"x"|"y"} axis
 * @param {{x, y, w, h}} [target]
 * @returns {{dx: number, dy: number}[]} in the order of `boxes`
 *
 * @example distributeShifts([{x: 0, y: 0, w: 10, h: 1}, {x: 15, y: 0, w: 10, h: 1}, {x: 50, y: 0, w: 10, h: 1}], "x") // [{dx: 0, dy: 0}, {dx: 10, dy: 0}, {dx: 0, dy: 0}]
 */
export function distributeShifts(boxes, axis, target) {
  if (boxes.length < 3) return target && boxes.length === 1 ? alignShifts(boxes, axis === "x" ? "center" : "middle", target) : boxes.map(() => ({dx: 0, dy: 0}));
  const pos = b => axis === "x" ? b.x : b.y, size = b => axis === "x" ? b.w : b.h;
  const order = boxes.map((b, i) => i).sort((a, b) => pos(boxes[a]) - pos(boxes[b]));
  const first = boxes[order[0]], last = boxes[order.at(-1)];
  const span = pos(last) + size(last) - pos(first);
  const gap = (span - boxes.reduce((sum, b) => sum + size(b), 0)) / (boxes.length - 1);
  const shifts = boxes.map(() => ({dx: 0, dy: 0}));
  let cursor = pos(first);
  for (const i of order) {
    const d = round2(cursor - pos(boxes[i]));
    shifts[i] = axis === "x" ? {dx: d, dy: 0} : {dx: 0, dy: d};
    cursor += size(boxes[i]) + gap;
  }
  return shifts;
}

/**
 * Pure function. An image element's crop as a frame centred on the element: `vis` is the shown part and `full` the
 * whole image, both in the element's unrotated frame with the origin at its centre. Flips swap the crop sides as drawn.
 *
 * @param {{x, y, w, h, rot?: number, flipH?: boolean, flipV?: boolean, crop?: {l, t, r, b}}} el
 * @returns {{c0: {x, y}, rot: number, vis: {x, y, w, h}, full: {x, y, w, h}}}
 *
 * @example cropFrame({x: 0, y: 0, w: 50, h: 100, crop: {l: 0.5, t: 0, r: 0, b: 0}}).full // {x: -75, y: -50, w: 100, h: 100}
 */
export function cropFrame(el) {
  const crop = el.crop ?? {l: 0, t: 0, r: 0, b: 0};
  const [l, r] = el.flipH ? [crop.r, crop.l] : [crop.l, crop.r];
  const [t, b] = el.flipV ? [crop.b, crop.t] : [crop.t, crop.b];
  const fw = el.w / (1 - l - r), fh = el.h / (1 - t - b);
  return {c0: centerOf(el), rot: el.rot ?? 0, vis: {x: -el.w / 2, y: -el.h / 2, w: el.w, h: el.h}, full: {x: round2(-el.w / 2 - l * fw), y: round2(-el.h / 2 - t * fh), w: round2(fw), h: round2(fh)}};
}

/**
 * Pure function. The element box and crop that show `vis` of `full` (the inverse of cropFrame).
 *
 * @param {{c0, rot, vis, full}} frame
 * @param {{flipH?: boolean, flipV?: boolean}} [flips]
 * @returns {{x: number, y: number, w: number, h: number, crop: {l: number, t: number, r: number, b: number}}}
 *
 * @example applyCropFrame({c0: {x: 25, y: 50}, rot: 0, vis: {x: -25, y: -50, w: 50, h: 100}, full: {x: -75, y: -50, w: 100, h: 100}}) // {x: 0, y: 0, w: 50, h: 100, crop: {l: 0.5, t: 0, r: 0, b: 0}}
 */
export function applyCropFrame({c0, rot, vis, full}, flips = {}) {
  const frac = v => Math.round(v * 10000) / 10000 + 0;  // crop fractions keep 4 decimals: sub-pixel on any image
  const l = frac((vis.x - full.x) / full.w), r = frac((full.x + full.w - vis.x - vis.w) / full.w);
  const t = frac((vis.y - full.y) / full.h), b = frac((full.y + full.h - vis.y - vis.h) / full.h);
  const mid = rotatePoint({x: c0.x + vis.x + vis.w / 2, y: c0.y + vis.y + vis.h / 2}, c0, rot);
  return {x: round2(mid.x - vis.w / 2), y: round2(mid.y - vis.h / 2), w: round2(vis.w), h: round2(vis.h),
    crop: {l: flips.flipH ? r : l, t: flips.flipV ? b : t, r: flips.flipH ? l : r, b: flips.flipV ? t : b}};
}

/**
 * Pure function. A crop frame's shown part dragged by one handle to a local point, kept inside the whole image.
 *
 * @param {{x, y, w, h}} vis
 * @param {{x, y, w, h}} full
 * @param {string} handle - a key of HANDLES
 * @param {{x, y}} p - pointer in the frame (origin at the element's centre when cropping began, unrotated)
 * @returns {{x: number, y: number, w: number, h: number}}
 *
 * @example cropVisible({x: -50, y: -50, w: 100, h: 100}, {x: -50, y: -50, w: 100, h: 100}, "w", {x: -20, y: 0}) // {x: -20, y: -50, w: 70, h: 100}
 * @example cropVisible({x: -50, y: -50, w: 100, h: 100}, {x: -50, y: -50, w: 100, h: 100}, "e", {x: 90, y: 0}) // {x: -50, y: -50, w: 100, h: 100}
 */
export function cropVisible(vis, full, handle, p) {
  const [hx, hy] = HANDLES[handle];
  let [x1, y1, x2, y2] = [vis.x, vis.y, vis.x + vis.w, vis.y + vis.h];
  const clampX = v => Math.min(full.x + full.w, Math.max(full.x, v)), clampY = v => Math.min(full.y + full.h, Math.max(full.y, v));
  if (hx === 0) x1 = Math.min(clampX(p.x), x2 - MIN_SIZE);
  if (hx === 1) x2 = Math.max(clampX(p.x), x1 + MIN_SIZE);
  if (hy === 0) y1 = Math.min(clampY(p.y), y2 - MIN_SIZE);
  if (hy === 1) y2 = Math.max(clampY(p.y), y1 + MIN_SIZE);
  return {x: round2(x1), y: round2(y1), w: round2(x2 - x1), h: round2(y2 - y1)};
}

/**
 * Pure function. The whole image of a crop frame panned by (dx, dy), kept covering the shown part.
 *
 * @param {{x, y, w, h}} full
 * @param {{x, y, w, h}} vis
 * @param {number} dx
 * @param {number} dy
 * @returns {{x: number, y: number, w: number, h: number}}
 *
 * @example panFull({x: -60, y: -50, w: 120, h: 100}, {x: -50, y: -50, w: 100, h: 100}, 30, 5) // {x: -50, y: -50, w: 120, h: 100}
 */
export function panFull(full, vis, dx, dy) {
  const x = Math.min(vis.x, Math.max(vis.x + vis.w - full.w, full.x + dx));
  const y = Math.min(vis.y, Math.max(vis.y + vis.h - full.h, full.y + dy));
  return {...full, x: round2(x), y: round2(y)};
}

/**
 * Pure function. A point constrained to the nearest 45° direction from an origin (Shift while drawing a line).
 *
 * @param {{x, y}} origin
 * @param {{x, y}} p
 * @returns {{x: number, y: number}}
 *
 * @example constrain45({x: 0, y: 0}, {x: 10, y: 1}) // {x: 10, y: 0}
 * @example constrain45({x: 0, y: 0}, {x: 10, y: 9}) // {x: 9.5, y: 9.5}
 */
export function constrain45(origin, p) {
  const dx = p.x - origin.x, dy = p.y - origin.y;
  const a = Math.round(Math.atan2(dy, dx) / (45 * RAD)) * 45 * RAD;
  const len = Math.hypot(dx, dy) * Math.cos(Math.atan2(dy, dx) - a);
  return {x: round2(origin.x + Math.cos(a) * len), y: round2(origin.y + Math.sin(a) * len)};
}
