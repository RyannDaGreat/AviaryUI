/**
 * Story parts of Undermere's districts (agents/plans/undermere2.md "Districts"): the Fallen Quarter's heap and the memorial with its cairns,
 * the Harbor's piers, boats, water gate and tally board, the Lamp Court with Pell's cell, and the Fen plots. Each is drawn in a local frame
 * (plan.js frameAt: front v = 0 faces the middle, v runs outward); the writer drops what falls outside its column.
 */
import {ID} from "../../blocks.js";
import {makeFrame, turnFacing} from "../../structures/kit.js";
import {furnKey} from "../../furniture/blockdefs.js";
import {FLOOR, HEAP, LOST, CAIRN_ROW, CAIRN_STEP, COURT_SIZE, HOUSE_HALF, HOUSE_DEPTH, roll} from "./plan.js";
import {toEights} from "./script.js";

/** The heap: how sharply it rises toward its middle, the share of its blocks that are rubble (the rest rock), and the share that are pieces of the houses under it. */
const HEAP_POWER = 1.3, HEAP_RUBBLE = 0.62, HEAP_DEBRIS = 0.06;
/** Piers: deck half width, a post every POST_STEP blocks, posts reach down this far (to the bed); the harbor lamp at the end of the middle one. */
const PIER_HALF = 1, POST_STEP = 4, POST_DOWN = 12;
/** A boat: half length; rows of its hull from the keel up (half width at each), the mast's height. */
const BOAT_HALF = 4, BOAT_MAST = 5;
/** The tally board: crate stacks (local u of each stack's left column) and their counts; a stack is two by two, up to two high. */
const TALLY_STACKS = [[-6, 2], [-3, 5], [0, 7], [3, 8]], TALLY_WALL_V = 2, TALLY_TALL = 5;
/** The Lamp Court: wall height; the dais's rows; the cell's corner (local u from, v from, v to). */
const COURT_WALL = 7, DAIS_V = [11, 13], CELL = {u: 4, v0: 2, v1: 6, door: 4};
/** Pell's days in the cell (story.js: forty-two bells), cut in eights on the cell's wall. */
const PELL_DAYS = 42;
/** Fen plots: one in this many is a fish pond; the share of beds that still hold a glowing cap. */
const POND_EVERY = 4, GLOW_LEFT = 0.12;

/** Command. A piece of furniture at local (u, y, v) facing local facing `lf` (0 n, 1 e, 2 s, 3 w). */
const furn = (f, key, u, y, v, lf) => f.set(u, y, v, ID[furnKey(key, turnFacing(lf, f.rot))]);

/**
 * Command. The Fallen Quarter's heap: rock and rubble over the terraces and the houses on them, highest in the middle, with pieces of roofs
 * and beams in it. (The roof over it is raised into a scar: draw.js scarAt.)
 *
 * @param {object} site @param {object} w @param {{x: number, z: number, r: number, rect: number[]}} heap
 * @param {Function} cellGround - draw.js cellGround(site, x, z)
 */
export function drawHeap(site, w, heap, cellGround) {
  for (let z = Math.max(w.z0, heap.rect[1]); z <= Math.min(w.z1, heap.rect[3]); z++) for (let x = Math.max(w.x0, heap.rect[0]); x <= Math.min(w.x1, heap.rect[2]); x++) {
    const t = Math.hypot(x - heap.x, z - heap.z) / heap.r;
    if (t >= 1) continue;
    const g = cellGround(site, x, z), h = Math.round((1 - t) ** HEAP_POWER * HEAP.tall * (0.7 + 0.3 * roll(site.seed, x, 3, z, 9)));
    for (let y = g.top + 1; y <= g.top + h; y++) {
      const k = roll(site.seed, x, y, z, 10);
      w.set(x, y, z, k < HEAP_DEBRIS ? (k < HEAP_DEBRIS / 2 ? ID.slate_tile : ID.oak_planks) : k < HEAP_RUBBLE ? ID.rubble : ID.deepstone);
    }
  }
}

/** Command. A pier of the Harbor: an oak deck from the quay out over the Mere, on posts down to the bed; the middle one ends in a lamp still lit. */
export function drawPier(w, p) {
  const f = makeFrame(w, p.x, p.z, p.rot), reach = -p.reach;
  for (let v = 0; v >= reach; v--) for (let u = -PIER_HALF; u <= PIER_HALF; u++) {
    f.set(u, FLOOR, v, ID.oak_planks);
    f.fill(u, FLOOR + 1, v, u, FLOOR + 3, v, 0);
    if (Math.abs(u) === PIER_HALF && v % POST_STEP === 0) f.fill(u, FLOOR - POST_DOWN, v, u, FLOOR - 1, v, ID.oak_log, id => id !== ID.deepstone && id !== ID.gravel && id !== ID.moonlamp);
  }
  for (const u of [-PIER_HALF, PIER_HALF]) f.set(u, FLOOR + 1, reach, ID.fence);
  if (p.lamp) { f.set(0, FLOOR + 1, reach, ID.fence); f.set(0, FLOOR + 2, reach, ID.lantern); }
}

