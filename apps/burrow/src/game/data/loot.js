/**
 * Loot tables for chests, crates and boss treasure bags. `rollLoot(tableKey, rng)` returns `[{id, n}]`.
 *
 * Entry formats (SCHEMA.md): `{item, n, chance}` (n is a number or [min, max]; chance defaults to 1) and
 * `{pick: [{item, n, w}, ...], count: [min, max]}` (draws `count` distinct entries by weight w).
 * Every chest table has a pick group of EXCLUSIVE items: found in that kind of chest and nowhere else in the world.
 */
import {BOSS_UNIQUE} from "./items.js";

/** Plain entry. */
const L = (item, n, chance = 1) => ({item, n, chance});
/** Weighted pick group. */
const G = (count, ...picks) => ({count, pick: picks.map(([item, n, w = 1]) => ({item, n, w}))});

/** Reward set of a boss bag: one or two of its unique items, its key material, the next tier's ore and supplies. */
const bag = (boss, key, keyN, ore, oreN, ...extra) => [
  G([1, 2], ...BOSS_UNIQUE[boss].map(item => [item, 1])),
  L(key, keyN),
  L(ore, oreN),
  ...extra,
];

export const LOOT_TABLES = {
  // ---- surface cabins (T0 to T1): a bit of everything to get going
  chest_wood: [
    G([1, 1], ["lucky_acorn", 1, 2], ["spindle_bow", 1], ["hazel_pike", 1], ["flint_knives", [20, 40]]),
    L("torch", [4, 10]), L("wood_platform", [6, 16], 0.6), L("rope", [10, 30], 0.5), L("lesser_heal", [1, 3]),
    L("copper_bar", [3, 8], 0.5), L("wood_arrow", [20, 40], 0.4), L("bomb", [2, 4], 0.3), L("recall_potion", 1, 0.3),
  ],
  // ---- caves, mineshafts
  chest_cave: [
    G([1, 1], ["cave_lantern", 1, 2], ["miners_band", 1], ["featherfoot_charm", 1], ["ferrite_grapple", 1]),
    L("torch", [6, 14]), L("ferrite_bar", [4, 10]), L("silvane_bar", [3, 7], 0.4), L("lesser_heal", [2, 4], 0.7), L("spelunker_potion", [1, 3], 0.4),
    L("bomb", [3, 6], 0.5), L("heart_crystal", 1, 0.08), L("amethyst_gem", [3, 7], 0.4), L("topaz_gem", [2, 5], 0.3),
  ],
  chest_mine: [
    G([1, 1], ["rail_band", 1, 2], ["mining_potion", [2, 4], 3], ["builders_belt", 1], ["sticky_bomb", [3, 5]]),
    L("rope", [20, 50]), L("torch", [8, 20]), L("copper_bar", [4, 10], 0.8), L("ferrite_bar", [3, 8], 0.6), L("bomb", [3, 8], 0.6),
    L("spikes", [4, 10], 0.3), L("wood_platform", [10, 25], 0.5), L("coal", [10, 25], 0.5), L("gunpowder", [6, 14], 0.4),
  ],
  chest_frozen: [
    G([1, 1], ["snowdrift_band", 1, 2], ["frostleaf_tome", 1], ["frost_arrow", [30, 60]]),
    L("frost_torch", [4, 10]), L("frostward_potion", [1, 3], 0.6), L("silvane_bar", [4, 9]), L("lesser_heal", [2, 4], 0.6),
    L("snow_brick", [10, 25], 0.4), L("ice_brick", [10, 25], 0.4), L("hare_boots", 1, 0.1), L("frostbell", [2, 5], 0.5),
  ],
  chest_sand: [
    G([1, 1], ["sandglass_charm", 1, 2], ["flame_arrow", [30, 60]], ["silvane_rapier", 1], ["bomb", [6, 10]]),
    L("torch", [5, 12]), L("sandstone_brick", [10, 25], 0.5), L("aurel_bar", [3, 8]), L("lesser_heal", [2, 4], 0.6), L("gunpowder", [8, 16], 0.4),
    L("topaz_gem", [3, 7], 0.5), L("ironskin_potion", [1, 3], 0.4), L("glass", [8, 20], 0.4),
  ],
  chest_bog: [
    G([1, 1], ["leech_locket", 1, 2], ["thorn_saber", 1], ["thorn_lace", 1], ["bogcap_skewers", [3, 6]]),
    L("mire_torch", [4, 10]), L("bogcap", [4, 10]), L("gills_potion", [1, 3], 0.4), L("thornskin_potion", [1, 3], 0.4), L("lesser_heal", [2, 4], 0.6),
    L("aurel_bar", [3, 7], 0.5), L("bog_brick", [10, 25], 0.4), L("emerald_gem", [2, 5], 0.4),
  ],
  chest_sky: [
    G([1, 2], ["gale_sash", 1, 2], ["cloudstep_sandals", 1, 2], ["finch_whistle", 1], ["featherfoot_charm", 1]),
    L("cloud_platform", [10, 30]), L("skywood", [10, 25]), L("finch_feather", [4, 10], 0.7), L("torch", [4, 10], 0.5), L("lesser_mana", [2, 5], 0.6),
    L("sapphire_gem", [2, 5], 0.5), L("sunpetal", [2, 5], 0.4), L("star_crystal", 1, 0.12), L("silvane_bar", [4, 9], 0.5),
  ],
  // ---- vault, shrine, hive, cinder: the deeper tables
  chest_vault: [
    G([1, 1], ["warden_hook", 1], ["vault_sigil", 1], ["ledger_of_ruin", 1]),
    L("gloomite_bar", [4, 10], 0.7), L("heal_potion", [2, 4]), L("mana_potion", [2, 4], 0.7), L("dynamite", [2, 4], 0.4),
    L("vault_blue", [15, 35], 0.5), L("vault_green", [15, 35], 0.5), L("vault_rose", [15, 35], 0.5),
    L("ruby_gem", [2, 5], 0.4), L("night_vision_potion", [1, 3], 0.4), L("heart_crystal", 1, 0.1), L("star_crystal", 1, 0.1),
  ],
  chest_buried: [
    G([1, 1], ["shrine_idol", 1], ["buried_compass", 1]),
    L("heal_potion", [1, 3]), L("recall_potion", [1, 2], 0.6), L("sapphire_gem", [3, 6], 0.6), L("diamond_gem", [1, 3], 0.4), L("gloomite_bar", [3, 6], 0.5),
    L("lifeforce_potion", 1, 0.3), L("heart_crystal", 1, 0.25), L("hunter_potion", [1, 2], 0.3), L("torch", [5, 12]),
  ],
  chest_hive: [
    G([1, 1], ["honeycomb_ring", 1], ["honey_round", [40, 80]], ["stinger_darts", [30, 60]]),
    L("hivecomb", [10, 25]), L("larva_silk", [4, 10]), L("drone_wing", [2, 6], 0.5), L("heal_potion", [2, 5]), L("hive_brick", [10, 25], 0.4),
    L("sunsap_bucket", 1, 0.3), L("royal_jelly", 1, 0.12), L("cometite_bar", [3, 8], 0.5), L("regen_potion", [1, 3], 0.4),
  ],
  chest_cinder: [
    G([1, 1], ["ashwalkers", 1], ["cinder_signet", 1]),
    L("greater_heal", [2, 4]), L("greater_mana", [2, 4], 0.6), L("ember_torch", [6, 14], 0.8), L("magma_scale", [2, 6], 0.5), L("cinder_horn", [2, 5], 0.5),
    L("lavaproof_potion", [1, 3], 0.5), L("ember_brick", [15, 35], 0.5), L("rimesteel_bar", [4, 9], 0.5), L("cogmetal_bar", [3, 7], 0.4),
    L("wrath_potion", [1, 2], 0.3), L("heart_crystal", 1, 0.2),
  ],

  // ---- crates (optional extras for fishing-like finds and wrecks)
  crate_wood: [
    L("torch", [4, 10]), L("wood_arrow", [20, 40], 0.6), L("lesser_heal", [1, 3], 0.6), L("copper_bar", [3, 8], 0.5), L("acorn", [2, 6], 0.5), L("bomb", [2, 4], 0.3),
  ],
  crate_cavern: [
    L("torch", [6, 14]), L("ferrite_bar", [4, 10], 0.6), L("gloomite_bar", [2, 6], 0.3), L("heal_potion", [1, 3], 0.5), L("bomb", [3, 6], 0.4), L("gunpowder", [6, 14], 0.4),
  ],

  // ---- boss bags: unique reward, key material, the next tier's ore, supplies
  bag_vigil: bag("vigil", "vigil_lens", [8, 14], "gloomite_ore", [20, 34], L("heal_potion", [3, 6]), L("lesser_mana", [3, 6], 0.6), L("heart_crystal", 1, 0.3)),
  bag_tunnelmaw: bag("tunnelmaw", "wyrm_chitin", [14, 22], "cometite_ore", [24, 40], L("heal_potion", [4, 8]), L("mana_potion", [3, 6], 0.6), L("dynamite", [3, 6], 0.5)),
  bag_amberwing: bag("amberwing", "royal_jelly", [6, 10], "hivesteel_ore", [28, 44], L("greater_heal", [3, 6]), L("honey_bomb", [3, 6], 0.5), L("sunsap_bucket", 1, 0.5)),
  bag_rimeheart: bag("rimeheart", "frost_core", [5, 8], "rimesteel_ore", [30, 48], L("greater_heal", [4, 8]), L("greater_mana", [3, 6], 0.6), L("frost_bomb", [3, 6], 0.5)),
  bag_gearwright: bag("gearwright", "master_cog", [5, 8], "cogmetal_ore", [32, 50], L("greater_heal", [5, 9]), L("cog_round", [40, 80], 0.5), L("cog_arrow", [40, 80], 0.5)),
  bag_pyrrhos: bag("pyrrhos", "warden_ember", [4, 7], "emberite_ore", [34, 52], L("super_heal", [3, 6]), L("super_mana", [2, 5], 0.6), L("ember_bomb", [3, 6], 0.5)),
  bag_sovereign: bag("sovereign", "void_heart", [4, 6], "nullstone_ore", [36, 56], L("super_heal", [5, 9]), L("super_mana", [4, 8], 0.6), L("void_bomb", [3, 6], 0.5)),
};

