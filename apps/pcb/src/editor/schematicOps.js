/**
 * Schematic editing logic with no UI: hit testing, orthogonal wire routing, moving parts with their wires attached, rotating, deleting, placing.
 * Every function takes a schematic and returns a new one or a plain answer; the views own state and undo.
 */
import {symbolById, partPoint} from "../core/symbols.js";
import {partBox} from "../core/schematicSvg.js";
import {sheetPins, onSegment} from "../core/netlist.js";
import {newId, pointSegment, snap} from "../core/geom.js";

export const SCH_GRID = 10;  // schematic units per 100 mil: pins and wires sit on this grid
const PIN_HIT = 4;  // units: how close the pointer must be to grab a pin
const WIRE_HIT = 3;  // units
const LABEL_HIT = 8;
const SAME = 0.01;  // units: two points closer than this are one point

/** Pure function. Whether two points are the same point. @example samePoint([1, 1], [1, 1.001]) // true */
export const samePoint = (a, b) => Math.abs(a[0] - b[0]) < SAME && Math.abs(a[1] - b[1]) < SAME;

/**
 * Pure function. Drop repeated points and middle points of straight runs from a wire.
 * @example normalizeWire([[0, 0], [10, 0], [20, 0], [20, 10]]) // [[0, 0], [20, 0], [20, 10]]
 * @example normalizeWire([[0, 0], [0, 0]]) // [[0, 0]]
 */
export function normalizeWire(pts) {
  const out = [];
  for (const p of pts) {
    if (out.length && samePoint(out.at(-1), p)) continue;
    while (out.length >= 2) {
      const [a, b] = out.slice(-2);
      const straight = (Math.abs(a[0] - b[0]) < SAME && Math.abs(b[0] - p[0]) < SAME) || (Math.abs(a[1] - b[1]) < SAME && Math.abs(b[1] - p[1]) < SAME);
      if (straight) out.pop(); else break;
    }
    out.push(p);
  }
  return out;
}

/**
 * Pure function. Orthogonal route between two points: straight when aligned, else one bend.
 * @param {number[]} a
 * @param {number[]} b
 * @param {boolean} horizontalFirst which leg comes first
 * @returns {number[][]}
 * @example routeOrthogonal([0, 0], [20, 10], true) // [[0, 0], [20, 0], [20, 10]]
 * @example routeOrthogonal([0, 0], [20, 10], false) // [[0, 0], [0, 10], [20, 10]]
 * @example routeOrthogonal([0, 0], [20, 0], true) // [[0, 0], [20, 0]]
 */
export function routeOrthogonal(a, b, horizontalFirst = true) {
  if (a[0] === b[0] || a[1] === b[1]) return samePoint(a, b) ? [a] : [a, b];
  return [a, horizontalFirst ? [b[0], a[1]] : [a[0], b[1]], b];
}

/**
 * Pure function. A rubber-banded wire: ends that sat on a moved pin follow it, keeping every segment horizontal or vertical (an elbow is added).
 * @param {number[][]} pts wire points
 * @param {{from: number[], to: number[]}[]} moves pin points that moved
 * @returns {number[][]}
 * @example rubberBand([[0, 0], [20, 0]], [{from: [20, 0], to: [20, 10]}]) // [[0, 0], [20, 0], [20, 10]]
 * @example rubberBand([[0, 0], [20, 0]], [{from: [0, 0], to: [10, 0]}, {from: [20, 0], to: [30, 0]}]) // [[10, 0], [30, 0]]
 */
export function rubberBand(pts, moves) {
  const at = p => moves.find(m => samePoint(m.from, p));
  const head = at(pts[0]), tail = at(pts.at(-1));
  if (!head && !tail) return pts;
  let out = pts.map(p => [...p]);
  if (pts.length === 2 && head && tail && head.to[0] - head.from[0] === tail.to[0] - tail.from[0] && head.to[1] - head.from[1] === tail.to[1] - tail.from[1]) return [head.to, tail.to];
  if (tail) out = bendEnd(out, tail.to, true);
  if (head) out = bendEnd(out.reverse(), head.to, true).reverse();
  return normalizeWire(out);
}

/** Pure function. Move the last point of a polyline to a new place, adding an elbow so the last segment stays horizontal or vertical. */
function bendEnd(pts, to) {
  const n = pts.length, last = pts[n - 1], prev = pts[n - 2];
  if (!prev) return [to];
  const horizontal = Math.abs(prev[1] - last[1]) < SAME;
  const elbow = horizontal ? [to[0], prev[1]] : [prev[0], to[1]];
  return [...pts.slice(0, n - 1), elbow, to];
}

