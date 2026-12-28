/**
 * Signature creatures: the hostile creature (or two) each surface biome is known for, and the new cave kinds of the plain caves, laid into the spawn rows
 * under the rarity rule P-RARE and the danger zones (bestiary/zones.js: a hostile kind spawns only where the zone's rating is at least the kind's `danger`, default 1, so the Safe biomes
 * Bloom Meadow, Blossom Dell, Glade and Flower Crater, and the ground within 300 blocks of spawn, have no hostile spawns and no signature here): a new kind takes its weight from the kinds already in the row, so the row's total stays what it was. Before this file the whole
 * surface night was one zombie (plus the nightkite on two biomes): see enemies/audit.js and agents/reports/enemies295.md.
 *
 * Spawning is random at play time (mobs.js `randomSpawn`), so nothing here is placed in a world: old saves just meet the new rows. No world era gate is needed.
 */

/**
 * Pure function. A weighted row with new kinds blended in: every kept row is scaled by (1 - sum of the new shares), each new kind gets `share x (total of the scaled rows)`.
 * The total of the scaled rows is unchanged. A kind already in the row has its share added to its own weight.
 *
 * @param {[string, number][]} rows - weighted [kind, weight] rows
 * @param {[string, number][]} adds - [kind, share of the scaled rows' total]; the shares add to less than 1
 * @param {(kind: string) => boolean} [scaled] - which rows give up weight (default: all); other rows stay as they are
 * @returns {[string, number][]}
 * @example blend([["zombie", 6], ["firefly", 2]], [["jumping_spider", 0.25]], k => k === "zombie") // [["zombie", 4.5], ["firefly", 2], ["jumping_spider", 1.5]]
 * @example blend([["zombie", 3], ["mudmaw", 1]], [["cave_spider", 0.25]]) // [["zombie", 2.25], ["mudmaw", 0.75], ["cave_spider", 1]]
 */
export function blend(rows, adds, scaled = () => true) {
  const taken = adds.reduce((s, [, share]) => s + share, 0);
  if (!(taken > 0 && taken < 1)) throw new Error(`blend: the new shares must add to between 0 and 1 (got ${taken})`);
  const total = rows.filter(([k]) => scaled(k)).reduce((s, [, w]) => s + w, 0);
  const out = rows.map(([k, w]) => [k, scaled(k) ? w * (1 - taken) : w]);
  for (const [kind, share] of adds) {
    const at = out.find(r => r[0] === kind);
    if (at) at[1] += total * share; else out.push([kind, total * share]);
  }
  return out;
}

/**
 * The hostile signature of each surface biome (by biome key): [kind, share of the biome's hostile night weight]. Reused kinds first (a shore crab for the bay,
 * ice kinds for the cold biomes, scorpions for the desert, mud kinds for the wet ones, the mushroom kinds for the hollow); new ones are the four spiders and the hornet.
 */
export const SIGNATURES = {
  bay: [["sluice_crab", 0.3]],
  flats: [["jumping_spider", 0.22], ["hornet", 0.1]],
  woods: [["spitting_spider", 0.22], ["jumping_spider", 0.15]],
  needle: [["spitting_spider", 0.18], ["wolf_spider", 0.12]],
  frost: [["frost_wisp", 0.3], ["rime_lurker", 0.22]],
  mesa: [["salt_scorpion", 0.22]],
  dunes: [["salt_scorpion", 0.35]],
  bog: [["mudmaw", 0.3], ["snarevine", 0.22]],
  hollow: [["mycelid", 0.22], ["sporedrifter", 0.15]],
  peaks: [["rime_lurker", 0.15]],
  savanna: [["wolf_spider", 0.3], ["jumping_spider", 0.15]],
  taiga: [["wolf_spider", 0.18], ["frost_wisp", 0.12], ["rime_lurker", 0.12]],
  weald: [["jumping_spider", 0.15], ["hornet", 0.15]],
  oasis: [["sluice_crab", 0.3]],
  sinkhole: [["snarevine", 0.22], ["mudmaw", 0.22]],
};

/** Spore balloons added to the day (fauna) rows of the mushroom biomes (biome key: share of the fauna weight). They are not hostile: they come by day too. */
export const BALLOON_BIOMES = {hollow: 0.25, moonspore: 0.2};

/** The kinds of the dark caves of the plain stone, old mines, ice and flooded caves, as [kind, share of that cave kind's pool]. A spiders' share is also the pool's rarity budget. */
export const CAVE_SIGNATURES = {
  plain: [["cave_spider", 0.25], ["spitting_spider", 0.1], ["giant_spider", 0.05]],
  mine: [["cave_spider", 0.25], ["spitting_spider", 0.1], ["giant_spider", 0.05]],
  ice: [["cave_spider", 0.15]],
  flooded: [["spitting_spider", 0.1]],
  mushroom: [["spore_balloon", 0.2]],
};

/**
 * Command. Lays the signatures into the surface biome rows (biomes.js BIOMES, edited in place): hostile night weights shrink to make room, the total stays the same;
 * the balloons go into the fauna rows. Called once by enemies/index.js. A biome row that already holds a kind gets the share added to that kind.
 *
 * @param {object[]} biomes - biomes.js BIOMES (sparse array of rows with key, night, fauna)
 * @param {(kind: string) => boolean} isHostile
 */
export function applySignatures(biomes, isHostile) {
  const byKey = Object.fromEntries(biomes.filter(Boolean).map(b => [b.key, b]));
  for (const [key, adds] of Object.entries(SIGNATURES)) {
    if (!byKey[key]) throw new Error(`signatures: no biome "${key}"`);
    byKey[key].night = blend(byKey[key].night, adds, isHostile);
  }
  for (const [key, share] of Object.entries(BALLOON_BIOMES)) {
    if (!byKey[key]) throw new Error(`signatures: no biome "${key}"`);
    byKey[key].fauna = blend(byKey[key].fauna, [["spore_balloon", share]]);
  }
}
