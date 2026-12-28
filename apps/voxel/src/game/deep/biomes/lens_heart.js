/**
 * The heart of a lens for the single-lens set pieces (the Moon Meadow, the Clay Beds): the middle of the lens that holds a column context's window, the point their layout is built round.
 */
import {PAD, SIDE, LENSES} from "./kit.js";
import {blobsNear} from "./field.js";
import {lensMiddle} from "./silk_geom.js";

/**
 * Query (reads the lens table and the warp noise). The middle of the lens of a biome nearest to a column context.
 *
 * @param {object} ctx - column context @param {{seed: number}} D @param {number} code - the biome's code @param {string} id - the biome's id (for the error)
 * @returns {{x: number, z: number, cx: number, cz: number}} the middle and its cell
 */
export function heartOf(ctx, D, code, id) {
  const rect = {x0: ctx.x0 - PAD, z0: ctx.z0 - PAD, x1: ctx.x0 + SIDE - PAD - 1, z1: ctx.z0 + SIDE - PAD - 1};
  const blobs = blobsNear(D.seed, LENSES.groups, rect.x0, rect.z0, rect.x1, rect.z1).filter(b => b.code === code);
  if (!blobs.length) throw new Error(`${id}: a column holds the biome but the lens table has no lens of it near`);
  const here = [ctx.x0 + SIDE / 2, ctx.z0 + SIDE / 2], blob = blobs.reduce((a, b) => Math.hypot(a.x - here[0], a.z - here[1]) <= Math.hypot(b.x - here[0], b.z - here[1]) ? a : b);
  const middle = lensMiddle(LENSES.warp(D.seed), blob.x, blob.z);
  return {...middle, cx: Math.floor(middle.x), cz: Math.floor(middle.z)};
}