/**
 * Pure function. The schematic after moving, rotating or mirroring some parts: wires, labels, power symbols and no-connect flags that were on their pins follow.
 * @param {object} schematic
 * @param {Map<string, object>} changes part uid -> the part's new placement fields {x, y, rot, mirror}
 * @returns {object} new schematic
 * @example const s = {parts: [{uid: 'a', symbol: 'R', ref: 'R1', x: 0, y: 0}], wires: [{uid: 'w', pts: [[0, 20], [0, 40]]}], labels: [], powers: [], noconnects: [], texts: []}; moveSchematic(s, new Map([['a', {x: 10, y: 0}]])).wires[0].pts // [[10, 20], [0, 20], [0, 40]]... elbow added
 */
export function moveSchematic(schematic, changes) {
  const before = new Map(sheetPins(schematic).map(p => [`${p.uid}:${p.num}`, [p.x, p.y]]));
  const parts = schematic.parts.map(part => (changes.has(part.uid) ? {...part, ...changes.get(part.uid)} : part));
  const after = new Map(sheetPins({...schematic, parts}).map(p => [`${p.uid}:${p.num}`, [p.x, p.y]]));
  const moves = [];
  for (const [k, from] of before) { const to = after.get(k); if (!samePoint(from, to)) moves.push({from, to}); }
  const follow = p => moves.find(m => samePoint(m.from, p))?.to ?? p;
  return {
    ...schematic, parts,
    wires: schematic.wires.map(w => ({...w, pts: rubberBand(w.pts, moves)})),
    labels: schematic.labels.map(l => { const [x, y] = follow([l.x, l.y]); return {...l, x, y}; }),
    powers: schematic.powers.map(p => { const [x, y] = follow([p.x, p.y]); return {...p, x, y}; }),
    noconnects: (schematic.noconnects ?? []).map(c => { const [x, y] = follow([c.x, c.y]); return {...c, x, y}; }),
  };
}

/**
 * Pure function. Move a selection by a distance. Parts move with their attached wires; free wires, labels, power symbols, texts and flags move whole.
 * @param {object} schematic original (unmoved) state
 * @param {Set<string>} selected uids
 * @param {number} dx
 * @param {number} dy
 * @returns {object}
 * @example moveSelection({parts: [], wires: [{uid: 'w', pts: [[0, 0], [10, 0]]}], labels: [], powers: [], noconnects: [], texts: []}, new Set(['w']), 20, 10).wires[0].pts // [[20, 10], [30, 10]]
 */
export function moveSelection(schematic, selected, dx, dy) {
  const changes = new Map(schematic.parts.filter(p => selected.has(p.uid)).map(p => [p.uid, {x: p.x + dx, y: p.y + dy}]));
  const moved = moveSchematic(schematic, changes);
  const shift = p => [p[0] + dx, p[1] + dy];
  const wires = moved.wires.map((w, i) => (selected.has(w.uid) ? {...w, pts: schematic.wires[i].pts.map(shift)} : w));
  const free = (item, orig) => (selected.has(item.uid) ? {...item, x: orig.x + dx, y: orig.y + dy} : item);
  return {...moved, wires, labels: moved.labels.map((l, i) => free(l, schematic.labels[i])), powers: moved.powers.map((p, i) => free(p, schematic.powers[i])),
    noconnects: moved.noconnects.map((c, i) => free(c, schematic.noconnects[i])), texts: (moved.texts ?? []).map(t => free(t, t))};
}

/**
 * Pure function. What lies under a point, topmost first: pins, labels and power symbols, wires, parts, texts.
 * @param {object} schematic
 * @param {number} x
 * @param {number} y
 * @param {number} scale how many sheet units one screen pixel covers (keeps the hit size constant on screen)
 * @returns {{kind: 'pin'|'label'|'power'|'noconnect'|'wire'|'part'|'text', uid: string, pin?: object}|null}
 * @example hitTest({parts: [], wires: [{uid: 'w', pts: [[0, 0], [20, 0]]}], labels: [], powers: [], noconnects: [], texts: []}, 10, 1, 1).kind // 'wire'
 */
