/**
 * Magic and summons: staffs (swing and cast), tomes (held, cast without a swing), summon staffs and the minions they call.
 * Staffs and tomes are made at the arcane desk (a workbench for the two cheapest wands).
 */
import {make} from "./kit.js";

const W = "tag:wood";
const ARCANE = "arcane";

/** Staff row: [key, name, tier, palette, desc, stats incl. proj, ingredients, station]. */
const staffs = [
  // ---- T1: two cheap wands and the six gem staffs, one projectile behaviour each
  ["spark_wand", "Spark Wand", 1, "glow", "Fast and weak, never runs dry", {dmg: 8, speed: 18, mana: 3, proj: "spark", vel: 600, count: 1, spread: 2, kb: 1}, {[W]: 8, glow_dust: 4}, "workbench"],
  ["firefly_wand", "Firefly Wand", 1, "sun", "The sparks find their own way", {dmg: 9, speed: 24, mana: 4, proj: "spark_homing", vel: 380, count: 1, spread: 0, kb: 1}, {[W]: 8, gnat_lantern: 3, glow_dust: 4}, "workbench"],
  ["amethyst_staff", "Amethyst Staff", 1, "gloom", "A reliable purple bolt", {dmg: 9, speed: 26, mana: 4, proj: "bolt_amethyst", vel: 520, count: 1, spread: 0, kb: 2}, {[W]: 8, amethyst_gem: 8}, ARCANE],
  ["topaz_staff", "Topaz Staff", 1, "gold", "Bolts that bounce off the walls", {dmg: 10, speed: 24, mana: 5, proj: "bolt_topaz", vel: 500, count: 1, spread: 0, kb: 2}, {[W]: 8, topaz_gem: 8}, ARCANE],
  ["sapphire_staff", "Sapphire Staff", 1, "comet", "Shoots a cold blue bolt", {dmg: 10, speed: 26, mana: 5, proj: "bolt_sapphire", vel: 520, count: 1, spread: 0, kb: 2}, {[W]: 8, sapphire_gem: 8}, ARCANE],
  ["emerald_staff", "Emerald Staff", 1, "leaf", "Bolts that lean toward the target", {dmg: 11, speed: 24, mana: 5, proj: "bolt_emerald", vel: 460, count: 1, spread: 0, kb: 2}, {[W]: 8, emerald_gem: 8}, ARCANE],
  ["ruby_staff", "Ruby Staff", 1, "blood", "Small blast on every hit", {dmg: 13, speed: 28, mana: 7, proj: "bolt_ruby", vel: 480, count: 1, spread: 0, kb: 3}, {[W]: 8, ruby_gem: 8}, ARCANE],
  ["diamond_staff", "Diamond Staff", 1, "silvane", "Pierces three targets", {dmg: 14, speed: 30, mana: 8, proj: "bolt_diamond", vel: 560, count: 1, spread: 0, kb: 2}, {[W]: 8, diamond_gem: 8, silvane_bar: 4}, ARCANE],
  // ---- T2
  ["gloom_staff", "Gloom Staff", 2, "gloom", "Orbs that hunt in the dark", {dmg: 22, speed: 24, mana: 8, proj: "gloom_orb", vel: 420, count: 1, spread: 0, kb: 3}, {gloomite_bar: 8, vigil_lens: 2, [W]: 6}, ARCANE],
  ["veilstorm", "Veilstorm Staff", 2, "night", "A crackle of violet lightning", {dmg: 20, speed: 20, mana: 7, proj: "bolt_veil", vel: 700, count: 1, spread: 3, kb: 2}, {gloomite_bar: 6, storm_scale: 8, [W]: 6}, ARCANE],
  // ---- T3
  ["cometcaller", "Cometcaller", 3, "comet", "Calls two stars from the sky", {dmg: 33, speed: 30, mana: 10, proj: "comet_fall", vel: 500, count: 2, spread: 30, kb: 4}, {cometite_bar: 8, wyrm_chitin: 2, [W]: 6}, ARCANE],
  ["wyrmspit_staff", "Wyrmspit Staff", 3, "chitin", "Leaves acid pools behind", {dmg: 31, speed: 26, mana: 9, proj: "acid_glob", vel: 440, count: 1, spread: 2, kb: 2}, {wyrm_chitin: 8, gloomite_bar: 4, [W]: 6}, ARCANE],
  // ---- T4
  ["waxwand", "Waxwand", 4, "hive", "Bolts of honey that slow the target", {dmg: 45, speed: 24, mana: 10, proj: "honey_bolt", vel: 480, count: 1, spread: 0, kb: 3}, {hivesteel_bar: 8, royal_jelly: 2, [W]: 6}, ARCANE],
  ["stingercaller", "Stingercaller", 4, "hive", "Rapid stingers, short range", {dmg: 42, speed: 12, mana: 5, proj: "stinger_p", vel: 640, count: 1, spread: 8, kb: 1}, {hivesteel_bar: 8, drone_wing: 6, [W]: 6}, ARCANE],
  // ---- T5
  ["rimecaller", "Rimecaller", 5, "rime", "A fan of icicles", {dmg: 56, speed: 26, mana: 12, proj: "icicle", vel: 560, count: 3, spread: 14, kb: 3}, {rimesteel_bar: 8, frost_core: 2, rime_shard: 6}, ARCANE],
  // ---- T6
  ["arcgear_staff", "Arcgear Staff", 6, "cog", "Lightning that passes through", {dmg: 76, speed: 26, mana: 13, proj: "arc_bolt", vel: 760, count: 1, spread: 0, kb: 3}, {cogmetal_bar: 10, master_cog: 2, scrap_gear: 6}, ARCANE],
  ["gearspark_wand", "Gearspark Wand", 6, "cog", "A busy little cog that bites", {dmg: 72, speed: 12, mana: 5, proj: "spark_cog", vel: 700, count: 1, spread: 4, kb: 1}, {cogmetal_bar: 8, master_cog: 1, scrap_gear: 6}, ARCANE],
  // ---- T7
  ["cinderstaff", "Cinderstaff", 7, "ember", "A fireball that wants a crowd", {dmg: 98, speed: 28, mana: 15, proj: "fireball", vel: 520, count: 1, spread: 0, kb: 4}, {emberite_bar: 10, warden_ember: 2, cinder_horn: 4}, ARCANE],
  ["pyrestaff", "Pyrestaff", 7, "ember", "Three embers, three directions", {dmg: 94, speed: 18, mana: 10, proj: "ember", vel: 560, count: 3, spread: 16, kb: 2}, {emberite_bar: 10, magma_scale: 6, wraith_wisp: 4}, ARCANE],
  // ---- T8
  ["voidcaller", "Voidcaller", 8, "void", "Black orbs that follow you home", {dmg: 130, speed: 28, mana: 16, proj: "void_orb", vel: 440, count: 1, spread: 0, kb: 4}, {nullstone_bar: 10, void_heart: 3}, ARCANE],
  ["starfall_staff", "Starfall Staff", 8, "void", "The night sky lets go of three stars", {dmg: 120, speed: 22, mana: 12, proj: "star_fall", vel: 520, count: 3, spread: 24, kb: 3}, {nullstone_bar: 10, void_heart: 3, comet_arrow: 10}, ARCANE],
].map(([key, name, tier, m, desc, stats, ing, station]) => make("staff", key, name, tier, desc, {m, ...stats}, [station, ing]));

