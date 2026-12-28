/**
 * What every item that can lie in a container is FOR: its themes, its rarity tier and its quantity class. One table, read by the loot rules (rules.js) and checked by tests/loot_rules.mjs.
 * Data only: no item id lives here (keys only), so ids never move.
 *
 * Themes (who would own the item). A container may hold an item only when one of the item's themes is also a theme of the place (places.js):
 *   basic     what any traveller carries: light, rope, plain food, a bandage
 *   food      cooked food and produce
 *   wild      trapper, hunter and herder goods: hide, fibre, feathers, bolts, bows
 *   miner     ore, coal, picks, lamps
 *   forge     ingots, slag, metal tools, iron armour and weapons
 *   sea       sailors, smugglers and wrecks: coins of the tide, rope, powder, compasses
 *   scholar   maps, pages, keys, compasses, trinkets of study
 *   wealth    coins, gems, trinkets and keepsakes: what a hoard is made of
 *   holy      relics, offerings and idols
 *   undead    bones, fangs, old arms
 *   military  guns, ammunition, armour, medicine of the field
 *   home      what a household keeps (and furniture)
 *   tech      gadgets and machine parts (coils, wands, hooks, gliders)
 *   optics    lenses: with sunstone and frostgem they make a Portal Gun, so only glass works, observatories, labs and space may hold them
 *   fungal    spores, caps and what the mushroom places grow
 *   crystal   shards, glass of the moon, stones of the deep
 *   fossil    bones of old beasts and the tools to dig them
 *   clock     brass and iron of machines that keep time
 *   craft     potters' clay and bricks
 *   spider    silk and what the spiders keep
 *   moon      what the Moon gives
 *   cinder    what the Cinderlands give
 *   giant     things made for giants
 *
 * Tier (rarity of the item itself): 1 common, 2 uncommon, 3 rare, 4 epic (a good gun, a legend), 5 unique (a Portal Gun, a crown). A place holds no item above its own tier.
 * Qty class (how many may lie in one stack, by the tier of the place): see QTY_MAX in rules.js.
 */
import {CATALOG} from "../furniture/catalog.js";
import {TOMES, itemKeyOf} from "../tomes/catalog.js";

/**
 * Rows: [tier, qty class, themes, item keys]. An item in two rows has its themes joined; its tier and class must agree.
 * @type {Array<[number, string, string, string]>}
 */
