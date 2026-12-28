/**
 * Breadboard geometry: where every hole is, which holes are joined under the board, and how wires and parts join strips.
 * No three.js, no Svelte, no store: runs in node and the browser.
 *
 * The board is a half-size solderless breadboard. Two power rails (+ and -) run along the top and two along the bottom.
 * Between them lie two blocks of strips: rows a to e (top block) and rows f to j (bottom block), with a channel in the middle.
 * Under the board every column of five holes in a block is one metal strip: a12 b12 c12 d12 e12 are joined, f12 g12 h12 i12 j12 are joined,
 * and the two blocks are NOT joined to each other. Each rail is one strip along its whole length (it is not split in the middle).
 *
 * Grid: integer cell (gx, gz). gx counts columns from 1 (left), gz counts rows in pitches from the top rail (y grows down the screen).
 * Rail holes sit half a pitch right of the column grid (like a real board), so a rail hole has an integer gx too (see railGx).
 */

export const PITCH = 2.54;  // mm: the 0.1 inch spacing of every breadboard hole (a hard standard: chip legs and headers use it)
export const DEFAULT_COLUMNS = 30;  // a half-size breadboard; a longer board is only made when a circuit does not fit
export const MIN_COLUMNS = 6;  // one rail group (5 holes) needs 6 columns of room (5 holes + the gap that follows)
export const GAP_PITCHES = 3;  // rows e and f are 3 pitches (7.62 mm) apart: the row spacing of a DIP chip, which is why chips straddle it

export const TOP_ROWS = Object.freeze(["a", "b", "c", "d", "e"]);
export const BOTTOM_ROWS = Object.freeze(["f", "g", "h", "i", "j"]);
export const ROW_GZ = Object.freeze({a: 3, b: 4, c: 5, d: 6, e: 7, f: 7 + GAP_PITCHES, g: 11, h: 12, i: 13, j: 14});
export const RAIL_GZ = Object.freeze({"+T": 0, "-T": 1, "+B": 16, "-B": 17});
export const RAIL_NAMES = Object.freeze(["+T", "-T", "+B", "-B"]);
export const RAIL_GROUP = 5;  // rail holes come in groups of five with a gap of one column between groups, like a real board
const EDGE_MARGIN = 2;  // pitches of plastic left of the first column and right of the last
const RAIL_SIDE_MARGIN = 1.5;  // pitches of plastic above the top rail and below the bottom rail

const STRIP = /^([a-j])(\d+)$/;
const RAIL = /^rail([+-][TB])(\d+)$/;

/** Pure function. A union-find with path halving. @example const u = unionFind(); u.union('a', 'b'); u.find('a') === u.find('b') // true */
export function unionFind() {
  const parent = new Map();
  const find = a => {
    if (!parent.has(a)) parent.set(a, a);
    while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); }
    return a;
  };
  return {find, union: (a, b) => { parent.set(find(a), find(b)); }, keys: () => [...parent.keys()]};
}

/**
 * Pure function. How many holes a rail has on a board with this many columns.
 * @example railHoleCount(30) // 25
 * @example railHoleCount(63) // 50
 */
export const railHoleCount = columns => RAIL_GROUP * Math.floor((columns + 1) / (RAIL_GROUP + 1));

/**
 * Pure function. The column-grid position of rail hole number `index` (1 based): groups of five with one empty column between groups.
 * @example railGx(1) // 1
 * @example railGx(5) // 5
 * @example railGx(6) // 7
 * @example railGx(25) // 29
 */
export const railGx = index => index + Math.floor((index - 1) / RAIL_GROUP);

/**
 * Pure function. Split a hole id into its parts, or null when the text is not a hole id (it may still be off the board: see holeExists).
 * @param {string} id "c12" (a strip hole) or "rail+T7" (hole 7 of the top + rail)
 * @returns {{id: string, kind: 'strip'|'rail', gx: number, gz: number, strip: string, row?: string, col?: number, rail?: string, index?: number}|null}
 * @example parseHole('c12') // {id: 'c12', kind: 'strip', row: 'c', col: 12, gx: 12, gz: 5, strip: 'top12'}
 * @example parseHole('rail-B3').strip // 'rail-B'
 * @example parseHole('z9') // null
 */
export function parseHole(id) {
  const s = STRIP.exec(id);
  if (s) {
    const row = s[1], col = Number(s[2]);
    return {id, kind: "strip", row, col, gx: col, gz: ROW_GZ[row], strip: `${TOP_ROWS.includes(row) ? "top" : "bottom"}${col}`};
  }
  const r = RAIL.exec(id);
  if (r) {
    const index = Number(r[2]);
    return {id, kind: "rail", rail: r[1], index, gx: railGx(index), gz: RAIL_GZ[r[1]], strip: `rail${r[1]}`};
  }
  return null;
}