export function hitTest(schematic, x, y, scale = 0.5) {
  const pin = sheetPins(schematic).find(p => Math.hypot(p.x - x, p.y - y) <= PIN_HIT);
  if (pin) return {kind: "pin", uid: pin.uid, pin};
  const near = (item, r) => Math.hypot(item.x - x, item.y - y) <= r;
  const label = schematic.labels.find(l => near({x: l.x + 12, y: l.y}, LABEL_HIT + 4) || near(l, 4));
  if (label) return {kind: "label", uid: label.uid};
  const power = schematic.powers.find(p => near({x: p.x, y: p.y - (/GND/i.test(p.net) ? -4 : 4)}, 9));
  if (power) return {kind: "power", uid: power.uid};
  const flag = (schematic.noconnects ?? []).find(c => near(c, 4));
  if (flag) return {kind: "noconnect", uid: flag.uid};
  const reach = Math.max(WIRE_HIT, WIRE_HIT * scale * 2);
  const wire = schematic.wires.find(w => w.pts.some((p, i) => i && pointSegment([x, y], w.pts[i - 1], p) <= reach));
  if (wire) return {kind: "wire", uid: wire.uid};
  for (const part of [...schematic.parts].reverse()) {
    const b = partBox(part);
    if (x >= b.x1 && x <= b.x2 && y >= b.y1 && y <= b.y2) return {kind: "part", uid: part.uid};
  }
  const text = (schematic.texts ?? []).find(t => x >= t.x && x <= t.x + String(t.text).length * (t.size ?? 8) * 0.6 && y >= t.y && y <= t.y + (t.size ?? 8));
  return text ? {kind: "text", uid: text.uid} : null;
}

/**
 * Pure function. Every uid inside a rectangle (parts by their box centre, wires whole, others by position).
 * @example boxSelect({parts: [], wires: [{uid: 'w', pts: [[0, 0], [10, 0]]}], labels: [], powers: [], noconnects: [], texts: []}, {x1: -1, y1: -1, x2: 20, y2: 5}) // Set {'w'}
 */
export function boxSelect(schematic, {x1, y1, x2, y2}) {
  const inside = (x, y) => x >= x1 && x <= x2 && y >= y1 && y <= y2;
  const out = new Set();
  for (const part of schematic.parts) { const b = partBox(part); if (inside((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2)) out.add(part.uid); }
  for (const w of schematic.wires) if (w.pts.every(p => inside(p[0], p[1]))) out.add(w.uid);
  for (const l of schematic.labels) if (inside(l.x, l.y)) out.add(l.uid);
  for (const p of schematic.powers) if (inside(p.x, p.y)) out.add(p.uid);
  for (const c of schematic.noconnects ?? []) if (inside(c.x, c.y)) out.add(c.uid);
  for (const t of schematic.texts ?? []) if (inside(t.x, t.y)) out.add(t.uid);
  return out;
}

/**
 * Pure function. Remove the selected objects.
 * @example deleteSelection({parts: [], wires: [{uid: 'w', pts: []}], labels: [], powers: [], noconnects: [], texts: []}, new Set(['w'])).wires // []
 */
export function deleteSelection(schematic, selected) {
  const keep = item => !selected.has(item.uid);
  return {...schematic, parts: schematic.parts.filter(keep), wires: schematic.wires.filter(keep), labels: schematic.labels.filter(keep), powers: schematic.powers.filter(keep), noconnects: (schematic.noconnects ?? []).filter(keep), texts: (schematic.texts ?? []).filter(keep)};
}

/**
 * Pure function. The next free designator for a prefix.
 * @example nextRef([{ref: 'R1'}, {ref: 'R3'}], 'R') // 'R4'
 * @example nextRef([], 'C') // 'C1'
 */
export function nextRef(parts, prefix) {
  const used = parts.map(p => new RegExp(`^${prefix}(\\d+)$`).exec(p.ref)).filter(Boolean).map(m => Number(m[1]));
  return `${prefix}${Math.max(0, ...used) + 1}`;
}

/**
 * Pure function. A new part from a library symbol, numbered.
 * @example newPart('R', 100, 50, []).ref // 'R1'
 */
export function newPart(symbolId, x, y, parts, rot = 0, mirror = false) {
  const symbol = symbolById(symbolId);
  const grid = SCH_GRID;
  return {uid: newId("p"), symbol: symbolId, ref: nextRef(parts, symbol.ref), value: symbol.value, footprint: symbol.footprint, x: snap(x, grid), y: snap(y, grid), rot, mirror};
}

/**
 * Pure function. Whether a point is a place a wire may end on: a pin, a wire end or vertex, or anywhere on a wire.
 * @example wireTarget({parts: [], wires: [{uid: 'w', pts: [[0, 0], [20, 0]]}], labels: [], powers: []}, [10, 0]) // true
 */
export function wireTarget(schematic, p) {
  return sheetPins(schematic).some(q => samePoint([q.x, q.y], p)) || schematic.wires.some(w => w.pts.some((q, i) => samePoint(q, p) || (i && onSegment(p, w.pts[i - 1], q))));
}

/** Pure function. Part placement after a quarter turn counter-clockwise. @example turned({rot: 270}).rot // 0 */
export const turned = part => ({rot: (((part.rot ?? 0) + 90) % 360)});
