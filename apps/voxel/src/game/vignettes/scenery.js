/**
 * Scenery helpers shared by the scenes: scattered plants, lamp posts, benches, log seats, stone rings, a tiny campfire. Each takes a scene
 * (scene.js) and writes blocks through it, so each also works while only planning (it then writes nothing).
 */
import {ID} from "../blocks.js";
import {hash3} from "../noise.js";

/** Flowers a meadow scatter picks from. */
export const FLOWERS = [ID.flower_daisy, ID.flower_poppy, ID.flower_bluebell, ID.flower_tulip, ID.flower_marigold, ID.flower_lavender, ID.flower_violet];
/** Soft plants of a plain meadow. */
export const MEADOW = [ID.grass_short, ID.grass_tall, ID.clover, ...FLOWERS];
/** Ground blocks a plant may stand on. */
export const PLANTABLE = new Set([ID.grass, ID.dirt, ID.turf_lush, ID.turf_dry, ID.turf_cool, ID.humus, ID.snowdirt]);
/** Ground blocks of a shore: sand and the plantable ones. */
export const SHORE_GROUND = new Set([...PLANTABLE, ID.sand, ID.gravel, ID.clay]);

/**
 * Command. Scatters plants over a rectangle where the ground is plantable and the cell above is free.
 *
 * @param {object} s - scene
 * @param {number[]} rect - [u0, v0, u1, v1] local
 * @param {number[]} plants - block ids to pick from
 * @param {number} chance - 0..1 per cell
 * @param {number} [salt]
 * @param {Set<number>} [on] - ground blocks the plants may stand on (default: grass and dirt)
 */
export function scatter(s, [u0, v0, u1, v1], plants, chance, salt = 1, on = PLANTABLE) {
  for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
    const h = hash3(s.seed, u + 1000, v + 1000, 8200 + salt) / 4294967296;
    if (h >= chance) continue;
    if (!on.has(s.get(u, 0, v)) || s.get(u, 1, v) !== 0) continue;
    s.set(u, 1, v, plants[Math.floor(h / chance * plants.length) % plants.length]);
  }
}

/** Command. A lamp post: a fence post `h` tall with a lantern on top. */
export function lampPost(s, u, v, h = 3) {
  s.fill(u, 1, v, u, h, v, ID.fence);
  s.set(u, h + 1, v, ID.lantern);
}

/**
 * Command. A bench facing the front (-v): a seat of slabs, a back of fence rail behind it and log ends. Returns the seat entity position
 * (local) so the caller can add a sit spot.
 *
 * @param {object} s @param {number} u0 @param {number} u1 - first and last cell across @param {number} v - the seat row
 * @param {string} [family] - plank family of the slabs
 */
export function bench(s, u0, u1, v, family = "oak_planks") {
  for (let u = u0; u <= u1; u++) { s.set(u, 1, v, s.slab(family)); s.set(u, 2, v + 1, s.slab(family, true)); s.set(u, 1, v + 1, ID.fence); }
  s.set(u0, 1, v, ID.oak_log); s.set(u1, 1, v, ID.oak_log);
}

/** Command. A seat of a log on its side: one block, with a slab on top for the flat. */
export function logSeat(s, u, v) { s.set(u, 1, v, ID.fallen_oak_x); }

/**
 * Command. A ring of blocks of a radius around local (cu, cv): cells whose distance from the centre is within half a block of r.
 *
 * @param {object} s @param {number} cu @param {number} cv @param {number} r
 * @param {(u: number, v: number, i: number) => void} put - called for each cell on the ring with its index
 */
export function ring(s, cu, cv, r, put) {
  let i = 0;
  for (let v = -Math.ceil(r); v <= Math.ceil(r); v++) for (let u = -Math.ceil(r); u <= Math.ceil(r); u++) if (Math.abs(Math.hypot(u, v) - r) < 0.5) put(cu + u, cv + v, i++);
}

/** Command. A small campfire: a campfire block ringed by stones. */
export function firePit(s, u, v) {
  s.set(u, 0, v, ID.gravel); s.set(u, 1, v, ID.campfire);
  for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) s.set(u + du, 1, v + dv, ID.rubble_brick_slab);
}

/** Pure function. A pick from a list by a scene hash. @example pickBy([1, 2, 3], 7) // 2 */
export const pickBy = (list, h) => list[Math.abs(h) % list.length];
