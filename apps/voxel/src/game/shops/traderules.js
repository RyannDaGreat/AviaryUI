/**
 * The rules of the traders (owner: "why villagers always trade random shit? why the fisher not selling fish? the farmer not selling crops?").
 * A trader sells what its job makes, buys what its job needs, and may sell one or two themed specials. Nothing else.
 *
 * This file is data plus two pure checks. `THEMES` name groups of goods (the goods of the chain jobs of shops/chain.js, plus a few extras that are
 * plainly part of the trade); `TRADERS` lists every kind of trader in the game with the themes it draws on, its specials, and one line of why.
 * `issuesOf` is what tests/trade_rules.mjs runs on every trader: it returns a list of broken rules (empty = fine). Nothing here is read by the game
 * while it runs: the rules are a lint of the data, so a new trader or a new item in a shop cannot go back to random goods.
 *
 * The numbers below are lint thresholds of the owner's rules ("sensible quantities", "rare things only from traders that justify them"). They
 * are not limits on the player or the world: no trade is refused at play time because of them.
 */
import {JOBS} from "./chain.js";
import {valueOf} from "./value.js";
import {LINK_BOOKS} from "./kinds.js";
import {EARLY_TOMES, itemKeyOf} from "../tomes/catalog.js";

/**
 * Themes: `jobs` = chain jobs whose products and inputs belong to the theme, `items` = other goods that belong to it. A trader may offer
 * anything of the themes it names.
 */
export const THEMES = {
  farm: {jobs: ["farmer", "miller", "herder"], items: ["hay_bale", "fertilizer", "copper_hoe", "iron_hoe", "watering_can", "shears", "milk_pail", "pail", "honey"]},
  orchard: {jobs: ["gardener"], items: ["bone", "flower_marigold", "flower_pinkwhorl", "flower_tulip", "petals_pink", "blossom_leaves", "dye_pink", "dye_purple", "cider", "fruit_tart", "flower_pot", "beehive", "shears", "watering_can", "berries", "wheat_seeds"]},
  fish: {jobs: ["fisher"], items: ["fishing_rod", "rowboat", "string", "rope", "fiber", "salt", "rock_salt", "cooked_fish", "cooked_salmon", "smoked_fish", "dried_kelp", "pail", "water_pail", "fish_tank", "eel_scale"]},
  bakery: {jobs: ["baker"], items: ["wheat", "flour", "sugar", "honey", "egg", "berries"]},
  sweets: {jobs: ["confectioner"], items: ["cookie", "sugar", "honey", "berries", "jelly"]},
  kitchen: {jobs: ["cook"], items: ["salt", "rock_salt", "trail_loaf", "potato", "carrot", "egg", "honey", "chop", "raw_fish", "wheat", "apple"]},
  meat: {jobs: ["herder"], items: ["sausage", "grilled_chop", "meat_pie", "salt", "rock_salt", "egg"]},
  light: {jobs: ["chandler"], items: ["torch", "lantern", "glow_stick", "hand_lantern", "candle", "wax", "coal", "glow_dust", "string", "light_rod", "glimmer_lichen", "lumen_resin", "glow_thread", "spore"]},
  cloth: {jobs: ["tailor"], items: ["wool_white", "wool_cream", "wool_charcoal", "tuft", "capwool", "hide", "feather", "flower_bluebell", "toadcap", "string", "fiber"]},
  wood: {jobs: ["carpenter"], items: ["oak_planks", "fiber", "hide"]},
  toys: {jobs: ["toymaker"], items: ["fluff_pink", "fluff_yellow", "wool_white", "tuft", "jelly", "spring_pad", "music_box"]},
  print: {jobs: ["scribe", "papermaker", "bookbinder"], items: ["paper", "ink", "feather", "wax", "loose_page", "map_scrap", "field_guide", "almanac", "songbook"]},
  music: {jobs: ["luthier"], items: ["music_box", "songbook", "feather", "brass_whistle", "bell"]},
  gems: {jobs: ["gemcutter"], items: ["tide_pearl", "lumen_pearl", "agate_chip", "sea_glass", "prism_eye", "heart_prism", "moth_brooch", "glass_acorn", "salt_idol", "geode_shell", "rime_crystal"]},
  metal: {jobs: ["smith", "smelter", "miner"], items: ["rope", "flint", "flint_steel", "oak_planks", "ore_pellet", "slag_steel", "slag_chunk", "pebble", "coal"]},
  arms: {jobs: ["weaponsmith"], items: ["bone", "pebble", "iron_ingot", "copper_ingot", "slag_chunk", "bolt"]},
  armour: {jobs: ["armourer"], items: ["hide", "slag_steel", "iron_ingot", "copper_ingot"]},
  tinker: {jobs: ["tinker"], items: ["lens", "sunstone", "iron_lump", "reel_hook", "zip_handle", "jump_bottle", "umbrella"]},
  medicine: {jobs: ["brewer", "herbalist"], items: ["antidote", "bandage", "medkit", "herbal_tea", "glass", "hazmat_mask", "hazmat_suit", "hazmat_legs", "hazmat_boots", "glow_stew", "glow_dust", "jelly", "moon_spore", "spore", "toadcap", "honey", "wool_white"]},
  glass: {jobs: ["glassblower"], items: ["sea_glass", "tinted_glass", "jelly_block", "chimestone", "pebble"]},
  space: {jobs: ["astronaut"], items: ["regolith", "lunar_ice", "moon_cheese", "rime_crystal", "ember_ore", "starfruit", "mt_ore", "fuel_can", "power_cell"]},
  travel: {jobs: [], items: ["trail_loaf", "torch", "rope", "bridge_roll", "wayfarer_map", "pointer", "lantern", "spyglass", "leaf_glider", "depth_meter", "clock", "backpack", "hang_glider", "glow_stick", "hand_lantern", "dig_brush", "flint", "pail", "iron_hatchet"]},
  curios: {jobs: [], items: ["old_compass", "glass_acorn", "brass_whistle", "salt_idol", "tide_coin", "moth_brooch", "lens_fragment", "map_scrap", "snail_shell", "ox_horn", "bat_wing", "wisp_dust", "prism_eye", "lumen_pearl", "frost_fang", "glow_antler", "chimestone", "tinted_glass", "jelly_block"]},
  pets: {jobs: [], items: ["twig_ball", "copper_ball", "buddy_box", "name_tag", "lead", "saddle", "pet_treat", "buddy_feed", "bone", "feather", "wheat", "egg"]},
  household: {jobs: [], items: ["fiber", "oak_planks", "hide", "wool_white", "candle", "goods_towels", "goods_candles", "goods_mugs", "goods_pans", "goods_plants", "goods_toys"]},
};

