/**
 * The three machines' geometry: where every block of each machine stands, as one function of the machine's name. The generator (gen.js) draws it, the
 * runtime (runtime.js) reads the same cells to find what a click meant and to change the blocks. Pure maths and block writes, no DOM.
 *
 * Each machine is laid out in its own frame: `lx` runs to the player's right, `lz` runs away from the walkway the player arrives by, `y` is the block
 * cell (the deck's top block is DECK_Y, so things stand at DECK_Y + 1). The frame turns the layout to fit its islet:
 * the Weighbridge on the north rock (the walkway comes from the south), the Chime Run on the east rock (from the west), the Tumble Board on the west
 * rock (from the east).
 */
import {B} from "../../ages/gen/common.js";
import {hash3, rand01} from "../../noise.js";
import {DECK_Y, ISLETS} from "./age.js";
import {puzzleSeeds, HOOKS, FLIPPERS, TUMBLE_ORBS, BINS, HOOP_COUNT, flipperIndex, TUMBLE_ROWS} from "./puzzles.js";

export const MACHINES = ["weighbridge", "chime", "tumble"];
/** The first block height over the deck. */
const Y = DECK_Y + 1;
/** The plaza round each machine (radius), and the corner posts' distance from the middle. */
const PLAZA_R = 9, POST_AT = 7;
/** The Weighbridge's beam: its height over the deck when level, the pivot's lz, the beam's reach to each side, blocks per notch (lx per beam step of tilt). */
const BEAM_Y = Y + 6, BEAM_LZ = 3, BEAM_REACH = 6, NOTCH = 2;
/** The Chime Run's rail: the first and the last hoop's lz and the gap between hoops. */
const HOOP_FIRST = 2, HOOP_GAP = 2, RAIL_END = 13;
/** Share of the plaza's bricks that are mossy. */
const MOSS_SHARE = 0.14;
/** Where each machine's glyph pedestal stands: [lx, lz]. */
const GLYPH_AT = {weighbridge: [0, 8], chime: [0, RAIL_END + 1], tumble: [11, 4]};
/** The Tumble Board: lz of the board's face and wall, the top row's y, blocks between rows and between neighbours in a row. */
const BOARD_FACE = 5, BOARD_WALL = 6, ROW0_Y = Y + 5, ROW_GAP = 2, COL_GAP = 4, BOARD_HALF = 8, BOARD_TOP = Y + 11; // every flipper is within the survival reach (5 blocks) of a player standing in front

/**
 * Pure function. The block cell a machine-local point is at.
 *
 * @param {string} name - machine
 * @param {number} lx - right @param {number} lz - forward (away from the walkway)
 * @returns {[number, number]} [x, z]
 * @example worldXZ("weighbridge", 1, -5) // [1, -100]
 * @example worldXZ("chime", 0, -6) // [99, 0]
 * @example worldXZ("tumble", -3, -5) // [-100, 3]
 */
export function worldXZ(name, lx, lz) {
  const o = ISLETS[name];
  return name === "weighbridge" ? [o.x + lx, o.z - lz] : name === "chime" ? [o.x + lz, o.z + lx] : [o.x - lz, o.z - lx];
}

/** Pure function. The way a machine's forward axis runs in the world: "z" for the Weighbridge, "x" for the others. @example forwardAxis("chime") // "x" */
export const forwardAxis = name => name === "weighbridge" ? "z" : "x";

/**
 * Pure function. The block cells of the Weighbridge's beam for a tilt and a hook setting: the beam with its notches, the pivot, the orb hanging at the
 * first notch on the left and the pan hanging at notch `hook` on the right. A level beam hangs at BEAM_Y; each step of tilt lowers the pan's side.
 *
 * @param {-1|0|1} tilt - 1 pan side down, -1 orb side down @param {number} hook - 1..HOOKS
 * @returns {{lx: number, y: number, lz: number, key: string}[]}
 * @example beamCells(0, 2).filter(c => c.key === "amt_pan") // [{lx: 4, y: 50, lz: 3, key: "amt_pan"}] (the beam level at y 52)
 */