/**
 * Pure function. Number from a fixed value or an inclusive [min, max] range.
 *
 * @example amountOf([2, 2], {int: (a, b) => a}) // 2
 */
const amountOf = (n, rng) => (Array.isArray(n) ? rng.int(n[0], n[1]) : n);

/**
 * Near-pure function (advances the rng). Draw `count` distinct entries from a weighted pick group.
 *
 * @returns {[string, number][]} item key and amount pairs
 */
function rollPick({pick, count}, rng) {
  const pool = [...pick];
  const drawn = [];
  for (let i = amountOf(count, rng); i > 0 && pool.length; i--) {
    let roll = rng.next() * pool.reduce((sum, e) => sum + e.w, 0);
    const index = pool.findIndex(e => (roll -= e.w) < 0);
    const [entry] = pool.splice(index, 1);
    drawn.push([entry.item, amountOf(entry.n, rng)]);
  }
  return drawn;
}

/**
 * Near-pure function (advances the rng). Roll a loot table.
 *
 * @param {string} tableKey e.g. "chest_cave"
 * @param {{int: Function, chance: Function, pick: Function, next: Function}} rng from rng.js
 * @returns {{id: string, n: number}[]} one record per item, amounts of repeated items added together
 *
 * @example rollLoot("chest_cave", rng(1)) // [{id: "cave_lantern", n: 1}, {id: "torch", n: 9}, ...]
 */
export function rollLoot(tableKey, rng) {
  const table = LOOT_TABLES[tableKey];
  if (!table) throw new Error(`unknown loot table ${tableKey}`);
  const totals = new Map();
  const give = (id, n) => totals.set(id, (totals.get(id) ?? 0) + n);
  for (const entry of table) {
    if (entry.pick) for (const [id, n] of rollPick(entry, rng)) give(id, n);
    else if (rng.chance(entry.chance)) give(entry.item, amountOf(entry.n, rng));
  }
  return [...totals].map(([id, n]) => ({id, n}));
}

/**
 * Near-pure function (advances the rng). Open the treasure bag of a boss.
 *
 * @param {string} bossKey e.g. "vigil"
 * @returns {{id: string, n: number}[]}
 *
 * @example openBag("vigil", rng(3)) // [{id: "gaze_staff", n: 1}, {id: "vigil_lens", n: 11}, {id: "gloomite_ore", n: 27}, ...]
 */
export const openBag = (bossKey, rng) => rollLoot(`bag_${bossKey}`, rng);
