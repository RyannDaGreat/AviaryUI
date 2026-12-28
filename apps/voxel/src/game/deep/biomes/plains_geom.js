/**
 * The layout of the Ash Plains (ash_plains.js): the petrified forest and the battlefield. All pure functions of the seed and a position.
 *
 * The plain is flat on purpose: the shape numbers (ash_plains.js uw) make the ground one height, FLOOR_Y (the same as the dunes' basin), over the whole biome inside its rim blend, so every set piece
 * stands at known heights and is a function of the seed and the cell alone (no scan for the ground, so a window of any slab draws the same).
 *
 *  - FOREST: groves of petrified trunks on a jittered grid. Each trunk is a function of its grid cell, so any chunk column can ask which trunks touch it.
 *  - BATTLEFIELD: one per lens, where the plains stand whole (a lens often has another biome over its middle), the Iron Colossus kneeling with a sword planted in the ground and a hoard chest in its chest, rusted war machines round it, a line of skulls on
 *    stakes, craters and bone piles.
 */
import {hash3, rand01} from "../../noise.js";
import {patchNoise} from "./kit.js";
import {voxels, jag, columnsOfVoxels, columnReader} from "./site_kit.js";

/**
 * The battlefield of a lens: how far the scene's voxels reach from its middle, how far the forest keeps clear of it, how many blocks inside the biome's rim every sample of its ground must be,
 * how many places a lens tries (another biome may cover part of a lens, so the scene looks for a place where the plains stand whole), and the share of the lens's radius they spread over.
 */
export const BATTLE = {reach: 50, clear: 56, rim: 12, tries: 200, inner: 0.9};
/** The angle (radians) between two points of a sunflower spiral. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
/**
 * The forest: grid cell (blocks), the grove noise (patch size and the level over which a cell may hold a tree), the chance a cell in a grove holds a trunk and the chance outside a grove,
 * the heights of a standing trunk, and the lengths of a fallen one.
 */
export const FOREST = {cell: 6, groveScale: 55, groveLevel: 0.15, grove: 0.55, stray: 0.02, height: [7, 20], fallenLength: [5, 9]};
/** The most a trunk's voxels reach sideways from its base cell (blocks): a branch stub, or a fallen trunk's length. */
export const TREE_REACH = 10;
/** Shares of the trunks that are broad (3 across) and wide (2 across), the rest are 1 across; the share that are broken off low. */
const BROAD = 0.1, WIDE = 0.35, BROKEN = 0.4, FALLEN_BIT = 8;
/** Hash salts. */
const SALT = {chance: 8101, x: 8102, z: 8103, height: 8104, girth: 8105, broken: 8106, branch: 8107};

/**
 * Pure function. The trunk of one grid cell, or null: its base column, height, how many cells across, whether it is broken off low, and a hash for its stubs.
 *
 * @param {number} seed @param {number} ix @param {number} iz - the cell
 * @returns {{x: number, z: number, height: number, girth: number, broken: boolean, fallen: boolean, h: number}|null}
 * @example treeSite(1, 0, 0) === null || treeSite(1, 0, 0).height >= FOREST.height[0] // true
 * @example JSON.stringify(treeSite(1, 5, 5)) === JSON.stringify(treeSite(1, 5, 5)) // true
 */
export function treeSite(seed, ix, iz) {
  const h = salt => rand01(hash3(seed + salt, ix, 0, iz));
  const x = ix * FOREST.cell + Math.floor(h(SALT.x) * FOREST.cell), z = iz * FOREST.cell + Math.floor(h(SALT.z) * FOREST.cell);
  const roll = h(SALT.chance);
  if (roll >= FOREST.grove || (roll >= FOREST.stray && patchNoise(seed, "plains_grove", x, 0, z, FOREST.groveScale) <= FOREST.groveLevel)) return null;
  const girthRoll = h(SALT.girth), [low, high] = FOREST.height, [flow, fhigh] = FOREST.fallenLength, tall = h(SALT.height), broken = h(SALT.broken) < BROKEN, bits = hash3(seed + SALT.branch, ix, 0, iz) >>> 0;
  const fallen = broken && (bits & FALLEN_BIT) !== 0;
  return {x, z, height: fallen ? flow + Math.floor(tall * (fhigh - flow + 1)) : low + Math.floor(tall * (high - low + 1)), girth: girthRoll < BROAD ? 3 : girthRoll < WIDE ? 2 : 1, broken, fallen, h: bits};
}

