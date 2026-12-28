/**
 * Ranged weapons and their ammunition: ammo, bows, guns, thrown weapons and bombs.
 * Bows and guns deal `dmg` of the weapon plus `dmg` of the loaded ammo (see AMMO_DMG in kit.js for the balance rule).
 * Optional fields beyond SCHEMA.md: `count` on a gun (pellets per shot); `debuff` on any weapon.
 */
import {make, stationFor} from "./kit.js";

const W = "tag:wood";

/** Ammo row: [key, name, tier, ammo type, palette, desc, projectile key, ingredients, number made, station, extra fields]. */
const AMMO_ROWS = [
  // ---- arrows
  ["wood_arrow", "Wood Arrow", 0, "arrow", "hazel", "Flint head, feather tail", "bolt_wood", {[W]: 1, flint: 1}, 10, "workbench", {dmg: 3, kb: 1}],
  ["ferrite_arrow", "Ferrite Arrow", 1, "arrow", "ferrite", "Hits like it means it", "arrow_ferrite", {ferrite_bar: 1, [W]: 2}, 25, "anvil", {dmg: 5, kb: 2}],
  ["flame_arrow", "Flame Arrow", 1, "arrow", "fire", "Lights what it lands on", "arrow_flame", {wood_arrow: 25, torch: 1}, 25, "workbench", {dmg: 5, kb: 1}],
  ["frost_arrow", "Frost Arrow", 1, "arrow", "frost", "Slows with a chill", "arrow_frost", {wood_arrow: 25, frostbell: 1}, 25, "alchemy", {dmg: 5, kb: 1}],
  ["gloom_arrow", "Gloom Arrow", 2, "arrow", "gloom", "Bends toward warm things", "arrow_gloom", {gloomite_bar: 1, [W]: 2}, 25, "anvil", {dmg: 8, kb: 2}],
  ["comet_arrow", "Comet Arrow", 3, "arrow", "comet", "Streaks and pierces", "arrow_comet", {cometite_bar: 1, [W]: 2}, 25, "anvil", {dmg: 11, kb: 2}],
  ["hive_arrow", "Honey Arrow", 4, "arrow", "hive", "Sticky and a little poisonous", "arrow_hive", {hivesteel_bar: 1, larva_silk: 2}, 25, "anvil", {dmg: 14, kb: 2}],
  ["rime_arrow", "Rime Arrow", 5, "arrow", "rime", "Punches through frozen things", "arrow_rime", {rimesteel_bar: 1, rime_shard: 1}, 25, "anvil", {dmg: 17, kb: 2}],
  ["cog_arrow", "Cog Arrow", 6, "arrow", "cog", "Pops on impact", "arrow_cog", {cogmetal_bar: 1, gunpowder: 2}, 25, "cogwright", {dmg: 21, kb: 3}],
  ["ember_arrow", "Ember Arrow", 7, "arrow", "ember", "Burns and bursts", "arrow_ember", {emberite_bar: 1, warden_ember: 1}, 25, "ember_forge", {dmg: 26, kb: 3}],
  ["void_arrow", "Void Arrow", 8, "arrow", "void", "Goes where you meant", "arrow_void", {nullstone_bar: 1, void_heart: 1}, 25, "ember_forge", {dmg: 32, kb: 3}],
  // ---- bullets
  ["flint_pellet", "Flint Pellet", 0, "bullet", "flint", "Cheap, loud, effective at close range", "bullet_flint", {flint: 1, gunpowder: 1}, 20, "workbench", {dmg: 3, kb: 1}],
  ["ferrite_shot", "Ferrite Shot", 1, "bullet", "ferrite", "A small grey weight", "bullet_ferrite", {ferrite_bar: 1, gunpowder: 2}, 25, "anvil", {dmg: 5, kb: 2}],
  ["gloom_shot", "Gloom Shot", 2, "bullet", "gloom", "Fast and quiet", "bullet_gloom", {gloomite_bar: 1, gunpowder: 2}, 25, "anvil", {dmg: 8, kb: 2}],
  ["comet_round", "Comet Round", 3, "bullet", "comet", "Curves a little toward trouble", "bullet_comet", {cometite_bar: 1, gunpowder: 2}, 25, "anvil", {dmg: 11, kb: 2}],
  ["blast_round", "Blast Round", 3, "bullet", "fire", "Bursts on impact", "bullet_blast", {flint_pellet: 25, gunpowder: 6}, 25, "anvil", {dmg: 11, kb: 4}],
  ["honey_round", "Honey Round", 4, "bullet", "hive", "Gums up what it hits", "bullet_hive", {hivesteel_bar: 1, larva_silk: 2}, 25, "anvil", {dmg: 14, kb: 2}],
  ["rime_round", "Rime Round", 5, "bullet", "rime", "Cold to the core", "bullet_rime", {rimesteel_bar: 1, rime_shard: 1}, 25, "anvil", {dmg: 17, kb: 2}],
  ["cog_round", "Cog Round", 6, "bullet", "cog", "Goes through two of them", "bullet_cog", {cogmetal_bar: 1, scrap_gear: 2}, 25, "cogwright", {dmg: 21, kb: 3}],
  ["ember_round", "Ember Round", 7, "bullet", "ember", "Leaves them smoking", "bullet_ember", {emberite_bar: 1, cinder_horn: 1}, 25, "ember_forge", {dmg: 26, kb: 3}],
  ["void_round", "Void Round", 8, "bullet", "void", "Nothing in the way", "bullet_void", {nullstone_bar: 1, void_heart: 1}, 25, "ember_forge", {dmg: 32, kb: 3}],
].map(([key, name, tier, ammo, m, desc, proj, ing, n, station, stats]) =>
  make("ammo", key, name, tier, desc, {m, art: ammo, ammo, proj, ...stats}, [station, ing, n]));

