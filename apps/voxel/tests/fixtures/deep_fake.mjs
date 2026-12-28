// Fake underground biomes for the tests of the deep engine hooks: the biome registry (src/game/deep/biomes/index.js) is replaced in place, so every
// importer (the generator, the spawn path, the Places finder) sees the fake rows. Call installBiomes([], []) to empty it again.
import {BIOMES, GROUPS, PLACEMENT, biomeAt} from "../../src/game/deep/biomes/index.js";
import {placementGroups} from "../../src/game/deep/biomes/field.js";
import {CS} from "../../src/game/constants.js";

/**
 * Command. Replaces the registry with these placement groups and biomes (rows of the form the biome files export). Returns nothing.
 *
 * @param {object[]} groups - field.js placement groups @param {object[]} biomes - biome records
 */
export function installBiomes(groups, biomes) {
  GROUPS.length = 0; BIOMES.length = 0; PLACEMENT.length = 0;
  GROUPS.push(...groups); BIOMES.push(...biomes);
  PLACEMENT.push(...placementGroups(GROUPS, BIOMES.map((b, i) => ({code: i + 1, id: b.id, place: b.place}))));
}

/**
 * Query. A column (cx, cz) deep inside the one fake biome at height y (its rim at least `rim` blocks away), searched round the origin; skips the
 * first `skip` finds. Throws when there is none.
 *
 * @param {number} seed @param {number} rim @param {number} y @param {number} [skip]
 * @returns {number[]} [cx, cz]
 */
export function deepInside(seed, rim, y, skip = 0) {
  for (let r = 0; r < 2000; r += 24) for (let x = -r; x <= r; x += 24) for (const z of [-r, r]) for (const [px, pz] of [[x, z], [z, x]]) {
    const b = biomeAt(seed, px, y, pz);
    if (b && b.rim >= rim && skip-- <= 0) return [Math.floor(px / CS), Math.floor(pz / CS)];
  }
  throw new Error("deep_fake: no spot inside the fake biome");
}
