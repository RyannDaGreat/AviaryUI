/**
 * The shape of the Clay Beds (clay_beds.js), as pure functions. Heights are blocks over the lens middle ("rel"). A floor rel is the rel of the top solid block; the first air cell is one higher.
 *
 * A potters' valley. Its axis (u, one of four directions per heart) runs from the open end to the kiln, and every column has a distance `s` to that axis segment:
 *  - the valley floor: flat, FLOOR_HALF blocks each side of the axis, the yard and the clay pits;
 *  - the terraces: TERRACES steps, each TREAD wide and one block higher than the last (walkable: a step is one block), their edges wobbling with noise; the clay is banded by height
 *    (clay_beds.js wall) so every terrace is a colour, like strata;
 *  - the bowl: past the last terrace the ground rises to the rim of the lens;
 *  - the kiln: a beehive of brick at the head of the valley with a chimney that reaches the roof, its door toward the valley;
 *  - the clay pits: round hollows PIT_DEPTH deep in the valley floor between the yard and the open end, with a puddle of slip at the bottom.
 */
import {hash3, rand01, smoothstep} from "../../noise.js";

/** The valley floor's rel and the rel of the top of the slip in a pit's bottom (a pit is PIT_DEPTH deep: the slip is two blocks deep at its middle). */
export const FLOOR = -8, PIT_DEPTH = 5, SLIP = FLOOR - PIT_DEPTH + 2;
/** The axis runs from U_OPEN (the open end) to KILN_AT (the kiln's middle, which is the lens heart: the thickest part of the lens, so no neighbour lens can cut the kiln). The valley floor is FLOOR_HALF blocks each side of it. */
export const U_OPEN = -64, KILN_AT = 0, FLOOR_HALF = 8;
/** The terraces: how many, how wide each is (blocks), how much the edge wobbles (blocks), and the rise of one step (blocks; one is the most a player steps without a jump). */
export const TERRACES = 9, TREAD = 4, WOBBLE = 1.5, RISE = 1;
/** The bowl past the last terrace: the rise to the rim (blocks) and the distance over which it is full. */
export const BOWL_RISE = 10, BOWL_REACH = 120;
/** The air over the valley floor: [least, most] blocks. The roof over the kiln is flat at KILN_ROOF (rel) within ROOF_FLAT blocks of its middle, so the chimney meets it. */
export const ROOF_GAP = [24, 34], KILN_ROOF = 14, ROOF_FLAT = 14, ROOF_EASE = 12;
/** The kiln: outer radius and height of the dome, the inner ones, the door (half width, height), the chimney's ring (inner and outer radius, blocks), the ruin's chance of a missing brick at the dome's top. */
export const DOME = {r: 5.5, h: 9, ri: 4.2, hi: 7.4}, DOOR = {half: 1, height: 3}, CHIMNEY = {ri: 1.5, ro: 2.6}, RUIN_TOP = 0.5;
/** The clay pits: one slot every PIT_EVERY blocks along the axis from U_OPEN + PIT_FIRST to the yard, the chance a slot holds a pit, how far it may move off the axis, and its radius [least, most]. */
export const PIT_EVERY = 14, PIT_FIRST = 8, PIT_CHANCE = 0.8, PIT_OFF = 3, PIT_R = [2.5, 4];
/** The potters' yard, in the kiln's frame (a: along the axis from the kiln's middle, b across; the kiln's door faces -a): the post, the trader, the counter's two cells, the guards' cells. */
export const YARD = {post: [-12, 0], trader: [-10, 0], counter: [[-10, -1], [-9, -1]], guards: [[-14, 2], [-11, 3]]};
/** Hash salts. */
const SALT = {layout: 9601, pit: 9602, pitMove: 9603, pitSize: 9604};

/**
 * Pure function. The layout of a valley from the seed and the heart's cell: which of the four directions (0 +x, 1 +z, 2 -x, 3 -z) the valley's head (the kiln) lies in.
 *
 * @param {number} seed @param {number} cx @param {number} cz - the heart's cell
 * @returns {{path: number}}
 * @example layoutOf(1, 10, 20).path >= 0 // true
 * @example layoutOf(1, 10, 20).path === layoutOf(1, 10, 20).path // true
 */
export const layoutOf = (seed, cx, cz) => ({path: Math.floor(rand01(hash3(seed + SALT.layout, cx, 1, cz)) * 4)});

/**
 * Pure function. A cell's offset from the heart's cell turned so that +u points toward the kiln.
 *
 * @param {number} dx @param {number} dz - cell offset from the heart's cell @param {number} path - 0..3
 * @returns {[number, number]} [u, v]
 * @example localCell(3, 0, 0) // [3, 0]
 * @example localCell(3, 0, 1) // [0, -3]
 * @example localCell(3, 0, 2) // [-3, 0]
 */