/** Bow row: [key, name, tier, palette, desc, stats, ingredients, station]. */
const bows = [
  ["hazel_bow", "Hazel Bow", 1, "hazel", "Springy and forgiving", {dmg: 6, speed: 26, vel: 520, count: 1, spread: 2}, {[W]: 10, silk: 3}, "workbench"],
  ["spindle_bow", "Spindle Bow", 1, "wood_spindle", "Quick draw, light pull", {dmg: 5, speed: 18, vel: 560, count: 1, spread: 3}, {spindlewood: 12, silk: 3}, "workbench"],
  ["silvane_longbow", "Silvane Longbow", 1, "silvane", "Slow to draw, long to fly", {dmg: 8, speed: 32, vel: 720, count: 1, spread: 0}, {silvane_bar: 9, silk: 4}],
  ["aurel_recurve", "Aurel Recurve", 1, "aurel", "A golden curve with a snap", {dmg: 7, speed: 22, vel: 620, count: 1, spread: 1}, {aurel_bar: 8, silk: 4}],
  ["gloom_bow", "Gloom Bow", 2, "gloom", "The string hums at night", {dmg: 14, speed: 24, vel: 680, count: 1, spread: 1}, {gloomite_bar: 8, vigil_lens: 2, silk: 4}],
  ["twinstring", "Twinstring", 2, "gloom", "Two arrows for the price of one", {dmg: 11, speed: 28, vel: 640, count: 2, spread: 6}, {gloomite_bar: 8, skulker_bone: 6, silk: 4}],
  ["cometbow", "Cometbow", 3, "comet", "Arrows leave a bright scar", {dmg: 22, speed: 24, vel: 760, count: 1, spread: 1}, {cometite_bar: 8, wyrm_chitin: 2, silk: 4}],
  ["skyfall_bow", "Skyfall Bow", 3, "comet", "Three at once, like a meteor shower", {dmg: 18, speed: 30, vel: 700, count: 3, spread: 14}, {cometite_bar: 10, finch_feather: 12, silk: 4}],
  ["hivesteel_bow", "Hivesteel Bow", 4, "hive", "Strung with queen's silk", {dmg: 32, speed: 24, vel: 800, count: 1, spread: 1}, {hivesteel_bar: 8, royal_jelly: 2, larva_silk: 4}],
  ["swarmstring", "Swarmstring", 4, "hive", "Arrows buzz in a bunch", {dmg: 26, speed: 30, vel: 740, count: 3, spread: 12}, {hivesteel_bar: 10, drone_wing: 8, larva_silk: 4}],
  ["rimesteel_bow", "Rimesteel Bow", 5, "rime", "Stiff with cold", {dmg: 43, speed: 24, vel: 860, count: 1, spread: 1}, {rimesteel_bar: 8, frost_core: 2, silk: 4}],
  ["frostfan", "Frostfan", 5, "rime", "A fan of frozen arrows", {dmg: 36, speed: 30, vel: 800, count: 3, spread: 16}, {rimesteel_bar: 10, rime_shard: 8, silk: 4}],
  ["cogstring", "Cogstring", 6, "cog", "Reloads itself, nearly", {dmg: 52, speed: 16, vel: 900, count: 1, spread: 2}, {cogmetal_bar: 10, master_cog: 2, silk: 4}],
  ["cinderflight", "Cinderflight", 7, "ember", "Arrows rain down on fire", {dmg: 62, speed: 30, vel: 860, count: 3, spread: 12}, {emberite_bar: 10, warden_ember: 2, cinder_horn: 4}],
  ["emberstring", "Emberstring", 7, "ember", "Draws heat from the air", {dmg: 72, speed: 24, vel: 940, count: 1, spread: 1}, {emberite_bar: 10, warden_ember: 2}],
  ["void_longbow", "Void Longbow", 8, "void", "The arrow is gone before you let go", {dmg: 98, speed: 24, vel: 1100, count: 1, spread: 0}, {nullstone_bar: 10, void_heart: 3, silk: 4}],
  ["eclipse_bow", "Eclipse Bow", 8, "void", "Five arrows in a crescent", {dmg: 86, speed: 34, vel: 980, count: 5, spread: 20}, {nullstone_bar: 12, void_heart: 4}],
].map(([key, name, tier, m, desc, stats, ing, station]) =>
  make("bow", key, name, tier, desc, {m, ammo: "arrow", ...stats}, [station ?? stationFor(tier), ing]));

