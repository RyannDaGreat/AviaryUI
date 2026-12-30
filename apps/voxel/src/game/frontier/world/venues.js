/**
 * The inside of the tavern and the hall: where each table, seat, the hearth, the pantry counter and the store of barrels and crates stand. This is the one place that decides it, so that
 * buildings.js (which draws it) and places.js (which publishes it as `placesOf(lot)` for the meals to seat people at) read the same plan. Cells are [u, v] of the building's frame
 * (homepaint.js homeFrame: u along the front wall, v inward from the door wall); facing lf = 0 toward the door, 1 toward +u, 2 toward the back wall, 3 toward -u.
 *
 * The rules, each with its reason (every number here is invented and not approved by owner):
 *  - The way in (the cells in line with the door, from the lane cell inside it to the back) stays open: a crowd comes through the door, and every seat is reached over open cells, never through furniture.
 *  - Tables stand in rows across the room, in two blocks either side of the way in; a seat (a stool) stands on every open cell beside a table cell that still leaves every other seat and the kitchen reachable:
 *    the tavern seats the town's lone workers and anyone with coin, the hall the town at its meetings, so both seat as many as their room holds (about 26 and 37 in the lots of layout.js).
 *  - The kitchen is in the back corner by the chimney: the hearth in the back wall (a chimney needs a wall to stand on), the pantry counter and a sink counter either side of the cook's place, and a
 *    store of barrels and crates along the back wall: food and drink are kept where they are cooked and poured.
 *
 * Glossary: stand = the cell a person stands on to use a piece; way in = the open cells in line with the door; block = a row of table cells with a free aisle either side.
 */
import {NEIGHBOURS, cellKey, reachable} from "./meals/grid.js";

/** Table rows (v) of a venue by depth class: a tavern's room (D 11) has two rows, a hall's (D 13) three; a row of seats lies each side of a table, so rows are 3 apart. */
const FIRST_ROW = 3, ROW_STEP = 3;
/** Cells a table block is long at most (a longer table has seats nobody can reach across): the tavern's tables are short, the hall's long. */
const TABLE_LEN = {tavern: 3, hall: 5};
/** Cells between the way in and a table block, and at the end of the room: one open aisle cell so people can pass behind the seats. */
const AISLE = 1;

/**
 * Pure function. The layout of a venue: hearth, kitchen counters, store, tables and seats, in the building's frame.
 *
 * @param {"tavern"|"hall"} kind @param {number} W - width along the front (blocks) @param {number} D - depth
 * @returns {{doorU: number, fire: {u: number, v: number, lf: number}, cook: number[], pantry: number[], sink: number[], store: number[][], tables: number[][], seats: Array<{u: number, v: number, lf: number}>}} fire is in the back wall; cook = the stand cell between pantry and fire
 * @example venueLayout("tavern", 13, 11).seats.length >= 20 // true
 * @example venueLayout("hall", 15, 13).seats.length >= 30 // true
 * @example venueLayout("tavern", 13, 11).fire // {u: 10, v: 10, lf: 0}
 */
export function venueLayout(kind, W, D) {
  const doorU = (W - 1) >> 1, lastRow = D - 2, fire = {u: W - 3, v: D - 1, lf: 0}, cook = [W - 3, lastRow], pantry = [W - 4, lastRow], sink = [W - 2, lastRow];
  const store = Array.from({length: doorU - 2}, (_, i) => [1 + i, lastRow]); // barrels and crates along the back wall from the left corner to the window
  const reserved = new Set([cook, pantry, sink, ...store].map(cellKey)), tables = [];
  const len = TABLE_LEN[kind], blocks = [[1 + AISLE, doorU - 1 - AISLE], [doorU + 1 + AISLE, W - 2 - AISLE]]; // u ranges either side of the way in
  for (let v = FIRST_ROW; v + 1 <= lastRow - 1; v += ROW_STEP) for (const [lo, hi] of blocks) for (let u = lo; u <= Math.min(hi, lo + len - 1); u++) if (!reserved.has(cellKey([u, v]))) tables.push([u, v]);
  const isTable = new Set(tables.map(cellKey)), inRoom = (u, v) => u >= 1 && u <= W - 2 && v >= 1 && v <= lastRow;
  const taken = new Set(reserved), open = () => (u, v) => inRoom(u, v) && !isTable.has(cellKey([u, v])) && !taken.has(cellKey([u, v]));
  const wayIn = [doorU, 1], seats = [], stands = [cook];
  /** Query. Whether the way in still reaches every stand and every seat (each through a neighbour cell). */
  const stillReaches = () => { const r = reachable(open(), wayIn); return [...stands, ...seats.map(s => [s.u, s.v])].every(([u, v]) => NEIGHBOURS.some(([du, dv]) => r.has(cellKey([u + du, v + dv])) && open()(u + du, v + dv)) || r.has(cellKey([u, v]))); };
  for (const t of tables) for (const [i, [du, dv]] of NEIGHBOURS.entries()) {
    const u = t[0] + du, v = t[1] + dv, key = cellKey([u, v]);
    if (!inRoom(u, v) || isTable.has(key) || taken.has(key) || u === doorU || seats.some(s => s.u === u && s.v === v)) continue;
    const seat = {u, v, lf: (i + 2) % 4}; // the seat looks back at its table cell: the neighbour at +du faces -du
    seats.push(seat); taken.add(key);
    if (!stillReaches()) { seats.pop(); taken.delete(key); }
  }
  return {doorU, fire, cook, pantry, sink, store, tables, seats};
}
