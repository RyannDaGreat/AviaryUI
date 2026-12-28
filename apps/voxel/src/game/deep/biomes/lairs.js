/**
 * The spawn side of the nook lairs (deep/biomes/nooks.js `lair` builds the hoard chest; bestiary/underground/lairs.js has the keepers). A nook that has a keeper names it in `boss`; a nook with a `deepBoss` {kind, below} has that one in its lairs under height `below`.
 * When a spawn attempt lands within LAIR.seek blocks of a hoard chest in such a nook, the keeper may come instead of the usual creature: one in LAIR.try of the attempts. The keeper's
 * `cap` of 1 keeps a second from coming while the first lives.
 */
import {ID} from "../../blocks.js";
import {worldBiomeAt} from "./index.js";

/** `try`: share of spawn attempts near a hoard that bring the keeper; `seek`: how far (blocks, horizontally) a chest still counts as near; `rows`: the heights (relative to the spot) searched. */
export const LAIR = {try: 0.2, seek: 14, rows: [-3, 4]};
/**
 * The Necromancer's throne (owner msg 301): a spawn attempt within `seek` blocks (horizontally) of a Bone Throne in the Ossuary brings the Necromancer instead of the nook's own keeper.
 * `rows` are the heights searched round the spot: the Skull Hall has a high ceiling and the throne stands on a dais, so the window is taller than a nook's.
 */
export const THRONE = {biome: "ossuary", keeper: "necromancer", seek: 16, rows: [-8, 8]};

/**
 * Query. The first cell holding block `id` within `radius` blocks (horizontally) of a point and within `rows` of its height, or null.
 *
 * @param {{getBlock: Function}} world @param {number} x @param {number} y @param {number} z @param {number} radius @param {[number, number]} rows @param {number} id
 * @returns {[number, number, number]|null}
 * @example findBlock({getBlock: (x, y, z) => x === 3 && y === 0 && z === 0 ? 7 : 0}, 0, 0, 0, 5, [-1, 1], 7) // [3, 0, 0]
 * @example findBlock({getBlock: () => 0}, 0, 0, 0, 5, [-1, 1], 7) // null
 */
export function findBlock(world, x, y, z, radius, [dyLo, dyHi], id) {
  const x0 = Math.floor(x), z0 = Math.floor(z), y0 = Math.floor(y), reach = Math.ceil(radius);
  for (let cx = x0 - reach; cx <= x0 + reach; cx++) for (let cz = z0 - reach; cz <= z0 + reach; cz++) {
    if (Math.hypot(cx - x0, cz - z0) > radius) continue;
    for (let cy = y0 + dyLo; cy <= y0 + dyHi; cy++) if (world.getBlock(cx, cy, cz) === id) return [cx, cy, cz];
  }
  return null;
}

/**
 * Query. Whether a block `id` lies within `radius` blocks (horizontally) of a point and within `rows` of its height.
 *
 * @param {{getBlock: Function}} world @param {number} x @param {number} y @param {number} z @param {number} radius @param {[number, number]} rows @param {number} id
 * @returns {boolean}
 * @example blockNear({getBlock: (x, y, z) => x === 3 && y === 0 && z === 0 ? 7 : 0}, 0, 0, 0, 5, [-1, 1], 7) // true
 * @example blockNear({getBlock: () => 0}, 0, 0, 0, 5, [-1, 1], 7) // false
 */
export const blockNear = (world, x, y, z, radius, rows, id) => findBlock(world, x, y, z, radius, rows, id) !== null;

/**
 * Pure function (the two searches are given as functions, so the costly one only runs when it has to). The keeper kind of a biome at a height: the Necromancer when a Bone Throne is near
 * in the Ossuary, else the biome's own boss (or its deep boss, under `deepBoss.below`) when a hoard chest is near, else null.
 *
 * @param {{id: string, boss?: string, deepBoss?: {kind: string, below: number}}|undefined} biome @param {number} y - height of the spawn cell
 * @param {() => boolean} throneNear @param {() => boolean} hoardNear
 * @returns {string|null}
 * @example keeperChoice({id: "ossuary", boss: "bone_warden"}, 0, () => true, () => true) // "necromancer"
 * @example keeperChoice({id: "ossuary", boss: "bone_warden"}, 0, () => false, () => true) // "bone_warden"
 * @example keeperChoice({id: "fossil_gallery", boss: "bone_warden"}, 0, () => true, () => false) // null
 * @example keeperChoice(undefined, 0, () => true, () => true) // null
 */
export function keeperChoice(biome, y, throneNear, hoardNear) {
  if (biome?.id === THRONE.biome && throneNear()) return THRONE.keeper;
  const boss = biome?.deepBoss && y < biome.deepBoss.below ? biome.deepBoss.kind : biome?.boss;
  return boss && hoardNear() ? boss : null;
}

/** Block keys of the chests a keeper guards: the Hoard Chest and the story chests of the clock hall, cathedral, salt chapel and ossuary (loot/chests.js). */
const HOARD_CHESTS = ["hoard_chest", "brass_chest", "reliquary_chest", "salt_chest", "bone_chest"];

/**
 * Query (reads the biome field and blocks). The keeper kind for a spawn spot, or null: the spot lies in a nook with a keeper, a hoard chest is near (or, in the Ossuary, the Bone Throne:
 * the Necromancer), and the `try` roll passes.
 *
 * @param {object} world - the game's world (terrain, getBlock) @param {number} x @param {number} y @param {number} z - the spawn cell @param {() => number} [random]
 * @returns {string|null}
 */
export function lairKeeper(world, x, y, z, random = Math.random) {
  if (random() >= LAIR.try) return null;
  return keeperChoice(worldBiomeAt(world.terrain, x, y, z)?.biome, y, () => blockNear(world, x, y, z, THRONE.seek, THRONE.rows, ID.bone_throne), () => HOARD_CHESTS.some(key => blockNear(world, x, y, z, LAIR.seek, LAIR.rows, ID[key]))); // the story chests (loot/chests.js) are hoards too: their keepers come as before
}