export const localCell = (dx, dz, path) => { const c = [1, 0, -1, 0][path], s = [0, 1, 0, -1][path]; return [dx * c + dz * s || 0, dz * c - dx * s || 0]; };

/**
 * Pure function. The inverse of localCell: the offset from the heart's cell of the local cell (u, v).
 *
 * @param {number} u @param {number} v @param {number} path - 0..3
 * @returns {[number, number]} [dx, dz]
 * @example fromLocal(0, -3, 1) // [3, 0]
 * @example fromLocal(...localCell(5, -2, 3), 3) // [5, -2]
 */
export const fromLocal = (u, v, path) => { const c = [1, 0, -1, 0][path], s = [0, 1, 0, -1][path]; return [u * c - v * s || 0, u * s + v * c || 0]; };

/**
 * Pure function. The distance from a local cell to the valley's axis segment (from U_OPEN to KILN_AT).
 *
 * @param {number} u @param {number} v
 * @returns {number}
 * @example axisDistance(0, 0) // 0
 * @example axisDistance(0, -5) // 5
 * @example axisDistance(KILN_AT + 3, 4) // 5 (past the kiln end: the distance to the end point)
 */
export const axisDistance = (u, v) => Math.hypot(u - Math.min(KILN_AT, Math.max(U_OPEN, u)), v);

/**
 * Pure function. The terrace of a column: 0 on the valley floor, then one more for each TREAD, up to TERRACES.
 *
 * @param {number} s - distance to the axis @param {number} wobble - noise in [-1, 1] that moves the edges
 * @returns {number}
 * @example terraceOf(3, 0) // 0
 * @example terraceOf(FLOOR_HALF + 1, 0) // 1
 * @example terraceOf(FLOOR_HALF + TREAD + 1, 0) // 2
 * @example terraceOf(500, 0) // 9
 */
export const terraceOf = (s, wobble) => {
  const edge = FLOOR_HALF + WOBBLE * wobble;
  return s <= edge ? 0 : Math.min(TERRACES, 1 + Math.floor((s - edge) / TREAD));
};

/**
 * Pure function. The rel of the floor block of a column, before the pits cut it: the terrace's step, then the bowl past the last terrace.
 *
 * @param {number} s - distance to the axis @param {number} wobble - noise in [-1, 1]
 * @returns {number} rel
 * @example floorRel(0, 0) // -8
 * @example floorRel(FLOOR_HALF + 1, 0) // -7
 * @example floorRel(FLOOR_HALF + TREAD * 3 + 1, 0) // -4
 * @example floorRel(500, 0) // 11 (the top terrace plus the bowl's full rise)
 */
export function floorRel(s, wobble) {
  const t = terraceOf(s, wobble), top = FLOOR + TERRACES * RISE, outer = FLOOR_HALF + TERRACES * TREAD;
  return t < TERRACES ? FLOOR + t * RISE : Math.round(top + BOWL_RISE * smoothstep(outer, outer + BOWL_REACH, s));
}

/**
 * Pure function. The rel of the roof (the last air cell) of a column: the gap over the ground, flat at KILN_ROOF near the kiln so the chimney reaches it.
 *
 * @param {number} dKiln - blocks from the kiln's middle @param {number} ground - the floor under the roof @param {number} gap - noise in [0, 1]
 * @returns {number} rel
 * @example roofRel(0, -8, 0.5) // 14
 * @example roofRel(100, -8, 0) // 16
 * @example roofRel(100, -8, 1) // 26
 */
export function roofRel(dKiln, ground, gap) {
  const open = Math.round(ground + ROOF_GAP[0] + (ROOF_GAP[1] - ROOF_GAP[0]) * gap), flat = smoothstep(ROOF_FLAT + ROOF_EASE, ROOF_FLAT, dKiln);
  return Math.round(open + (KILN_ROOF - open) * flat);
}

/**
 * Pure function. How deep the clay pit is at a local cell: 0 outside every pit, up to PIT_DEPTH in the middle of one. The slots are along the axis; each has a hashed chance, offset
 * and radius, so the pits are the same for every cell and every window.
 *
 * @param {number} seed @param {number} cx @param {number} cz - the heart's cell @param {number} u @param {number} v - local cell centre (blocks)
 * @returns {number} whole blocks
 * @example pitDepth(1, 0, 0, -1000, 0) // 0
 * @example Math.max(...Array.from({length: 40}, (_, i) => pitDepth(1, 0, 0, U_OPEN + PIT_FIRST + i * 0.5, 0))) <= PIT_DEPTH // true
 */
