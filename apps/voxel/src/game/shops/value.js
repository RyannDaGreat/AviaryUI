/**
 * The ONE price table of every shop (owner msg 278; found in agents/reports/unify-263.md: a Compass cost 6 coins in one shop and 3 at the
 * cartographer). Every item has one value in brass coins; every shop derives what it asks and what it pays from that value with the same two
 * rates, so two shops can never disagree and a shop can never pay more for an item than any shop asks for it.
 *
 * Value of an item: the explicit `VALUE` entry; else the cheapest recipe that makes it (ingredients plus a craftsman's share); else a natural
 * block's flat value. An item with none of these has no price: `valueOf` throws, and the shop tests fail on it.
 *
 * Price of n items: the shop asks ceil(n * value * ASK_RATE) coins (never less than 1) and pays floor(n * value * PAY_RATE) coins. ASK_RATE is above
 * PAY_RATE, which is the shop's margin. A mood (scarcity, see mood()) multiplies both rates the same way, inside [MOOD_MIN, MOOD_MAX], so the
 * margin survives it: ask >= value * ASK_RATE * MOOD_MIN > value * PAY_RATE * MOOD_MAX >= pay for every item, in every shop, on every day.
 */
import {requireFinite, requirePositive} from "../finite.js";
import {ITEM, items, recipes, matchesTag} from "../items.js";
import {TOMES, itemKeyOf} from "../tomes/catalog.js";

/** What a shop asks per unit of value, and what it pays per unit of value. */
export const ASK_RATE = 1.3, PAY_RATE = 0.5;
/** Scarcity moves both rates by this much at most: a bare shelf asks 30% more, a full one 15% less. */
export const MOOD_MIN = 0.85, MOOD_MAX = 1.3;
/** A craftsman's share on top of the ingredients of a recipe. */
const CRAFT_SHARE = 1.25;
/** A natural block with no recipe and no entry (stone, dirt, sand) is worth this much. */
const NATURAL_BLOCK = 0.04;

/** What a tome is worth in coins (the shop asks ceil(9 * ASK_RATE) = 12). */
const TOME_VALUE = 9;

