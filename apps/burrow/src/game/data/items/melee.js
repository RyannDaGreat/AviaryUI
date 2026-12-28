/**
 * Melee weapons: swords, spears, spinners (yo-yo tops on a tether) and boomerangs.
 * Optional fields beyond SCHEMA.md: `debuff: {key, chance, duration}` (applied to the enemy hit) and `lifeSteal` (fraction of damage dealt returned as health).
 */
import {make, stationFor} from "./kit.js";

const W = "tag:wood";

/** Sword row: [key, name, tier, palette, desc, stats, craft ingredients, station override]. */
const SWORD_ROWS = [
  // ---- T1: five grades of the first metals
  ["hazel_blade", "Hazel Blade", 1, "hazel", "Whittled in a minute", {dmg: 8, speed: 25, kb: 3, size: 20, crit: 4}, {[W]: 10}, "workbench"],
  ["copper_sword", "Copper Shortsword", 1, "copper", "Short and shiny", {dmg: 9, speed: 22, kb: 3, size: 22, crit: 4}, {copper_bar: 8}, "workbench"],
  ["ferrite_sabre", "Ferrite Sabre", 1, "ferrite", "Plain steel's cousin", {dmg: 11, speed: 24, kb: 4, size: 26, crit: 4}, {ferrite_bar: 9}],
  ["thorn_saber", "Thorn Saber", 1, "moss", "Every cut leaves a thorn in the wound", {dmg: 10, speed: 22, kb: 3, size: 26, crit: 4, debuff: {key: "bleeding", chance: 0.3, duration: 4}}, {thistle_burr: 12, ferrite_bar: 6}],
  ["sunblade", "Sunpetal Edge", 1, "sun", "Throws a spark of noon", {dmg: 9, speed: 26, kb: 3, size: 26, crit: 4, proj: {key: "spark_homing", vel: 320, count: 1}}, {sunpetal: 8, aurel_bar: 4}],
  ["silvane_rapier", "Silvane Rapier", 1, "silvane", "Fast, thin and fond of weak spots", {dmg: 10, speed: 16, kb: 2, size: 28, crit: 14}, {silvane_bar: 9}],
  ["aurel_claymore", "Aurel Claymore", 1, "aurel", "Slow, heavy, golden", {dmg: 14, speed: 34, kb: 8, size: 36, crit: 2, art: "broadsword"}, {aurel_bar: 12}],
  // ---- T2
  ["gloom_blade", "Gloom Blade", 2, "gloom", "Leaves a dark smear in the air", {dmg: 22, speed: 24, kb: 5, size: 28, crit: 5}, {gloomite_bar: 8, vigil_lens: 2}],
  ["nightfang", "Nightfang", 2, "gloom", "Bites back what it takes", {dmg: 20, speed: 13, kb: 1, size: 18, crit: 12, lifeSteal: 0.05, art: "dagger"}, {gloomite_bar: 6, drip_fang: 6, moth_dust: 10}],
  ["skulker_saber", "Skulker Saber", 2, "bone", "Bone-white, bone-sharp", {dmg: 21, speed: 20, kb: 3, size: 28, crit: 8, debuff: {key: "bleeding", chance: 0.35, duration: 4}}, {skulker_bone: 10, gloomite_bar: 5}],
  ["veilcleaver", "Veilcleaver", 2, "gloom", "Tears a hole in whatever is in front", {dmg: 24, speed: 36, kb: 9, size: 40, crit: 3, art: "broadsword"}, {gloomite_bar: 12, cairn_core: 3}],
  // ---- T3
  ["cometblade", "Cometblade", 3, "comet", "Flings a shard of sky each swing", {dmg: 33, speed: 22, kb: 5, size: 30, crit: 6, proj: {key: "comet_shard", vel: 420, count: 1}}, {cometite_bar: 8, wyrm_chitin: 2}],
  ["chitin_falchion", "Chitin Falchion", 3, "chitin", "Curved like a wyrm's tooth", {dmg: 31, speed: 26, kb: 5, size: 30, crit: 8, debuff: {key: "bleeding", chance: 0.4, duration: 5}}, {wyrm_chitin: 8, gloomite_bar: 4}],
  ["wyrmfang", "Wyrmfang", 3, "chitin", "Sized for something much bigger", {dmg: 35, speed: 32, kb: 8, size: 36, crit: 4, art: "broadsword"}, {wyrm_chitin: 10, cometite_bar: 6}],
  ["gloamblade", "Gloamblade", 3, "gloom", "Cut from a violet night", {dmg: 34, speed: 24, kb: 5, size: 32, crit: 6, proj: {key: "gloam_wave", vel: 300, count: 1}, rare: 1}, {gloam_shard: 12, cometite_bar: 6}],
  // ---- T4
  ["hivesteel_sword", "Hivesteel Sword", 4, "hive", "Sweet-smelling steel", {dmg: 45, speed: 23, kb: 5, size: 32, crit: 6}, {hivesteel_bar: 8, royal_jelly: 2}],
  ["stingerblade", "Stingerblade", 4, "hive", "A blade with a sting in its tail", {dmg: 43, speed: 17, kb: 2, size: 26, crit: 10, debuff: {key: "poisoned", chance: 0.5, duration: 5}, art: "dagger"}, {hivesteel_bar: 6, drone_wing: 6, larva_silk: 6}],
  ["waxbreaker", "Waxbreaker", 4, "hive", "Cracks hives and heads", {dmg: 50, speed: 36, kb: 10, size: 42, crit: 2, art: "broadsword"}, {hivesteel_bar: 12, guard_plate: 8}],
  // ---- T5
  ["rimesteel_longsword", "Rimesteel Longsword", 5, "rime", "Frost clings to the edge", {dmg: 60, speed: 24, kb: 6, size: 36, crit: 6, debuff: {key: "chilled", chance: 0.35, duration: 3}}, {rimesteel_bar: 8, frost_core: 2}],
  ["frostbite_dirk", "Frostbite Dirk", 5, "rime", "A short, cold stab", {dmg: 57, speed: 14, kb: 1, size: 24, crit: 14, debuff: {key: "frostbite", chance: 0.3, duration: 4}, art: "dagger"}, {rimesteel_bar: 6, rime_shard: 8}],
  ["glacier_blade", "Glacier Greatsword", 5, "rime", "Calves an iceberg off every swing", {dmg: 64, speed: 36, kb: 11, size: 44, crit: 2, proj: {key: "icicle", vel: 360, count: 2}, art: "broadsword"}, {rimesteel_bar: 12, rime_shard: 10, frost_core: 3}],
  // ---- T6
  ["cogblade", "Cogblade", 6, "cog", "Ticks as it cuts", {dmg: 76, speed: 22, kb: 6, size: 36, crit: 6}, {cogmetal_bar: 8, master_cog: 2}],
  ["sawtooth", "Sawtooth", 6, "cog", "Fast, loud, ragged", {dmg: 72, speed: 12, kb: 1, size: 30, crit: 6, debuff: {key: "bleeding", chance: 0.5, duration: 5}}, {cogmetal_bar: 10, scrap_gear: 10, master_cog: 1}],
  ["piston_cleaver", "Piston Cleaver", 6, "cog", "Steam punches it forward", {dmg: 82, speed: 38, kb: 12, size: 44, crit: 3, art: "broadsword"}, {cogmetal_bar: 14, master_cog: 3, ferrite_bar: 8}],
  // ---- T7
  ["emberblade", "Emberblade", 7, "ember", "Flings a lick of flame", {dmg: 98, speed: 22, kb: 6, size: 38, crit: 6, proj: {key: "ember", vel: 360, count: 1}}, {emberite_bar: 8, warden_ember: 2}],
  ["cinder_katana", "Cinder Katana", 7, "ember", "Cuts, then it smoulders", {dmg: 94, speed: 15, kb: 2, size: 36, crit: 16, debuff: {key: "burning", chance: 0.4, duration: 4}}, {emberite_bar: 10, cinder_horn: 6}],
  ["magma_cleaver", "Magma Cleaver", 7, "ember", "Throws a wall of molten rock", {dmg: 104, speed: 38, kb: 12, size: 46, crit: 3, proj: {key: "magma_wave", vel: 280, count: 1}, art: "broadsword"}, {emberite_bar: 14, magma_scale: 10, warden_ember: 3}],
  // ---- T8
  ["nullblade", "Nullblade", 8, "void", "The edge is where the light stops", {dmg: 128, speed: 22, kb: 6, size: 40, crit: 8}, {nullstone_bar: 8, void_heart: 2}],
  ["voidrazor", "Voidrazor", 8, "void", "Drinks a little of everything it cuts", {dmg: 122, speed: 12, kb: 1, size: 28, crit: 16, lifeSteal: 0.06, art: "dagger"}, {nullstone_bar: 8, void_heart: 3, wraith_wisp: 6}],
  ["eventide", "Eventide", 8, "void", "Closes the day with one swing", {dmg: 138, speed: 34, kb: 10, size: 48, crit: 4, proj: {key: "void_wave", vel: 340, count: 1}, art: "broadsword"}, {nullstone_bar: 14, void_heart: 5}],
];