const ROWS = [
  // ---- everyday basics and food
  [1, "bulk", "basic wild miner military", "torch glow_stick rope"],
  [1, "bulk", "basic wild military", "trail_loaf bandage"],
  [1, "bulk", "basic wild food home", "berries"],
  [1, "pile", "wild miner", "pebble"],
  [1, "bulk", "wild home craft", "fiber stick"],
  [1, "bulk", "miner forge wild military", "coal"],
  [1, "bulk", "wild miner scholar", "bridge_roll"],
  [1, "bulk", "wild military forge", "fuel_can"],
  [1, "one", "basic home miner", "pail"],
  [1, "bulk", "food home wild", "grilled_chop roasted_cap jelly_pop carrot potato baked_potato cookie wheat_seeds"],
  [1, "bulk", "food military basic", "bread salted_rations sausage apple smoked_fish meat_pie"],
  [2, "bulk", "food home fungal", "glow_stew moon_stew"],
  [1, "bulk", "food fungal", "moon_tea"],
  [2, "bulk", "food moon", "moon_cheese"],
  [1, "bulk", "food cinder", "cn_glowcap"],
  // ---- wild goods
  [1, "bulk", "wild undead spider", "hide"],
  [1, "bulk", "wild home", "tuft feather"],
  [1, "bulk", "undead wild fossil", "bone"],
  [1, "bulk", "spider", "string"],
  [1, "bulk", "home craft", "dye_red dye_yellow dye_blue fluff_white fluff_blue"],
  // ---- metal and mining
  [1, "metal", "miner forge", "copper_lump iron_lump copper_ingot"],
  [2, "metal", "miner forge clock", "iron_ingot"],
  [2, "metal", "miner forge cinder", "slag_chunk"],
  [3, "metal", "forge clock", "slag_steel"],
  [2, "metal", "forge military clock", "plate_scrap iron_link"],
  [1, "bulk", "miner scholar fungal crystal moon tech", "glow_dust"],
  // ---- wealth: coins, gems and keepsakes
  [1, "coin", "wealth sea scholar basic home military wild miner forge holy undead fungal craft fossil clock spider moon cinder giant tech", "gnome_coin"],
  [3, "gem", "wealth crystal forge", "sunstone frostgem"],
  [2, "gem", "wealth sea holy scholar", "lumen_pearl glass_acorn salt_idol moth_brooch"],
  [2, "gem", "wealth sea", "brass_whistle"],
  [2, "bulk", "wealth sea", "tide_coin"],
  [2, "one", "scholar sea wild wealth", "old_compass"],
  [1, "one", "scholar sea wealth", "map_scrap"],
  [2, "one", "scholar wealth", "wayfarer_map"],
  [3, "one", "giant", "magic_bean"],
  [2, "one", "backrooms", "reel_fragment survey_medal"],
  [1, "bulk", "backrooms basic", "amber_water"],
  [2, "one", "scholar sea wealth fossil", "treasure_map"],
  [1, "bulk", "scholar undead holy", "loose_page"],
  // ---- books (shelves/tables.js): every tome of tomes/catalog.js, the shop books and the Blank Book belong to scholars and households
  [1, "one", "scholar home", `almanac songbook field_guide blank_book ${TOMES.map(t => itemKeyOf(t.id)).join(" ")}`],
  [1, "bulk", "scholar home", "paper"],
  [2, "bulk", "crystal wealth moon", "moon_glass star_marble"],
  [3, "gem", "crystal wealth", "shard_rose shard_amber shard_jade shard_teal shard_azure shard_violet"],
  [1, "gem", "wealth holy home", "salt_lamp"],
  // ---- optics and tech (portal gun parts live here)
  [3, "gem", "optics tech", "lens lens_fragment"],
  [2, "bulk", "tech miner", "bolt"],
  [2, "bulk", "tech sea military", "powder_shell"],
  [2, "one", "tech miner wild", "reel_hook leaf_glider"],
  [2, "one", "tech", "pointer fuse_lighter"],
  [2, "one", "basic tech miner wild", "hand_lantern"],
  [3, "one", "tech fungal crystal", "glimmer_wand"],
  [3, "one", "tech fungal miner", "lamp_cap"],
  [4, "one", "tech", "zap_coil"],
  [5, "one", "tech", "portal_gun"],
  [1, "one", "miner wild cinder", "flint_steel"],
  [2, "one", "tech military wild", "hang_glider grapple_hook ammo_pouch"],
  [2, "one", "tech military", "scope_x4 suppressor extended_mag"],
  [2, "one", "military wild basic", "medkit"],
  // ---- guns of the wild west of the lantern lands (home-world gear)
  [1, "one", "wild military tech", "pebble_pistol"],
  [2, "one", "wild military tech", "bolt_slinger"],
  [3, "one", "fungal wild", "spore_popper"],
  [4, "one", "forge tech", "cinder_cannon"],
  [4, "one", "crystal tech", "frost_spitter"],
  [1, "bulk", "fungal wild", "spore moon_spore lumen_resin moonpetal"],
  // ---- tools, weapons and plain armour
  [1, "one", "miner forge wild", "copper_pickaxe copper_hatchet"],
  [2, "one", "miner forge wild", "iron_pickaxe iron_spade"],
  [1, "one", "forge military undead wild", "copper_sword"],
  [2, "one", "forge military undead", "iron_sword"],
  [1, "one", "wild home", "hide_vest hide_cap hide_boots gnome_hat"],
  [1, "one", "forge wild undead", "copper_vest copper_cap"],
  [2, "one", "forge military undead", "iron_vest iron_cap iron_boots"],
  [2, "one", "miner fossil", "dig_brush"],
  // ---- keys
  [2, "one", "scholar military wealth", "brass_key armoury_key dg_key"],
  // ---- undead
  [2, "bulk", "undead holy", "vampire_fang"],
  // ---- military: guns, ammunition, armour
  [2, "one", "military", "pocket_pistol marshal_revolver flare_pistol scatter_gun suppressed_pistol machine_pistol double_barrel sawed_off combat_knife machete field_spear"],
  [3, "one", "military", "ranger_rifle buzz_smg carbine trench_gun battle_rifle combat_shotgun suppressed_smg magnum_pistol marksman_rifle squad_automatic war_hammer dusk_saber riot_shield"],
  [3, "one", "military", "ballistic_vest army_helmet combat_boots field_helmet field_vest field_legs field_boots recon_helmet recon_vest recon_legs recon_boots stealth_helmet stealth_vest stealth_legs stealth_boots pilot_helmet pilot_vest pilot_legs pilot_boots assault_rifle"],
  [3, "one", "military", "longeye_sniper thump_launcher rocket_tube hornet_gun light_machine_gun anti_materiel_rifle flamethrower railgun grenade_machine_gun repeater_rockets bunker_buster suppressed_sniper minigun field_mortar"],
  [4, "one", "military", "tower_shield"],
  [3, "one", "military", "assault_helmet assault_vest assault_legs assault_boots sapper_helmet sapper_vest sapper_legs sapper_boots heavy_helmet heavy_vest heavy_legs heavy_boots"],
  [4, "one", "military tech", "pulse_pistol arc_rifle storm_caster plasma_rifle ion_cannon"],
  [4, "one", "military", "widowmaker hellbringer stormfront last_word mercy frostbite free_lunch ember_queen ghostline old_faithful dragonsong"],
  [2, "one", "military wild", "hunting_bow longbow repeater_crossbow heavy_crossbow"],
  [1, "ammo", "military wild", "rnd_arrow rnd_light rnd_heavy rnd_rifle rnd_shell"],
  [2, "ammo", "military wild", "rnd_fire_arrow rnd_shock_arrow rnd_frost_arrow rnd_long rnd_slug rnd_fire rnd_pierce rnd_flare"],
  [3, "ammo", "military", "rnd_blast_arrow rnd_grenade rnd_rocket tank_shell rnd_hollow rnd_match rnd_flechette rnd_ap rnd_shock rnd_frost rnd_explosive rnd_thermite rnd_mortar rnd_dragon rnd_cell rnd_overcharge"],
  [3, "pile", "military", "rnd_gel"],
  [3, "ammo", "military", "rnd_antimat rnd_rail rnd_rocket_heavy"],
  [4, "ammo", "military tech", "rnd_plasma"],
  [2, "ammo", "military", "frag_grenade smoke_grenade flashbang claymore_mine"],
  // ---- places with their own goods
  [1, "bulk", "craft", "clay red_brick flower_pot red_clay ochre_clay white_clay blue_clay"],
  [2, "bulk", "fossil", "fossil_bone ammonite_shell giant_tooth"],
  [3, "one", "fossil", "fo_amber_beetle"],
  [2, "bulk", "moon", "lunar_ice regolith"],
  [2, "bulk", "moon tech", "radiation_shield shield_visor"],
  [2, "bulk", "cinder", "cn_ember_shard cn_cinder_chunk cn_frame"],
  [3, "metal", "cinder forge", "cn_cinder_ingot"],
  [2, "one", "cinder miner forge", "cn_pickaxe cn_sword"],
  [5, "one", "wealth holy", "sun_crown"],
];

