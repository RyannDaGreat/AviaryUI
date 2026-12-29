/**
 * Timber scaffolding of the Frontier demo: what stands round a building under way (paintScaffold, by the sim's stage) and beside a
 * town wall under way (paintWallScaffold). Everything is made of real parts that touch: standards (oak log posts that stand on the
 * ground), ledgers (log beams between two standards), plank decks resting on the ledgers or on the standards, kickers (fence posts
 * that prop a ledger at its foot), ladders hanging on a standard, and rope-and-stake lines for the pegged-out site. Nothing floats:
 * every block is connected to the ground and every deck is held at both ends (checked by sanity.js, tests/frontier_sanity.mjs).
 * Same interface as the rest of paint.js: `put(x, y, z, id)`, floor level GROUND_Y. Every shape and number here is invented and
 * not approved by owner.
 *
 * The scaffold of a house is one ring, one block wide, in the one-block margin that every lot keeps free (paint.js paintLot clears it
 * and neighbours never use it), so it never needs more room than the lot has. It ties to the wall by touching it: a ledger and a deck
 * lie against the wall blocks. The ring is open at the door: no ledger over the doorway, so the door stays two blocks clear.
 */
import {ID, FACING_NAMES, FACING_STEP} from "../../blocks.js";
import {GROUND_Y, doorOf} from "./paint.js";

/** Height (blocks over the floor level GROUND_Y) of the decks: the first lift stands level with the top of a three-block wall, the second one at the roof line (a peaked 7-block house tops out there). */
export const LIFT_DECK = [3, 7];
/** Most blocks between two standards (blocks): a log ledger or a plank deck over this gap is well inside sanity.js MAX_SPAN. */
const STANDARD_GAP = 3;
/** Lift counts by stage: 2 = the first lift, 3 = both lifts. */
const LIFTS_AT_STAGE = {2: 1, 3: 2};
/** Height of a low trestle platform of stage 1 (blocks over the floor level): one block of legs under the planks. */
export const TRESTLE_DECK = 2;
/** Cells a wall bay (paintWallScaffold) reaches along the wall to each side of its middle cell: the deck covers DECK_REACH cells each way, the ladder stands one cell past it. */
const BAY_DECK_REACH = 2;
/** The facing letters by side, the ring sides in order. */
const SIDES = ["n", "e", "s", "w"];
/** The side opposite each side. */
const OPPOSITE = {n: "s", s: "n", e: "w", w: "e"};
/** The facing letter that a side's cells run towards as their number grows: a ring side runs east along n and s, south along e and w. */
const RUNS_TOWARDS = {n: "e", s: "e", e: "s", w: "s"};
/** Standards on the ladder's side: the ladder stands next to the second standard of its side. */
const LADDER_STANDARD = 1;

/** Query. A block id by key; throws on an unknown key so a typo fails loudly. @param {string} key @returns {number} */
function idOf(key) {
  const id = ID[key];
  if (id === undefined) throw new Error(`frontier scaffold: unknown block "${key}"`);
  return id;
}

/** Command. Fills an inclusive box through `put`. */
function box(put, x0, y0, z0, x1, y1, z1, id) {
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, id);
}

/**
 * Pure function. The step [dx, dz] of a facing letter. @param {string} side - "n", "e", "s" or "w"
 * @returns {number[]} @example stepOf("e") // [1, 0]
 * @example stepOf("n") // [0, -1]
 */
export const stepOf = side => FACING_STEP[FACING_NAMES.indexOf(side)];

/**
 * Query (reads the block registry). The ladder block that points along `side` (away from the block it hangs on).
 * @param {string} side @returns {number} block id
 */
const ladderOf = side => idOf(`ladder_${side}`);

/**
 * Pure function. Where the standards (posts) of a ring side stand, as cell numbers 0..len-1 along the side: both ends and enough in
 * between that no gap is longer than STANDARD_GAP.
 *
 * @param {number} len - cells in the side, the corners included
 * @returns {number[]}
 * @example standardsAlong(9) // [0, 3, 5, 8]
 * @example standardsAlong(3) // [0, 2]
 */
export function standardsAlong(len) {
  const bays = Math.ceil((len - 1) / STANDARD_GAP);
  return Array.from({length: bays + 1}, (_, i) => Math.round(i * (len - 1) / bays));
}

