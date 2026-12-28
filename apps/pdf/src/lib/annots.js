/**
 * Annotation geometry for the editor: making new annotations from gestures, hit tests, resize handles and drags.
 * Everything is in PDF user space (points, y up) as in model.js, so it does not care how the page is shown or rotated.
 */
import {newId, NOTE_SIZE, translateAnnot, annotBounds} from "./model.js";

export const DEFAULT_BOX = {rect: [150, 70], ellipse: [150, 90], freetext: [200, 48], stamp: [150, 44]};  // [w, h] in points: what a plain click creates
export const MIN_DRAG = 3;  // points: a pointer drag shorter than this counts as a click
export const INK_SPACING = 0.75;  // points: a pen stroke records a point only after moving this far, so a slow hand does not store thousands of points
const HANDLE_NAMES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
export const RESIZABLE = new Set(["rect", "ellipse", "freetext", "stamp"]);

/**
 * Pure function. A rectangle [x1, y1, x2, y2] (x1 < x2, y1 < y2) from two corner points.
 *
 * @param {number[]} a - [x, y]
 * @param {number[]} b - [x, y]
 * @returns {number[]}
 *
 * @example rectOf([10, 50], [0, 20]) // [0, 20, 10, 50]
 */
export const rectOf = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];

/**
 * Pure function. A rectangle of the given size centred on a point.
 *
 * @param {number[]} centre - [x, y]
 * @param {number[]} size - [w, h]
 * @returns {number[]}
 *
 * @example centredRect([100, 100], [40, 20]) // [80, 90, 120, 110]
 */
export const centredRect = ([x, y], [w, h]) => [x - w / 2, y - h / 2, x + w / 2, y + h / 2];

/**
 * Pure function. The values every new annotation shares.
 *
 * @param {string} type - ANNOT_TYPES value
 * @param {object} style - {color: number[], opacity: number}
 * @param {string} author - Who made it
 * @returns {object}
 */
export function baseAnnot(type, style, author) {
  return {id: newId("a"), type, color: style.color, opacity: style.opacity, contents: "", author, modified: new Date().toISOString()};
}

/**
 * Pure function. The distance from a point to a line segment.
 *
 * @param {number[]} p - [x, y]
 * @param {number[]} a - Segment start
 * @param {number[]} b - Segment end
 * @returns {number}
 *
 * @example distanceToSegment([5, 3], [0, 0], [10, 0]) // 3
 * @example distanceToSegment([-4, 3], [0, 0], [10, 0]) // 5
 */
