/**
 * Boss gear and event gear: one unique weapon and one unique accessory per boss (no recipe: they come from the boss and its bag),
 * plus craftable gear from the Gloam Moon and Gremlin Raid events (made from the materials those events drop).
 */
import {make} from "./kit.js";

const W = "tag:wood";

/** One unique weapon per boss, in the boss's theme. Dropped by the boss or found in its treasure bag. */
const bossWeapons = [
  make("staff", "gaze_staff", "Searchlight Staff", 2, "A beam that never blinks", {m: "gold", dmg: 23, speed: 22, mana: 8, proj: "beam_shot", vel: 900, count: 1, spread: 0, kb: 1, rare: 1}),
  make("spinner", "wyrmcoil", "Wyrmcoil", 3, "A coil of wyrm bone, still restless", {m: "chitin", dmg: 35, range: 240, life: 7, speed: 20, kb: 4, proj: "top_wyrm", rare: 1}),
  make("summon", "hive_sceptre", "Hive Sceptre", 4, "The queen's staff. The bees still listen", {m: "hive", art: "summon", dmg: 48, mana: 14, minion: "honeybee", slots: 1, duration: 0, rare: 1}),
  make("sword", "frostheart_cleaver", "Frostheart Cleaver", 5, "Carved from a colossus, and it knows", {m: "rime", dmg: 62, speed: 30, kb: 10, size: 42, crit: 4, proj: {key: "icicle", vel: 380, count: 3}, art: "broadsword", rare: 1}),
  make("gun", "cogwork_repeater", "Cogwork Repeater", 6, "The foreman's own rivet gun", {m: "cog", dmg: 50, speed: 14, vel: 1100, spread: 3, auto: true, ammo: "bullet", rare: 1}),
  make("boomerang", "warden_chakram", "Warden's Chakram", 7, "Burns on the way out and the way back", {m: "ember", dmg: 100, speed: 22, kb: 4, range: 300, proj: "chakram_ember", rare: 1}),
  make("tome", "eclipse_tome", "Eclipse Tome", 8, "Three black suns per page", {m: "void", dmg: 132, speed: 26, mana: 16, proj: "void_orb", vel: 480, count: 3, spread: 18, kb: 4, rare: 1}),
];

/** One unique accessory per boss. */
const bossAccessories = [
  make("accessory", "watchers_monocle", "Watcher's Monocle", 2, "Never blinks, never misses", {m: "gold", art: "amulet", effects: {crit: 6, nightVision: true}, slotGroup: "lens", rare: 1}),
  make("accessory", "tremor_belt", "Tremor Belt", 3, "Makes the ground feel small", {m: "chitin", art: "charm", effects: {knockbackImmune: true, mine: 0.2, defense: 2}, rare: 1}),
  make("accessory", "queens_favor", "Queen's Favor", 4, "Royal jelly keeps you going", {m: "hive", art: "amulet", effects: {regenHp: 2, minions: 1, immune: ["honey_stuck"]}, slotGroup: "regen", rare: 1}),
  make("accessory", "frozen_heart", "Frozen Heart", 5, "Colder than the cold around it", {m: "rime", art: "amulet", effects: {thorns: 0.3, immune: ["chilled", "frostbite"], defense: 3}, rare: 1}),
  make("accessory", "foremans_heart", "Foreman's Heart", 6, "A tireless little engine", {m: "cog", art: "amulet", effects: {atkSpeed: 0.12, ammoSave: 0.2, moveSpeed: 0.1}, rare: 1}),
  make("accessory", "warden_signet", "Warden's Signet", 7, "The seal of the Cinderdeep", {m: "ember", art: "ring", effects: {lavaTime: 30, immune: ["burning"], dmgAll: 0.08}, rare: 1}),
  make("accessory", "hollow_regalia", "Hollow Regalia", 8, "Wear it, and the crown notices", {m: "void", art: "crown", effects: {dmgAll: 0.1, crit: 8, lifeSteal: 0.04}, rare: 1}),
];

/** Gloam Moon and Gremlin Raid gear. */
const eventGear = [
  make("bow", "moonhowl_bow", "Moonhowl Bow", 3, "Two arrows with a howl", {m: "gloom", dmg: 22, speed: 22, vel: 760, count: 2, spread: 8, ammo: "arrow", rare: 1}, ["anvil", {howler_fang: 10, gloam_shard: 8, cometite_bar: 4, silk: 4}]),
  make("staff", "veilwitch_staff", "Veilwitch Staff", 3, "Twin orbs, a witch's trick", {m: "night", dmg: 32, speed: 24, mana: 9, proj: "gloom_orb", vel: 440, count: 2, spread: 12, kb: 2, rare: 1}, ["arcane", {witch_veil: 4, gloam_shard: 8, cometite_bar: 4}]),
  make("sword", "gremlin_wrench", "Gremlin Wrench", 3, "Fixes things by hitting them", {m: "ferrite", dmg: 31, speed: 28, kb: 8, size: 30, crit: 4, rare: 1}, ["anvil", {scrap_gear: 12, ferrite_bar: 6}]),
  make("staff", "warlock_rod", "Warlock Rod", 3, "Chalk rune on the tip", {m: "fire", dmg: 34, speed: 24, mana: 9, proj: "ember", vel: 520, count: 1, spread: 0, kb: 2, rare: 1}, ["arcane", {warlock_rune: 6, cometite_bar: 5, [W]: 4}]),
  make("bomb", "sapper_charges", "Sapper Charges", 3, "Short fuse, no regrets", {m: "dark", art: "bomb", dmg: 110, radius: 4, fuse: 1.5, tileDamage: true, proj: "bomb_dynamite", rare: 1}, ["anvil", {scrap_gear: 4, gremlin_fuse: 4, gunpowder: 6}, 3]),
];

/** Vault-only magic book (FOUND in vault chests, no recipe). */
const vaultGear = [
  make("tome", "ledger_of_ruin", "Ledger of Ruin", 2, "Every page lists a name. Most are crossed out", {m: "night", dmg: 23, speed: 24, mana: 8, proj: "gloom_orb", vel: 440, count: 2, spread: 14, kb: 2, rare: 1}),
];

export const UNIQUE = [...bossWeapons, ...bossAccessories, ...eventGear, ...vaultGear];

/** Boss unique items by boss key, used by the loot tables. */
export const BOSS_UNIQUE = {
  vigil: ["gaze_staff", "watchers_monocle"],
  tunnelmaw: ["wyrmcoil", "tremor_belt"],
  amberwing: ["hive_sceptre", "queens_favor"],
  rimeheart: ["frostheart_cleaver", "frozen_heart"],
  gearwright: ["cogwork_repeater", "foremans_heart"],
  pyrrhos: ["warden_chakram", "warden_signet"],
  sovereign: ["eclipse_tome", "hollow_regalia"],
};