/** Tome row: same layout as staffs. A tome is held open and casts without a swing. */
const tomes = [
  ["spark_primer", "Primer of Sparks", 1, "sun", "First page: do not point it at yourself", {dmg: 9, speed: 20, mana: 3, proj: "spark", vel: 560, count: 2, spread: 10, kb: 1}, {cloth: 4, glow_dust: 6, moonbloom: 2}],
  ["frostleaf_tome", "Frostleaf Tome", 1, "frost", "Pages that crackle with rime", {dmg: 11, speed: 26, mana: 5, proj: "bolt_sapphire", vel: 520, count: 1, spread: 0, kb: 2}, {cloth: 4, frostbell: 4, silvane_bar: 4}],
  ["gloom_codex", "Gloom Codex", 2, "gloom", "Reads you back", {dmg: 22, speed: 24, mana: 8, proj: "gloom_orb", vel: 420, count: 1, spread: 0, kb: 3}, {gloomite_bar: 6, vigil_lens: 2, cloth: 4}],
  ["starbound_tome", "Starbound Tome", 3, "comet", "Three stars per page turn", {dmg: 32, speed: 28, mana: 10, proj: "star", vel: 560, count: 3, spread: 20, kb: 2}, {cometite_bar: 6, wyrm_chitin: 2, cloth: 4}],
  ["hive_grimoire", "Hive Grimoire", 4, "hive", "The binding drips", {dmg: 44, speed: 26, mana: 11, proj: "honey_bolt", vel: 480, count: 2, spread: 10, kb: 3}, {hivesteel_bar: 6, royal_jelly: 2, cloth: 4}],
  ["frostbound_tome", "Frostbound Tome", 5, "rime", "Do not read near a window", {dmg: 60, speed: 28, mana: 12, proj: "icicle", vel: 580, count: 3, spread: 12, kb: 3}, {rimesteel_bar: 6, frost_core: 2, cloth: 4}],
  ["cogitation_tome", "Cogitation Tome", 6, "cog", "Pages made of tiny gears", {dmg: 76, speed: 26, mana: 13, proj: "arc_bolt", vel: 760, count: 1, spread: 0, kb: 3}, {cogmetal_bar: 6, master_cog: 2, cloth: 4}],
  ["pyre_codex", "Pyre Codex", 7, "ember", "Turns its own pages", {dmg: 100, speed: 28, mana: 15, proj: "fireball", vel: 520, count: 1, spread: 0, kb: 4}, {emberite_bar: 6, warden_ember: 2, cloth: 4}],
].map(([key, name, tier, m, desc, stats, ing]) => make("tome", key, name, tier, desc, {m, ...stats}, [ARCANE, ing]));