/** Items of a theme (a Set): the products and inputs of its jobs, then its extra goods. */
const themeItems = name => {
  const t = THEMES[name];
  if (!t) throw new Error(`traderules: no theme "${name}"`);
  const out = new Set(t.items);
  for (const key of t.jobs) {
    const job = JOBS.find(j => j.key === key);
    if (!job) throw new Error(`traderules: theme "${name}" names the job "${key}", which chain.js does not have`);
    for (const item of [...Object.keys(job.makes), ...Object.keys(job.needs)]) out.add(item);
  }
  return out;
};

/**
 * Pure function. Every item a trader may offer: the items of its themes, its own `items`, and its specials.
 *
 * @param {{themes?: string[], items?: string[], specials?: string[]}} rule
 * @returns {Set<string>}
 *
 * @example allowedItems({themes: ["fish"]}).has("raw_fish") // true
 * @example allowedItems({themes: ["fish"]}).has("torch") // false
 */
export function allowedItems(rule) {
  const out = new Set([...(rule.items ?? []), ...(rule.specials ?? [])]);
  for (const name of rule.themes ?? []) for (const item of themeItems(name)) out.add(item);
  return out;
}

/**
 * Lint thresholds (see the file comment: not limits of the game). A trader sells at most SPECIALS_MAX items outside its themes, and those are at most
 * SPECIALS_SHARE of what it sells. An item worth RARE_VALUE coins or more is rare: only a trader with a `rare` reason sells it. A pack of an item worth
 * more than PACK_WORTH coins in all is too big a pack, except for items cheaper than CHEAP_VALUE each (ammunition, pebbles, torches come by the dozen).
 */
export const SPECIALS_MAX = 2, SPECIALS_SHARE = 1 / 3, RARE_VALUE = 12, PACK_WORTH = 12, CHEAP_VALUE = 0.5;