/**
 * Command. A boat moored beside a pier: a stepped oak hull floating in the Mere (keel under the water, sides one over it, open inside), a
 * thwart and a mast. Every boat is still tied up: nobody left by water.
 *
 * @param {object} w @param {{pier: object, side: number, along: number}} b
 */
export function drawBoat(w, b) {
  const p = b.pier, f = makeFrame(w, p.x, p.z, p.rot), cu = b.side * (PIER_HALF + 3), cv = -b.along;
  for (let dv = -BOAT_HALF; dv <= BOAT_HALF; dv++) for (let du = -2; du <= 2; du++) {
    const u = cu + du, v = cv + dv, end = Math.abs(dv) === BOAT_HALF, ad = Math.abs(du);
    if (ad === 0 && !end) f.set(u, FLOOR - 2, v, ID.oak_planks); // keel
    if (ad <= 1) f.set(u, FLOOR - 1, v, ID.oak_planks); // bottom at the water line
    if ((ad === 2 && !end) || (end && ad <= 1)) f.set(u, FLOOR, v, ID.oak_planks); // sides, bow and stern
    else if (ad <= 1) f.set(u, FLOOR, v, 0);
  }
  f.fill(cu - 1, FLOOR, cv + 2, cu + 1, FLOOR, cv + 2, ID.oak_planks_slab); // a thwart
  f.fill(cu, FLOOR, cv, cu, FLOOR + BOAT_MAST, cv, ID.fence); // the mast
  f.set(cu - b.side * 2, FLOOR + 1, cv - 1, ID.rope); // the line to the pier
}

/** Command. The water gate on the Harbor's quay: a little roofed stand over the gate wheel, and the iron sluice in the water in front of it. */
export function drawGate(w, g) {
  const f = makeFrame(w, g.x, g.z, g.rot);
  for (const [u, v] of [[-2, -1], [2, -1], [-2, 1], [2, 1]]) f.fill(u, FLOOR + 1, v, u, FLOOR + 3, v, ID.pillar);
  f.fill(-2, FLOOR + 4, -1, 2, FLOOR + 4, 1, ID.slate_tile);
  f.set(0, FLOOR + 1, 0, ID.um_gate_wheel);
  f.fill(-1, FLOOR - 6, -3, 1, FLOOR, -3, ID.iron_plate); // the sluice, down into the Mere at the quay's edge
  f.fill(0, FLOOR + 1, -1, 0, FLOOR + 1, -2, ID.chain);
}

/**
 * Command. The Haulers' tally board: a wall with numerals cut over stacks of crates (2, 5, 7 and 8, the last written 1 over 0), so anyone who
 * counts the crates learns the numerals and that they counted in eights.
 */
export function drawTally(w, t) {
  const f = makeFrame(w, t.x, t.z, t.rot);
  f.fill(-6, FLOOR + 1, TALLY_WALL_V, 6, FLOOR + TALLY_TALL, TALLY_WALL_V, ID.deep_brick);
  f.fill(-6, FLOOR + TALLY_TALL + 1, TALLY_WALL_V, 6, FLOOR + TALLY_TALL + 1, TALLY_WALL_V, ID.slate_tile_slab);
  const CELLS = [[0, 0], [1, 0], [0, 1], [1, 1]];
  for (const [u0, n] of TALLY_STACKS) {
    for (let i = 0; i < n; i++) { const [du, dv] = CELLS[i % 4]; f.set(u0 + du, FLOOR + 1 + Math.floor(i / 4), dv, ID.crate); }
    toEights(n).forEach((digit, i, all) => f.set(u0, FLOOR + 3 + all.length - i, TALLY_WALL_V, ID[`um_num_${digit}`]));
  }
}

/**
 * Command. The Lamp Court: a hall with the creed over its door, a raised dais with the wardens' bench and chairs, the creed again over the
 * bench, benches for the people, and Pell's cell in a front corner behind bars (its door gap left open), with the days cut on its wall in eights.
 */