/** Gun row: same layout as bows. `auto` guns fire while the button is held; `count` is pellets per shot. */
const guns = [
  ["flintlock", "Flintlock Pistol", 1, "ferrite", "One shot, then you pray", {dmg: 6, speed: 34, vel: 700, spread: 3, auto: false}, {ferrite_bar: 8, [W]: 4, flint: 2}],
  ["dusk_pistol", "Dusk Pistol", 2, "gloom", "Quick on the draw", {dmg: 15, speed: 20, vel: 800, spread: 2, auto: false}, {gloomite_bar: 8, vigil_lens: 2, gunpowder: 4}],
  ["blunderbuss", "Blunderbuss", 2, "ferrite", "Aim at the general area", {dmg: 9, speed: 44, vel: 700, spread: 14, auto: false, count: 5}, {gloomite_bar: 6, ferrite_bar: 6, gunpowder: 6}],
  ["cometlance_rifle", "Cometlance Rifle", 3, "comet", "Long barrel, short temper", {dmg: 24, speed: 36, vel: 1100, spread: 0, auto: false}, {cometite_bar: 8, wyrm_chitin: 2, gunpowder: 6}],
  ["chitin_repeater", "Chitin Repeater", 3, "chitin", "Rattles when it fires", {dmg: 17, speed: 18, vel: 860, spread: 4, auto: true}, {wyrm_chitin: 8, gloomite_bar: 4, gunpowder: 6}],
  ["hornet_smg", "Hornet SMG", 4, "hive", "Sounds like a swarm", {dmg: 28, speed: 16, vel: 900, spread: 5, auto: true}, {hivesteel_bar: 8, drone_wing: 6, gunpowder: 8}],
  ["queens_scatter", "Queen's Scatter", 4, "hive", "Leaves a pattern in the wall", {dmg: 22, speed: 46, vel: 780, spread: 16, auto: false, count: 6}, {hivesteel_bar: 10, guard_plate: 6, gunpowder: 8}],
  ["rime_carbine", "Rime Carbine", 5, "rime", "Frost on the barrel", {dmg: 40, speed: 24, vel: 1000, spread: 1, auto: false}, {rimesteel_bar: 8, frost_core: 2, gunpowder: 8}],
  ["icicle_scatter", "Icicle Scatter", 5, "rime", "A cold handful of splinters", {dmg: 32, speed: 44, vel: 820, spread: 14, auto: false, count: 5}, {rimesteel_bar: 10, rime_shard: 8, gunpowder: 8}],
  ["rivet_gun", "Rivet Gun", 6, "cog", "Nails what it hits", {dmg: 56, speed: 22, vel: 1100, spread: 2, auto: true}, {cogmetal_bar: 10, master_cog: 2, scrap_gear: 6}],
  ["ember_revolver", "Ember Revolver", 7, "ember", "Six chances, none cold", {dmg: 72, speed: 24, vel: 1200, spread: 1, auto: false}, {emberite_bar: 10, warden_ember: 2, gunpowder: 10}],
  ["magma_shotgun", "Magma Shotgun", 7, "ember", "Hot lead, all at once", {dmg: 54, speed: 46, vel: 900, spread: 14, auto: false, count: 6}, {emberite_bar: 12, magma_scale: 8, gunpowder: 10}],
  ["null_rifle", "Null Rifle", 8, "void", "Silent and absolute", {dmg: 98, speed: 30, vel: 1400, spread: 0, auto: false}, {nullstone_bar: 10, void_heart: 3, gunpowder: 10}],
  ["void_repeater", "Void Repeater", 8, "void", "A stream with no end", {dmg: 88, speed: 14, vel: 1200, spread: 4, auto: true}, {nullstone_bar: 12, void_heart: 4, gunpowder: 10}],
].map(([key, name, tier, m, desc, stats, ing, station]) =>
  make("gun", key, name, tier, desc, {m, ammo: "bullet", ...stats}, [station ?? stationFor(tier), ing]));

