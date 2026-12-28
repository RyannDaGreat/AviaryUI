/**
 * Footprint editor operations: find what is under a point, and make the small edits the editor needs.
 * A footprint is plain JSON (see core/footprints.js). Units are mm, y down, origin at the centre of the part.
 * Every function returns new values; the view applies them through commit().
 */
import {pointSegment, snap, round} from "../core/geom.js";
import {boardPads} from "../core/footprints.js";
import {refreshFootprint} from "../core/footprintGen.js";

const SILK_LINE = "line", SILK_CIRCLE = "circle", SILK_TEXT = "text";
const NEW_PAD_SIZE_MM = 1.2;  // a pad dropped with the pad tool, square, until its size is edited
const NEW_SILK_TEXT_SIZE_MM = 1;
const TEXT_HALF_CHAR_WIDTH = 0.3;  // half a stroke-font character cell, in text heights

/**
 * Pure function. What lies under a point of the footprint: a pad (topmost = last), else a silkscreen item.
 * @param {object} fp footprint
 * @param {number[]} p [x, y] mm
 * @param {number} tol mm: how far from a line or circle still counts
 * @returns {{kind: 'pad'|'silk', index: number}|null}
 * @example hitFootprint({pads: [{n: '1', x: 0, y: 0, w: 2, h: 1, shape: 'rect', side: 'top'}], silk: []}, [0.9, 0.4], 0) // {kind: 'pad', index: 0}
 * @example hitFootprint({pads: [], silk: [{t: 'line', x1: 0, y1: 0, x2: 4, y2: 0}]}, [2, 0.1], 0.2) // {kind: 'silk', index: 0}
 * @example hitFootprint({pads: [], silk: []}, [0, 0], 1) // null
 */
export function hitFootprint(fp, p, tol) {
  const pads = boardPads(fp, {x: 0, y: 0});
  for (let i = pads.length - 1; i >= 0; i--) {
    const q = pads[i];
    if (Math.abs(p[0] - q.x) <= q.w / 2 + tol && Math.abs(p[1] - q.y) <= q.h / 2 + tol) return {kind: "pad", index: i};
  }
  for (let i = fp.silk.length - 1; i >= 0; i--) {
    const s = fp.silk[i];
    if (s.t === SILK_LINE && pointSegment(p, [s.x1, s.y1], [s.x2, s.y2]) <= tol) return {kind: "silk", index: i};
    if (s.t === SILK_CIRCLE && Math.abs(Math.hypot(p[0] - s.cx, p[1] - s.cy) - s.r) <= tol) return {kind: "silk", index: i};
    if (s.t === SILK_TEXT && Math.abs(p[0] - s.x) <= String(s.s).length * s.size * TEXT_HALF_CHAR_WIDTH + tol && Math.abs(p[1] - s.y) <= s.size / 2 + tol) return {kind: "silk", index: i};
  }
  return null;
}

/**
 * Pure function. The pad number to give the next new pad: one more than the largest numeric pad number.
 * @example nextPadNumber({pads: [{n: '1'}, {n: '2'}, {n: 'A'}]}) // '3'
 * @example nextPadNumber({pads: []}) // '1'
 */
export const nextPadNumber = fp => String(Math.max(0, ...fp.pads.map(p => Number.parseInt(p.n, 10)).filter(Number.isFinite)) + 1);

/**
 * Pure function. A new square surface-mount pad at a point, snapped to the grid.
 * @example newPad({pads: []}, [1.01, 0.52], 0.05) // {n: '1', x: 1, y: 0.5, shape: 'rect', w: 1.2, h: 1.2, side: 'top'}
 */
export const newPad = (fp, [x, y], grid) => ({n: nextPadNumber(fp), x: round(snap(x, grid)), y: round(snap(y, grid)), shape: "rect", w: NEW_PAD_SIZE_MM, h: NEW_PAD_SIZE_MM, side: "top"});

/**
 * Pure function. A silkscreen line between two points, snapped to the grid.
 * @example newSilkLine([0, 0], [2.02, 0], 0.5) // {t: 'line', x1: 0, y1: 0, x2: 2, y2: 0}
 */