/** Explicit values in coins per single item: raw materials, crops, animal goods, finds, and the things no recipe makes. */
export const VALUE = {
  // wood, stone, earth
  oak_log: 0.3, pine_log: 0.3, cloud_log: 0.3, bog_log: 0.3, stone: 0.05, rubble: 0.03, sand: 0.03, clay: 0.1, chalk: 0.08, coal: 0.15, pebble: 0.03,
  // ore and metal
  copper_lump: 0.5, iron_lump: 0.8, slag_chunk: 0.3, mt_ore: 1.6, sunstone: 2.4, frostgem: 2.4, copper_ingot: 0.7, iron_ingot: 1.1, slag_steel: 2,
  // plants and crops
  fiber: 0.08, tuft: 0.12, seedling: 0.6, berries: 0.14, toadcap: 0.1, glowcap: 0.2, fern: 0.05, wheat: 0.15, wheat_seeds: 0.05, carrot: 0.15, potato: 0.15,
  flower_sunpoppy: 0.25, flower_bluebell: 0.25, flower_pinkwhorl: 0.25, flower_emberlily: 0.25, flower_daisy: 0.25, flower_poppy: 0.25, flower_tulip: 0.25,
  flower_lavender: 0.25, flower_allium: 0.25, flower_marigold: 0.25, flower_foxglove: 0.25, flower_violet: 0.25, flower_frostbloom: 0.4,
  apple: 0.2, cherries: 0.2, blueberries: 0.2, acorn: 0.04, pine_cone: 0.04, coconut: 0.3, watermelon: 0.5, pumpkin: 0.5, hay_bale: 0.4, lumcap_blue: 0.3,
  sapling_oak: 0.3, sapling_pine: 0.3, sapling_birch: 0.3, sapling_maple: 0.4, sapling_cherry: 0.5, sapling_palm: 0.4, sapling_redwood: 0.5, sapling_acacia: 0.4,
  sapling_willow: 0.4, sapling_juniper: 0.4, spore: 0.15, glow_dust: 0.35, moon_spore: 0.3, hush_moss: 0.3, glimmer_lichen: 0.3,
  // animals and the sea
  hide: 0.4, bone: 0.2, feather: 0.15, chop: 0.6, egg: 0.2, jelly: 0.3, wool_white: 0.5, wool_cream: 0.5, wool_charcoal: 0.5, raw_fish: 0.5, raw_salmon: 0.8,
  bat_wing: 0.3, wisp_dust: 0.4, eel_skin: 0.5, frost_fang: 0.6, string: 0.2, bait: 0.1, ox_horn: 1, glow_antler: 1.5, ember_fruit: 0.8, warden_rib: 6, capwool: 0.6, sea_glass: 0.3,
  // new goods of the shops (shops/items.js)
  flour: 0.3, dough: 0.4, grub_oil: 1, tank_shell: 6, ballistic_vest: 20, army_helmet: 14, combat_boots: 14, lt_orange_fruit: 0.8, eel_scale: 2, eelscale_mantle: 24, root_fibre: 0.2,
  buddy_ball: 4, gate_emitter: 15, rock_salt: 0.1, water_pail: 2.4, lava_pail: 2.4, honey: 1, sugar: 0.25, paper: 0.15, ink: 0.3, wax: 0.3,
  // the plague (plague/gear.js): the clinic buys samples of rot
  sample_zombie: 0.8, sample_runner: 1.2, sample_brute: 1.6, sample_spitter: 1.4, sample_bloater: 1.4, sample_armored: 1.6, plague_serum: 8,
  // gems, finds and rarities (what a jeweller, a curio dealer and a pawnbroker trade)
  lumen_pearl: 3, glass_acorn: 2, brass_whistle: 2, salt_idol: 3, tide_coin: 2, moth_brooch: 4, old_compass: 5, lens_fragment: 3, map_scrap: 1.5, wayfarer_map: 6,
  shard_rose: 3, shard_amber: 3, shard_jade: 3, shard_teal: 3, shard_azure: 3, shard_violet: 4, tide_pearl: 4, agate_chip: 1, snail_shell: 0.4, prism_eye: 4,
  fossil_bone: 1.2, fossil_skull: 5, ammonite_shell: 0.9, giant_tooth: 1.4, fo_amber_clear: 2.5, fo_amber_beetle: 6, fo_amber_fern: 4, fo_amber_feather: 4, // the finds of the Fossil Gallery (deep/biomes/brushing.js)
  heart_prism: 6, spore_heart: 4, loose_page: 1, plate_scrap: 0.6, iron_link: 0.6, cinder_scale: 1, brass_key: 3, lumen_resin: 1, ore_pellet: 0.5, slag_nugget: 0.5,
  regolith: 0.1, regolith_dark: 0.1, lunar_ice: 0.6, moon_cheese: 1.2, grey_ash: 0.1, ashbloom: 0.6, delta_slate: 0.3, rime_crystal: 1.5, ember_ore: 1.5, starfruit: 1,
  // gear nobody can craft from raw things
  pointer: 4, gnome_coin: 1, music_box: 8, clock: 9, spyglass: 7, depth_meter: 6, magic_mirror: 14, pail: 2.2, gnome_hat: 1.2, leaf_glider: 3.6, reel_hook: 5.6, zip_handle: 5,
  bridge_roll: 3, glimmer_wand: 6, hand_lantern: 3.5, lamp_cap: 4.4, glow_stick: 0.9, fuse_lighter: 3, flint: 0.1, flint_steel: 1, fishing_rod: 2, saddle: 8, shears: 3,
  lead: 1.5, name_tag: 1, milk_pail: 2, backpack: 6, umbrella: 3, jump_bottle: 6, speed_boots: 9, jump_boots: 9, water_walking_boots: 12, ice_skates: 8, rocket_boots: 14,
  climbing_claws: 8, rowboat: 10, watering_can: 3.5, fertilizer: 0.4, beehive: 4, spring_pad: 2.4, lantern: 1.7, bell: 4, whetwheel: 6, loom: 8, tinker_table: 8,
  fletch_bench: 8, map_table: 10, compost_bin: 5, anvil: 10, cauldron: 8, diving_helm: 14, glow_visor: 10, ship_thruster: 40, pilot_seat: 20, ship_glass: 8, ship_kit: 90,
  skybeam: 14, tide_heart: 14, light_rod: 1, chimestone: 0.8, tinted_glass: 0.8, jelly_block: 2.4,
  // the guns of the Gunsmith (military/) and their ammunition, and the first aid
  pocket_pistol: 12, marshal_revolver: 22, scatter_gun: 18, ranger_rifle: 30, buzz_smg: 40, longeye_sniper: 55, flare_pistol: 8, thump_launcher: 60, rocket_tube: 80,
  hornet_gun: 70, rnd_light: 0.12, rnd_heavy: 0.2, rnd_rifle: 0.25, rnd_long: 0.4, rnd_shell: 0.35, rnd_slug: 0.4, rnd_fire: 0.5, rnd_pierce: 0.5, rnd_flare: 0.5,
  rnd_grenade: 2, rnd_rocket: 4, bandage: 0.7, medkit: 3, fuel_can: 1.5, power_cell: 2,
  // the Ages: a linking book is worth what the trip is (the Lantern Lands are home and cheap; the far worlds cost a great deal)
  book_home: 12, book_kettle: 30, book_bough: 30, book_noonwatch: 30, book_gloam: 36, book_moor: 36, book_kilnglass: 40, book_hushbell: 40, book_ropeway: 44,
  book_mirrormere: 44, book_saltcellar: 44, book_moon: 50, book_garden: 50, book_tide: 50, book_ember: 56, book_frost: 56, book_lowtide: 60, book_dust: 56, book_glow: 56, book_titan: 60, book_amateria: 60,
  // the books taken out of a library (tomes/): one price for all (the Librarian of the Sunken Library asks 12 coins)
  ...Object.fromEntries(TOMES.map(t => [itemKeyOf(t.id), TOME_VALUE])),
};