export function pitDepth(seed, cx, cz, u, v) {
  const last = KILN_AT + YARD.post[0] - PIT_R[1] - 2, slot = Math.round((u - U_OPEN - PIT_FIRST) / PIT_EVERY);
  let deepest = 0;
  for (const k of [slot - 1, slot, slot + 1]) {
    const centre = U_OPEN + PIT_FIRST + k * PIT_EVERY;
    if (k < 0 || centre > last || rand01(hash3(seed + SALT.pit, cx + k, 1, cz)) >= PIT_CHANCE) continue;
    const off = (rand01(hash3(seed + SALT.pitMove, cx + k, 1, cz)) * 2 - 1) * PIT_OFF, r = PIT_R[0] + (PIT_R[1] - PIT_R[0]) * rand01(hash3(seed + SALT.pitSize, cx + k, 1, cz));
    const d = Math.hypot(u - centre, v - off);
    if (d < r) deepest = Math.max(deepest, Math.round(PIT_DEPTH * (1 - (d / r) ** 2)));
  }
  return deepest;
}

/**
 * Pure function. What the kiln's cells hold at a local cell in the kiln's frame (a along the axis from the middle of the kiln, b across), `up` blocks over the floor block (1 = the
 * first air cell), given a roll in [0, 1) for the brick: a block key or null. A dome of brick with a hollow inside and a door facing -a, a chimney ring rising from the dome's
 * crown (hollow, a shaft up to the roof), a ruin's missing bricks near the top of the dome, a hearth in the middle (a kiln and a fire), nothing else.
 *
 * @param {number} a @param {number} b @param {number} up @param {number} roll
 * @returns {string|null}
 * @example kilnCell(5, 0, 2, 0.9) // "red_brick" (the dome's wall)
 * @example kilnCell(0, 0, 2, 0.9) // null (inside)
 * @example kilnCell(-5, 0, 2, 0.9) // null (the door)
 * @example kilnCell(2, 0, 1, 0.9) // "kiln"
 * @example kilnCell(0, 2, 12, 0.9) // "red_brick" (the chimney)
 */
export function kilnCell(a, b, up, roll) {
  const d = Math.hypot(a, b), h = up - 0.5;
  if (up === 1 && a === 2 && b === 0) return "kiln";
  if (up === 1 && a === -1 && b === 0) return "campfire";
  if (d >= CHIMNEY.ri && d <= CHIMNEY.ro && h > DOME.hi - 1) return roll < 0.12 ? "rubble_brick" : "red_brick";
  if (d >= DOME.r + 1) return null;
  const outer = (d / DOME.r) ** 2 + (h / DOME.h) ** 2 <= 1, inner = (d / DOME.ri) ** 2 + (h / DOME.hi) ** 2 < 1;
  if (!outer || inner) return null;
  if (a < 0 && Math.abs(b) <= DOOR.half && h < DOOR.height) return null;
  if (d < CHIMNEY.ri) return null;
  if (h > DOME.h * 0.5 && roll < RUIN_TOP * (h / DOME.h)) return null;
  return roll < 0.12 ? "rubble_brick" : "red_brick";
}

/**
 * Pure function. What the potters' yard holds at a local cell in the kiln's frame, `up` blocks over the floor (1 = first air cell): a key or null. The yard has the post (two fences and
 * a lamp, the lamp's key is `lamp`), the stall's counter (a crate and a barrel), stacks of red brick drying, big pots, and a stool.
 *
 * @param {number} a @param {number} b @param {number} up @param {string} lamp - the camp's lamp block key
 * @returns {string|null}
 * @example yardCell(-12, 0, 1, "lantern_paper_warm") // "fence"
 * @example yardCell(-12, 0, 3, "lantern_paper_warm") // "lantern_paper_warm"
 * @example yardCell(-10, -1, 1, "lantern_paper_warm") // "crate"
 * @example yardCell(0, 0, 1, "lantern_paper_warm") // null
 */
export function yardCell(a, b, up, lamp) {
  const [pa, pb] = YARD.post;
  if (a === pa && b === pb) return up <= 2 ? "fence" : up === 3 ? lamp : null;
  if (up !== 1 && !(up === 2 && BRICK_STACKS.some(([x, z]) => x === a && z === b))) return null;
  if (a === YARD.counter[0][0] && b === YARD.counter[0][1]) return "crate";
  if (a === YARD.counter[1][0] && b === YARD.counter[1][1]) return "barrel";
  if (BRICK_STACKS.some(([x, z]) => x === a && z === b)) return "red_brick";
  if (POTS.some(([x, z]) => x === a && z === b)) return "big_pot";
  if (a === -12 && b === 2) return "stool_oak";
  return null;
}
/** Red bricks stacked two high (the yard's drying stacks) and the big pots, as cells [a, b] of the kiln's frame. */
const BRICK_STACKS = [[-13, -3], [-12, -3], [-13, -4]], POTS = [[-9, 3], [-8, 3], [-8, -3], [-7, -2], [-14, -1]];
