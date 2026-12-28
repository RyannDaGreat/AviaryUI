/**
 * Helpers shared by the vault types: levelling a rotated rectangle, lining a room, hashed rolls, and the planning wrapper that gives every
 * vault the same shape (a frame turned a hashed quarter turn, one levelled part and one drawing part).
 */
import {ID} from "../../../blocks.js";
import {hash3, rand01} from "../../../noise.js";
import {makeFrame, levelTerrain, rotateOffset} from "../../kit.js";
import {boxAround} from "../common.js";

/** Blend width from a levelled vault site back into the land, and the sky clearing height above it. */
export const BLEND = 5, CLEAR_ABOVE = 24;
/** Blocks the sea may be below a site before it counts as wet (sites are dry anyway; used by the flooded vault for its own water). */
export const WATER = ID.water_8;

/**
 * Pure function. A `levelTerrain` target for a rectangle in a frame turned `rot` quarter turns around (ox, oz): height L inside the local rectangle
 * [u0, v0, u1, v1], a smooth blend back to the natural ground over `blend` blocks, untouched beyond.
 *
 * @param {number} ox @param {number} oz - world position of local (0, 0)
 * @param {number} rot - quarter turns of the frame
 * @param {number[]} rect - local [u0, v0, u1, v1]
 * @param {number} L - plateau height
 * @param {number} blend
 * @returns {(x: number, z: number, g: number) => (number|null)}
 *
 * @example localTarget(0, 0, 0, [-2, -2, 2, 2], 50, 4)(0, 1, 60) // 50
 * @example localTarget(0, 0, 0, [-2, -2, 2, 2], 50, 4)(2, 20, 60) // null
 * @example localTarget(0, 0, 1, [-2, -2, 2, 6], 50, 4)(-5, 0, 60) // 50 (the long side runs along world x when turned once)
 */
export const localTarget = (ox, oz, rot, rect, L, blend) => (x, z, g) => {
  const [u, v] = rotateOffset(x - ox, z - oz, (4 - rot) & 3);
  const d = Math.hypot(Math.max(rect[0] - u, 0, u - rect[2]), Math.max(rect[1] - v, 0, v - rect[3]));
  if (d <= 0) return L;
  if (d >= blend) return null;
  const t = d / blend, s = t * t * (3 - 2 * t);
  return Math.round(L + (g - L) * s);
};

/**
 * Pure function. A deterministic float in [0, 1) for a local cell: `roll(seed, u, v, y, salt)`.
 *
 * @example roll(1, 2, 3, 4, 5) === roll(1, 2, 3, 4, 5) // true
 */
export const roll = (seed, u, v, y, salt) => rand01(hash3(seed + salt, u, y, v));

/**
 * Command. Lines a room: fills the box one block bigger than the inside with `shell`, then clears the inside to air. Corners may be in any order.
 *
 * @param {object} f - frame
 * @param {number[]} box - local inside [u0, y0, v0, u1, y1, v1]
 * @param {number} shell - block id of the lining
 */
export function room(f, [u0, y0, v0, u1, y1, v1], shell) {
  f.fill(u0 - 1, y0 - 1, v0 - 1, u1 + 1, y1 + 1, v1 + 1, shell);
  f.fill(u0, y0, v0, u1, y1, v1, 0);
}

/**
 * Query. Plans a vault of a fixed layout: one levelled part (a local rectangle, with the sky cleared above it) and one part that draws the layout.
 *
 * @param {object} spec - {x, z, L, seed}
 * @param {number} reach - half size of the plan's rectangle
 * @param {number[]} level - local rectangle [u0, v0, u1, v1] that is levelled to L
 * @param {(f: object, b: object, ctx: {L: number, seed: number}) => void} draw - draws into a frame turned by the vault's quarter turn
 * @returns {{rect: number[], parts: object[]}}
 */
export function planFixed(spec, reach, level, draw) {
  const {x, z, L, seed} = spec, rot = seed & 3, rect = boxAround(x, z, reach);
  return {rect, parts: [{rect, draw: b => {
    levelTerrain(b, localTarget(x, z, rot, level, L, BLEND), CLEAR_ABOVE);
    draw(makeFrame(b, x, z, rot), b, {L, seed});
  }}]};
}

/**
 * Pure function. Whether a local cell is inside a disc of radius r around (0, 0), measured with the block centre.
 *
 * @example inDisc(3, 0, 3) // true
 * @example inDisc(3, 3, 3) // false
 */
export const inDisc = (u, v, r) => u * u + v * v <= r * r + 0.25;
