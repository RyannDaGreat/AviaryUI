/**
 * Creature drops. `DROPS[creature]` is an array of `{item, n: [min, max], chance}` rolls for ordinary creatures, and an object
 * `{guaranteed, rolls, bag, coins}` for bosses (SCHEMA.md). Ordinary creatures pay coins through `COINS[creature]` = [min, max].
 * Every creature drops stuff that fits what it is (gel, lenses, fangs, wings, shards, herbs); the last roll of most rows is a rare piece of gear.
 */

/** One roll: `n` is a number or [min, max]. */
const d = (item, n, chance) => ({item, n: Array.isArray(n) ? n : [n, n], chance});
/** One guaranteed drop. */
const g = (item, n) => ({item, n: Array.isArray(n) ? n : [n, n]});

export const DROPS = {
  // ---- Meadow
  dewjelly: [d("dew_gel", [1, 3], 0.9), d("sunpetal", 1, 0.1), d("acorn", 1, 0.1), d("dew_sprig", 1, 0.01)],
  thistle_bug: [d("thistle_burr", [1, 2], 0.7), d("flint", [1, 2], 0.3), d("silk", 1, 0.2), d("thorn_lace", 1, 0.01)],
  dusk_moth: [d("moth_dust", [1, 2], 0.8), d("silk", [1, 2], 0.3), d("moonbloom", 1, 0.15), d("firefly_wand", 1, 0.02)],
  hollow_scarecrow: [d("straw", [2, 4], 0.9), d("cloth", [1, 2], 0.4), d("lesser_heal", 1, 0.1), d("quickdraw_charm", 1, 0.03)],
  grave_mote: [d("grave_dust", [1, 2], 0.8), d("glow_dust", [1, 2], 0.4), d("lesser_mana", 1, 0.2), d("lucky_acorn", 1, 0.04)],
  // ---- Dunes
  sand_skitter: [d("skitter_husk", [1, 2], 0.7), d("sand", [2, 5], 0.4), d("flint", 1, 0.2), d("sandglass_charm", 1, 0.01)],
  glassback_scarab: [d("scarab_shell", [1, 2], 0.6), d("topaz_gem", 1, 0.15), d("glass", [1, 3], 0.3), d("whetstone_charm", 1, 0.02)],
  dust_wraith: [d("dust_shroud", [1, 2], 0.7), d("grave_dust", [1, 2], 0.4), d("lesser_mana", 1, 0.15), d("owl_lens", 1, 0.02)],
  mirage_hound: [d("mirage_fang", [1, 2], 0.7), d("hare_haunch", 1, 0.2), d("bomb", [1, 2], 0.1), d("sandglass_charm", 1, 0.02)],
  // ---- Frostfield
  snow_puff: [d("puff_down", [1, 3], 0.9), d("frostbell", 1, 0.2), d("snow", [3, 8], 0.5), d("snowdrift_band", 1, 0.01)],
  icicle_hare: [d("hare_pelt", [1, 2], 0.8), d("hare_haunch", [1, 2], 0.7), d("frostbell", 1, 0.15), d("hare_boots", 1, 0.04)],
  rime_wisp: [d("rime_core", 1, 0.7), d("frostbell", 1, 0.3), d("lesser_mana", 1, 0.2), d("frostleaf_tome", 1, 0.02)],
  frostbite_bat: [d("frostbat_wing", [1, 2], 0.7), d("frost_arrow", [10, 20], 0.1), d("lesser_heal", 1, 0.1), d("featherfoot_charm", 1, 0.02)],
  // ---- Bog
  mire_leech: [d("leech_ooze", [1, 2], 0.8), d("bogcap", 1, 0.2), d("regen_potion", 1, 0.05), d("leech_locket", 1, 0.02)],
  bog_hopper: [d("bog_slime", [1, 3], 0.9), d("bogcap", 1, 0.2), d("gills_potion", 1, 0.05), d("thornskin_potion", 1, 0.04)],
  sporecap: [d("spore_cap", [1, 2], 0.8), d("bogcap", [1, 2], 0.3), d("emerald_gem", 1, 0.05), d("emerald_staff", 1, 0.01)],
  lantern_gnat: [d("gnat_lantern", 1, 0.7), d("glow_dust", [1, 2], 0.5), d("night_vision_potion", 1, 0.05), d("owl_lens", 1, 0.03)],
  // ---- Sky
  cloud_finch: [d("finch_feather", [1, 3], 0.9), d("cloud", [2, 6], 0.3), d("featherfall_potion", 1, 0.05), d("finch_whistle", 1, 0.02)],
  gale_spirit: [d("gale_essence", [1, 2], 0.7), d("featherfall_potion", 1, 0.1), d("lesser_mana", 1, 0.2), d("gale_sash", 1, 0.03)],
  thunder_ray: [d("storm_scale", [1, 2], 0.7), d("ray_fillet", 1, 0.5), d("sapphire_gem", 1, 0.1), d("starflower_pendant", 1, 0.02)],
  // ---- Caverns
  cave_newt: [d("newt_tail", [1, 2], 0.7), d("flint", [1, 3], 0.3), d("torch", [1, 3], 0.2), d("miners_band", 1, 0.02)],
  stone_slug: [d("slug_slime", [1, 3], 0.8), d("coal", [1, 3], 0.3), d("bomb", [1, 2], 0.1), d("guard_pin", 1, 0.02)],
  rock_gnat: [d("gnat_wing", [1, 2], 0.7), d("glow_dust", 1, 0.2), d("spelunker_potion", 1, 0.04), d("prospector_lens", 1, 0.02)],
  geode_mimic: [d("mimic_tooth", [1, 2], 0.8), d("amethyst_gem", [1, 3], 0.6), d("topaz_gem", [1, 3], 0.4), d("ruby_gem", [1, 2], 0.3), d("diamond_gem", [1, 2], 0.15), d("cave_lantern", 1, 0.1)],
  lurkworm: [d("lurk_hide", [1, 2], 0.8), d("ironskin_potion", 1, 0.08), d("ferrite_ore", [2, 5], 0.3), d("featherfoot_charm", 1, 0.02)],
  dripfang: [d("drip_fang", [1, 2], 0.8), d("lesser_heal", 1, 0.1), d("night_vision_potion", 1, 0.05), d("ferrite_sabre", 1, 0.01)],
  cairn_golem: [d("cairn_core", 1, 0.9), d("stone", [8, 16], 0.8), d("heal_potion", 1, 0.2), d("cairn_sigil", 1, 0.05), d("heart_crystal", 1, 0.05)],
  // ---- Glowcap Hollow
  sporeling: [d("spore_dust", [1, 2], 0.8), d("glowcap", [1, 3], 0.5), d("glowcap_soup", 1, 0.05), d("clearhead_charm", 1, 0.01)],
  glow_fly: [d("glow_dust", [1, 3], 0.8), d("shine_potion", 1, 0.08), d("lesser_mana", 1, 0.1), d("cave_lantern", 1, 0.02)],
  fungal_brute: [d("fungal_hide", [1, 2], 0.8), d("spore_cap", [1, 3], 0.5), d("glowcap", [2, 4], 0.6), d("clearhead_charm", 1, 0.04)],
  // ---- Frost caverns
  ice_slug: [d("ice_slime", [1, 3], 0.8), d("ice", [2, 6], 0.4), d("frostward_potion", 1, 0.06), d("snowdrift_band", 1, 0.02)],
  frost_imp: [d("imp_horn", 1, 0.6), d("rime_core", 1, 0.3), d("clarity_potion", 1, 0.06), d("frostleaf_tome", 1, 0.03)],
  shard_golem: [d("rime_shard", [1, 3], 0.8), d("frozen_stone", [4, 10], 0.5), d("heal_potion", 1, 0.2), d("heart_crystal", 1, 0.06)],
  // ---- Amberhive
  drone: [d("drone_wing", [1, 2], 0.7), d("hivecomb", [1, 2], 0.3), d("stinger_darts", [10, 20], 0.1), d("honeycomb_ring", 1, 0.01)],
  hive_guard: [d("guard_plate", [1, 2], 0.6), d("hivecomb", [1, 3], 0.5), d("honey_round", [10, 20], 0.1), d("bulwark_shield", 1, 0.01)],
  larva: [d("larva_silk", [1, 2], 0.8), d("hivecomb", 1, 0.3), d("sunsap_bucket", 1, 0.03), d("royal_jelly", 1, 0.02)],
  // ---- Glimmerdeep
  deep_skulker: [d("skulker_bone", [1, 2], 0.8), d("heal_potion", 1, 0.1), d("hunter_potion", 1, 0.05), d("skulker_saber", 1, 0.02)],
  crystal_bat: [d("crystal_wing", [1, 2], 0.7), d("amethyst_gem", [1, 3], 0.4), d("ruby_gem", 1, 0.2), d("finch_wings", 1, 0.01)],
  gem_sprite: [d("sprite_dust", [1, 2], 0.8), d("emerald_gem", 1, 0.3), d("sapphire_gem", 1, 0.3), d("mana_potion", 1, 0.2), d("sage_ring", 1, 0.02)],
  // ---- Cinderdeep
  cinder_imp: [d("cinder_horn", [1, 2], 0.7), d("emberbud", [1, 2], 0.4), d("coal", [2, 6], 0.5), d("cinder_signet", 1, 0.01)],
  magma_worm: [d("magma_scale", [1, 3], 0.8), d("emberbud", 1, 0.2), d("lavaproof_potion", 1, 0.06), d("magmaband", 1, 0.03)],
  ash_hound: [d("hound_fang", [1, 2], 0.8), d("ash", [3, 8], 0.6), d("greater_heal", 1, 0.1), d("ashwalkers", 1, 0.02)],
  ember_wraith: [d("wraith_wisp", [1, 2], 0.8), d("greater_heal", 1, 0.15), d("greater_mana", 1, 0.1), d("soul_lantern", 1, 0.02)],
  // ---- Gloam Moon
  gloamling: [d("gloam_shard", [1, 2], 0.8), d("lesser_mana", 1, 0.1), d("heal_potion", 1, 0.1), d("gloamblade", 1, 0.015)],
  moon_howler: [d("howler_fang", [1, 2], 0.7), d("gloam_shard", 1, 0.4), d("rage_potion", 1, 0.05), d("moonhowl_bow", 1, 0.02)],
  veil_witch: [d("witch_veil", 1, 0.6), d("gloam_shard", [1, 3], 0.5), d("mana_potion", 1, 0.2), d("veilwitch_staff", 1, 0.03)],
  // ---- Gremlin Raid
  gremlin_scrapper: [d("scrap_gear", [1, 3], 0.9), d("gremlin_fuse", 1, 0.3), d("ferrite_bar", 1, 0.1), d("gremlin_wrench", 1, 0.02)],
  gremlin_sapper: [d("gremlin_fuse", [1, 3], 0.8), d("scrap_gear", [1, 2], 0.5), d("bomb", [1, 3], 0.4), d("sapper_charges", [2, 4], 0.1)],
  gremlin_warlock: [d("warlock_rune", 1, 0.7), d("scrap_gear", [1, 2], 0.5), d("mana_potion", 1, 0.2), d("warlock_rod", 1, 0.03)],
  // ---- Vigil's minion
  eyelet: [d("glow_dust", 1, 0.3), d("lesser_heal", 1, 0.05), d("moth_dust", 1, 0.1)],

  // ---- Bosses: guaranteed material (x N), a trophy at 10%, the bag, a chance at each unique item, coins in COINS
  vigil: {
    guaranteed: [g("vigil_lens", [14, 20]), g("gloomite_ore", [10, 20]), g("heal_potion", [4, 8])],
    rolls: [d("trophy_vigil", 1, 0.1), d("gaze_staff", 1, 0.2), d("watchers_monocle", 1, 0.2), d("heart_crystal", 1, 0.15)],
    bag: "bag_vigil", coins: [200, 300],
  },
  tunnelmaw: {
    guaranteed: [g("wyrm_chitin", [24, 34]), g("cometite_ore", [12, 24]), g("heal_potion", [5, 9])],
    rolls: [d("trophy_tunnelmaw", 1, 0.1), d("wyrmcoil", 1, 0.2), d("tremor_belt", 1, 0.2), d("heart_crystal", 1, 0.15)],
    bag: "bag_tunnelmaw", coins: [400, 600],
  },
  amberwing: {
    guaranteed: [g("royal_jelly", [8, 12]), g("hivesteel_ore", [14, 28]), g("greater_heal", [4, 8])],
    rolls: [d("trophy_amberwing", 1, 0.1), d("hive_sceptre", 1, 0.2), d("queens_favor", 1, 0.2), d("heart_crystal", 1, 0.15)],
    bag: "bag_amberwing", coins: [800, 1100],
  },
  rimeheart: {
    guaranteed: [g("frost_core", [6, 9]), g("rimesteel_ore", [16, 30]), g("greater_heal", [5, 9])],
    rolls: [d("trophy_rimeheart", 1, 0.1), d("frostheart_cleaver", 1, 0.2), d("frozen_heart", 1, 0.2), d("heart_crystal", 1, 0.15)],
    bag: "bag_rimeheart", coins: [1500, 2000],
  },
  gearwright: {
    guaranteed: [g("master_cog", [6, 9]), g("cogmetal_ore", [18, 32]), g("greater_heal", [5, 9])],
    rolls: [d("trophy_gearwright", 1, 0.1), d("cogwork_repeater", 1, 0.2), d("foremans_heart", 1, 0.2), d("scrap_gear", [10, 20], 0.5)],
    bag: "bag_gearwright", coins: [2500, 3200],
  },
  pyrrhos: {
    guaranteed: [g("warden_ember", [5, 8]), g("emberite_ore", [20, 36]), g("super_heal", [4, 8])],
    rolls: [d("trophy_pyrrhos", 1, 0.1), d("warden_chakram", 1, 0.2), d("warden_signet", 1, 0.2), d("wraith_wisp", [3, 8], 0.5)],
    bag: "bag_pyrrhos", coins: [4000, 5000],
  },
  sovereign: {
    guaranteed: [g("void_heart", [5, 8]), g("nullstone_ore", [24, 40]), g("super_heal", [5, 9])],
    rolls: [d("trophy_sovereign", 1, 0.1), d("eclipse_tome", 1, 0.2), d("hollow_regalia", 1, 0.2), d("super_mana", [3, 6], 0.6)],
    bag: "bag_sovereign", coins: [8000, 10000],
  },
};