/**
 * Pure function. The ring round a lot: its four sides as cell lines, one block outside the lot's walls (the lot's margin).
 *
 * @param {{x0: number, z0: number, x1: number, z1: number}} lot
 * @returns {Object<string, {len: number, at: (p: number) => number[]}>} by side letter: `at(p)` = block cell [x, z] number p along the side (p grows east along n and s, south along e and w)
 * @example ringOf({x0: 0, z0: 0, x1: 6, z1: 6}).n.at(0) // [-1, -1]
 * @example ringOf({x0: 0, z0: 0, x1: 6, z1: 6}).e.at(4) // [7, 3]
 */
export function ringOf({x0, z0, x1, z1}) {
  const across = x1 - x0 + 3, down = z1 - z0 + 3;
  return {n: {len: across, at: p => [x0 - 1 + p, z0 - 1]}, s: {len: across, at: p => [x0 - 1 + p, z1 + 1]},
    w: {len: down, at: p => [x0 - 1, z0 - 1 + p]}, e: {len: down, at: p => [x1 + 1, z0 - 1 + p]}};
}

/**
 * Pure function. Every part of the ring of a lot as cell sets: the standards, the doorway cell that stays open under the first lift,
 * and the cells of the two ladders with the facing each ladder points along.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot
 * @param {number[]} out - the cell [x, z] just outside the door (paint.js doorOf)
 * @returns {{standards: Set<string>, out: string, ladders: Array<{cell: number[], face: string, holder: number[]}>, cells: number[][]}} cells keyed "x,z" in the sets; `holder` = the standard the ladder hangs on; `cells` = every ring cell once
 * @example ringPlan({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, [3, 7]).ladders[0] // {cell: [3, -1], face: "e", holder: [2, -1]}
 */
export function ringPlan(lot, out) {
  const ring = ringOf(lot), key = ([x, z]) => `${x},${z}`, standards = new Set(), cells = new Map();
  const ladderSides = [OPPOSITE[lot.face], SIDES.find(s => s !== lot.face && s !== OPPOSITE[lot.face])];
  const ladders = [];
  for (const side of SIDES) {
    const {len, at} = ring[side], marks = standardsAlong(len);
    for (let p = 0; p < len; p++) cells.set(key(at(p)), at(p));
    for (const p of marks) standards.add(key(at(p)));
    if (ladderSides.includes(side)) {
      const holder = at(marks[LADDER_STANDARD]), cell = at(marks[LADDER_STANDARD] + 1);
      ladders[ladderSides.indexOf(side)] = {cell, face: RUNS_TOWARDS[side], holder};
    }
  }
  // the doorway: its two neighbours along the wall are standards, the doorway cell itself is not
  const [ox, oz] = out, doorSide = lot.face, run = FACING_STEP[FACING_NAMES.indexOf(RUNS_TOWARDS[doorSide])];
  standards.delete(key(out));
  for (const k of [-1, 1]) standards.add(key([ox + run[0] * k, oz + run[1] * k]));
  return {standards, out: key(out), ladders, cells: [...cells.values()]};
}

/**
 * Command. Stage 0 of a building: the site is pegged out. A stake (fence post) at every corner of the lot, a rope line between them
 * (rope rail on the ground, open at the door) and a stack of planks.
 *
 * @param {Function} put - (x, y, z, id) @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot
 */
function pegOut(put, lot) {
  const G = GROUND_Y, {x0, z0, x1, z1} = lot, {door} = doorOf(lot), line = idOf("rope_rail"), stake = idOf("fence");
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (x !== x0 && x !== x1 && z !== z0 && z !== z1) continue;
    const corner = (x === x0 || x === x1) && (z === z0 || z === z1), atDoor = x === door[0] && z === door[1];
    if (!atDoor) put(x, G + 1, z, corner ? stake : line);
  }
}

/**
 * Command. The builders' stack of planks inside the lot, in its north-west corner: two blocks high on one cell, one on the next.
 * @param {Function} put @param {{x0: number, z0: number}} lot
 */
export function materialStack(put, {x0, z0}) {
  const G = GROUND_Y, planks = idOf("oak_planks");
  box(put, x0 + 2, G + 1, z0 + 2, x0 + 2, G + 2, z0 + 2, planks);
  put(x0 + 3, G + 1, z0 + 2, planks);
}

