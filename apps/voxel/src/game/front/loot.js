/**
 * Loot of the front (the military-shooter area): crates of weapons, ammo, attachments, medicine and armour, in the format of loot.js (a table is a
 * list of rolls `{rows, least, spread, chance}`; a row is [item key, min, max, weight]). Tiers by how deep in the front the crate stands:
 *
 *   front_supply   ammo and medicine only (a supply drop)
 *   front_mess     a field kitchen: food, some medicine and ammunition (the pit stops)
 *   front_cache    a field cache: sidearms, shotguns, light ammo, a bandage
 *   front_armoury  main guns, every ammo kind, attachments, a piece of armour
 *   front_heavy    heavy guns (machine guns, launchers, sniper and rail rifles), their ammo, heavy armour
 *   front_officer  the officer's footlocker: a good sidearm, a medkit, the armoury key, recon kit
 *
 * The front's crates name these tables in their block `loot` field (front/ blockdefs); loot.js merges FRONT_TABLES into TABLES.
 */

/** Sidearms and small guns. */
const SIDEARMS = [["double_barrel", 1, 1, 3], ["sawed_off", 1, 1, 2], ["suppressed_pistol", 1, 1, 3], ["machine_pistol", 1, 1, 3], ["magnum_pistol", 1, 1, 2], ["pocket_pistol", 1, 1, 3], ["marshal_revolver", 1, 1, 2]];
/** Main guns. */
const MAIN_GUNS = [["assault_rifle", 1, 1, 5], ["carbine", 1, 1, 3], ["squad_automatic", 1, 1, 2.5], ["trench_gun", 1, 1, 2.5], ["battle_rifle", 1, 1, 3], ["marksman_rifle", 1, 1, 2], ["combat_shotgun", 1, 1, 3], ["suppressed_smg", 1, 1, 3], ["scatter_gun", 1, 1, 2], ["ranger_rifle", 1, 1, 2], ["buzz_smg", 1, 1, 2]];
/** Heavy guns. */
const HEAVY_GUNS = [["light_machine_gun", 1, 1, 4], ["anti_materiel_rifle", 1, 1, 1.5], ["railgun", 1, 1, 1], ["minigun", 1, 1, 1.5], ["field_mortar", 1, 1, 1.5], ["suppressed_sniper", 1, 1, 1.5], ["flamethrower", 1, 1, 2.5], ["grenade_machine_gun", 1, 1, 2], ["repeater_rockets", 1, 1, 2],
  ["bunker_buster", 1, 1, 1], ["rocket_tube", 1, 1, 2], ["thump_launcher", 1, 1, 2], ["hornet_gun", 1, 1, 1.5], ["longeye_sniper", 1, 1, 2]];
/** Light ammo. */
const LIGHT_AMMO = [["rnd_light", 16, 40, 6], ["rnd_heavy", 8, 18, 3], ["rnd_rifle", 20, 40, 5], ["rnd_shell", 6, 16, 4]];
/** Every ammo kind. */
const ALL_AMMO = [...LIGHT_AMMO, ["rnd_long", 6, 14, 2], ["rnd_slug", 4, 10, 2], ["rnd_fire", 8, 18, 2], ["rnd_pierce", 8, 18, 2], ["rnd_grenade", 3, 8, 2], ["rnd_rocket", 2, 5, 1.5]];
/** Heavy ammo. */
const HEAVY_AMMO = [["rnd_gel", 40, 80, 4], ["rnd_antimat", 5, 12, 2], ["rnd_rail", 4, 10, 2], ["rnd_rocket", 3, 6, 3], ["rnd_rocket_heavy", 1, 3, 1.5], ["rnd_grenade", 4, 10, 3], ["rnd_rifle", 30, 60, 4]];
/** Medicine. */
const MEDICAL = [["bandage", 2, 5, 5], ["medkit", 1, 2, 2.5]];
/** Food: what a field kitchen holds (the pit stops, zones.js). */
const FOOD = [["bread", 2, 4, 5], ["salted_rations", 2, 4, 4], ["meat_pie", 1, 2, 3], ["trail_loaf", 2, 4, 3], ["smoked_fish", 1, 3, 3], ["apple", 2, 5, 3], ["sausage", 1, 3, 2]];
/** Attachments. */
const ATTACHMENT_ROWS = [["scope_x4", 1, 1, 3], ["suppressor", 1, 1, 3], ["extended_mag", 1, 1, 2]];
/** Armour pieces of the lighter sets. */
const LIGHT_ARMOUR = [["field_helmet", 1, 1, 3], ["field_vest", 1, 1, 3], ["field_legs", 1, 1, 3], ["field_boots", 1, 1, 3], ["stealth_helmet", 1, 1, 1.5], ["stealth_vest", 1, 1, 1.5], ["stealth_legs", 1, 1, 1.5], ["stealth_boots", 1, 1, 1.5], ["pilot_helmet", 1, 1, 1.5], ["pilot_vest", 1, 1, 1.5], ["pilot_legs", 1, 1, 1.5], ["pilot_boots", 1, 1, 1.5], ["recon_helmet", 1, 1, 2], ["recon_vest", 1, 1, 2], ["recon_legs", 1, 1, 2], ["recon_boots", 1, 1, 2],
  ["ballistic_vest", 1, 1, 1.5], ["army_helmet", 1, 1, 1.5], ["combat_boots", 1, 1, 1.5]];
