/**
 * Loot tables of the military places, in the format of loot.js (`{rows, least, spread, chance}`; a row is [item key, min, max, weight]).
 * Tiers by how hard the place is to find and take: checkpoint (a few rounds and a bandage), gun shop (one gun, matching ammo), police
 * station (sidearms, shells, bandages, a vest), army camp (rifles, heavy gear, explosives). Everything needs bullets, so ammo is in every table.
 */

/** Everyday finds in a footlocker or a glovebox. */
const FIELD = [["bandage", 1, 3, 5], ["rnd_light", 6, 14, 5], ["trail_loaf", 2, 4, 3], ["torch", 3, 8, 3], ["fuel_can", 1, 1, 1.5], ["rope", 2, 5, 2], ["glow_stick", 2, 4, 2]];
/** Small ammo for the basic guns. */
const SMALL_AMMO = [["rnd_light", 10, 24, 6], ["rnd_heavy", 6, 12, 3], ["rnd_shell", 4, 8, 3], ["rnd_rifle", 8, 16, 2]];
/** Ammo of every kind, for armoury crates. */
const ALL_AMMO = [["rnd_light", 16, 36, 4], ["rnd_heavy", 8, 18, 3], ["rnd_rifle", 12, 30, 4], ["rnd_long", 5, 12, 2], ["rnd_shell", 6, 12, 3], ["rnd_slug", 4, 8, 1.5],
  ["rnd_fire", 6, 14, 1.5], ["rnd_pierce", 6, 14, 1.5], ["rnd_flare", 2, 4, 1.5], ["rnd_grenade", 2, 6, 1.5], ["rnd_rocket", 1, 3, 1]];
/** Small guns (sidearms). */
const SIDEARMS = [["pocket_pistol", 1, 1, 5], ["marshal_revolver", 1, 1, 2.5], ["flare_pistol", 1, 1, 1.5]];
/** Shoulder guns. */
const LONG_GUNS = [["scatter_gun", 1, 1, 4], ["ranger_rifle", 1, 1, 3], ["buzz_smg", 1, 1, 2]];
/** Heavy guns: only in the army camp. */
const HEAVY_GUNS = [["longeye_sniper", 1, 1, 2], ["thump_launcher", 1, 1, 1.5], ["rocket_tube", 1, 1, 1], ["hornet_gun", 1, 1, 0.8]];
/** Medicine and armour. */
const MEDICAL = [["bandage", 2, 5, 5], ["medkit", 1, 2, 2]];
const ARMOUR = [["ballistic_vest", 1, 1, 2], ["army_helmet", 1, 1, 2], ["combat_boots", 1, 1, 2]];
/** Tools and explosives of an army depot. */
const DEPOT = [["fuel_can", 1, 3, 4], ["tank_shell", 2, 6, 3], ["powder_shell", 3, 8, 2], ["rope", 3, 6, 2], ["iron_ingot", 3, 8, 3], ["coal", 6, 14, 3], ["torch", 6, 12, 2]];
/** Papers and keys of an office desk. */
const DESK = [["armoury_key", 1, 1, 1], ["map_scrap", 1, 1, 1], ["gnome_coin", 2, 6, 4], ["glow_dust", 1, 3, 1], ["bandage", 1, 2, 2]];

/** Tables by name (spread into loot.js TABLES). The key is the `loot` field of the block. */
export const MILITARY_TABLES = {
  footlocker: [{rows: FIELD, least: 2, spread: 3}, {rows: MEDICAL, least: 1, spread: 1, chance: 0.5}],
  glovebox: [{rows: FIELD, least: 1, spread: 2}, {rows: SMALL_AMMO, least: 1, spread: 1, chance: 0.5}],
  ammo: [{rows: SMALL_AMMO, least: 2, spread: 3}, {rows: ALL_AMMO, least: 1, spread: 2, chance: 0.5}],
  gun_rack: [{rows: [...SIDEARMS, ...LONG_GUNS], least: 1, spread: 2}, {rows: SMALL_AMMO, least: 1, spread: 2}],
  shop: [{rows: [...SIDEARMS, ...LONG_GUNS], least: 1, spread: 2}, {rows: SMALL_AMMO, least: 2, spread: 3}, {rows: MEDICAL, least: 1, spread: 1, chance: 0.4}],
  police: [{rows: [...SIDEARMS, ["scatter_gun", 1, 1, 2]], least: 1, spread: 1}, {rows: SMALL_AMMO, least: 2, spread: 2}, {rows: [...MEDICAL, ["ballistic_vest", 1, 1, 1], ["army_helmet", 1, 1, 1]], least: 1, spread: 2}, {rows: DESK, least: 1, spread: 1, chance: 0.4}],
  desk: [{rows: DESK, least: 1, spread: 2}],
  keybox: [{rows: [["armoury_key", 1, 1, 1]], least: 1, spread: 0}, {rows: DESK, least: 1, spread: 1}], // the officer's locker: always holds the key to the armoury crates
  armoury: [{rows: [...LONG_GUNS, ...HEAVY_GUNS], least: 1, spread: 2}, {rows: ALL_AMMO, least: 3, spread: 3}, {rows: [...MEDICAL, ...ARMOUR], least: 1, spread: 2, chance: 0.7}],
  depot: [{rows: DEPOT, least: 3, spread: 3}, {rows: ALL_AMMO, least: 1, spread: 2, chance: 0.6}, {rows: HEAVY_GUNS, least: 1, spread: 1, chance: 0.25}],
};