/**
 * Pure function. The voxels of a trunk as [dx, dy, dz] from its base column, dy 0 being the first cell over the ground: the stem (its top ragged, lower when broken), a root flare on the broad
 * ones, and two stubs of branch that stick out sideways.
 *
 * @param {{height: number, girth: number, broken: boolean, fallen: boolean, h: number}} t - a treeSite
 * @returns {number[][]}
 * @example treeCells({height: 10, girth: 1, broken: false, fallen: false, h: 0}).length >= 10 // true
 * @example treeCells({height: 10, girth: 3, broken: false, fallen: false, h: 0}).some(([dx, dy]) => dx === 1 && dy === 0) // true (the flare)
 * @example treeCells({height: 7, girth: 1, broken: true, fallen: true, h: 0}).every(([, dy]) => dy <= 2) // true (a fallen one lies low)
 */
export function treeCells({height, girth, broken, fallen, h}) {
  if (fallen) return fallenCells(height, girth, h);
  const out = [], lo = -Math.floor(girth / 2), hi = lo + girth - 1, top = broken ? Math.floor(height * 0.5) : height;
  for (let dx = lo; dx <= hi; dx++) for (let dz = lo; dz <= hi; dz++) {
    const core = dx === 0 && dz === 0, ragged = jag(dx, dz + h) % 3;
    const reach = core ? top : Math.floor(top * 0.6) - ragged;
    for (let dy = 0; dy <= reach; dy++) out.push([dx, dy, dz]);
  }
  if (girth > 2) for (const [dx, dz] of [[hi + 1, 0], [lo - 1, 0], [0, hi + 1], [0, lo - 1]]) out.push([dx, 0, dz], [dx, 1, dz]);
  if (!broken) for (let k = 0; k < 2; k++) {
    const at = Math.floor(height * (0.45 + 0.25 * k)), way = (h >> (k * 2)) & 3, [sx, sz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][way], edge = way < 2 ? (way ? lo : hi) : (way === 2 ? hi : lo);
    for (let n = 1; n <= 3; n++) out.push([sx * (n + (sx ? edge * sx : 0)), at + (n === 3 ? 1 : 0), sz * (n + (sz ? edge * sz : 0))]);
  }
  return out;
}

/**
 * Pure function. A fallen trunk: `length` cells along x (z when the hash says so), `girth` thick, a broken end, and the stump it fell from at the start (3 high).
 *
 * @example fallenCells(5, 1, 0).length // 5 + 3 (a log of five and a stump of three)
 */
function fallenCells(length, girth, h) {
  const out = [], along = h & 1 ? ([i, k, j]) => [k, j, i] : ([i, k, j]) => [i, j, k], span = Math.max(1, Math.min(girth, 2));
  for (let i = 1; i <= length; i++) for (let k = 0; k < span; k++) out.push(along([i, k, 0]));
  for (let dy = 0; dy < 3; dy++) out.push([0, dy, 0]);
  return out;
}

/* ---------- the battlefield ---------- */

const PLATE = "rusted_plate", IRON = "iron_plate", DRIFT = "grey_ash", BONES = "dg_bones", SKULL = "dg_skull", LAMP = "emberlamp", CHEST = "hoard_chest", STAKE = "snag_log", LOG = "petrified_log";

/**
 * Pure function. The candidate places for the battlefield of a lens, in the order they are tried (the first where the plains stand whole is used, ash_plains.js): a sunflower spiral over the inner
 * nine tenths of the lens, the first at its middle. Each is the scene's middle (the Colossus's heart) and its hash (the turn and whether the tower holds a chest).
 *
 * @param {{x: number, z: number, r: number, h: number}} lens - the lens's middle, radius and hash
 * @returns {{x: number, z: number, h: number}[]}
 * @example battleCandidates({x: 100, z: 50, r: 300, h: 7})[0] // {x: 100, z: 50, h: 7}
 * @example battleCandidates({x: 0, z: 0, r: 300, h: 7}).length === BATTLE.tries // true
 */
export function battleCandidates({x, z, r, h}) {
  return Array.from({length: BATTLE.tries}, (_, k) => {
    const radius = BATTLE.inner * r * Math.sqrt(k / BATTLE.tries), angle = k * GOLDEN_ANGLE;
    return {x: Math.round(x + Math.cos(angle) * radius), z: Math.round(z + Math.sin(angle) * radius), h: (h + k) >>> 0};
  });
}