const swords = SWORD_ROWS.map(([key, name, tier, m, desc, stats, ing, station]) =>
  make("sword", key, name, tier, desc, {m, ...stats}, [station ?? stationFor(tier), ing]));

/** Spear row: [key, name, tier, palette, desc, stats, ingredients]. */
const spears = [
  ["hazel_pike", "Hazel Pike", 1, "hazel", "A pointy stick with ambition", {dmg: 8, speed: 28, kb: 4, reach: 64, crit: 3}, {[W]: 12, flint: 4}, "workbench"],
  ["ferrite_spear", "Ferrite Spear", 1, "ferrite", "Reach beats everything at first", {dmg: 11, speed: 26, kb: 4, reach: 72, crit: 4}, {ferrite_bar: 8, [W]: 4}],
  ["aurel_trident", "Aurel Trident", 1, "aurel", "Three prongs, three chances", {dmg: 13, speed: 28, kb: 5, reach: 80, crit: 4}, {aurel_bar: 8, [W]: 4}],
  ["gloom_lance", "Gloom Lance", 2, "gloom", "Pokes holes in the dark", {dmg: 22, speed: 27, kb: 5, reach: 88, crit: 6}, {gloomite_bar: 8, vigil_lens: 2, [W]: 4}],
  ["comet_pike", "Comet Pike", 3, "comet", "Falls on whatever it points at", {dmg: 34, speed: 26, kb: 5, reach: 96, crit: 6}, {cometite_bar: 8, wyrm_chitin: 2, [W]: 4}],
  ["stinger_pike", "Stinger Pike", 4, "hive", "The wasp's idea of a lance", {dmg: 46, speed: 24, kb: 4, reach: 100, crit: 8, debuff: {key: "poisoned", chance: 0.4, duration: 4}}, {hivesteel_bar: 8, drone_wing: 4, [W]: 4}],
  ["rime_halberd", "Rime Halberd", 5, "rime", "A frozen axe on a long pole", {dmg: 60, speed: 30, kb: 7, reach: 110, crit: 5, debuff: {key: "chilled", chance: 0.35, duration: 3}}, {rimesteel_bar: 10, rime_shard: 5, [W]: 4}],
  ["cog_lance", "Cog Lance", 6, "cog", "Spins up on the thrust", {dmg: 78, speed: 24, kb: 5, reach: 116, crit: 6}, {cogmetal_bar: 10, master_cog: 2, [W]: 4}],
  ["ember_glaive", "Ember Glaive", 7, "ember", "Leaves an orange streak", {dmg: 98, speed: 26, kb: 6, reach: 124, crit: 7, debuff: {key: "burning", chance: 0.35, duration: 4}}, {emberite_bar: 10, warden_ember: 2, [W]: 4}],
  ["voidpiercer", "Voidpiercer", 8, "void", "Goes in far past where it lands", {dmg: 132, speed: 22, kb: 5, reach: 136, crit: 10}, {nullstone_bar: 10, void_heart: 3}],
].map(([key, name, tier, m, desc, stats, ing, station]) => make("spear", key, name, tier, desc, {m, ...stats}, [station ?? stationFor(tier), ing]));

