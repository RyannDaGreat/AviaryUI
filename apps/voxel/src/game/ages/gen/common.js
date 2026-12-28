/**
 * Helpers shared by the Age generators: block ids by key, island height profiles, and notes.
 */
import {ID} from "../../blocks.js";
import {hash3} from "../../noise.js";

/**
 * Query. Block id by key; throws on an unknown key so a typo fails at generation time, not as a hole in the world.
 *
 * @param {string} key
 * @returns {number}
 */
export function B(key) {
  const id = ID[key];
  if (id === undefined) throw new Error(`ages: unknown block "${key}"`);
  return id;
}

/** Wobble of an island's rim: two sine terms in the angle around its centre, so shores are not perfect circles. */
const WOBBLE_A = 0.09, WOBBLE_B = 0.05, SKIRT = 6;

/**
 * Pure function. Ground height of one island at a cell, or -1 outside it. Flat at `top` out to `flat` of the radius, then a shore that
 * drops 4 blocks, then a skirt of `SKIRT` blocks that slopes down to the sea floor.
 *
 * @param {{x: number, z: number, r: number, top: number, wobble?: number}} isl - island disc (`wobble` 0 makes it round, default 1)
 * @param {number} x - cell x
 * @param {number} z - cell z
 * @param {number} floor - sea floor y
 * @param {number} flat - flat share of the radius (0..1)
 * @param {number} phase - per-island phase of the wobble
 * @returns {number}
 *
 * @example islandHeight({x: 0, z: 0, r: 10, top: 35}, 0, 0, 12, 0.85, 0) // 35
 * @example islandHeight({x: 0, z: 0, r: 10, top: 35}, 40, 0, 12, 0.85, 0) // -1
 */
export function islandHeight(isl, x, z, floor, flat, phase) {
  const dx = x - isl.x, dz = z - isl.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
  const w = isl.wobble ?? 1, R = isl.r * (1 + w * (WOBBLE_A * Math.sin(a * 3 + phase) + WOBBLE_B * Math.sin(a * 5 + phase * 2)));
  if (d > R + SKIRT) return -1;
  if (d > R) return Math.round(isl.top - 4 - ((d - R) / SKIRT) * (isl.top - 4 - floor));
  const t = d / R;
  return t <= flat ? isl.top : isl.top - Math.min(4, Math.floor(((t - flat) / (1 - flat)) * 4.99));
}

/**
 * Pure function. Cheap per-cell noise in 0..1 (stable for a seed), used to scatter details.
 *
 * @example scatter(7, 1, 2, 3) >= 0 // true
 */
export const scatter = (seed, x, y, z) => ((hash3(seed, x, y, z) >>> 0) % 10000) / 10000;

/** Command. Places each note stand of an Age whose position lies in the column. */
export function placeNotes(c, notes) {
  for (const n of notes) c.set(n.at[0], n.at[1], n.at[2], B("journal_stand"));
}