/** Pure function. A voxel sink that moves everything by (ox, oz) and turns it `quarter` quarter turns first, so a machine is built facing one way and put anywhere. */
function placed(v, ox, oz, quarter = 0) {
  const turn = (x, z) => { for (let r = 0; r < quarter; r++) [x, z] = [-z, x]; return [x + ox, z + oz]; };
  return {
    set(x, y, z, key) { const [wx, wz] = turn(x, z); v.set(wx, y, wz, key); },
    box(x0, y0, z0, x1, y1, z1, key) { for (let y = y0; y <= y1; y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, z, key); },
  };
}

/**
 * Command. The Iron Colossus: a giant war automaton of rusted plate kneeling on one knee, head bowed, both hands on the hilt of a sword planted in the ground. It faces +z. A ramp of ash runs up its
 * back to a passage through the hips into the chest, where a furnace lamp glows on each side of a hoard chest. One eye is a lamp.
 */
function colossus(v) {
  v.box(-7, 0, -16, -3, 2, -4, PLATE); v.box(-7, 3, -6, -3, 8, 2, PLATE); // the left shin along the ground, knee down, and the thigh up to the hip
  v.box(2, 0, 10, 6, 2, 17, PLATE); v.box(2, 3, 10, 6, 10, 13, PLATE); v.box(2, 9, -4, 6, 13, 13, PLATE); // the right foot, the shin up to the raised knee, the level thigh
  v.box(-6, 7, -6, 6, 15, 3, PLATE); // the hips
  v.box(-7, 16, -5, 7, 30, 4, PLATE); v.box(-9, 29, -5, 9, 32, 4, PLATE); // the chest, and the wide shoulders
  for (let y = 18; y <= 28; y += 5) v.box(-7, y, 4, 7, y, 5, IRON); // plate seams on the front
  v.box(-3, 33, -2, 3, 39, 5, PLATE); v.box(-4, 34, 4, 4, 38, 6, PLATE); v.box(0, 40, -2, 0, 43, 5, PLATE); // the head, bowed forward, and its crest
  for (const sx of [-1, 1]) { v.box(sx * 8 - 1, 20, -1, sx * 8 + 1, 31, 3, PLATE); v.box(sx * 7, 20, 3, sx * 9, 23, 9, PLATE); v.box(sx, 20, 8, sx * 7, 23, 9, PLATE); } // the arms
  v.box(-1, 20, 10, 1, 24, 12, IRON); v.box(-5, 21, 11, 5, 22, 11, IRON); v.box(0, 0, 11, 0, 20, 11, IRON); v.box(-1, 0, 10, 1, 0, 12, IRON); // hands, crossguard, the blade into the ground
  for (let z = -18; z <= -7; z++) v.box(-1, 0, z, 1, z + 19, z, DRIFT); // the ramp up the back, one block a step, to the floor of the passage (y 12)
  v.box(-1, 13, -6, 1, 15, -3, null); v.box(-3, 13, -2, 3, 24, 2, null); // the passage through the hips and the chest's hollow
  v.set(0, 13, 0, CHEST); v.set(4, 18, 0, LAMP); v.set(-4, 18, 0, LAMP);
  v.set(0, 36, 6, LAMP); v.set(-2, 36, 6, null); v.set(2, 36, 6, null); // one eye is a lamp, the other two sockets are dark holes
  for (let z = -4; z <= 4; z++) for (let x = -10; x <= -8; x++) v.box(x, 0, z, x, Math.max(0, 4 - Math.abs(z) - (-8 - x)), z, DRIFT); // ash drifted against its side
}

/** Command. A siege tower: four corner posts of plate, three floors, cross braces, wheels at the foot, the top broken. `chest`: a hoard chest on the ground floor. */
function siegeTower(v, chest) {
  for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) v.box(x - 1, 0, z - 1, x, 15 + (jag(x, z) % 4), z, PLATE);
  for (const y of [5, 10, 15]) v.box(-4, y, -4, 4, y, 4, y === 15 ? PLATE : LOG);
  for (let y = 1; y <= 13; y++) { v.set(-4 + (y % 9), y, -4, IRON); v.set(4 - (y % 9), y, 4, IRON); } // diagonal braces
  for (const sx of [-1, 1]) { v.box(sx * 6, 0, -2, sx * 6, 4, 2, PLATE); for (const [dy, dz] of [[0, -2], [0, 2], [4, -2], [4, 2]]) v.set(sx * 6, dy, dz, null); } // the wheels, corners cut
  v.box(-5, 0, -6, 5, 0, -5, DRIFT);
  if (chest) v.set(0, 0, 0, CHEST);
}

