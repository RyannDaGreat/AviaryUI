/**
 * Local wildlife and the year's comings and goings (owner msg 293: more local wildlife per biome, ambient life, migrations by season). The daytime table of a biome
 * (biomes.js `fauna`) stays as it is; mobs.js asks `seasonalFauna` for the table it picks from: the biome's own rows, the local animals of the biome (LOCAL), and
 * what the season brings (SEASONAL `add`) or takes away (`gone`). So frogs fill the bogs in spring and are gone by winter, finches gather south in fall, ducks pass through
 * the wet lands in fall, foxes hunt the snow in winter. Every kind is a creature of mobs.js.
 */

/** Local animals of each biome in every season: [kind, weight] rows added to the biome's own row. */
const LOCAL = {
  flats: [["rabbit", 2], ["fox", 1], ["finch", 1]], woods: [["fox", 1], ["rabbit", 1], ["mouse", 1]], needle: [["fox", 1], ["rabbit", 1]], frost: [["fox", 1]],
  mesa: [["meerkat", 1]], dunes: [["meerkat", 2]], bog: [["frog", 3], ["mouse", 1]], savanna: [["meerkat", 2], ["finch", 1]], taiga: [["fox", 2], ["rabbit", 1]],
  bloom: [["rabbit", 2], ["butterfly", 2], ["bee", 1]], weald: [["fox", 1], ["finch", 1]], dell: [["rabbit", 1], ["mouse", 1]], oasis: [["frog", 2], ["meerkat", 1], ["duck", 1]],
  sinkhole: [["frog", 2]], glade: [["rabbit", 1]], crater: [["goat", 1]],
};

/**
 * What each season adds to a biome (`add`: biome key -> rows) and takes away (`gone`: kind -> "all" or the biome keys it leaves).
 * Seasons are the keys of seasons.js SEASONS that the year clock turns (spring, summer, fall, winter); a region with no season (a desert) uses none of them.
 */
const SEASONAL = {
  spring: {add: {flats: [["butterfly", 2], ["duck", 1]], bloom: [["bee", 2], ["butterfly", 2]], woods: [["finch", 2]], bog: [["frog", 3]], sinkhole: [["frog", 2]], oasis: [["frog", 2]]}, gone: {}},
  summer: {add: {dunes: [["meerkat", 2]], mesa: [["meerkat", 2]], savanna: [["meerkat", 2]], flats: [["bee", 1]], glade: [["bee", 1], ["butterfly", 1]]}, gone: {}},
  fall: {add: {woods: [["crow", 2]], weald: [["crow", 2]], needle: [["crow", 1]], taiga: [["crow", 1]], flats: [["finch", 3]], savanna: [["finch", 3]], bog: [["duck", 2]], oasis: [["duck", 2]]}, gone: {butterfly: "all", bee: "all"}},
  winter: {add: {frost: [["waddler", 2], ["fox", 2]], taiga: [["fox", 2]], needle: [["fox", 1], ["goat", 1]], peaks: [["goat", 1]]}, gone: {butterfly: "all", bee: "all", frog: "all", duck: "all", finch: ["frost", "taiga", "needle", "peaks", "weald"]}},
};

/**
 * Pure function. The daytime table of a biome in a season: its own rows without the kinds the season takes away, then its local animals and what the season brings.
 *
 * @param {Array<[string, number]>} base - the biome's `fauna` row, [kind, weight] pairs
 * @param {string} biomeKey - biomes.js key ("bog", "frost"...)
 * @param {string} [season] - "spring", "summer", "fall" or "winter"; anything else (no season) adds only the local animals
 * @returns {Array<[string, number]>} never empty when `base` is not
 *
 * @example seasonalFauna([["puddlehop", 5], ["finch", 1]], "bog", "winter") // [["puddlehop", 5], ["finch", 1], ["mouse", 1]] (the frogs of LOCAL are gone in winter too)
 * @example seasonalFauna([["waddler", 5]], "frost", "winter").map(r => r[0]).includes("fox") // true
 * @example seasonalFauna([["fluffback", 3], ["butterfly", 3]], "flats", "winter").map(r => r[0]).includes("butterfly") // false
 * @example seasonalFauna([["fluffback", 3]], "flats", undefined).length // 4 (its row and the three local animals)
 */
export function seasonalFauna(base, biomeKey, season) {
  const s = SEASONAL[season], leaves = kind => s && (s.gone[kind] === "all" || s.gone[kind]?.includes(biomeKey));
  const table = [...base, ...(LOCAL[biomeKey] ?? []), ...(s?.add[biomeKey] ?? [])].filter(([kind]) => !leaves(kind));
  return table.length ? table : base; // a biome whose only animals leave (a world's own biome with one kind) keeps them: mobs.js picks from this table and needs a row
}

export {LOCAL, SEASONAL};