export function beamCells(tilt, hook) {
  const yb = lx => BEAM_Y - tilt * Math.trunc(lx / NOTCH), out = [];
  for (let lx = -BEAM_REACH; lx <= BEAM_REACH; lx++) out.push({lx, y: yb(lx), lz: BEAM_LZ, key: lx === 0 ? "amt_gold" : lx % NOTCH === 0 ? "amt_gold" : "amt_lacquer"});
  out.push({lx: -NOTCH, y: yb(-NOTCH) - 1, lz: BEAM_LZ, key: "chain"}, {lx: -NOTCH, y: yb(-NOTCH) - 2, lz: BEAM_LZ, key: "amt_orb_weight"});
  out.push({lx: hook * NOTCH, y: yb(hook * NOTCH) - 1, lz: BEAM_LZ, key: "chain"}, {lx: hook * NOTCH, y: yb(hook * NOTCH) - 2, lz: BEAM_LZ, key: "amt_pan"});
  return out;
}

/**
 * Pure function. Every named place of a machine, in world cells: [x, y, z] for single blocks, lists for rows.
 *
 * @param {string} name - machine
 * @param {number} seed - the world's integer seed (the Tumble Board's target is drawn from it)
 * @returns {object} the layout; every machine has `lever`, `glyph`, `note` and `pedestal`
 */
export function layout(name, seed) {
  const at = (lx, y, lz) => { const [x, z] = worldXZ(name, lx, lz); return [x, y, z]; };
  const [gx, gz] = GLYPH_AT[name];
  const L = {name, at, glyph: at(gx, Y + 3, gz), pedestal: [0, 1, 2].map(k => at(gx, Y + k, gz))};
  if (name === "weighbridge") {
    Object.assign(L, {
      slots: [-4, -2, 0].map(lx => at(lx, Y, -3)), hook: at(3, Y, -3), lever: null, note: at(1, Y, -5),
      display: [["amt_slot_3", -4], ["amt_slot_2", -3], ["amt_slot_1", -2], ["amt_slot_1", -1]].map(([key, lx]) => ({key, pos: at(lx, Y, -5)})),
      post: [0, 1, 2, 3, 4, 5].map(k => at(0, Y + k, BEAM_LZ)),
    });
  } else if (name === "chime") {
    const hoops = Array.from({length: HOOP_COUNT}, (_, i) => HOOP_FIRST + i * HOOP_GAP);
    Object.assign(L, {
      drum: at(-3, Y, -3), lever: at(3, Y, -3), note: at(0, Y, -6), hoopZ: hoops,
      hoops: hoops.map(lz => [[-1, Y], [-1, Y + 1], [-1, Y + 2], [0, Y + 2], [1, Y + 2], [1, Y + 1], [1, Y]].map(([lx, y]) => at(lx, y, lz))),
      pegs: hoops.map(lz => at(3, Y, lz)),
      rail: Array.from({length: RAIL_END + 1}, (_, lz) => at(0, Y, lz)),
      orbPath: [[0, Y + 0.375 + 0.45, -1], [0, Y + 0.375 + 0.45, RAIL_END]].map(([lx, y, lz]) => { const [x, z] = worldXZ(name, lx, lz); return [x + 0.5, y, z + 0.5]; }),
    });
  } else {
    const target = puzzleSeeds(seed).target;
    Object.assign(L, {
      lever: at(3, Y, -3), note: at(-3, Y, -5),
      wall: {lx0: -BOARD_HALF, lx1: BOARD_HALF, lz: BOARD_WALL, y0: Y, y1: BOARD_TOP},
      flippers: Array.from({length: FLIPPERS}, (_, i) => { const row = Math.floor((Math.sqrt(8 * i + 1) - 1) / 2), col = i - row * (row + 1) / 2; return at(flipperLx(row, col), ROW0_Y - row * ROW_GAP, BOARD_FACE); }),
      dividers: [-BOARD_HALF, -BOARD_HALF + COL_GAP, 0, COL_GAP, BOARD_HALF].map(lx => at(lx, Y, BOARD_FACE)),
      target, display: target.flatMap((bin, orb) => Array.from({length: BINS}, (_, b) => ({lit: b === bin, pos: at(binLx(b), ROW0_Y + 1 + orb, BOARD_FACE)}))),
    });
  }
  return L;
}

/** Pure function. A Tumble Board flipper's lx at a row and column. @example flipperLx(2, 1) // 0 */
export const flipperLx = (row, col) => (2 * col - row) * (COL_GAP / 2);
/** Pure function. The lx of the middle of a bin. @example binLx(0) // -6 */
export const binLx = b => (2 * b - (BINS - 1)) * (COL_GAP / 2);