/** Spinner row: [key, name, tier, palette, desc, stats incl. proj, ingredients]. `range` px, `life` seconds. */
const spinners = [
  ["hazel_top", "Hazel Top", 1, "hazel", "A string and a spinning nut", {dmg: 8, range: 150, life: 4, speed: 24, kb: 2, proj: "top_wood"}, {[W]: 10, silk: 4}, "workbench"],
  ["silvane_whirl", "Silvane Whirl", 1, "silvane", "Hums at the end of its line", {dmg: 12, range: 172, life: 5, speed: 22, kb: 2, proj: "top_silvane"}, {silvane_bar: 8, silk: 6}],
  ["dusk_spinner", "Dusk Spinner", 2, "gloom", "Stays out as long as it likes", {dmg: 22, range: 190, life: 6, speed: 22, kb: 3, proj: "top_gloom"}, {gloomite_bar: 8, vigil_lens: 2, silk: 6}],
  ["cometspin", "Cometspin", 3, "comet", "Sparks in a tight orbit", {dmg: 32, range: 210, life: 6, speed: 20, kb: 3, proj: "top_comet"}, {cometite_bar: 8, wyrm_chitin: 2, silk: 6}],
  ["waxwheel", "Waxwheel", 4, "hive", "Leaves a trail of honey", {dmg: 46, range: 220, life: 7, speed: 20, kb: 3, proj: "top_hive"}, {hivesteel_bar: 8, royal_jelly: 2, larva_silk: 6}],
  ["rimeroller", "Rimeroller", 5, "rime", "Chills whatever it brushes", {dmg: 60, range: 236, life: 7, speed: 19, kb: 3, proj: "top_rime"}, {rimesteel_bar: 8, frost_core: 2, silk: 6}],
  ["cogsaw_top", "Cogsaw Top", 6, "cog", "Saw blade in disguise", {dmg: 78, range: 250, life: 8, speed: 18, kb: 3, proj: "top_cog"}, {cogmetal_bar: 10, master_cog: 2, scrap_gear: 6}],
  ["emberwheel", "Emberwheel", 7, "ember", "A burning ring on a chain", {dmg: 98, range: 264, life: 8, speed: 18, kb: 3, proj: "top_ember"}, {emberite_bar: 10, warden_ember: 2, cinder_horn: 4}],
  ["voidtop", "Voidtop", 8, "void", "Orbits nothing at all", {dmg: 130, range: 290, life: 9, speed: 16, kb: 3, proj: "top_void"}, {nullstone_bar: 10, void_heart: 3}],
].map(([key, name, tier, m, desc, stats, ing, station]) => make("spinner", key, name, tier, desc, {m, ...stats}, [station ?? stationFor(tier), ing]));

