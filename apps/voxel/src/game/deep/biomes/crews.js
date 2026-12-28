/**
 * The spawn side of the hostile camps (deep/biomes/camps2.js builds the props; bestiary/outlaws.js and bestiary/underground/cultists.js have the people). The chest of each camp is its
 * marker: when a spawn attempt lands within CREW.seek blocks of one, its crew may come instead of the usual creature, one in CREW.try of the attempts. The crew's kinds keep to the spot
 * they spawn on (they take it as their home), so the camp stays held. The kinds' own caps keep the crew small.
 */
import {ID} from "../../blocks.js";
import {blockNear} from "./lairs.js";

/** `try`: share of spawn attempts near a camp that bring its crew; `seek`: how far (blocks, horizontally) a chest still counts as near; `rows`: the heights (relative to the spot) searched. */
export const CREW = {try: 0.4, seek: 12, rows: [-3, 4]};

/** The crew of each marker block, as weighted [kind, weight] rows (the picker of mobs.js). */
export const CREWS = {
  bandit_strongbox: [["bandit", 3], ["bandit_slinger", 2], ["bandit_chief", 0.3]],
  smuggler_cache: [["pirate", 3], ["pirate_gunner", 1.5]],
  cult_altar: [["hollow_cultist", 1]],
};

/**
 * Query (reads blocks). The crew kind for a spawn spot, or null: a camp's chest is near and the `try` roll passes.
 *
 * @param {{getBlock: Function}} world @param {number} x @param {number} y @param {number} z - the spawn cell
 * @param {(pairs: Array) => string} pick - weighted picker @param {() => number} [random]
 * @returns {string|null}
 */
export function campCrew(world, x, y, z, pick, random = Math.random) {
  if (random() >= CREW.try) return null;
  for (const [marker, crew] of Object.entries(CREWS)) if (blockNear(world, x, y, z, CREW.seek, CREW.rows, ID[marker])) return pick(crew);
  return null;
}