/** Armour pieces of the heavy sets. */
const HEAVY_ARMOUR = [["heavy_helmet", 1, 1, 2], ["heavy_vest", 1, 1, 2], ["heavy_legs", 1, 1, 2], ["heavy_boots", 1, 1, 2], ["assault_helmet", 1, 1, 3], ["assault_vest", 1, 1, 3], ["assault_legs", 1, 1, 3], ["assault_boots", 1, 1, 3], ["sapper_helmet", 1, 1, 2], ["sapper_vest", 1, 1, 2], ["sapper_legs", 1, 1, 2], ["sapper_boots", 1, 1, 2]];
/** Blades. */
const BLADE_ROWS = [["combat_knife", 1, 1, 3], ["machete", 1, 1, 2], ["field_spear", 1, 1, 2], ["war_hammer", 1, 1, 1], ["dusk_saber", 1, 1, 1], ["riot_shield", 1, 1, 1.5]];
/** Thrown weapons. */
const THROWN_ROWS = [["frag_grenade", 2, 5, 4], ["smoke_grenade", 1, 3, 3], ["flashbang", 1, 3, 3], ["claymore_mine", 1, 2, 2]];
/** Rarer ammo kinds. */
const SPECIAL_AMMO = [["rnd_explosive", 4, 10, 1.5], ["rnd_ap", 6, 14, 2], ["rnd_shock", 6, 16, 2], ["rnd_frost", 6, 16, 2], ["rnd_thermite", 4, 10, 1.5], ["rnd_hollow", 10, 24, 3], ["rnd_match", 8, 18, 2.5], ["rnd_dragon", 4, 10, 2], ["rnd_flechette", 4, 10, 2], ["rnd_mortar", 2, 5, 2]];
/** Energy guns and cells (weapons/batch5.js). */
const ENERGY_ROWS = [["pulse_pistol", 1, 1, 3], ["arc_rifle", 1, 1, 2.5], ["storm_caster", 1, 1, 2], ["plasma_rifle", 1, 1, 1.5], ["ion_cannon", 1, 1, 1], ["rnd_cell", 20, 48, 4], ["rnd_overcharge", 8, 20, 2], ["rnd_plasma", 4, 10, 2]];
/** Named guns (weapons/legend.js): rare finds. */
const BOW_ROWS = [["hunting_bow", 1, 1, 3], ["longbow", 1, 1, 2], ["repeater_crossbow", 1, 1, 2], ["heavy_crossbow", 1, 1, 1], ["rnd_arrow", 12, 30, 5], ["rnd_fire_arrow", 4, 12, 2], ["rnd_blast_arrow", 3, 8, 1.5], ["rnd_shock_arrow", 4, 12, 2], ["rnd_frost_arrow", 4, 12, 2]];
/** Share of armoury crates and heavy crates that hold bows and arrows. */
const BOW_ARMOURY_CHANCE = 0.3, BOW_HEAVY_CHANCE = 0.15;
const LEGEND_ROWS = [["old_faithful", 1, 1, 3], ["free_lunch", 1, 1, 2.5], ["hellbringer", 1, 1, 2], ["frostbite", 1, 1, 2], ["mercy", 1, 1, 2], ["ember_queen", 1, 1, 1.5], ["stormfront", 1, 1, 1], ["last_word", 1, 1, 1], ["widowmaker", 1, 1, 1], ["ghostline", 1, 1, 0.7], ["dragonsong", 1, 1, 0.5]];
/** Everyday gear. */
const GEAR = [["grapple_hook", 1, 1, 0.6], ["ammo_pouch", 1, 1, 0.8], ["fuel_can", 1, 2, 2], ["torch", 4, 10, 2], ["rope", 2, 5, 2], ["glow_stick", 2, 5, 2], ["trail_loaf", 2, 4, 2]];