export function distanceToSegment(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const length2 = dx * dx + dy * dy;
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/**
 * Pure function. Whether a point is within `slop` points of the annotation (inside a filled shape, near a stroke).
 *
 * @param {object} annot - Annot
 * @param {number[]} p - [x, y] in PDF space
 * @param {number} slop - Extra reach in points (a few screen pixels, converted by the caller)
 * @returns {boolean}
 *
 * @example hitAnnot({type: "rect", rect: [0, 0, 100, 50], width: 2, fill: null}, [50, 25], 1) // false (hollow: only its edge)
 * @example hitAnnot({type: "rect", rect: [0, 0, 100, 50], width: 2, fill: null}, [0.5, 25], 1) // true
 * @example hitAnnot({type: "ink", paths: [[0, 0, 10, 0]], width: 2}, [5, 1.5], 1) // true
 * @example hitAnnot({type: "note", x: 0, y: 20}, [10, 10], 0) // true
 */
export function hitAnnot(annot, p, slop) {
  const [x1, y1, x2, y2] = annotBounds(annot);
  const inside = (pad = 0) => p[0] >= x1 - pad && p[0] <= x2 + pad && p[1] >= y1 - pad && p[1] <= y2 + pad;
  switch (annot.type) {
    case "highlight": case "underline": case "strikeout":
      return annot.quads.some(q => {
        const xs = [q[0], q[2], q[4], q[6]], ys = [q[1], q[3], q[5], q[7]];
        return p[0] >= Math.min(...xs) - slop && p[0] <= Math.max(...xs) + slop && p[1] >= Math.min(...ys) - slop && p[1] <= Math.max(...ys) + slop;
      });
    case "note": case "freetext": case "stamp":
      return inside(slop);
    case "rect":
      return annot.fill ? inside(slop) : inside(slop + annot.width / 2) && !(p[0] > x1 + slop + annot.width / 2 && p[0] < x2 - slop - annot.width / 2 && p[1] > y1 + slop + annot.width / 2 && p[1] < y2 - slop - annot.width / 2);
    case "ellipse": {
      const rx = (x2 - x1) / 2, ry = (y2 - y1) / 2;
      if (rx <= 0 || ry <= 0) return inside(slop);
      const r = Math.hypot((p[0] - (x1 + rx)) / rx, (p[1] - (y1 + ry)) / ry);
      const edge = (slop + annot.width / 2) / Math.min(rx, ry);
      return annot.fill ? r <= 1 + edge : Math.abs(r - 1) <= edge;
    }
    case "ink":
      return annot.paths.some(path => {
        if (path.length === 2) return Math.hypot(p[0] - path[0], p[1] - path[1]) <= slop + annot.width / 2;
        for (let i = 0; i + 3 < path.length; i += 2) if (distanceToSegment(p, [path[i], path[i + 1]], [path[i + 2], path[i + 3]]) <= slop + annot.width / 2) return true;
        return false;
      });
    case "line":
      return distanceToSegment(p, annot.points.slice(0, 2), annot.points.slice(2)) <= slop + Math.max(annot.width, 1) / 2;
  }
  return false;
}

/**
 * Pure function. The handles of a selected annotation: eight around a box, two ends of a line, none otherwise.
 *
 * @param {object} annot - Annot
 * @returns {{id: string, x: number, y: number}[]}
 *
 * @example handlesOf({type: "line", points: [0, 0, 10, 5]}) // [{id: "p1", x: 0, y: 0}, {id: "p2", x: 10, y: 5}]
 * @example handlesOf({type: "rect", rect: [0, 0, 10, 20]}).map(h => h.id) // ["nw", "n", "ne", "e", "se", "s", "sw", "w"]
 * @example handlesOf({type: "ink", paths: []}) // []
 */
export function handlesOf(annot) {
  if (annot.type === "line") return [{id: "p1", x: annot.points[0], y: annot.points[1]}, {id: "p2", x: annot.points[2], y: annot.points[3]}];
  if (!RESIZABLE.has(annot.type)) return [];
  const [x1, y1, x2, y2] = annot.rect, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const at = {nw: [x1, y2], n: [mx, y2], ne: [x2, y2], e: [x2, my], se: [x2, y1], s: [mx, y1], sw: [x1, y1], w: [x1, my]};
  return HANDLE_NAMES.map(id => ({id, x: at[id][0], y: at[id][1]}));
}

/**
 * Pure function. The annotation after dragging one of its handles to a point. A box keeps at least `min` points of width and
 * height and flips over when the handle crosses the opposite side.
 *
 * @param {object} annot - The annotation as it was when the drag began
 * @param {string} handle - A handlesOf id
 * @param {number[]} p - [x, y] pointer in PDF space
 * @param {number} [min] - Smallest box edge in points
 * @returns {object}
 *
 * @example resizeAnnot({type: "rect", rect: [0, 0, 10, 10]}, "se", [20, -5]).rect // [0, -5, 20, 10]
 * @example resizeAnnot({type: "rect", rect: [0, 0, 10, 10]}, "e", [-10, 3]).rect // [-10, 0, 0, 10]
 * @example resizeAnnot({type: "line", points: [0, 0, 10, 5]}, "p2", [1, 1]).points // [0, 0, 1, 1]
 */
export function resizeAnnot(annot, handle, p, min = 4) {
  if (annot.type === "line") {
    const points = [...annot.points];
    points.splice(handle === "p1" ? 0 : 2, 2, p[0], p[1]);
    return {...annot, points};
  }
  const [x1, y1, x2, y2] = annot.rect;
  let [ax, ay, bx, by] = [x1, y1, x2, y2];  // the corner opposite the handle stays; the handle's own sides follow the pointer
  if (handle.includes("w")) ax = p[0], bx = x2; else if (handle.includes("e")) bx = p[0], ax = x1;
  if (handle.includes("s")) ay = p[1], by = y2; else if (handle.includes("n")) by = p[1], ay = y1;
  const rect = rectOf([ax, ay], [bx, by]);
  if (rect[2] - rect[0] < min) rect[2] = rect[0] + min;
  if (rect[3] - rect[1] < min) rect[3] = rect[1] + min;
  return {...annot, rect};
}

/**
 * Pure function. The note icon's top-left so that a click at `p` lands in the icon's centre.
 *
 * @param {number[]} p - [x, y]
 * @returns {{x: number, y: number}}
 *
 * @example noteAt([100, 100]) // {x: 90, y: 110}
 */
export const noteAt = p => ({x: p[0] - NOTE_SIZE / 2, y: p[1] + NOTE_SIZE / 2});

/**
 * Pure function. An annotation moved by a pointer drag, from the annotation as it was at the start.
 *
 * @param {object} start - Annot at the start of the drag
 * @param {number[]} from - [x, y] pointer at the start
 * @param {number[]} to - [x, y] pointer now
 * @returns {object}
 *
 * @example movedAnnot({type: "rect", rect: [0, 0, 10, 10]}, [5, 5], [8, 1]).rect // [3, -4, 13, 6]
 */
export const movedAnnot = (start, from, to) => translateAnnot(start, to[0] - from[0], to[1] - from[1]);

/**
 * Pure function. Quads (QuadPoints order: upper-left, upper-right, lower-left, lower-right) from rectangles.
 *
 * @param {number[][]} rects - [x1, y1, x2, y2] each
 * @returns {number[][]}
 *
 * @example quadsOfRects([[0, 0, 10, 5]]) // [[0, 5, 10, 5, 0, 0, 10, 0]]
 */
export const quadsOfRects = rects => rects.map(([x1, y1, x2, y2]) => [x1, y2, x2, y2, x1, y1, x2, y1]);

/**
 * Pure function. Rectangles on the same text line merged into one wide rectangle, so a highlight reads as a band, not
 * as one block per word. Rectangles count as one line when their vertical middles are within a third of the height.
 *
 * @param {number[][]} rects - [x1, y1, x2, y2] each, any order
 * @returns {number[][]}
 *
 * @example mergeLineRects([[0, 0, 10, 10], [11, 0, 20, 10], [0, 20, 10, 30]]) // [[0, 20, 10, 30], [0, 0, 20, 10]]  (top line first)
 */
export function mergeLineRects(rects) {
  const lines = [];
  for (const rect of [...rects].sort((a, b) => a[0] - b[0])) {
    const middle = (rect[1] + rect[3]) / 2, height = rect[3] - rect[1];
    const line = lines.find(l => Math.abs((l[1] + l[3]) / 2 - middle) <= Math.max(height, l[3] - l[1]) / 3);
    if (line) { line[0] = Math.min(line[0], rect[0]); line[1] = Math.min(line[1], rect[1]); line[2] = Math.max(line[2], rect[2]); line[3] = Math.max(line[3], rect[3]); }
    else lines.push([...rect]);
  }
  return lines.sort((a, b) => b[3] - a[3] || a[0] - b[0]);
}