/** Items by key prefix that share one value: a relic of the vaults, a music disc, a flag. */
const PREFIX_VALUE = [["relic_", 12], ["disc_", 6], ["flag_", 1.5]];

/** Item tags a recipe may name, as the item that stands for the tag when pricing. */
const TAG_ITEM = {plank: "oak_planks", log: "oak_log", fluff: "fluff_white", flower: "flower_bluebell", stone: "stone"};

/** Memo of values by key. */
const MEMO = new Map();
/** Recipes by output key, built on the first price asked (items.js loads this file's neighbours while it is still registering, so `recipes` is not ready at import time). */
const MAKERS = new Map();

/** Items no shop will buy or sell: story keys, badges and regalia. Everything else has a value (the tests check every registered item). */
export const NOT_FOR_SALE = new Set(["regent_ring", "regent_key", "regent_crown", "armoury_key", "dg_key", "badge_glasshouse", "badge_frost", "badge_forge", "badge_lantern"]);

/** Pure function. Whether a shop deals in an item at all. @example isForSale("bread") // true */
export const isForSale = key => !NOT_FOR_SALE.has(key);

/**
 * Query. The value of an item in brass coins per single item (see the file comment for the order of the rules). Reads the item registry.
 *
 * @param {string} key - item key
 * @returns {number}
 * @throws {Error} when the item has no value rule
 *
 * @example valueOf("copper_lump") // 0.5
 * @example valueOf("copper_pickaxe") > valueOf("copper_ingot") // true (a recipe: three ingots and two sticks, with the craftsman's share)
 */