/**
 * Command. Stage 1: a low trestle platform against the back wall: two log legs, three planks on them and a plank step up to it.
 * @param {Function} put @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot
 */
function trestle(put, lot) {
  const G = GROUND_Y, {len, at} = ringOf(lot)[OPPOSITE[lot.face]], marks = standardsAlong(len), a = marks[LADDER_STANDARD], b = marks[LADDER_STANDARD + 1];
  const log = idOf("oak_log"), planks = idOf("oak_planks");
  for (let p = a; p <= b; p++) put(...[at(p)[0], G + TRESTLE_DECK, at(p)[1]], planks);
  for (const p of [a, b]) put(at(p)[0], G + 1, at(p)[1], log);
  put(at(a - 1)[0], G + 1, at(a - 1)[1], planks);
}

/**
 * Command. One lift of the ring: ledger logs under the deck between the standards, the plank deck on top, kickers at the foot of the
 * first lift. The doorway cell has no ledger on the first lift (the door stays two blocks clear) and its deck is a bridge between
 * the two standards beside it; the ladder cell of this lift is left open.
 *
 * @param {Function} put @param {object} plan - ringPlan result @param {number} deck - y of the deck blocks @param {number[]|null} ladderCell - [x, z] of the ladder that climbs through this lift, or null
 * @param {boolean} clearDoor - leave the ledger out over the doorway
 */
function lift(put, plan, deck, ladderCell, clearDoor) {
  const log = idOf("oak_log"), planks = idOf("oak_planks");
  for (const [x, z] of plan.cells) {
    const k = `${x},${z}`, isLadder = ladderCell && ladderCell[0] === x && ladderCell[1] === z;
    if (isLadder || plan.standards.has(k)) continue;
    if (!(clearDoor && k === plan.out)) put(x, deck - 1, z, log);
    put(x, deck, z, planks);
  }
}

/**
 * Command. The ring of standards, ledgers, decks, kickers and ladders of stages 2 and 3 round a lot.
 * @param {Function} put @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {number} lifts - 1 or 2
 */
function ring(put, lot, lifts) {
  const G = GROUND_Y, plan = ringPlan(lot, doorOf(lot).out), log = idOf("oak_log"), fence = idOf("fence"), top = G + LIFT_DECK[lifts - 1];
  for (const k of plan.standards) { const [x, z] = k.split(",").map(Number); box(put, x, G + 1, z, x, top, z, log); }
  lift(put, plan, G + LIFT_DECK[0], plan.ladders[0].cell, true);
  if (lifts === 2) lift(put, plan, G + LIFT_DECK[1], plan.ladders[1].cell, false);
  // kickers: one fence post under the first ledger at the foot of each bay, next to its standard
  for (const k of plan.standards) {
    const [x, z] = k.split(",").map(Number);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const kx = x + dx, kz = z + dz, kk = `${kx},${kz}`;
      const onRing = plan.cells.some(([cx, cz]) => cx === kx && cz === kz), free = !plan.standards.has(kk) && kk !== plan.out && !plan.ladders.some(l => l.cell[0] === kx && l.cell[1] === kz);
      if (onRing && free && (dx > 0 || dz > 0)) put(kx, G + 1, kz, fence);
    }
  }
  // ladders: each hangs on its standard, climbs to one block over its deck (the standard is capped with a fence post that high where it ends below)
  plan.ladders.slice(0, lifts).forEach((l, i) => {
    const toDeck = G + LIFT_DECK[i] + 1, from = i === 0 ? G + 1 : G + LIFT_DECK[0] + 1;
    box(put, l.cell[0], from, l.cell[1], l.cell[0], toDeck, l.cell[1], ladderOf(l.face));
    if (toDeck > top) put(l.holder[0], toDeck, l.holder[1], fence);
  });
}

/**
 * Command. Draws the scaffolding round a building under way (paint.js underway draws the floor and walls): by the sim's stage, 0 the
 * site pegged out (stakes, rope line, plank stack), 1 a low trestle platform against the back wall, 2 a ring with the first lift and
 * its ladder, 3 the ring with the second lift to the roof line and a second ladder. Stages 1 to 3 also keep the plank stack inside.
 *
 * @param {Function} put - (x, y, z, id) @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {object} style - the biome's house style (unused: scaffolding is oak whatever the walls are)
 * @param {number} stage - 0..3 (the sim's stage of the project)
 * @throws {Error} for a stage outside 0..3
 */