/** Coins per ordinary creature, [min, max] in the base coin unit. Bosses carry theirs inside their DROPS entry. */
export const COINS = {
  dewjelly: [1, 3], thistle_bug: [1, 3], dusk_moth: [2, 4], hollow_scarecrow: [3, 6], grave_mote: [4, 8],
  sand_skitter: [2, 4], glassback_scarab: [4, 8], dust_wraith: [4, 8], mirage_hound: [5, 10],
  snow_puff: [1, 3], icicle_hare: [2, 4], rime_wisp: [4, 8], frostbite_bat: [3, 6],
  mire_leech: [2, 4], bog_hopper: [1, 4], sporecap: [4, 8], lantern_gnat: [2, 4],
  cloud_finch: [2, 4], gale_spirit: [4, 8], thunder_ray: [6, 12],
  cave_newt: [2, 4], stone_slug: [2, 4], rock_gnat: [2, 5], geode_mimic: [30, 60], lurkworm: [4, 8], dripfang: [4, 8], cairn_golem: [40, 80],
  sporeling: [1, 4], glow_fly: [2, 5], fungal_brute: [8, 16], ice_slug: [2, 5], frost_imp: [6, 12], shard_golem: [30, 60],
  drone: [4, 8], hive_guard: [10, 20], larva: [3, 6], deep_skulker: [8, 16], crystal_bat: [8, 16], gem_sprite: [10, 20],
  cinder_imp: [20, 40], magma_worm: [30, 60], ash_hound: [20, 40], ember_wraith: [30, 60],
  gloamling: [6, 12], moon_howler: [10, 20], veil_witch: [10, 20], gremlin_scrapper: [6, 12], gremlin_sapper: [8, 14], gremlin_warlock: [12, 24],
  eyelet: [1, 2],
};

/**
 * Query. Normalised drop record of a creature: `{guaranteed, rolls, bag, coins}` for bosses and ordinary creatures alike.
 *
 * @example dropsFor("dewjelly").rolls[0].item // "dew_gel"
 */
export function dropsFor(creatureKey) {
  const entry = DROPS[creatureKey];
  if (!entry) throw new Error(`no drops for creature ${creatureKey}`);
  if (Array.isArray(entry)) return {guaranteed: [], rolls: entry, bag: null, coins: COINS[creatureKey]};
  return {bag: null, ...entry};
}