/** Thrown row: [key, name, tier, palette, desc, stats incl. proj, ingredients, number made]. Consumed one per throw. */
const thrown = [
  ["flint_knives", "Flint Knives", 1, "flint", "Cheap and sharp enough", {dmg: 8, speed: 16, proj: "knife", vel: 600, count: 1}, {flint: 2, [W]: 1}, 15, "workbench"],
  ["ferrite_javelins", "Ferrite Javelins", 1, "ferrite", "Heavy throw, solid hit", {dmg: 12, speed: 30, proj: "javelin_ferrite", vel: 700, count: 1}, {ferrite_bar: 1, [W]: 1}, 8, "anvil"],
  ["duskstars", "Duskstars", 2, "gloom", "Pass through two, then rest", {dmg: 21, speed: 14, proj: "star_gloom", vel: 640, count: 1}, {gloomite_bar: 1}, 20, "anvil"],
  ["comet_javelins", "Comet Javelins", 3, "comet", "Burst where they land", {dmg: 34, speed: 28, proj: "javelin_comet", vel: 760, count: 1}, {cometite_bar: 1, gunpowder: 1}, 8, "anvil"],
  ["stinger_darts", "Stinger Darts", 4, "hive", "Poisoned and fast", {dmg: 44, speed: 14, proj: "dart_stinger", vel: 700, count: 1, debuff: {key: "poisoned", chance: 0.4, duration: 4}}, {hivesteel_bar: 1, drone_wing: 1}, 20, "anvil"],
  ["icicle_darts", "Icicle Darts", 5, "rime", "Cold on arrival", {dmg: 58, speed: 14, proj: "dart_icicle", vel: 760, count: 1}, {rimesteel_bar: 1, rime_shard: 1}, 20, "anvil"],
  ["sawstars", "Sawstars", 6, "cog", "Bounce around until they find someone", {dmg: 76, speed: 14, proj: "star_cog", vel: 700, count: 1}, {cogmetal_bar: 1, scrap_gear: 1}, 20, "cogwright"],
  ["magma_knives", "Magma Knives", 7, "ember", "Land hot, burst hotter", {dmg: 96, speed: 14, proj: "knife_magma", vel: 760, count: 1}, {emberite_bar: 1, magma_scale: 1}, 20, "ember_forge"],
  ["void_shards", "Void Shards", 8, "void", "Seek, find, stay", {dmg: 124, speed: 14, proj: "shard_void", vel: 800, count: 1}, {nullstone_bar: 1, void_heart: 1}, 20, "ember_forge"],
].map(([key, name, tier, m, desc, stats, ing, n, station]) => make("thrown", key, name, tier, desc, {m, ...stats}, [station, ing, n]));