export function drawCourt(w, c) {
  const f = makeFrame(w, c.x, c.z, c.rot), L = c.L, [H, D] = COURT_SIZE;
  for (let v = 0; v <= D; v++) for (let u = -H; u <= H; u++) {
    const edge = Math.abs(u) === H || v === 0 || v === D;
    f.fill(u, L + 1, v, u, L + COURT_WALL + 1, v, 0);
    f.set(u, L, v, ID.polished);
    if (edge) f.fill(u, L + 1, v, u, L + COURT_WALL, v, Math.abs(u) === H && (v === 0 || v === D) ? ID.pillar : ID.deep_brick);
    f.set(u, L + COURT_WALL + 1, v, ID.slate_tile);
  }
  for (const u of [-1, 0]) f.fill(u, L + 1, 0, u, L + 3, 0, 0);
  f.set(-1, L + 4, 0, ID.um_word_flame); f.set(0, L + 4, 0, ID.um_word_shut);
  for (let v = DAIS_V[0]; v <= DAIS_V[1]; v++) for (let u = -4; u <= 4; u++) f.set(u, L + 1, v, ID.polished);
  for (let u = -3; u <= 3; u++) f.set(u, L + 2, DAIS_V[0], ID.oak_planks);
  for (const u of [-2, 0, 2]) furn(f, "chair_oak", u, L + 2, DAIS_V[0] + 1, 0);
  f.set(-1, L + 5, D, ID.um_word_flame); f.set(0, L + 5, D, ID.um_word_shut);
  for (const v of [6, 8]) for (const u of [-5, -3, -1, 1]) furn(f, "bench_oak", u, L + 1, v, 2);
  for (let v = 1; v <= CELL.v1 + 1; v++) if (v !== CELL.door) f.fill(CELL.u - 1, L + 1, v, CELL.u - 1, L + 3, v, ID.cage_bars); // the cell door's gap stands open
  for (let u = CELL.u - 1; u < H; u++) f.fill(u, L + 1, CELL.v1 + 1, u, L + 3, CELL.v1 + 1, ID.cage_bars);
  f.set(H - 1, L + 1, CELL.v1, ID.cot);
  toEights(PELL_DAYS).forEach((digit, i, all) => f.set(H, L + 1 + all.length - i, CELL.v0 + 1, ID[`um_num_${digit}`]));
}

/**
 * Command. The memorial of the Fall: a plinth facing the Mere with the number of the lost cut in a stele (eights on top) and a flame over it,
 * and behind it one small cairn for each of the lost in rows of eight (three full rows and five: 29, written 3 5).
 */
export function drawMemorial(w, m) {
  const f = makeFrame(w, m.x, m.z, m.rot), L = m.L;
  for (const u of [-1, 0, 1]) f.set(u, L + 1, 0, ID.pillar);
  f.set(0, L + 1, 1, ID.pillar);
  toEights(LOST).forEach((digit, i, all) => f.set(0, L + 1 + all.length - i, 1, ID[`um_num_${digit}`]));
  f.set(0, L + 4, 1, ID.um_word_flame);
  for (let i = 0; i < LOST; i++) {
    const u = -((CAIRN_ROW - 1) * CAIRN_STEP) / 2 + (i % CAIRN_ROW) * CAIRN_STEP, v = 3 + Math.floor(i / CAIRN_ROW) * CAIRN_STEP;
    f.set(u, L + 1, v, ID.cobble); f.set(u, L + 2, v, ID.pebbles);
  }
}

/**
 * Command. A fen plot on a house lot of the Fen Terraces: beds of dark mud with dead brush and the odd cap still glowing, water channels
 * between them, or (one plot in POND_EVERY) a fish pond two deep in a slate rim.
 */
export function drawPlot(w, h) {
  const f = makeFrame(w, h.x, h.z, h.rot), L = h.L, pond = (h.seed >>> 3) % POND_EVERY === 0;
  for (let v = 0; v <= HOUSE_DEPTH; v++) for (let u = -HOUSE_HALF; u <= HOUSE_HALF; u++) {
    const rim = Math.abs(u) === HOUSE_HALF || v === 0 || v === HOUSE_DEPTH;
    f.fill(u, L + 1, v, u, L + 3, v, 0);
    if (rim) { f.set(u, L, v, ID.slate_tile); continue; }
    if (pond) { f.set(u, L - 2, v, ID.mud); f.fill(u, L - 1, v, u, L, v, ID.water_8); continue; }
    if (v % 2 === 0) { f.set(u, L, v, ID.water_8); continue; }
    f.set(u, L, v, ID.mud);
    f.set(u, L + 1, v, roll(h.seed, u, v, 11, 12) < GLOW_LEFT ? ID.glowcap : ID.dry_brush);
  }
}