/** Command. A war machine like a tank: a low hull on two tracks, a turret and a long barrel pointing +z, a hatch. One track is broken, the barrel drooping. */
function hull(v) {
  v.box(-4, 1, -6, 4, 3, 6, PLATE); v.box(-5, 0, -7, -3, 2, 7, IRON); v.box(3, 0, -7, 5, 2, 2, IRON); // the hull and the tracks (the right one broken off)
  v.box(-2, 4, -3, 2, 6, 2, PLATE); v.box(-1, 7, -1, 1, 7, 1, null); // the turret and its hatch
  for (let z = 3; z <= 12; z++) v.set(0, 5 - Math.floor((z - 3) / 5), z, IRON); // the barrel, drooping
  for (let z = 4; z <= 8; z++) for (let x = 5; x <= 8; x++) v.box(x, 0, z, x, Math.max(0, 2 - (x - 5) - Math.floor((z - 4) / 3)), z, DRIFT);
}

/** Command. A catapult: a frame of logs and plate on four low wheels with the arm thrown up and a bucket at its end; the rope gone. */
function catapult(v) {
  v.box(-4, 1, -6, -3, 2, 6, LOG); v.box(3, 1, -6, 4, 2, 6, LOG); v.box(-4, 1, -1, 4, 2, 0, LOG);
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) v.box(x, 0, z, x, 2, z, PLATE);
  for (const x of [-3, 3]) v.box(x, 3, -1, x, 8, 0, PLATE); // the uprights
  for (let k = 0; k <= 9; k++) v.set(0, 5 + Math.floor(k * 0.9), 0 - 6 + k, PLATE); // the arm leans back
  v.box(-1, 14, -3, 1, 14, -1, PLATE); v.box(-1, 15, -3, 1, 15, -3, PLATE); // the bucket
}

/** Command. A line of stakes with a skull on each, along a gentle curve. */
function stakes(v) {
  for (let k = -5; k <= 5; k++) {
    const x = k * 3, z = Math.round(k * k * 0.15), h = 5 + (jag(k, 7) % 3);
    v.box(x, 0, z, x, h, z, STAKE); v.set(x, h + 1, z, SKULL);
    if (jag(k, 3) % 2) v.set(x + 1, 0, z + 1, BONES);
  }
}

/** Command. A shell crater: a ring of ash mounded round a scorched hollow. */
function crater(v, radius) {
  for (let x = -radius - 1; x <= radius + 1; x++) for (let z = -radius - 1; z <= radius + 1; z++) {
    const d = Math.hypot(x, z);
    if (d >= radius - 0.5 && d <= radius + 1.5) v.set(x, 0, z, DRIFT);
    if (d >= radius + 0.5 && d <= radius + 1) v.set(x, 1, z, DRIFT);
  }
}

/** Command. The whole scene of a lens, in the lens's frame (the middle is the Colossus's heart). */
function scene(v, chest) {
  colossus(v);
  siegeTower(placed(v, -30, 20, 0), chest);
  hull(placed(v, 28, -22, 1));
  hull(placed(v, -33, -24, 3));
  catapult(placed(v, 22, 30, 2));
  stakes(placed(v, 0, -38, 0));
  stakes(placed(v, 0, 42, 2));
  for (const [x, z, r] of [[-18, -22, 4], [16, 18, 3], [36, 4, 4], [-40, 2, 4], [8, -20, 3], [-12, 36, 3], [28, 4, 3]]) crater(placed(v, x, z), r);
  for (let k = 0; k < 30; k++) { const x = (jag(k, 1) % 81) - 40, z = (jag(k, 2) % 81) - 40; if (Math.hypot(x, z) > 18) v.set(x, 0, z, BONES); } // bone piles on the ground
}

const MEMO = new Map();
/**
 * Pure function (memoized). The columns of the battlefield scene turned `rot` quarter turns: `at(x, z)` is [y, key, y, key, ...] of the voxels standing at that offset from the lens's middle, or undefined.
 * y is blocks over the first air cell over the floor; a key of null is an air hole.
 *
 * @param {number} rot - quarter turns, 0 to 3 @param {boolean} chest - a second hoard chest at the foot of the siege tower
 * @example battleColumns(0, false).at(0, 0).length > 4 // true (the Colossus's chest)
 * @example battleColumns(1, true).at(0, 0) !== undefined // true
 */
export function battleColumns(rot, chest) {
  const key = `${rot}:${chest}`;
  if (!MEMO.has(key)) { const v = voxels(); scene(v, chest); MEMO.set(key, columnReader(columnsOfVoxels(v, rot))); }
  return MEMO.get(key);
}