/**
 * Pure function. The rules a trader's offers break, as readable lines (empty list = fine).
 *
 * @param {string} key - trader key
 * @param {{themes?: string[], items?: string[], specials?: string[], rare?: string, any?: boolean}} rule - its row of TRADERS
 * @param {Array<{give: [string, number], get: [string, number]}>} sells - offers where the player pays coins and gets goods
 * @param {Array<{give: [string, number], get: [string, number]}>} buys - offers where the player hands in goods
 * @returns {string[]}
 *
 * @example issuesOf("x", {themes: ["fish"]}, [{give: ["gnome_coin", 3], get: ["raw_fish", 4]}], []) // []
 * @example issuesOf("x", {themes: ["fish"]}, [{give: ["gnome_coin", 1], get: ["torch", 8]}], []).length // 1
 */
export function issuesOf(key, rule, sells, buys) {
  const issues = [], allowed = allowedItems(rule), themed = new Set();
  for (const name of rule.themes ?? []) for (const item of themeItems(name)) themed.add(item);
  const specials = rule.specials ?? [];
  if (!rule.any) {
    const outside = [...new Set(sells.map(o => o.get[0]))].filter(i => !themed.has(i) && !(rule.items ?? []).includes(i));
    const stray = outside.filter(i => !specials.includes(i));
    if (stray.length) issues.push(`${key}: sells outside its themes [${(rule.themes ?? []).join(", ")}]: ${stray.join(", ")}`);
    if (specials.length > SPECIALS_MAX) issues.push(`${key}: ${specials.length} specials (at most ${SPECIALS_MAX})`);
    if (outside.length > Math.ceil(sells.length * SPECIALS_SHARE)) issues.push(`${key}: ${outside.length} of ${sells.length} sells are specials (too big a share)`);
    const strayBuys = [...new Set(buys.map(o => o.give[0]))].filter(i => !allowed.has(i));
    if (strayBuys.length) issues.push(`${key}: buys outside its themes: ${strayBuys.join(", ")}`);
  }
  for (const o of sells) {
    const [item, n] = o.get, value = valueOf(item);
    if (value >= RARE_VALUE && !rule.rare) issues.push(`${key}: sells the rare ${item} (worth ${value}) without a reason (rare)`);
    if (o.give[0] === "gnome_coin" && n > 1 && value >= CHEAP_VALUE && n * value > PACK_WORTH) issues.push(`${key}: pack of ${n} ${item} is worth ${+(n * value).toFixed(1)} coins`);
    if (n > 1 && value >= RARE_VALUE) issues.push(`${key}: sells ${n} of the rare ${item} at once`);
  }
  return issues;
}

/**
 * Every kind of trader and why it deals in what it does. `themes`: THEMES it draws on; `items`: goods of its own trade that are in no theme; `specials`:
 * up to two goods of another trade it keeps (a reason in `why` when it is not obvious); `rare`: the reason it may sell rare goods; `any`: takes any goods
 * (the pawn shop). A key matches a SHOPS key (trades.js) or a JOB_TRADES key (shops/jobtrades.js).
 */