export const newSilkLine = (a, b, grid) => ({t: "line", x1: round(snap(a[0], grid)), y1: round(snap(a[1], grid)), x2: round(snap(b[0], grid)), y2: round(snap(b[1], grid))});

/** Pure function. A silkscreen text item. @example newSilkText([1, 2], 'REF', 0.5).s // 'REF' */
export const newSilkText = ([x, y], s, grid) => ({t: SILK_TEXT, x: round(snap(x, grid)), y: round(snap(y, grid)), s, size: NEW_SILK_TEXT_SIZE_MM});

/**
 * Pure function. The footprint with one pad changed (kind and courtyard follow).
 * @param {object} fp
 * @param {number} index
 * @param {object} change fields to set on the pad
 * @returns {object} a new footprint
 * @example editPad({pads: [{n: '1', x: 0, y: 0, w: 1, h: 1, shape: 'rect', side: 'top'}], body: {w: 1, l: 1}, silk: []}, 0, {x: 2}).pads[0].x // 2
 */
export const editPad = (fp, index, change) => refreshFootprint({...fp, pads: fp.pads.map((p, i) => (i === index ? {...p, ...change} : p))});

/**
 * Pure function. The footprint with one silkscreen item changed.
 * @example editSilk({pads: [], body: {w: 1, l: 1}, silk: [{t: 'line', x1: 0, y1: 0, x2: 1, y2: 1}]}, 0, {x2: 5}).silk[0].x2 // 5
 */
export const editSilk = (fp, index, change) => ({...fp, silk: fp.silk.map((s, i) => (i === index ? {...s, ...change} : s))});

/**
 * Pure function. The footprint without the selected pads and silkscreen items.
 * @param {object} fp
 * @param {string[]} ids selection ids: `pad:<index>` or `silk:<index>`
 * @returns {object} a new footprint
 * @example removeItems({pads: [{n: '1', x: 0, y: 0, w: 1, h: 1, shape: 'rect', side: 'top'}, {n: '2', x: 1, y: 0, w: 1, h: 1, shape: 'rect', side: 'top'}], body: {w: 1, l: 1}, silk: []}, ['pad:0']).pads.length // 1
 */
export function removeItems(fp, ids) {
  const picked = kind => new Set(ids.filter(id => id.startsWith(`${kind}:`)).map(id => Number(id.split(":")[1])));
  const pads = picked("pad"), silk = picked("silk");
  return refreshFootprint({...fp, pads: fp.pads.filter((_, i) => !pads.has(i)), silk: fp.silk.filter((_, i) => !silk.has(i))});
}

/**
 * Pure function. Move a pad or silkscreen item by a distance, snapped to the grid.
 * @param {object} fp
 * @param {{kind: 'pad'|'silk', index: number}} what
 * @param {number} dx mm
 * @param {number} dy mm
 * @param {number} grid mm
 * @returns {object} a new footprint
 * @example movedItem({pads: [{n: '1', x: 1, y: 1, w: 1, h: 1, shape: 'rect', side: 'top'}], body: {w: 1, l: 1}, silk: []}, {kind: 'pad', index: 0}, 0.52, 0, 0.1).pads[0].x // 1.5
 */
export function movedItem(fp, {kind, index}, dx, dy, grid) {
  const at = (v, d) => round(snap(v + d, grid));
  if (kind === "pad") return editPad(fp, index, {x: at(fp.pads[index].x, dx), y: at(fp.pads[index].y, dy)});
  const s = fp.silk[index];
  if (s.t === SILK_LINE) return editSilk(fp, index, {x1: at(s.x1, dx), y1: at(s.y1, dy), x2: at(s.x2, dx), y2: at(s.y2, dy)});
  if (s.t === SILK_CIRCLE) return editSilk(fp, index, {cx: at(s.cx, dx), cy: at(s.cy, dy)});
  return editSilk(fp, index, {x: at(s.x, dx), y: at(s.y, dy)});
}

/**
 * Pure function. Footprint ids a part list uses, with how many parts use each.
 * @example usageCounts([{fp: 'A'}, {fp: 'A'}, {fp: 'B'}]).get('A') // 2
 */
export function usageCounts(parts) {
  const counts = new Map();
  for (const part of parts) counts.set(part.fp, (counts.get(part.fp) ?? 0) + 1);
  return counts;
}