/**
 * Minion table. `behavior`: fly_follow (hovers near the player and dives at enemies), ground_follow (walks and jumps after enemies),
 * orbit (circles the player and hits what it touches), turret (stays where it was placed, shoots `projectile` within `range`).
 * `art` is a creature art key from SCHEMA.md; `c` recolours it. `range` is px.
 */
export const MINIONS = {
  dewpal: {key: "dewpal", name: "Dewpal", dmg: 9, hp: 20, speed: 140, art: "dewjelly", c: ["#7ad4ff", "#3a9ad8", "#c0ecff"], behavior: "ground_follow", range: 120},
  finch: {key: "finch", name: "Finch", dmg: 10, hp: 20, speed: 220, art: "cloud_finch", c: ["#e8f0ff", "#9aaac4", "#ffffff"], behavior: "fly_follow", range: 220},
  gloomwisp: {key: "gloomwisp", name: "Gloomwisp", dmg: 22, hp: 30, speed: 200, art: "grave_mote", c: ["#9a63d9", "#6c4a9a", "#c49cf0"], behavior: "orbit", range: 90},
  lens_turret: {key: "lens_turret", name: "Lens Idol", dmg: 22, hp: 60, speed: 0, art: "eyelet", c: ["#ffe890", "#c8742a", "#fffbe0"], behavior: "turret", range: 260, projectile: "spark_homing"},
  wyrmling: {key: "wyrmling", name: "Wyrmling", dmg: 33, hp: 60, speed: 170, art: "larva", c: ["#8a6a3a", "#5a4224", "#b89258"], behavior: "ground_follow", range: 140},
  cometling: {key: "cometling", name: "Cometling", dmg: 32, hp: 50, speed: 230, art: "gem_sprite", c: ["#6fe0ff", "#3aa6c8", "#b8f2ff"], behavior: "fly_follow", range: 300, projectile: "star"},
  honeybee: {key: "honeybee", name: "Honeybee", dmg: 44, hp: 60, speed: 260, art: "drone", c: ["#f4d878", "#b8861a", "#fff0b0"], behavior: "fly_follow", range: 260},
  waxnest: {key: "waxnest", name: "Waxnest", dmg: 45, hp: 120, speed: 0, art: "hive_guard", c: ["#d49a28", "#97650f", "#efbf55"], behavior: "turret", range: 280, projectile: "stinger_p"},
  frostling: {key: "frostling", name: "Frostling", dmg: 58, hp: 80, speed: 240, art: "rime_wisp", c: ["#8fe3f5", "#477f96", "#d0f6ff"], behavior: "orbit", range: 110, projectile: "icicle"},
  gear_drone: {key: "gear_drone", name: "Gear Drone", dmg: 74, hp: 90, speed: 280, art: "glow_fly", c: ["#e6b25c", "#a8832e", "#f6d18c"], behavior: "fly_follow", range: 320, projectile: "bullet_cog"},
  cinder_pet: {key: "cinder_pet", name: "Cinder Pet", dmg: 96, hp: 100, speed: 280, art: "cinder_imp", c: ["#ff7a3a", "#a8402a", "#ffb070"], behavior: "fly_follow", range: 340, projectile: "fireball"},
  void_eye: {key: "void_eye", name: "Void Eye", dmg: 128, hp: 120, speed: 300, art: "eyelet", c: ["#b8aef0", "#2c2a44", "#e8e0ff"], behavior: "orbit", range: 140, projectile: "void_orb"},
};