/**
 * Pure function. The orb's path down the Tumble Board for one orb: its world points from the hopper, over each flipper it meets, to its bin.
 *
 * @param {string} name - "tumble" @param {number[][]} cells - the [row, col] cells it crossed (tumbleRun paths[i]) @param {number} bin - the bin it lands in
 * @returns {number[][]} [x, y, z] points (block middles, the orb's centre)
 * @example orbBoardPath("tumble", [[0, 0], [1, 1], [2, 1]], 2).length // 8
 */
export function orbBoardPath(name, cells, bin) {
  const pt = (lx, y) => { const [x, z] = worldXZ(name, lx, BOARD_FACE - 0.5); return [x + 0.5, y, z + 0.5]; };
  const out = [pt(0, ROW0_Y + 5)];
  cells.forEach(([row, col], k) => {
    out.push(pt(flipperLx(row, col), ROW0_Y - row * ROW_GAP + 1.5));
    const right = (k + 1 < cells.length ? cells[k + 1][1] : bin) > col, next = right ? col + 1 : col;
    out.push(pt(flipperLx(row + 1, next) + (right ? -0.5 : 0.5), ROW0_Y - (row + 1) * ROW_GAP + 2.6));
  });
  out.push(pt(binLx(bin), Y + 0.6));
  return out;
}

/** Pure function. The initial block key of a Tumble Board flipper (all pointing left). */
export const FLIP_KEY = ["amt_flip_l", "amt_flip_r"];

/**
 * Command. Draws one machine into a column: the plaza, four lamp posts, and the machine in its starting state.
 *
 * @param {object} c - column kit @param {string} name - machine
 */
export function drawMachine(c, name, seed = 0) {
  const o = ISLETS[name], L = layout(name, seed), put = ([x, y, z], key) => c.set(x, y, z, B(key));
  c.disc(o.x + 0.5, o.z + 0.5, PLAZA_R, DECK_Y, DECK_Y, B("stone_brick"));
  // so the plaza is not one flat sheet: a slate ring and mossy bricks scattered over it
  c.ring(o.x + 0.5, o.z + 0.5, PLAZA_R - 2, PLAZA_R - 1, DECK_Y, DECK_Y, B("slate"));
  for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) if (Math.hypot(x - o.x, z - o.z) < PLAZA_R - 0.5 && rand01(hash3(seed, x, 11, z)) < MOSS_SHARE && c.get(x, DECK_Y, z) === B("stone_brick")) c.set(x, DECK_Y, z, B("mossy_brick"));
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = o.x + sx * POST_AT, z = o.z + sz * POST_AT;
    c.box(x, Y, z, x, Y + 3, z, B("amt_lacquer")); c.set(x, Y + 4, z, B("lantern_paper_red"));
  }
  for (const p of L.pedestal) put(p, "amt_board");
  put(L.glyph, "amt_glyph_off");
  if (name === "weighbridge") {
    L.slots.forEach(p => put(p, "amt_slot_0")); put(L.hook, "amt_hook_1");
    L.display.forEach(d => put(d.pos, d.key));
    L.post.forEach(p => put(p, "amt_lacquer"));
    for (const e of beamCells(-1, 1)) put(L.at(e.lx, e.y, e.lz), e.key);
  } else if (name === "chime") {
    put(L.drum, "amt_drum"); put(L.lever, "amt_lever");
    const rail = forwardAxis(name) === "x" ? "amt_rail_x" : "amt_rail_z";
    L.rail.forEach(p => put(p, rail));
    L.hoops.forEach(h => h.forEach(p => put(p, "amt_hoop")));
    L.pegs.forEach(p => put(p, "amt_peg_1"));
  } else {
    put(L.lever, "amt_lever");
    const w = L.wall;
    for (let lx = w.lx0; lx <= w.lx1; lx++) for (let y = w.y0; y <= w.y1; y++) put(L.at(lx, y, w.lz), "amt_board");
    L.dividers.forEach(p => put(p, "amt_gold"));
    L.flippers.forEach(p => put(p, "amt_flip_l"));
    L.display.forEach(d => put(d.pos, d.lit ? "amt_glyph_s" : "amt_glyph_off"));
  }
}

export {HOOKS, TUMBLE_ORBS, TUMBLE_ROWS, flipperIndex};