/** Pure function. Splits a row's theme string. @example words("a b") // ["a", "b"] */
const words = text => text.split(" ").filter(Boolean);

/** Furniture: every piece the catalogue defines (the household and flat-pack tables hold them). @type {Set<string>} */
export const FURNITURE_KEYS = new Set(CATALOG.map(p => p.key));

/**
 * Pure function. The rows turned into a map {key: {tier, qty, themes: Set}}.
 *
 * @param {Array<[number, string, string, string]>} rows
 * @returns {Map<string, {tier: number, qty: string, themes: Set<string>}>}
 * @throws {Error} when one item appears in two rows with different tiers or quantity classes
 * @example buildItemThemes([[1, "bulk", "basic", "torch"], [1, "bulk", "wild", "torch"]]).get("torch").themes.size // 2
 */
export function buildItemThemes(rows) {
  const map = new Map();
  for (const [tier, qty, themes, keys] of rows) {
    for (const key of words(keys)) {
      const at = map.get(key) ?? {tier, qty, themes: new Set()};
      if (at.tier !== tier || at.qty !== qty) throw new Error(`loot themes: "${key}" is listed with tier ${at.tier}/${at.qty} and tier ${tier}/${qty}`);
      for (const t of words(themes)) at.themes.add(t);
      map.set(key, at);
    }
  }
  return map;
}

/** Every tagged item. Furniture is tagged by the catalogue (see `itemInfo`). */
export const ITEM_THEMES = buildItemThemes(ROWS);

/** The theme of a piece of furniture (the catalogue is the source of what is furniture). */
const FURNITURE_INFO = {tier: 1, qty: "one", themes: new Set(["home", "furniture"])};

/**
 * Query (reads the furniture catalogue). The tags of an item key, or null when the item is not tagged.
 *
 * @param {string} key
 * @returns {{tier: number, qty: string, themes: Set<string>}|null}
 * @example itemInfo("portal_gun").tier // 5
 * @example itemInfo("sofa_blue").themes.has("home") // true
 * @example itemInfo("no_such_item") // null
 */
export const itemInfo = key => ITEM_THEMES.get(key) ?? (FURNITURE_KEYS.has(key) ? FURNITURE_INFO : null);
