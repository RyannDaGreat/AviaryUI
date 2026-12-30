/**
 * The hall of a house: the room behind the front door where a household cooks and eats. It holds a hearth, a pantry counter (the larder: where the household's food is kept), a table with
 * a seat for each person of the household, and the homely things (trunk, coat rack, rocking chair, bookcase, fern). This is the one place that decides where each of them stands, so that
 * homes.js (which draws it) and the meals (which walk people between the pantry, the hearth and their seats) read the same plan.
 *
 * The rules, each with its reason (every number here is invented and not approved by owner):
 *  - The way in from the door (the lane cell inside it) and the way to each bedroom's doorway stay open: people live here.
 *  - Every seat, the place to stand at the hearth and the place to stand at the pantry counter can be reached from the door over open cells: a meal is walked, never teleported.
 *  - The table has a seat for each person of the household (at least two, there is always a guest); the seats are spread round the table so people sit across from one another, not in a row.
 *  - The hearth stands against the west wall, the pantry counter against a wall with its front to the room, within a few steps of the hearth (a cook goes between them).
 *
 * Glossary: cell = [u, v] of homes.js (u along the front wall, v inward from it; the hall is rows 1..rows); facing lf = 0 toward the door, 1 toward +u, 2 toward the back wall, 3 toward -u;
 * stand = the cell a person stands on to use a piece; lane = the cell inside the front door; doorway front = the hall cell in front of a bedroom's doorway.
 */
import {NEIGHBOURS, cellKey, reachable} from "./grid.js";