/** Bomb row: [key, name, tier, palette, desc, stats, ingredients, number made, station]. */
const bombs = [
  ["bomb", "Powder Bomb", 0, "dark", "Light the fuse, count to three, run", {dmg: 40, radius: 3, fuse: 2.5, tileDamage: true, proj: "bomb"}, {gunpowder: 4, silk: 1}, 3, "workbench"],
  ["sticky_bomb", "Sticky Bomb", 1, "gel", "Clings to the first thing it meets", {dmg: 60, radius: 3, fuse: 3, tileDamage: false, proj: "bomb_sticky"}, {bomb: 3, dew_gel: 3}, 3, "workbench"],
  ["dynamite", "Dynamite", 2, "blood", "A very large hole, on demand", {dmg: 120, radius: 6, fuse: 3.5, tileDamage: true, proj: "bomb_dynamite"}, {gunpowder: 10, cloth: 1, gloomite_bar: 1}, 2, "anvil"],
  ["comet_bomb", "Comet Bomb", 3, "comet", "Leaves a crater and a spark show", {dmg: 130, radius: 5, fuse: 2.5, tileDamage: true, proj: "bomb_comet"}, {bomb: 3, cometite_bar: 1}, 3, "anvil"],
  ["honey_bomb", "Honey Bomb", 4, "hive", "Slows everything in the blast", {dmg: 150, radius: 5, fuse: 2.5, tileDamage: false, proj: "bomb_honey"}, {sticky_bomb: 3, royal_jelly: 1}, 3, "anvil"],
  ["frost_bomb", "Frost Bomb", 5, "rime", "A snowstorm in a ball", {dmg: 180, radius: 5, fuse: 2.5, tileDamage: false, proj: "bomb_frost"}, {bomb: 3, frost_core: 1}, 3, "anvil"],
  ["ember_bomb", "Ember Bomb", 7, "ember", "Blast, then flames for company", {dmg: 260, radius: 6, fuse: 2.5, tileDamage: true, proj: "bomb_ember"}, {bomb: 3, warden_ember: 1}, 3, "ember_forge"],
  ["void_bomb", "Void Bomb", 8, "void", "Pulls everything in, then lets go", {dmg: 360, radius: 7, fuse: 2.5, tileDamage: true, proj: "bomb_void"}, {bomb: 3, void_heart: 1}, 3, "ember_forge"],
].map(([key, name, tier, m, desc, stats, ing, n, station]) => make("bomb", key, name, tier, desc, {m, art: "bomb", ...stats}, [station, ing, n]));

export const RANGED = [...AMMO_ROWS, ...bows, ...guns, ...thrown, ...bombs];