/** Boomerang row: [key, name, tier, palette, desc, stats incl. proj, ingredients]. */
const boomerangs = [
  ["hazelwing", "Hazelwing", 1, "hazel", "Always comes back, mostly", {dmg: 8, speed: 22, kb: 3, range: 180, proj: "boomerang_wood", art: "boomerang"}, {[W]: 10, flint: 2}, "workbench"],
  ["ferrite_chakram", "Ferrite Chakram", 1, "ferrite", "Slices through more than one", {dmg: 11, speed: 24, kb: 3, range: 200, proj: "chakram_ferrite"}, {ferrite_bar: 10}],
  ["duskrang", "Duskrang", 2, "gloom", "Curves through the dark", {dmg: 22, speed: 22, kb: 3, range: 220, proj: "boomerang_gloom"}, {gloomite_bar: 8, vigil_lens: 2}],
  ["cometrang", "Cometrang", 3, "comet", "Leaves a tail of sparks", {dmg: 33, speed: 21, kb: 3, range: 240, proj: "boomerang_comet"}, {cometite_bar: 8, wyrm_chitin: 2}],
  ["waxrang", "Waxrang", 4, "hive", "Slows what it hits", {dmg: 45, speed: 21, kb: 3, range: 250, proj: "boomerang_hive"}, {hivesteel_bar: 8, royal_jelly: 2}],
  ["icewing", "Icewing", 5, "rime", "Returns colder than it left", {dmg: 60, speed: 20, kb: 3, range: 270, proj: "boomerang_rime"}, {rimesteel_bar: 8, rime_shard: 6}],
  ["cog_chakram", "Cog Chakram", 6, "cog", "Ricochets off walls", {dmg: 78, speed: 20, kb: 3, range: 280, proj: "chakram_cog"}, {cogmetal_bar: 10, master_cog: 2}],
  ["voidwing", "Voidwing", 8, "void", "Passes through all of it", {dmg: 130, speed: 18, kb: 3, range: 320, proj: "boomerang_void"}, {nullstone_bar: 10, void_heart: 3}],
].map(([key, name, tier, m, desc, stats, ing, station]) => make("boomerang", key, name, tier, desc, {m, ...stats}, [station ?? stationFor(tier), ing]));

export const MELEE = [...swords, ...spears, ...spinners, ...boomerangs];