export function paintScaffold(put, lot, style, stage) {
  if (!(stage >= 0 && stage <= 3)) throw new Error(`frontier scaffold: no drawing for stage ${stage}`);
  materialStack(put, lot);
  if (stage === 0) pegOut(put, lot);
  else if (stage === 1) trestle(put, lot);
  else ring(put, lot, LIFTS_AT_STAGE[stage]);
}

/**
 * Pure function. The cell [x, z] of a wall bay: `u` along the wall (towards the facing the side runs to: east along n and s, south along e and w), `v` outwards from the wall (1 = the cell touching it).
 *
 * @param {number} x @param {number} z - the wall cell the bay stands at @param {string} side - the way outwards from the wall: "n", "e", "s" or "w"
 * @returns {(u: number, v: number) => number[]}
 * @example bayCell(10, 20, "n")(2, 1) // [12, 19]
 * @example bayCell(10, 20, "e")(2, 1) // [11, 22]
 */
export function bayCell(x, z, side) {
  const [ox, oz] = stepOf(side), [tx, tz] = stepOf(RUNS_TOWARDS[side]);
  return (u, v) => [x + ox * v + tx * u, z + oz * v + tz * u];
}

/**
 * Pure function. Whether a wall bay fits at a wall cell: the wall is built along the whole stretch the bay stands against and no road runs through the cells it takes.
 *
 * @param {number} x @param {number} z @param {string} side - outwards @param {(x: number, z: number) => boolean} isWall - a wall block stands (or is planned) at the cell
 * @param {(x: number, z: number) => boolean} isRoad
 * @returns {boolean}
 * @example wallBayFits(10, 20, "n", () => true, () => false) // true
 * @example wallBayFits(10, 20, "n", (x, z) => x !== 12, () => false) // false (a gate gap in the way)
 */
export function wallBayFits(x, z, side, isWall, isRoad) {
  const at = bayCell(x, z, side), reach = BAY_DECK_REACH + 1;
  for (let u = -reach; u <= reach; u++) if (!isWall(...at(u, 0))) return false;
  for (let u = -BAY_DECK_REACH; u <= reach; u++) for (let v = 1; v <= 2; v++) if (isRoad(...at(u, v))) return false;
  return true;
}

/**
 * Command. One bay of scaffolding beside a wall under way: a plank deck on three log legs against the wall, a fence post at each end of the deck, a ladder
 * hanging on the end post, and a fence raker at the middle leg, all touching so the bay is one piece standing on the ground. The deck is one block under the wall's
 * finished top, so a builder on it works at the top course.
 *
 * @param {Function} put - (x, y, z, id) @param {number} x @param {number} z - the wall cell the bay stands against (the middle of the deck)
 * @param {number} y0 - the first block over the ground @param {number} y1 - the top of the finished wall
 * @param {string} side - the way outwards from the wall: "n", "e", "s" or "w"
 * @throws {Error} when the wall is too low for a deck with a leg under it
 */
export function paintWallScaffold(put, x, z, y0, y1, side) {
  const deck = y1 - 1, at = bayCell(x, z, side), log = idOf("oak_log"), planks = idOf("oak_planks"), fence = idOf("fence");
  if (deck <= y0) throw new Error(`frontier scaffold: a wall bay needs a deck above ${y0}, got ${deck}`);
  for (let u = -BAY_DECK_REACH; u <= BAY_DECK_REACH; u++) put(...[at(u, 1)[0], deck, at(u, 1)[1]], planks);
  for (const u of [-BAY_DECK_REACH, 0, BAY_DECK_REACH]) for (let y = y0; y < deck; y++) put(at(u, 1)[0], y, at(u, 1)[1], log);
  for (const u of [-BAY_DECK_REACH, BAY_DECK_REACH]) put(at(u, 1)[0], deck + 1, at(u, 1)[1], fence);
  for (let y = y0; y <= deck; y++) put(at(0, 2)[0], y, at(0, 2)[1], fence);
  const [lx, lz] = at(BAY_DECK_REACH + 1, 1), face = RUNS_TOWARDS[side];
  box(put, lx, y0, lz, lx, deck + 1, lz, ladderOf(face));
}
