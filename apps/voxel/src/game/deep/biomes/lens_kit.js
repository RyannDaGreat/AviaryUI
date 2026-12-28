/**
 * What a biome with one set piece in the middle of its lens needs (the Cinder Shoals' cone, the Lava Delta's head, the lava lakes' lighthouse): the lenses a column holds, with
 * their middles moved from warped space back to the world, and the plan that carries them to `decorateColumn`. A leaf file: biome modules import it, it imports only field.js.
 */
import {eachSpan, warpFor, warpedOrigin} from "./field.js";

/**
 * Query (reads the warp noise). The distinct lenses of one biome among the spans of a column context, each as {x, z, r, y, h}: its middle in the world, its radius, its middle height and
 * its hash.
 *
 * @param {object} col - ctx.bio (field.js biomeColumn) @param {number} code - the biome's code @param {number} seed
 * @returns {{x: number, z: number, r: number, y: number, h: number}[]}
 */
export function lensesOf(col, code, seed) {
  const warp = warpFor(seed), seen = new Map();
  eachSpan(col, code, (k, i) => {
    const b = col.blob[i];
    if (!seen.has(b.h)) { const [x, z] = warpedOrigin(warp, b.x, b.z); seen.set(b.h, {x, z, r: b.r, y: b.y, h: b.h}); }
  });
  return [...seen.values()];
}

/**
 * Pure function. Whether a chunk column (its window is the 16 x 16 cells from (x0, z0)) comes within `reach` blocks of a point: the cheap test before any per-cell work of a set piece.
 *
 * @param {number} x0 @param {number} z0 - the column's first cell @param {number} size - cells across @param {number} px @param {number} pz @param {number} reach
 * @example nearColumn(0, 0, 16, 30, 8, 14) // false (the point is 15 blocks past the last cell)
 * @example nearColumn(0, 0, 16, 20, 8, 14) // true (4 blocks past the east edge)
 */
export const nearColumn = (x0, z0, size, px, pz, reach) => px > x0 - reach && px < x0 + size + reach && pz > z0 - reach && pz < z0 + size + reach;

/**
 * Query. The plan of a biome that only needs its lenses: `{owner, lenses}`. Pass this as a biome's `plan`, bound to its id.
 *
 * @param {string} owner - the biome id (decorateColumn finds the plan by it) @returns {(ctx: object, D: {seed: number}, code: number) => {owner: string, lenses: object[]}}
 */
export const lensPlan = owner => (ctx, D, code) => ({owner, lenses: lensesOf(ctx.bio, code, D.seed)});

/** Query. The plan of a biome in a window's env (decorate.js), found by its owner id and kept on the env; undefined when the window holds none of it. */
export const planOf = (env, owner) => env[`plan_${owner}`] ??= env.ctx.plans.find(p => p?.owner === owner);