/** The table's top and the seat heights (blocks above the floor block): furniture/catalog.js table_dining slab top at 14/16, stool and cushion chair seat at 11/16. */
export const TABLE_TOP = 14 / 16, SEAT_TOP = 11 / 16;
/** Furniture keys (furniture/catalog.js) by wealth tier (0 poor, 1 average, 2 rich): the table, a seat and the pantry counter. */
export const HALL_KEYS = {table: ["table_dining_oak", "table_dining_oak", "table_dining_walnut"], seat: ["stool_oak", "stool_oak", "chair_cushion_red"], counter: "counter_oak", counterRich: "counter_drawers_oak", sink: "sink_kitchen_oak"};
/** The fewest seats a table has: a household of one still has someone to ask in. */
const MIN_SEATS = 2;
/** The order facings are served when seats are picked round a table: across first (west and east), then the two ends, so two people at a table sit face to face. */
const SEAT_ORDER = [1, 3, 0, 2];
/** Table shapes tried, smallest first: cells as [du, dv] from the anchor. */
const TABLE_SHAPES = [[[0, 0]], [[0, 0], [1, 0]], [[0, 0], [0, 1]], [[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [0, 1], [1, 1]]];

/** People a seat cell may hold, tried one first (a stool or chair each) and then two (a bench along the table); two because a bench of 14/16 block is as wide as two gnomes (bodyW 0.5) side by side. */
const SEATS_PER_CELL = [1, 2];
/** Bench seat top, blocks above the floor block (furniture/catalog.js bench_oak seat 9/16), and the sideways offset of each of two sitters on one bench from the cell's centre (blocks, a quarter cell). */
export const BENCH_TOP = 9 / 16, BENCH_SIDE = 0.25;
const BENCH_KEY = "bench_oak";

/**
 * Pure function. The people that sit on one seat cell: one on a stool or chair, two on a bench.
 *
 * @param {{u: number, v: number, lf: number, table: number[]}} cell - the seat cell from seatsAround @param {number} cap - 1 or 2 people @param {number} tier - wealth tier
 * @returns {Array<{u: number, v: number, lf: number, table: number[], key: string, top: number, side: number}>} side: -1 or +1 on a bench (to the sitter's left or right across the cell), 0 alone
 * @example sitters({u: 3, v: 2, lf: 0, table: [3, 1]}, 2, 0).map(s => s.side).join() // "-1,1"
 * @example sitters({u: 3, v: 2, lf: 0, table: [3, 1]}, 1, 1)[0].key // "stool_oak"
 */
export function sitters(cell, cap, tier) {
  if (cap === 1) return [{...cell, key: HALL_KEYS.seat[tier], top: SEAT_TOP, side: 0}];
  return [-1, 1].map(side => ({...cell, key: BENCH_KEY, top: BENCH_TOP, side}));
}

/** Pure function. The facing (0..3) that looks from cell `a` to the neighbouring cell `b`. @example facingTo([2, 1], [3, 1]) // 1 */
export const facingTo = (a, b) => NEIGHBOURS.findIndex(([du, dv]) => a[0] + du === b[0] && a[1] + dv === b[1]);

/**
 * Pure function. The seats round a table, ordered so the first n are spread across its sides: each seat is a free cell next to a table cell, facing that cell.
 *
 * @param {number[][]} table - the table's cells @param {(u: number, v: number) => boolean} free - whether a cell may hold a seat
 * @returns {Array<{u: number, v: number, lf: number, table: number[]}>} every possible seat, in the order they should be taken
 * @example seatsAround([[5, 1]], (u, v) => u >= 4 && u <= 5 && v >= 1 && v <= 2).map(s => s.u + "," + s.v + ">" + s.lf).join(" ") // "4,1>1 5,2>0"
 */
export function seatsAround(table, free) {
  const tableKeys = new Set(table.map(cellKey)), byFacing = [[], [], [], []];
  for (const t of table) for (const [du, dv] of NEIGHBOURS) {
    const u = t[0] + du, v = t[1] + dv;
    if (tableKeys.has(cellKey([u, v])) || !free(u, v) || byFacing.some(g => g.some(s => s.u === u && s.v === v))) continue;
    const lf = facingTo([u, v], t);
    byFacing[lf].push({u, v, lf, table: t});
  }
  const out = [], rounds = Math.max(...byFacing.map(g => g.length));
  for (let k = 0; k < rounds; k++) for (const lf of SEAT_ORDER) if (byFacing[lf][k]) out.push(byFacing[lf][k]);
  return out;
}

/**
 * Pure function. Whether a layout can be lived in: starting from the lane cell, every cell that must be reached is reached over open cells (a seat counts when a cell beside it is).
 *
 * @param {Set<string>} blocked - cell keys with furniture on them @param {{iw: number, rows: number, lane: number[]}} room @param {number[][]} needed - cells to stand on @param {Array<{u: number, v: number}>} seats
 * @returns {boolean}
 * @example livable(new Set(["2,1"]), {iw: 3, rows: 1, lane: [1, 1]}, [[3, 1]], []) // false (the way is shut)
 * @example livable(new Set(), {iw: 3, rows: 1, lane: [1, 1]}, [[3, 1]], []) // true
 */
export function livable(blocked, {iw, rows, lane}, needed, seats) {
  const seatKeys = new Set(seats.map(s => cellKey([s.u, s.v])));
  const inRoom = (u, v) => u >= 1 && u <= iw && v >= 1 && v <= rows;
  const open = (u, v) => inRoom(u, v) && !blocked.has(cellKey([u, v])), passable = (u, v) => open(u, v) || (inRoom(u, v) && seatKeys.has(cellKey([u, v])));
  if (!open(...lane)) return false;
  const reach = reachable(open, lane), reachSeats = reachable(passable, lane); // a seat further in may be reached past one that is still empty (seatOrder says who sits first)
  return needed.every(c => reach.has(cellKey(c))) && seats.every(s => reachSeats.has(cellKey([s.u, s.v])));
}

/**
 * Pure function. The hall of a house: what stands where, and the places the meals use.
 *
 * @param {{iw: number, rows: number, doorU: number, doorways: number[], people: number, tier: number}} spec - iw: interior width in cells; rows: hall rows (2 or 3); doorU: the door's column; doorways: columns of the bedrooms' doorways in the partition row; people: the household's size; tier: 0 poor, 1 average, 2 rich
 * @returns {{items: Array<{t: "furn", key: string, u: number, v: number, lf: number}>, seats: Array<{u: number, v: number, lf: number, table: number[]}>, table: number[][], tableKey: string, hearth: {cell: number[], stand: number[], lf: number}, larder: {cell: number[], stand: number[], lf: number}, blocked: Set<string>}}
 *   seats are in the order a household fills them; hearth.lf and larder.lf are the facing of the piece (the stand cell is in front of it)
 * @throws {Error} when no layout of the hall can be lived in (not even a hearth and a pantry counter)
 * @example hallLayout({iw: 5, rows: 2, doorU: 3, doorways: [2], people: 2, tier: 1}).seats.length // 2
 * @example hallLayout({iw: 7, rows: 3, doorU: 4, doorways: [3, 7], people: 5, tier: 1}).seats.length // 5
 */
export function hallLayout(spec) {
  const key = JSON.stringify(spec);
  if (!MEMO.has(key)) MEMO.set(key, solveHall(spec));
  return MEMO.get(key);
}

/** Layouts already solved, by spec: a memo (the search takes a few milliseconds and every resident's bed route asks for their house's design). The results are never changed by their users. */
const MEMO = new Map();

/** Pure function. hallLayout without the memo. @param {object} spec - as hallLayout @returns {object} as hallLayout */
function solveHall({iw, rows, doorU, doorways, people, tier}) {
  const wanted = Math.max(MIN_SEATS, people), lane = [doorU, 1], room = {iw, rows, lane};
  const inside = (u, v) => u >= 1 && u <= iw && v >= 1 && v <= rows;
  const fronts = doorways.map(u => [u, rows]), reserved = new Set([cellKey(lane), ...fronts.map(cellKey)]);
  const hearthRows = [Math.min(2, rows), 1, rows].filter((v, i, a) => a.indexOf(v) === i);
  const hearths = [...hearthRows.map(v => ({cell: [1, v], stand: [2, v], lf: 1})), ...hearthRows.map(v => ({cell: [iw, v], stand: [iw - 1, v], lf: 3}))].filter(h => !reserved.has(cellKey(h.cell)) && inside(...h.stand)); // the west wall first; the east wall when a doorway or the table leaves no room
  const anchors = [];
  for (let b = 1; b <= rows; b++) for (let a = 1; a <= iw; a++) for (const shape of TABLE_SHAPES) anchors.push(shape.map(([du, dv]) => [a + du, b + dv]));
  const tables = anchors.filter(cells => cells.every(c => inside(...c) && !reserved.has(cellKey(c)))).sort((x, y) => x.length - y.length || (centre(y) > doorU) - (centre(x) > doorU));
  const walls = [];
  for (let v = 1; v <= rows; v++) { walls.push({cell: [1, v], lf: 1}, {cell: [iw, v], lf: 3}); }
  for (let u = 2; u < iw; u++) walls.push({cell: [u, rows], lf: 0}, {cell: [u, 1], lf: 2});
  for (let count = wanted; count >= 0; count--) for (const cap of SEATS_PER_CELL) for (const hearth of hearths) for (const table of count ? tables : [[]]) { // a hall too small for everyone seats as many as it can (a bench cell seats two); the rest eat on the doorstep (meals/script.js); a hall with no room at all for a table has none
    const taken = new Set([cellKey(hearth.cell), ...table.map(cellKey)]);
    const spots = seatsAround(table, (u, v) => inside(u, v) && !reserved.has(cellKey([u, v])) && !taken.has(cellKey([u, v])) && cellKey([u, v]) !== cellKey(hearth.stand));
    const cellsNeeded = Math.ceil(count / cap);
    if (spots.length < cellsNeeded) continue;
    const seatCells = spots.slice(0, cellsNeeded), seats = seatCells.flatMap(s => sitters(s, cap, tier)).slice(0, count);
    for (const w of walls.slice().sort((x, y) => dist(x.cell, hearth.stand) - dist(y.cell, hearth.stand))) {
      const stand = [w.cell[0] + NEIGHBOURS[w.lf][0], w.cell[1] + NEIGHBOURS[w.lf][1]], keys = [...taken, ...seats.map(s => cellKey([s.u, s.v]))];
      if (keys.includes(cellKey(w.cell)) || reserved.has(cellKey(w.cell)) || !inside(...stand) || keys.includes(cellKey(stand))) continue;
      const blocked = new Set([...keys, cellKey(w.cell)]);
      if (!livable(blocked, room, [hearth.stand, stand, ...fronts], seats)) continue;
      return finish({iw, rows, doorU, tier, hearth, table, seats, larder: {cell: w.cell, stand, lf: w.lf}, blocked, reserved, room});
    }
  }
  throw new Error(`frontier hall: no layout fits iw ${iw} rows ${rows} doorU ${doorU} doorways [${doorways}] people ${people}`);
}

/** Pure function. Mean u of cells. @example centre([[2, 1], [4, 1]]) // 3 */
const centre = cells => cells.reduce((a, c) => a + c[0], 0) / cells.length;
/** Pure function. Steps between two cells. @example dist([1, 1], [3, 2]) // 3 */
const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

/**
 * Pure function. Puts the homely things on the cells that are left (each only where the household can still walk everywhere it must) and lists every piece of the hall.
 *
 * @param {object} p - the chosen hearth, table, seats and larder, with the cells they block, the cells that stay free and the room
 * @returns {object} hallLayout's result
 */
function finish({iw, rows, doorU, tier, hearth, table, seats, larder, blocked, reserved, room}) {
  const items = [], furn = (key, [u, v], lf) => items.push({t: "furn", key, u, v, lf});
  furn("fireplace", hearth.cell, hearth.lf);
  furn(tier >= 2 ? HALL_KEYS.counterRich : HALL_KEYS.counter, larder.cell, larder.lf);
  for (const t of table) furn(HALL_KEYS.table[tier], t, 0);
  for (const s of seats.filter((s, i) => seats.findIndex(o => o.u === s.u && o.v === s.v) === i)) furn(s.key, [s.u, s.v], s.lf); // one piece per cell (a bench seats two)
  const needed = [hearth.stand, larder.stand, ...[...reserved].map(k => k.split(",").map(Number))];
  const add = (key, u, v, lf) => {
    const k = cellKey([u, v]);
    if (u < 1 || u > iw || v < 1 || v > rows || blocked.has(k) || reserved.has(k)) return;
    const next = new Set([...blocked, k]);
    if (!livable(next, room, needed, seats)) return;
    blocked.add(k); furn(key, [u, v], lf);
  };
  const beside = larder.cell[0] === 1 || larder.cell[0] === iw ? [larder.cell[0], larder.cell[1] + (larder.cell[1] < rows ? 1 : -1)] : [larder.cell[0] + (larder.cell[0] < iw ? 1 : -1), larder.cell[1]];
  add(HALL_KEYS.sink, ...beside, larder.lf);
  if (tier >= 1) add("chair_rocking", hearth.stand[0], hearth.stand[1] === 1 ? 2 : hearth.stand[1] - 1, 3);
  add("trunk", 2, 1, 0);
  add("coat_rack", doorU - 1, 1, 0);
  if (rows >= 3) add("bookcase_oak", 1, rows, 1);
  if (tier >= 1) add("plant_fern", iw, 1, 0);
  return {items, seats, table, tableKey: HALL_KEYS.table[tier], hearth, larder, blocked};
}