export const TRADERS = {
  // ---- the town shops (shops/kinds.js) ----
  bakery: {themes: ["bakery"], items: ["trail_loaf", "bread", "jelly_pop", "pumpkin_pie", "cake"], why: "A bakery sells what the baker bakes and buys the baker's flour, honey, berries and eggs."},
  lamps: {themes: ["light"], why: "The chandler makes lights and buys wax, coal and string for them."},
  outfitter: {themes: ["cloth"], items: ["hide_cap", "hide_vest", "hide_boots", "hide_legs", "gnome_hat", "backpack", "umbrella"], why: "Clothes and bags, made from hide and wool."},
  smith: {themes: ["metal"], items: ["copper_pickaxe", "copper_hatchet", "copper_spade", "iron_pickaxe", "iron_hatchet", "iron_spade", "shears"], why: "Tools and the metal they are made from."},
  maps: {themes: ["print", "travel", "tinker"], items: ["lens_fragment"], why: "Maps and the instruments and gear of finding a way."},
  toys: {themes: ["toys"], specials: ["jelly_pop", "lollipop_red"], why: "Toys; two sweets by the till, because children come in with a coin."},
  grocer: {themes: ["farm", "kitchen"], items: ["seedling", "berries", "fiber", "wheat_seeds"], specials: ["trail_loaf"], why: "Farm produce; a trail loaf on the counter."},
  gadgets: {themes: ["tinker"], specials: ["umbrella", "jump_bottle"], why: "The tinker's contraptions; an umbrella is the most-sold one."},
  potion: {themes: ["medicine"], items: ["potion_heal", "potion_antidote", "potion_night", "potion_swift"], why: "Potions, and the herbs they are brewed from."},
  candy: {themes: ["sweets"], items: ["lollipop_red", "lollipop_lime", "lollipop_blue", "rock_candy", "honey_drop", "toffee", "cookie"], why: "Sweets, and the honey, sugar and berries they come from."},
  provisions: {themes: ["kitchen", "meat", "fish"], items: ["forager_mix", "baked_potato"], why: "Food for the road: cooked and preserved things."},
  butcher: {themes: ["meat"], items: ["chop", "grilled_chop", "bone", "hide", "feather"], why: "Meat from the herders, and the hide and bone left over."},
  fishmonger: {themes: ["fish"], items: ["raw_fish", "raw_salmon", "kelp", "seaweed", "bait", "eel_skin", "tide_pearl"], why: "Fish, and what the fishers bring in with it."},
  greengrocer: {themes: ["orchard", "farm"], items: ["apple", "cherries", "blueberries", "carrot", "potato", "watermelon", "pumpkin", "acorn", "flower_sunpoppy"], why: "Fruit and vegetables from the gardeners and the farms."},
  weaponsmith: {themes: ["arms"], items: ["copper_sword", "iron_sword", "slag_sword", "pebble_pistol", "bolt_slinger", "rivet_bow", "frost_cell", "spark_cell"], rare: "slag blades and bows are the dearest arms of the age", why: "Weapons, ammunition and the metal for them."},
  armourer: {themes: ["armour"], items: ["copper_cap", "copper_vest", "copper_boots", "copper_legs", "iron_cap", "iron_vest", "iron_boots", "iron_legs", "slag_vest"], rare: "slag armour is the dearest armour of the age", why: "Armour, and the metal and hide for it."},
  bookshop: {themes: ["print"], specials: ["wayfarer_map"], why: "Books, paper and ink; the map table stands by the door."},
  linking: {themes: ["print"], items: [...LINK_BOOKS.map(a => `book_${a}`), "lumen_pearl"], rare: "a linking book is a trip to another world: worth 12 to 60 coins, one trader sells them", why: "Linking books are bound here, with the paper and ink for them."},
  pets: {themes: ["pets"], why: "Everything for a pet, and the feed for it."},
  garden: {themes: ["orchard", "farm"], items: ["wheat_seeds", "seedling", "sapling_oak", "sapling_cherry", "fertilizer", "watering_can", "copper_hoe", "shears", "flower_pot", "beehive", "flower_sunpoppy", "flower_bluebell"], why: "Seeds, saplings and garden tools."},
  jeweller: {themes: ["gems"], items: ["shard_rose", "shard_amber", "shard_jade", "shard_teal", "shard_azure", "shard_violet", "frostgem", "sunstone"], rare: "gems are the rarest goods of a town", why: "Cut stones and what the gemcutter works."},
  tailor: {themes: ["cloth"], items: ["dye_red", "dye_blue", "dye_yellow", "dye_green", "curtain_red", "carpet_red", "gnome_hat"], why: "Wool, dyes and cloth goods."},
  furnishing: {themes: ["wood", "household"], items: ["chair_oak", "stool_oak", "bench_oak", "table_round_oak", "wardrobe_oak", "bookcase_oak", "lamp_floor_brass", "rug_red", "picture_hills", "plant_ficus", "mirror", "clock_dark"], why: "Furniture and decor."},
  music: {themes: ["music"], items: ["jukebox", "disc_brook", "disc_lantern", "disc_dune", "disc_frost", "disc_deep", "disc_market", "disc_moon", "disc_harbour"], why: "Instruments and records."},
  curio: {themes: ["curios", "gems"], items: ["relic_jade_mask", "relic_sun_idol", "relic_feather_knife", "relic_seed_rattle", "relic_beetle_seal", "relic_sun_pendant", "relic_burial_mask"], why: "Old and odd things; it pays well for the relics of the vaults."},
  tavern: {themes: ["kitchen"], items: ["cider", "herbal_tea", "meat_pie", "glow_stew", "grilled_chop", "cooked_fish", "baked_potato"], why: "Meals and drink, from the cook's goods."},
  pawn: {any: true, why: "A pawn shop takes and sells second-hand goods of every kind: that is its whole trade."},
  spaceoutfit: {themes: ["space"], items: ["diving_helm", "glow_visor", "rocket_boots", "ship_glass", "pilot_seat", "ship_thruster", "ship_kit", "vehicle_seat", "shield_visor", "radiation_shield"], rare: "ship parts are end-game goods; only an outfitter in a city sells them", why: "Suits and ship parts, and ore from space."},
  boatshop: {themes: ["fish"], specials: ["umbrella"], why: "Rods, bait, boats and rope for the water; an umbrella for the rain."},
  clinic: {themes: ["medicine"], items: ["potion_antidote", "potion_heal", "sample_zombie", "sample_runner", "sample_brute", "sample_spitter", "sample_bloater", "sample_armored"], why: "The cure, the hazmat set, and samples for its research."},
  vet: {themes: ["medicine", "pets"], why: "Bandages and medicine for pets, and pet goods."},
  // ---- people with a fixed spot ----
  cartographer: {themes: ["print", "curios"], items: ["wayfarer_map", "pointer", "spyglass"], why: "Pell sells maps and the way to read them, and pays for the curios of far places."},
  banker: {themes: ["metal", "curios"], items: ["copper_ingot", "iron_ingot", "copper_lump"], why: "A bank deals in metal and valuables, and pays for trinkets."},
  gunsmith: {themes: ["arms"], items: ["pocket_pistol", "scatter_gun", "rnd_light", "rnd_shell", "rnd_heavy"], specials: ["bandage", "medkit"], rare: "guns are among the dearest goods", why: "Guns and ammunition; first aid by the counter."},
  armory: {themes: [], items: ["supply_credit"], any: true, rare: "an Armory is the army's own shop: ammunition and gun upgrades for the credits of missions", why: "Military supply, paid in the Front's credits (not coins)."},
  caravan: {themes: ["travel", "curios"], why: "A caravan sells road supplies and buys the curios it can carry to the next town."},
  // ---- the night market (sundries/nightwares.js) ----
  night_lights: {themes: ["light"], why: "Lamps and lights."},
  night_herbs: {themes: ["medicine"], items: ["glowcap", "moon_spore", "hush_moss", "glow_stew", "berries"], why: "Night herbs."},
  night_curios: {themes: ["curios", "glass", "gems"], why: "Curios, and glass and jelly that glow."},
  night_stars: {themes: ["curios", "travel", "gems"], items: ["skybeam", "tide_heart", "frostgem", "sunstone"], rare: "a skybeam and a tide heart are sky relics, one stall sells them", why: "A stargazer sells star charts and sky things."},
  // ---- places of the world ----
  fen_hermit: {themes: ["medicine"], items: ["lumcap_blue", "lumcap_violet", "lumcap_pink", "moon_stew", "glowcap", "moon_spore", "potion_night", "sporecap_hat", "snail_shell", "spore_heart"], why: "What only grows in the Moonspore Fen."},
  cap_cutter: {themes: ["medicine"], items: ["cap_red", "cap_brown", "cap_stem", "potion_antidote"], why: "Mushroom caps and spores; the antidote against toadcap."},
  beekeeper: {themes: ["bakery", "light"], items: ["honey", "wax", "honey_drop", "candle", "beehive", "flower_sunpoppy", "flower_marigold", "flower_pinkwhorl", "flower_tulip"], why: "Honey, wax, candles; it pays for the flowers its bees feed on."},
  orchard_keeper: {themes: ["orchard"], why: "Fruit, cider and blossom."},
  mine_buyer: {themes: ["metal", "light", "travel"], items: ["sunstone", "frostgem", "iron_lump", "copper_lump", "copper_pickaxe", "iron_pickaxe"], why: "The assay office buys what the mine brings up and sells the miners' gear."},
  folk_lantern_keeper: {themes: ["light"], why: "Light for the dark."},
  folk_mole_miner: {themes: ["metal"], why: "Ore and metal, and the rope to go down for them."},
  folk_crystal_tuner: {themes: ["gems", "light"], items: ["lens"], why: "Crystals and lenses."},
  folk_fossil_hunter: {themes: ["travel", "curios"], items: ["fossil_stone", "chalk", "ammonite_shell", "giant_tooth", "fossil_bone", "fossil_skull", "fo_amber_clear", "fo_amber_beetle", "fo_amber_fern", "fo_amber_feather", "bone", "agate_chip"], why: "A dig needs rope, light and a brush; it buys what comes out of the ground."},
  folk_deep_trader: {themes: ["travel", "curios", "gems"], items: ["rock_salt", "ore_pellet", "root_fibre", "lumen_resin"], why: "Sells the gear for the way, buys what the deep gives up."},
  folk_librarian: {themes: ["print"], items: EARLY_TOMES.map(t => itemKeyOf(t.id)), rare: "the tomes are sold by the one librarian of the Sunken Library", why: "Books of the library, paper and ink."},
  folk_fire_keeper: {themes: ["light"], items: ["ember_jam", "ember_hood", "ember_fruit", "glow_antler", "flower_emberlily"], why: "Fire things of the Ember Orchard."},
  folk_potter: {themes: [], items: ["flower_pot", "red_brick", "big_pot", "terracotta", "clay", "red_clay", "ochre_clay", "white_clay", "blue_clay"], why: "Pottery and the clays."},
  folk_spire_smith: {themes: ["metal"], items: ["hang_glider"], why: "Slag steel and iron; a hang glider for the spires."},
  folk_bath_keeper: {themes: ["household", "medicine"], items: ["pail", "water_pail", "rock_salt", "travertine", "chalk", "sinter_teal", "sinter_green", "sinter_yellow", "sinter_orange", "sinter_rust"], why: "Bath goods and tea; it buys the sinter of the terraces."},
  // ---- the Nookery (furniture/shops.js) ----
  nook_seating: {themes: ["household"], items: [], any: true, why: "Furniture department: its own catalogue of pieces."},
  nook_beds: {themes: ["household"], items: [], any: true, why: "Furniture department."},
  nook_storage: {themes: ["household"], items: [], any: true, why: "Furniture department."},
  nook_tables: {themes: ["household"], items: [], any: true, why: "Furniture department."},
  nook_kitchen: {themes: ["household"], items: [], any: true, why: "Furniture department."},
  nook_lights: {themes: ["household"], items: [], any: true, why: "Furniture department."},
  nook_green: {themes: ["household"], items: [], any: true, why: "Furniture department."},
  nook_home: {themes: ["household"], items: [], any: true, why: "Furniture department."},
  nook_bath: {themes: ["household"], items: [], any: true, why: "Furniture department."},
  nook_market: {themes: ["household"], items: [], any: true, why: "The marketplace sells the store's small goods."},
  nook_warehouse: {themes: ["household"], items: [], any: true, why: "The warehouse desk sells flat packs and pallets."},
  nook_cafe: {themes: ["kitchen", "sweets"], items: ["jelly_pop", "glow_stew", "grilled_chop"], why: "A store cafe: a snack and a hot dish."},
  nook_checkout: {themes: ["household"], items: [], any: true, why: "The checkout sells baskets and tags."},
  // ---- villager jobs (shops/jobtrades.js; the keys of JOB_TRADES with "job:" in front) ----
  "job:farmer": {themes: ["farm"], why: "Crops, seeds, eggs, milk and wool: the farm's own produce; it pays for fertilizer, bone and tools."},
  "job:fisher": {themes: ["fish"], why: "Fish, bait and rods; it pays for line, rope and salt."},
  "job:gardener": {themes: ["orchard"], why: "Flowers, fruit and saplings; it pays for bone and garden tools."},
  "job:baker": {themes: ["bakery"], items: ["trail_loaf", "bread", "jelly_pop", "pumpkin_pie", "cake", "cookie", "fruit_tart"], why: "Bread and bakes; it pays for flour, honey, berries and eggs."},
  "job:smith": {themes: ["metal"], items: ["copper_pickaxe", "copper_hatchet", "copper_spade", "iron_pickaxe", "iron_hatchet", "iron_spade", "shears", "copper_hoe", "watering_can", "fishing_rod", "pail"], why: "The anvil makes tools; it pays for ore, ingots and coal."},
  "job:scribe": {themes: ["print"], items: ["wayfarer_map"], why: "Books, maps, paper and ink; it pays for paper, ink and quills."},
  "job:lamplighter": {themes: ["light"], why: "The lamplighter carries light; it pays for what the lamps burn."},
  "job:courier": {themes: ["print", "travel"], why: "Letters and the way between towns; it pays for maps and loose pages."},
  "job:cook": {themes: ["kitchen", "orchard"], items: ["bread", "glow_stew", "grilled_chop", "roasted_cap"], why: "The cook of the pot sells what a kitchen makes; it pays for the things that go in the pot."},
  "job:resident": {themes: ["household", "kitchen"], items: ["bread", "torch", "glow_stew"], why: "A neighbour with no trade sells a little from the house garden and buys what a house needs."},
};
