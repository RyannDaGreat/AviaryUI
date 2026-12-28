/**
 * The spawn path from the biome field (agents/plans/underground_biomes.md, 5.6 "Spawning"): which creature kinds an underground spawn attempt may
 * draw from, given where the spot is. mobs.js picks a spot 20 to 44 blocks from the player; enemies/index.js caveEnemy and mobs.js ask here first.
 *
 * A kind spawns where the spot lies inside the biome that lists it (every row of its `spawns`), or, in no biome, up to MARGIN blocks past the
 * rim of a biome whose row is marked `margin`. The spot is tested once, and the margin by one random point within MARGIN blocks of it, so a margin
 * kind thins out toward MARGIN. Everything after the pick is the old path: hostiles only in the dark, the danger zones, the calm places, the
 * density cap of the kind. Ages worlds have no deep biomes (worldBiomeAt).
 */
import {BIOMES, worldBiomeAt} from "./index.js";

/** Blocks past a biome's rim where a kind marked `margin` may still spawn (the plan's link form `margin`). The creature range is 72 blocks (mobs.js DESPAWN_DISTANCE), so a margin link shows. */
export const MARGIN = 40;

/**
 * Pure function. The medium a spawn row lives in: "water" (flags.water), "lava" (flags.lava), else "floor".
 * @example mediumOf(["shrimp", 2, {water: true}]) // "water"
 * @example mediumOf(["magma_eel", 2, {lava: true}]) // "lava"
 * @example mediumOf(["capback", 3]) // "floor"
 */
export const mediumOf = row => row[2]?.water ? "water" : row[2]?.lava ? "lava" : "floor";

/**
 * Pure function. The kinds of a spawn list that live in the medium of the spot, as [[kind, weight]] for a picker: water kinds for a water cell,
 * lava kinds for a lava cell, the rest for a floor.
 *
 * @param {[string, number, {water?: boolean, lava?: boolean, margin?: boolean}?][]} rows - a biome's `spawns`
 * @param {string|boolean} medium - "floor", "water" or "lava" (true means "water", false "floor": the older callers)
 * @returns {[string, number][]}
 * @example poolFor([["capback", 3], ["shrimp", 2, {water: true}]], false) // [["capback", 3]]
 * @example poolFor([["capback", 3], ["shrimp", 2, {water: true}]], true) // [["shrimp", 2]]
 * @example poolFor([["ash_ox", 3], ["magma_eel", 2, {lava: true}]], "lava") // [["magma_eel", 2]]
 */
export const poolFor = (rows, medium) => rows.filter(r => mediumOf(r) === (medium === true ? "water" : medium || "floor")).map(([kind, weight]) => [kind, weight]);

/**
 * Query (reads the biome field; uses `random` for the margin point). The `spawns` rows that apply at a spot: its own biome's, or the margin rows of
 * a biome within MARGIN blocks, or none.
 *
 * @param {{seed: number, age?: object}} terrain @param {number} x @param {number} y @param {number} z @param {() => number} random - floats in [0, 1)
 * @returns {[string, number, object?][]}
 * @example spawnRows({seed: 1}, 0, -50, 0, Math.random) // [] while no biome is registered
 */
export function spawnRows(terrain, x, y, z, random) {
  if (!BIOMES.length) return [];
  const here = worldBiomeAt(terrain, x, y, z);
  if (here) return here.biome.spawns ?? [];
  const a = random() * 2 * Math.PI, d = random() * MARGIN, near = worldBiomeAt(terrain, x + Math.cos(a) * d, y, z + Math.sin(a) * d);
  return (near?.biome.spawns ?? []).filter(r => r[2]?.margin);
}

/**
 * Query (reads the biome field). A creature kind from the biome at a spawn spot, or null when the spot has no biome creatures for its medium (the
 * old cave pools then apply).
 *
 * @param {{seed: number, age?: object}} terrain - world.terrain @param {number} x @param {number} y @param {number} z - the spot's cell
 * @param {(pairs: [string, number][]) => string} pick - weighted picker (mobs.js)
 * @param {string|boolean} [medium] - "floor" (default), "water" or "lava": what the spot is (see poolFor) @param {() => number} [random]
 * @returns {string|null}
 */
export function biomeSpawn(terrain, x, y, z, pick, medium = "floor", random = Math.random) {
  const pool = poolFor(spawnRows(terrain, x, y, z, random), medium);
  return pool.length ? pick(pool) : null;
}