/** Summon row: [key, name, tier, palette, desc, minion, dmg, mana, ingredients, extra stats]. Turrets last `duration` seconds; the rest stay until dismissed. */
const summons = [
  ["dew_sprig", "Dewdrop Sprig", 1, "gel", "Plant it and a jelly pops out", "dewpal", 9, 10, {dew_gel: 12, [W]: 6}, {}, "workbench"],
  ["finch_whistle", "Finch Whistle", 1, "silvane", "One note, one friend", "finch", 10, 10, {finch_feather: 10, silvane_bar: 6}, {}, "workbench"],
  ["wisp_lantern", "Wisp Lantern", 2, "gloom", "The flame follows you home", "gloomwisp", 22, 12, {gloomite_bar: 8, grave_dust: 10, glass: 4}, {}],
  ["lens_idol", "Lens Idol", 2, "gold", "Plant it, it keeps watch", "lens_turret", 22, 14, {vigil_lens: 6, gloomite_bar: 4}, {duration: 90}],
  ["wyrm_egg", "Wyrm Egg", 3, "chitin", "Warm. Do not drop", "wyrmling", 33, 14, {wyrm_chitin: 8, comet_arrow: 1}, {}],
  ["comet_charm", "Comet Charm", 3, "comet", "A small star on a string", "cometling", 32, 14, {cometite_bar: 8, silk: 4, wyrm_chitin: 1}, {}],
  ["waxnest_stake", "Waxnest Stake", 4, "hive", "Plant it and the guards come", "waxnest", 45, 18, {hivesteel_bar: 8, guard_plate: 8, royal_jelly: 1}, {duration: 90}],
  ["rime_chime", "Rime Chime", 5, "rime", "The ring calls a frost sprite", "frostling", 58, 16, {rimesteel_bar: 8, frost_core: 2, rime_shard: 6}, {}],
  ["gear_remote", "Gear Remote", 6, "cog", "Press the button, a drone wakes", "gear_drone", 74, 18, {cogmetal_bar: 10, master_cog: 2, scrap_gear: 8}, {}],
  ["imp_brand", "Cinder Brand", 7, "ember", "Burns the name of an imp into the air", "cinder_pet", 96, 20, {emberite_bar: 10, warden_ember: 2, cinder_horn: 6}, {}],
  ["void_gaze", "Void Gaze", 8, "void", "An eye opens beside you", "void_eye", 128, 22, {nullstone_bar: 10, void_heart: 3}, {}],
].map(([key, name, tier, m, desc, minion, dmg, mana, ing, extra, station]) =>
  make("summon", key, name, tier, desc, {m, art: "summon", dmg, mana, minion, slots: 1, duration: 0, ...extra}, [station ?? ARCANE, ing]));

export const MAGIC = [...staffs, ...tomes, ...summons];