/**
 * Pure function. Whether a hole id names a hole that exists on a board of this width.
 * @example holeExists('c12', 30) // true
 * @example holeExists('c31', 30) // false
 * @example holeExists('rail+T26', 30) // false
 * @example holeExists('rail+T25', 30) // true
 */
export function holeExists(id, columns = DEFAULT_COLUMNS) {
  const h = parseHole(id);
  if (!h) return false;
  return h.kind === "strip" ? h.col >= 1 && h.col <= columns : h.index >= 1 && h.index <= railHoleCount(columns);
}

/**
 * Pure function. The hole at a grid cell, or null where the board has none (the middle channel, between rail groups, off the ends).
 * @example cellHole(12, 5, 30) // 'c12'
 * @example cellHole(12, 8, 30) // null
 * @example cellHole(7, 0, 30) // 'rail+T6'
 * @example cellHole(6, 0, 30) // null
 */
export function cellHole(gx, gz, columns = DEFAULT_COLUMNS) {
  const row = Object.keys(ROW_GZ).find(letter => ROW_GZ[letter] === gz);
  if (row) return gx >= 1 && gx <= columns ? `${row}${gx}` : null;
  const rail = RAIL_NAMES.find(name => RAIL_GZ[name] === gz);
  const index = rail ? railIndexAt(gx) : null;
  return index !== null && index <= railHoleCount(columns) ? `rail${rail}${index}` : null;
}

/**
 * Pure function. The rail hole number at a column-grid position, or null in a gap between groups (the inverse of railGx).
 * @example railIndexAt(7) // 6
 * @example railIndexAt(6) // null
 * @example railIndexAt(29) // 25
 */
export function railIndexAt(gx) {
  const r = gx % (RAIL_GROUP + 1);
  return gx < 1 || r === 0 ? null : RAIL_GROUP * Math.floor(gx / (RAIL_GROUP + 1)) + r;
}

/**
 * Pure function. Position of a hole centre in millimetres, board frame: x right, z down the screen, column 1 on the first strip at x = 0, top rail at z = 0.
 * @example holePosition('a1') // [0, 7.62]
 * @example holePosition('j30') // [73.66, 35.56]
 * @example holePosition('rail+T1') // [1.27, 0]
 */
export function holePosition(id) {
  const h = parseHole(id);
  if (!h) throw new Error(`"${id}" is not a breadboard hole.`);
  const x = h.kind === "strip" ? (h.col - 1) * PITCH : (h.gx - 0.5) * PITCH;
  return [Math.round(x * 1e4) / 1e4, Math.round(h.gz * PITCH * 1e4) / 1e4];
}

/**
 * Pure function. Where a grid cell is in millimetres (also for cells that have no hole, so a ghost can be drawn over the channel).
 * @example cellPosition(12, 5) // [27.94, 12.7]
 * @example cellPosition(7, 0) // [16.51, 0]
 */
export function cellPosition(gx, gz) {
  const rail = Object.values(RAIL_GZ).includes(gz);
  return [Math.round((rail ? gx - 0.5 : gx - 1) * PITCH * 1e4) / 1e4, Math.round(gz * PITCH * 1e4) / 1e4];
}

/**
 * Pure function. Every hole of one strip, top to bottom (strip row order) or left to right (rails).
 * @param {string} strip key from parseHole(...).strip: 'top12', 'bottom3', 'rail+T'
 * @param {number} [columns]
 * @example stripHoles('top12') // ['a12', 'b12', 'c12', 'd12', 'e12']
 * @example stripHoles('rail-B', 30).length // 25
 */
export function stripHoles(strip, columns = DEFAULT_COLUMNS) {
  const rail = /^rail([+-][TB])$/.exec(strip);
  if (rail) return Array.from({length: railHoleCount(columns)}, (_, i) => `rail${rail[1]}${i + 1}`);
  const block = /^(top|bottom)(\d+)$/.exec(strip);
  if (!block) throw new Error(`"${strip}" is not a breadboard strip.`);
  return (block[1] === "top" ? TOP_ROWS : BOTTOM_ROWS).map(row => `${row}${block[2]}`);
}

/**
 * Pure function. The strip a hole belongs to. @example stripOf('c12') // 'top12'
 * @example stripOf('j3') // 'bottom3'
 */
export function stripOf(id) {
  const h = parseHole(id);
  if (!h) throw new Error(`"${id}" is not a breadboard hole.`);
  return h.strip;
}

/**
 * Pure function. Every hole id of a board, top rails first, then rows a to j, then bottom rails.
 * @example allHoles(30).length // 400
 */
export function allHoles(columns = DEFAULT_COLUMNS) {
  const rails = name => stripHoles(`rail${name}`, columns);
  const rows = [...TOP_ROWS, ...BOTTOM_ROWS].flatMap(row => Array.from({length: columns}, (_, i) => `${row}${i + 1}`));
  return [...rails("+T"), ...rails("-T"), ...rows, ...rails("+B"), ...rails("-B")];
}