/** Tables by name (spread into loot.js TABLES). The key is the `loot` field of the block. */
export const FRONT_TABLES = {
  front_supply: [{rows: LIGHT_AMMO, least: 2, spread: 3}, {rows: MEDICAL, least: 1, spread: 2}, {rows: GEAR, least: 1, spread: 1, chance: 0.5}],
  front_mess: [{rows: FOOD, least: 3, spread: 3}, {rows: MEDICAL, least: 1, spread: 1, chance: 0.7}, {rows: LIGHT_AMMO, least: 1, spread: 1, chance: 0.5}],
  front_cache: [{rows: SIDEARMS, least: 1, spread: 1}, {rows: LIGHT_AMMO, least: 2, spread: 2}, {rows: MEDICAL, least: 1, spread: 1, chance: 0.6}, {rows: ATTACHMENT_ROWS, least: 1, spread: 1, chance: 0.15}, {rows: BLADE_ROWS, least: 1, spread: 1, chance: 0.3}, {rows: THROWN_ROWS, least: 1, spread: 1, chance: 0.5}, {rows: GEAR, least: 1, spread: 1, chance: 0.4}],
  front_armoury: [{rows: LEGEND_ROWS, least: 1, spread: 0, chance: 0.05}, {rows: ENERGY_ROWS, least: 1, spread: 1, chance: 0.2}, {rows: BOW_ROWS, least: 1, spread: 2, chance: BOW_ARMOURY_CHANCE}, {rows: MAIN_GUNS, least: 1, spread: 2}, {rows: ALL_AMMO, least: 3, spread: 3}, {rows: SPECIAL_AMMO, least: 1, spread: 2, chance: 0.5}, {rows: THROWN_ROWS, least: 1, spread: 2, chance: 0.6}, {rows: ATTACHMENT_ROWS, least: 1, spread: 1, chance: 0.4}, {rows: LIGHT_ARMOUR, least: 1, spread: 1, chance: 0.6}, {rows: MEDICAL, least: 1, spread: 1, chance: 0.5}],
  front_heavy: [{rows: LEGEND_ROWS, least: 1, spread: 0, chance: 0.1}, {rows: ENERGY_ROWS, least: 1, spread: 1, chance: 0.35}, {rows: BOW_ROWS, least: 1, spread: 2, chance: BOW_HEAVY_CHANCE}, {rows: HEAVY_GUNS, least: 1, spread: 1}, {rows: HEAVY_AMMO, least: 3, spread: 3}, {rows: SPECIAL_AMMO, least: 1, spread: 1, chance: 0.4}, {rows: THROWN_ROWS, least: 1, spread: 2, chance: 0.6}, {rows: HEAVY_ARMOUR, least: 1, spread: 1, chance: 0.5}, {rows: ATTACHMENT_ROWS, least: 1, spread: 1, chance: 0.5}, {rows: MEDICAL, least: 1, spread: 1, chance: 0.5}],
  front_officer: [{rows: LEGEND_ROWS, least: 1, spread: 0, chance: 0.2}, {rows: [...SIDEARMS.slice(0, 4), ["suppressed_smg", 1, 1, 1.5]], least: 1, spread: 1}, {rows: [["armoury_key", 1, 1, 1]], least: 1, spread: 0}, {rows: MEDICAL, least: 1, spread: 2}, {rows: LIGHT_AMMO, least: 1, spread: 2}, {rows: LIGHT_ARMOUR.filter(r => r[0].startsWith("recon")), least: 1, spread: 1, chance: 0.5}],
};

/** Every row of every front table, as one flat array (for a quick look at what the front can hand out). */
export const FRONT_LOOT = Object.values(FRONT_TABLES).flat().flatMap(roll => roll.rows);