export function valueOf(key) {
  if (MEMO.has(key)) return MEMO.get(key);
  if (!MAKERS.size) for (const r of recipes) { if (!MAKERS.has(r.out)) MAKERS.set(r.out, []); MAKERS.get(r.out).push(r); }
  const v = compute(key, new Set());
  MEMO.set(key, v);
  return v;
}

/** Query. Value by the rules, walking recipes without going round in a circle (a stack of slabs is not worth less than the block it came from). */
function compute(key, visiting) {
  if (VALUE[key] !== undefined) return VALUE[key];
  if (MEMO.has(key)) return MEMO.get(key);
  const byPrefix = PREFIX_VALUE.find(([p]) => key.startsWith(p));
  if (byPrefix) return byPrefix[1];
  if (ITEM[key] === undefined) throw new Error(`value.js: no item "${key}"`);
  if (visiting.has(key)) return Infinity;
  visiting.add(key);
  let best = Infinity;
  for (const r of MAKERS.get(key) ?? []) {
    let sum = 0;
    for (const [k, n] of r.in) sum += n * compute(k.startsWith("#") ? TAG_ITEM[k.slice(1)] : k, visiting);
    best = Math.min(best, (sum * CRAFT_SHARE) / r.n);
  }
  visiting.delete(key);
  if (Number.isFinite(best)) return best;
  if (items[ITEM[key]].kind === "block") return NATURAL_BLOCK;
  if (visiting.size) return Infinity; // an ingredient with no price makes this recipe unusable, not the whole item
  throw new Error(`value.js: item "${key}" has no price (add it to VALUE)`);
}

/**
 * Pure function. Coins a shop asks for n items at a mood (1 = neutral).
 *
 * @param {number} value - coins per single item
 * @param {number} n
 * @param {number} [mood]
 * @returns {number} whole coins, at least 1
 *
 * @example askFor(0.5, 3) // 2 (3 * 0.5 * 1.3 = 1.95, rounded up)
 * @example askFor(0.01, 1) // 1 (never free)
 * @example askFor(0.5, 3, 1.3) // 3 (a bare shelf)
 */
export const askFor = (value, n, mood = 1) => Math.max(1, Math.ceil(n * value * ASK_RATE * mood - EPS));

/**
 * Pure function. Coins a shop pays for n items at a mood (1 = neutral); 0 when n items are not worth a coin.
 *
 * @example payFor(2.4, 1) // 1 (a gem: 2.4 * 0.5 = 1.2, rounded down)
 * @example payFor(0.05, 4) // 0 (four pebbles are not worth a coin)
 */
export const payFor = (value, n, mood = 1) => Math.floor(n * value * PAY_RATE * mood + EPS);

/** Rounding slack so that products like 3 * 0.1 * 1.3 do not round up for the sake of a float error. */
const EPS = 1e-9;

/**
 * Pure function. The smallest number of items worth `coins` coins to a shop at a mood: the size of a pack the shop buys for that many coins.
 *
 * @example packFor(0.5, 1) // 4 (4 * 0.5 * 0.5 = 1 coin)
 * @example packFor(2.4, 1) // 1
 */
export function packFor(value, coins, mood = 1) {
  requirePositive("packFor value and mood", value, mood); requireFinite("packFor", coins); // payFor must grow with n, or the loop below never reaches the coins
  let n = 1;
  while (payFor(value, n, mood) < coins) n++;
  return n;
}

/**
 * Pure function. The price mood of a shelf: more than 1 when the shelf is thin (scarce goods cost more), less than 1 when it overflows.
 *
 * @param {number} stock - items on the shelf now
 * @param {number} target - items a shop of this kind likes to keep
 * @returns {number} in [MOOD_MIN, MOOD_MAX]
 *
 * @example mood(10, 10) // 1
 * @example mood(0, 10) // 1.3
 * @example mood(40, 10) // 0.85
 */
export function mood(stock, target) {
  const k = target > 0 ? stock / target : 1;
  if (k >= 1) return Math.max(MOOD_MIN, 1 - (k - 1) * 0.15 / 2);
  return 1 + (1 - k) * (MOOD_MAX - 1);
}