/**
 * Pure function. The plastic body of the board in millimetres.
 * @example boardExtent(30) // {x1: -5.08, x2: 78.74, z1: -3.81, z2: 46.99}
 */
export function boardExtent(columns = DEFAULT_COLUMNS) {
  const r = v => Math.round(v * 1e4) / 1e4;
  return {x1: r(-EDGE_MARGIN * PITCH), x2: r((columns - 1 + EDGE_MARGIN) * PITCH), z1: r(-RAIL_SIDE_MARGIN * PITCH), z2: r((RAIL_GZ["-B"] + RAIL_SIDE_MARGIN) * PITCH)};
}

/**
 * Pure function. The holes a part or wire end uses: every leg hole and every wire end, with who holds it.
 * @param {{parts?: object[], wires?: object[]}} breadboard
 * @returns {Map<string, {uid: string, what: string}>} hole id -> holder (part leg or wire end)
 * @example [...usedHoles({parts: [{uid: 'p', ref: 'R1', legs: [{pin: '1', hole: 'a1'}]}], wires: [{uid: 'w', a: 'b2', b: 'c3'}]}).keys()] // ['a1', 'b2', 'c3']
 */
export function usedHoles(breadboard) {
  const used = new Map();
  for (const part of breadboard.parts ?? []) for (const leg of part.legs) used.set(leg.hole, {uid: part.uid, what: `a leg of ${part.ref}`});
  for (const wire of breadboard.wires ?? []) { used.set(wire.a, {uid: wire.uid, what: "a jumper wire"}); used.set(wire.b, {uid: wire.uid, what: "a jumper wire"}); }
  return used;
}

/**
 * Pure function. Which holes are joined: strips, plus the wires, plus the legs of one part pin that share the pin (a push button has two legs per side).
 * @param {{parts?: object[], wires?: object[]}} breadboard
 * @returns {{keyOf: (hole: string) => string, sameNet: (a: string, b: string) => boolean, stripsOf: (hole: string) => string[], holesOf: (hole: string, columns?: number) => string[]}}
 * @example const n = holeNets({parts: [], wires: [{uid: 'w', a: 'a1', b: 'f9'}]}); n.sameNet('c1', 'h9') // true
 * @example holeNets({parts: [], wires: []}).sameNet('a1', 'f1') // false
 * @example holeNets({parts: [], wires: []}).sameNet('a1', 'e1') // true
 * @example holeNets({parts: [], wires: [{uid: 'w', a: 'a1', b: 'f9'}]}).stripsOf('a1') // ['top1', 'bottom9']
 */
export function holeNets(breadboard) {
  const uf = unionFind();
  for (const wire of breadboard.wires ?? []) uf.union(stripOf(wire.a), stripOf(wire.b));
  for (const part of breadboard.parts ?? []) {
    const first = new Map();
    for (const leg of part.legs) { if (first.has(leg.pin)) uf.union(stripOf(first.get(leg.pin)), stripOf(leg.hole)); else first.set(leg.pin, leg.hole); }
  }
  const keyOf = hole => uf.find(stripOf(hole));
  const stripsOf = hole => { const k = keyOf(hole); return [...new Set([stripOf(hole), ...uf.keys().filter(s => uf.find(s) === k)])].sort(compareStrips); };
  return {keyOf, sameNet: (a, b) => keyOf(a) === keyOf(b), stripsOf, holesOf: (hole, columns = DEFAULT_COLUMNS) => stripsOf(hole).flatMap(s => stripHoles(s, columns))};
}

/** Pure function. Order strip keys: left to right, rails first. @example ['top3', 'rail+T', 'bottom1'].sort(compareStrips) // ['rail+T', 'bottom1', 'top3'] */
export function compareStrips(a, b) {
  const rank = s => (s.startsWith("rail") ? [0, 0, s] : [1, Number(/\d+/.exec(s)[0]), s]);
  const [ra, rb] = [rank(a), rank(b)];
  return ra[0] - rb[0] || ra[1] - rb[1] || (ra[2] < rb[2] ? -1 : ra[2] > rb[2] ? 1 : 0);
}

/**
 * Pure function. The holes joined to a hole, split into its own strip and the rest of its net (reached through wires and part legs).
 * @example netHoleSets({parts: [], wires: [{uid: 'w', a: 'a1', b: 'f9'}]}, 'a1') // {strip: ['a1', 'b1', 'c1', 'd1', 'e1'], net: ['f9', 'g9', 'h9', 'i9', 'j9']}
 */
export function netHoleSets(breadboard, hole) {
  const columns = breadboard.columns ?? DEFAULT_COLUMNS, all = holeNets(breadboard).holesOf(hole, columns);
  const own = all.filter(id => parseHole(id).strip === parseHole(hole).strip);
  return {strip: own, net: all.filter(id => !own.includes(id))};
}
