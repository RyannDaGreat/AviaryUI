/**
 * Projectile table (player, minion, enemy and boss shots). Fields are listed in SCHEMA.md; the behaviours used here:
 *
 *   normal     flies along its velocity, pulled down by `grav`, dies on a tile unless `bounce` > 0 or `tileCollide` is false; `pierce` hits before it ends.
 *   boomerang  flies out to the item's `range`, slows, comes back to the owner and ends there (or after `life`). Turns back early on a tile.
 *   spinner    a top on a tether: follows the cursor within the item's `range` for the item's `life`, hits everything it touches (`pierce` 99), ignores tiles.
 *   lingering  stays where it lands for `life` seconds and damages overlapping targets every `hitEvery` seconds (acid pools, sunsap puddles).
 *   laser      an instant beam from the shooter along the aim direction for `length` px, visible for `life` seconds, hits everything on the line.
 *   wave       travels along the ground surface in its direction (a shockwave), hits what stands on it; the player jumps over it.
 *   orbit      circles its owner at `radius` px and `orbitSpeed` rad/s for `life` seconds, hits what it touches (boss ring motes, ice shards).
 *   falling    spawns above the aim point (`spawnHeight` px up) and falls with `grav`; used for sky stars, comets, rain and judgement swords.
 *
 * Fields beyond SCHEMA.md: `hitEvery` (lingering), `length` (laser), `radius` and `orbitSpeed` (orbit), `spawnHeight` (falling), `ground` (wave),
 * `hook` (grappling hook heads: reach and speed come from the item), `leaves` (projectile key spawned where it ends: a pool). `debuff.chance` is 0..1, `duration` seconds.
 */
import {PAL} from "./items/kit.js";

/** Defaults per behaviour; each entry below overrides what differs. */
const BASE = {
  normal: {w: 8, h: 8, grav: 0, drag: 0, life: 2, pierce: 1, bounce: 0, tileCollide: true, homing: 0, spin: 0, rotate: "velocity"},
  boomerang: {w: 14, h: 14, grav: 0, drag: 0, life: 3, pierce: 99, bounce: 0, tileCollide: true, homing: 0, spin: 18, rotate: "spin"},
  spinner: {w: 16, h: 16, grav: 0, drag: 0, life: 5, pierce: 99, bounce: 0, tileCollide: false, homing: 0, spin: 20, rotate: "spin"},
  lingering: {w: 28, h: 12, grav: 0, drag: 0, life: 4, pierce: 99, bounce: 0, tileCollide: false, homing: 0, spin: 0, rotate: "none", hitEvery: 0.5},
  laser: {w: 6, h: 6, grav: 0, drag: 0, life: 0.15, pierce: 99, bounce: 0, tileCollide: false, homing: 0, spin: 0, rotate: "velocity", length: 480},
  wave: {w: 14, h: 22, grav: 0, drag: 0, life: 2.5, pierce: 99, bounce: 0, tileCollide: false, homing: 0, spin: 0, rotate: "none", ground: true},
  orbit: {w: 10, h: 10, grav: 0, drag: 0, life: 8, pierce: 99, bounce: 0, tileCollide: false, homing: 0, spin: 6, rotate: "spin", radius: 64, orbitSpeed: 2.5},
  falling: {w: 10, h: 10, grav: 900, drag: 0, life: 3, pierce: 1, bounce: 0, tileCollide: true, homing: 0, spin: 4, rotate: "velocity", spawnHeight: 360},
};

/** Build a projectile from a behaviour, sprite art key, palette and overrides. */
const P = (behavior, art, c, o = {}) => ({behavior, ...BASE[behavior], art, c, ...o});

/** Explosion record: radius in tiles, damage multiplier of the projectile's damage, whether it digs, knockback. */
const boom = (radius, dmg = 1, tiles = false, kb = 5) => ({radius, dmg, tiles, kb});
/** Debuff record. */
const hit = (key, chance, duration) => ({key, chance, duration});
const trail = (color, rate = 30) => ({color, rate});

const FIRE = PAL.fire;
const ICE = PAL.frost;

export const PROJECTILES = {
  // ---- arrows (player). Light gravity, point along their velocity.
  arrow: P("normal", "arrow", PAL.hazel, {w: 10, h: 4, grav: 300, life: 3, sound: "bow", hitSound: "arrow_hit"}),
  bolt_wood: P("normal", "arrow", PAL.hazel, {w: 10, h: 4, grav: 300, life: 3, sound: "bow"}),
  arrow_ferrite: P("normal", "arrow", PAL.ferrite, {w: 10, h: 4, grav: 260, life: 3, pierce: 2, sound: "bow"}),
  arrow_flame: P("normal", "arrow", FIRE, {w: 10, h: 4, grav: 260, life: 3, light: [0.9, 0.5, 0.15], trail: trail("#ff9a3a"), debuff: hit("burning", 0.6, 3), sound: "bow"}),
  arrow_frost: P("normal", "arrow", ICE, {w: 10, h: 4, grav: 260, life: 3, trail: trail("#d8f8ff"), debuff: hit("chilled", 0.5, 3), sound: "bow"}),
  arrow_gloom: P("normal", "arrow", PAL.gloom, {w: 10, h: 4, grav: 120, life: 3, homing: 2, trail: trail("#9a63d9"), sound: "bow"}),
  arrow_comet: P("normal", "arrow", PAL.comet, {w: 12, h: 4, grav: 100, life: 3, pierce: 3, light: [0.2, 0.6, 0.8], trail: trail("#6fe0ff"), sound: "bow"}),
  arrow_hive: P("normal", "arrow", PAL.hive, {w: 10, h: 4, grav: 220, life: 3, debuff: hit("poisoned", 0.4, 4), sound: "bow"}),
  arrow_rime: P("normal", "arrow", PAL.rime, {w: 12, h: 4, grav: 200, life: 3, pierce: 3, trail: trail("#d0f6ff"), debuff: hit("chilled", 0.4, 3), sound: "bow"}),
  arrow_cog: P("normal", "arrow", PAL.cog, {w: 12, h: 4, grav: 160, life: 3, explode: boom(2, 0.5), sound: "bow"}),
  arrow_ember: P("normal", "arrow", PAL.ember, {w: 12, h: 4, grav: 160, life: 3, light: [0.9, 0.4, 0.1], trail: trail("#ff7a3a"), explode: boom(2.5, 0.6), debuff: hit("burning", 0.5, 4), sound: "bow"}),
  arrow_void: P("normal", "arrow", PAL.void, {w: 12, h: 4, life: 3, pierce: 4, homing: 6, trail: trail("#b8aef0"), sound: "bow"}),

  // ---- bullets (player). Fast, no gravity.
  bullet: P("normal", "bullet", PAL.ferrite, {w: 6, h: 6, life: 1.5, sound: "gun", hitSound: "bullet_hit"}),
  bullet_flint: P("normal", "bullet", PAL.flint, {w: 6, h: 6, life: 1.2, sound: "gun"}),
  bullet_ferrite: P("normal", "bullet", PAL.ferrite, {w: 6, h: 6, life: 1.5, sound: "gun"}),
  bullet_gloom: P("normal", "bullet", PAL.gloom, {w: 6, h: 6, life: 1.5, pierce: 2, sound: "gun"}),
  bullet_comet: P("normal", "bullet", PAL.comet, {w: 6, h: 6, life: 1.5, homing: 1.5, trail: trail("#6fe0ff"), sound: "gun"}),
  bullet_blast: P("normal", "bullet", FIRE, {w: 8, h: 8, life: 1.5, explode: boom(2, 0.8, false, 6), sound: "gun"}),
  bullet_hive: P("normal", "bullet", PAL.hive, {w: 6, h: 6, life: 1.5, debuff: hit("honey_stuck", 0.4, 3), sound: "gun"}),
  bullet_rime: P("normal", "bullet", PAL.rime, {w: 6, h: 6, life: 1.5, trail: trail("#d0f6ff"), debuff: hit("chilled", 0.4, 3), sound: "gun"}),
  bullet_cog: P("normal", "bullet", PAL.cog, {w: 6, h: 6, life: 1.5, pierce: 2, sound: "gun"}),
  bullet_ember: P("normal", "bullet", PAL.ember, {w: 6, h: 6, life: 1.5, light: [0.8, 0.35, 0.1], trail: trail("#ff7a3a"), debuff: hit("burning", 0.5, 4), sound: "gun"}),
  bullet_void: P("normal", "bullet", PAL.void, {w: 6, h: 6, life: 1.8, pierce: 3, homing: 4, trail: trail("#b8aef0"), sound: "gun"}),

  // ---- thrown weapons
  knife: P("normal", "thrown", PAL.flint, {w: 10, h: 10, grav: 700, life: 2, spin: 14, rotate: "spin"}),
  javelin_ferrite: P("normal", "arrow", PAL.ferrite, {w: 14, h: 5, grav: 500, life: 2.5, pierce: 2}),
  star_gloom: P("normal", "star", PAL.gloom, {w: 10, h: 10, life: 2, pierce: 2, spin: 20, rotate: "spin"}),
  javelin_comet: P("normal", "arrow", PAL.comet, {w: 14, h: 5, grav: 400, life: 2.5, explode: boom(2, 0.7), trail: trail("#6fe0ff")}),
  dart_stinger: P("normal", "arrow", PAL.hive, {w: 8, h: 4, grav: 200, life: 2, debuff: hit("poisoned", 0.4, 4)}),
  dart_icicle: P("normal", "shard", ICE, {w: 8, h: 8, grav: 150, life: 2, pierce: 2, debuff: hit("chilled", 0.4, 3)}),
  star_cog: P("normal", "star", PAL.cog, {w: 12, h: 12, life: 4, pierce: 3, bounce: 0.9, spin: 22, rotate: "spin"}),
  knife_magma: P("normal", "thrown", PAL.ember, {w: 10, h: 10, grav: 500, life: 2, spin: 14, rotate: "spin", explode: boom(2, 0.7), debuff: hit("burning", 0.5, 3), light: [0.7, 0.3, 0.1]}),
  shard_void: P("normal", "shard", PAL.void, {w: 8, h: 8, life: 3, pierce: 2, homing: 5, trail: trail("#b8aef0")}),

  // ---- bombs (thrown, bounce a little, blow up when the fuse ends; the item gives radius and damage)
  bomb: P("normal", "bomb", PAL.dark, {w: 10, h: 10, grav: 700, bounce: 0.4, drag: 0.3, life: 2.5, spin: 8, rotate: "spin", explode: boom(3, 1, true, 8), sound: "fuse"}),
  bomb_sticky: P("normal", "bomb", PAL.gel, {w: 10, h: 10, grav: 700, bounce: 0, drag: 1, life: 3, explode: boom(3, 1, false, 8), sound: "fuse"}),
  bomb_dynamite: P("normal", "bomb", PAL.blood, {w: 8, h: 18, grav: 700, bounce: 0.2, drag: 0.4, life: 3.5, spin: 6, rotate: "spin", explode: boom(6, 1, true, 10), sound: "fuse"}),
  bomb_comet: P("normal", "bomb", PAL.comet, {w: 10, h: 10, grav: 700, bounce: 0.4, life: 2.5, light: [0.2, 0.5, 0.7], explode: boom(5, 1, true, 8), trail: trail("#6fe0ff"), sound: "fuse"}),
  bomb_honey: P("normal", "bomb", PAL.hive, {w: 10, h: 10, grav: 700, bounce: 0, drag: 1, life: 2.5, explode: boom(5, 1, false, 4), debuff: hit("honey_stuck", 1, 4), sound: "fuse"}),
  bomb_frost: P("normal", "bomb", ICE, {w: 10, h: 10, grav: 700, bounce: 0.3, life: 2.5, explode: boom(5, 1, false, 6), debuff: hit("frostbite", 0.8, 4), sound: "fuse"}),
  bomb_ember: P("normal", "bomb", PAL.ember, {w: 10, h: 10, grav: 700, bounce: 0.4, life: 2.5, light: [0.9, 0.4, 0.1], explode: boom(6, 1, true, 10), debuff: hit("burning", 1, 5), sound: "fuse"}),
  bomb_void: P("normal", "bomb", PAL.void, {w: 10, h: 10, grav: 500, bounce: 0.4, life: 2.5, light: [0.3, 0.2, 0.5], explode: boom(7, 1, true, -12), sound: "fuse"}),

  // ---- magic bolts and staffs
  spark: P("normal", "orb", PAL.sun, {w: 6, h: 6, life: 1.4, light: [0.8, 0.7, 0.3], trail: trail("#ffe890", 20), sound: "magic", hitSound: "magic_hit"}),
  spark_homing: P("normal", "orb", PAL.sun, {w: 6, h: 6, life: 2.2, homing: 4, light: [0.8, 0.7, 0.3], trail: trail("#ffe890", 24), sound: "magic"}),
  bolt_amethyst: P("normal", "orb", PAL.gloom, {w: 8, h: 8, life: 2, light: [0.4, 0.15, 0.6], trail: trail("#b06cf0"), sound: "magic"}),
  bolt_topaz: P("normal", "orb", PAL.gold, {w: 8, h: 8, life: 3, bounce: 0.9, light: [0.6, 0.5, 0.1], trail: trail("#f0c040"), sound: "magic"}),
  bolt_sapphire: P("normal", "orb", PAL.comet, {w: 8, h: 8, life: 2, light: [0.1, 0.3, 0.6], trail: trail("#4a8cf0"), debuff: hit("chilled", 0.25, 2), sound: "magic"}),
  bolt_emerald: P("normal", "orb", PAL.leaf, {w: 8, h: 8, life: 2.4, homing: 2, light: [0.1, 0.5, 0.2], trail: trail("#40d070"), sound: "magic"}),
  bolt_ruby: P("normal", "orb", PAL.blood, {w: 8, h: 8, life: 2, light: [0.6, 0.1, 0.1], trail: trail("#e8424a"), explode: boom(1.5, 0.6), sound: "magic"}),
  bolt_diamond: P("normal", "orb", PAL.silvane, {w: 8, h: 8, life: 2, pierce: 3, light: [0.5, 0.55, 0.6], trail: trail("#e8f8ff"), sound: "magic"}),
  gloom_orb: P("normal", "orb", PAL.gloom, {w: 10, h: 10, life: 3, homing: 2.5, light: [0.4, 0.15, 0.6], trail: trail("#9a63d9"), sound: "magic"}),
  bolt_veil: P("laser", "orb", PAL.night, {w: 5, h: 5, length: 520, life: 0.12, light: [0.5, 0.3, 0.8], sound: "zap"}),
  comet_fall: P("falling", "star", PAL.comet, {w: 12, h: 12, grav: 1200, life: 2, light: [0.2, 0.6, 0.8], trail: trail("#6fe0ff"), explode: boom(1.5, 0.6), sound: "magic"}),
  acid_glob: P("normal", "orb", PAL.moss, {w: 10, h: 10, grav: 500, life: 2.5, leaves: "acid_pool", trail: trail("#a8c45a", 18), explode: boom(0.5, 0.2), sound: "spit"}),
  acid_pool: P("lingering", "orb", PAL.moss, {w: 28, h: 10, life: 3, hitEvery: 0.4, debuff: hit("poisoned", 0.5, 3)}),
  honey_bolt: P("normal", "orb", PAL.hive, {w: 9, h: 9, life: 2.2, debuff: hit("honey_stuck", 0.35, 3), trail: trail("#f6d27a", 18), sound: "magic"}),
  stinger_p: P("normal", "arrow", PAL.hive, {w: 8, h: 3, life: 1.2, debuff: hit("poisoned", 0.25, 3), sound: "magic"}),
  icicle: P("normal", "shard", ICE, {w: 8, h: 14, grav: 120, life: 2.5, pierce: 2, trail: trail("#d8f8ff", 18), debuff: hit("chilled", 0.3, 3), sound: "ice", hitSound: "ice_hit"}),
  arc_bolt: P("normal", "orb", PAL.cog, {w: 8, h: 8, life: 1.6, pierce: 99, light: [0.7, 0.55, 0.2], trail: trail("#f6d18c", 26), sound: "zap"}),
  spark_cog: P("normal", "orb", PAL.cog, {w: 6, h: 6, life: 1.4, bounce: 0.6, light: [0.6, 0.45, 0.15], sound: "magic"}),
  fireball: P("normal", "orb", FIRE, {w: 12, h: 12, life: 2.5, light: [1, 0.55, 0.2], trail: trail("#ff8a3a", 36), explode: boom(2.5, 0.8), debuff: hit("burning", 0.5, 3), sound: "fire", hitSound: "fire_hit"}),
  ember: P("normal", "orb", FIRE, {w: 8, h: 8, life: 2, light: [0.9, 0.4, 0.1], trail: trail("#ff7a3a", 24), debuff: hit("burning", 0.35, 3), sound: "fire"}),
  void_orb: P("normal", "orb", PAL.void, {w: 14, h: 14, life: 4, pierce: 2, homing: 3, light: [0.35, 0.25, 0.6], trail: trail("#b8aef0", 30), sound: "void"}),
  star: P("normal", "star", PAL.gold, {w: 10, h: 10, life: 2, pierce: 2, spin: 12, rotate: "spin", light: [0.5, 0.45, 0.2], trail: trail("#fde88a", 20), sound: "magic"}),
  star_fall: P("falling", "star", PAL.void, {w: 12, h: 12, grav: 1400, life: 2, spin: 10, light: [0.4, 0.3, 0.7], trail: trail("#b8aef0"), explode: boom(2, 0.7), sound: "magic"}),
  beam_shot: P("laser", "orb", PAL.gold, {w: 6, h: 6, length: 640, life: 0.18, light: [0.9, 0.85, 0.5], sound: "beam"}),

  // ---- melee procs
  comet_shard: P("normal", "shard", PAL.comet, {w: 10, h: 10, life: 1.2, pierce: 2, trail: trail("#6fe0ff"), light: [0.2, 0.5, 0.7]}),
  gloam_wave: P("wave", "sword", PAL.gloom, {w: 16, h: 26, life: 1.4, ground: false, trail: trail("#9a70e0")}),
  magma_wave: P("wave", "orb", PAL.ember, {w: 18, h: 28, life: 2, light: [0.9, 0.4, 0.1], debuff: hit("burning", 0.5, 3)}),
  void_wave: P("wave", "sword", PAL.void, {w: 20, h: 40, life: 1.6, ground: false, light: [0.3, 0.25, 0.5], trail: trail("#b8aef0")}),

  // ---- spinners (tops)
  top_wood: P("spinner", "spinner", PAL.hazel, {w: 14, h: 14}),
  top_silvane: P("spinner", "spinner", PAL.silvane, {w: 14, h: 14}),
  top_gloom: P("spinner", "spinner", PAL.gloom, {trail: trail("#9a63d9", 14)}),
  top_wyrm: P("spinner", "spinner", PAL.chitin, {w: 18, h: 18, life: 7}),
  top_comet: P("spinner", "spinner", PAL.comet, {light: [0.2, 0.5, 0.7], trail: trail("#6fe0ff", 18)}),
  top_hive: P("spinner", "spinner", PAL.hive, {debuff: hit("honey_stuck", 0.3, 2), trail: trail("#f6d27a", 14)}),
  top_rime: P("spinner", "spinner", PAL.rime, {debuff: hit("chilled", 0.4, 3), trail: trail("#d0f6ff", 14)}),
  top_cog: P("spinner", "spinner", PAL.cog, {w: 18, h: 18, debuff: hit("bleeding", 0.4, 4)}),
  top_ember: P("spinner", "spinner", PAL.ember, {w: 18, h: 18, light: [0.8, 0.35, 0.1], debuff: hit("burning", 0.4, 3), trail: trail("#ff7a3a", 20)}),
  top_void: P("spinner", "spinner", PAL.void, {w: 20, h: 20, light: [0.3, 0.25, 0.5], trail: trail("#b8aef0", 20)}),

  // ---- boomerangs
  boomerang_wood: P("boomerang", "boomerang", PAL.hazel, {}),
  chakram_ferrite: P("boomerang", "boomerang", PAL.ferrite, {w: 16, h: 16}),
  boomerang_gloom: P("boomerang", "boomerang", PAL.gloom, {trail: trail("#9a63d9", 14)}),
  boomerang_comet: P("boomerang", "boomerang", PAL.comet, {light: [0.2, 0.5, 0.7], trail: trail("#6fe0ff", 18)}),
  boomerang_hive: P("boomerang", "boomerang", PAL.hive, {debuff: hit("honey_stuck", 0.3, 2)}),
  boomerang_rime: P("boomerang", "boomerang", PAL.rime, {debuff: hit("chilled", 0.35, 3), trail: trail("#d0f6ff", 14)}),
  chakram_cog: P("boomerang", "boomerang", PAL.cog, {w: 18, h: 18, bounce: 0.8, tileCollide: true}),
  chakram_ember: P("boomerang", "boomerang", PAL.ember, {w: 20, h: 20, light: [0.8, 0.35, 0.1], debuff: hit("burning", 0.5, 4), trail: trail("#ff7a3a", 20)}),
  boomerang_void: P("boomerang", "boomerang", PAL.void, {w: 20, h: 20, tileCollide: false, trail: trail("#b8aef0", 18)}),

  // ---- grappling hook heads (reach and speed come from the hook item)
  hook_claw: P("normal", "hook", PAL.ferrite, {w: 10, h: 10, life: 1, hook: true}),
  hook_gloom: P("normal", "hook", PAL.gloom, {w: 10, h: 10, life: 1, hook: true}),
  hook_comet: P("normal", "hook", PAL.comet, {w: 10, h: 10, life: 1, hook: true, trail: trail("#6fe0ff", 14)}),
  hook_ember: P("normal", "hook", PAL.ember, {w: 10, h: 10, life: 1, hook: true, trail: trail("#ff7a3a", 14)}),
  hook_void: P("normal", "hook", PAL.void, {w: 10, h: 10, life: 1, hook: true, trail: trail("#b8aef0", 14)}),

  // ---- hostile and boss shots (the boss agent may append more below)
  shockwave: P("wave", "orb", PAL.stone, {w: 18, h: 24, life: 2.5, trail: trail("#969dab", 20)}),
  lightning: P("laser", "orb", PAL.silvane, {w: 8, h: 8, length: 720, life: 0.2, light: [0.7, 0.8, 1], sound: "zap"}),
  acid: P("normal", "orb", PAL.moss, {w: 12, h: 12, grav: 600, life: 3, leaves: "acid_pool", explode: boom(0.5, 0.2), debuff: hit("poisoned", 0.6, 4), sound: "spit"}),
  stinger: P("normal", "arrow", PAL.hive, {w: 10, h: 4, life: 3, debuff: hit("poisoned", 0.5, 4), sound: "sting"}),
  sunsap_glob: P("normal", "orb", ["#f2c04a", "#b8861a", "#ffe890"], {w: 14, h: 14, grav: 500, life: 3, leaves: "sunsap_puddle", light: [0.35, 0.22, 0.04], debuff: hit("honey_stuck", 0.9, 4), sound: "spit"}),
  sunsap_puddle: P("lingering", "orb", ["#f2c04a", "#b8861a", "#ffe890"], {w: 32, h: 10, life: 5, hitEvery: 0.5, debuff: hit("honey_stuck", 1, 2)}),
  rocket: P("normal", "bomb", PAL.cog, {w: 10, h: 6, life: 4, homing: 1.2, trail: trail("#ffb070", 40), light: [0.8, 0.5, 0.2], explode: boom(3, 1, false, 8), sound: "rocket"}),
  light_mote: P("orbit", "orb", PAL.sun, {w: 10, h: 10, life: 12, radius: 96, orbitSpeed: 1.8, light: [0.8, 0.7, 0.3]}),
  ice_orbit: P("orbit", "shard", ICE, {w: 10, h: 16, life: 10, radius: 110, orbitSpeed: 2, debuff: hit("chilled", 0.5, 3)}),
  bee_swarm: P("normal", "orb", PAL.hive, {w: 8, h: 8, life: 4, homing: 3, debuff: hit("poisoned", 0.3, 3)}),
  spore_shot: P("normal", "orb", ["#b8a0d8", "#6a5a8a", "#e0d0f4"], {w: 8, h: 8, grav: 80, life: 3, debuff: hit("confused", 0.3, 3), sound: "spit"}),
  frost_bolt: P("normal", "orb", ICE, {w: 8, h: 8, life: 3, debuff: hit("chilled", 0.5, 3), trail: trail("#d8f8ff", 18), sound: "ice"}),
  gale_gust: P("normal", "orb", ["#d0f0f0", "#7ac0c8", "#ffffff"], {w: 14, h: 14, life: 2, pierce: 3, trail: trail("#ffffff", 30), sound: "wind"}),
  thunder_bolt: P("laser", "orb", PAL.silvane, {w: 6, h: 6, length: 300, life: 0.15, light: [0.6, 0.7, 1], debuff: hit("stunned", 0.15, 0.6), sound: "zap"}),
  witch_bolt: P("normal", "orb", PAL.gloom, {w: 10, h: 10, life: 3, homing: 1.6, light: [0.4, 0.15, 0.6], debuff: hit("cursed", 0.2, 4), sound: "magic"}),
  imp_fire: P("normal", "orb", FIRE, {w: 10, h: 10, life: 2.5, light: [1, 0.5, 0.2], debuff: hit("burning", 0.5, 3), sound: "fire"}),
  gem_shard: P("normal", "shard", PAL.gloom, {w: 8, h: 8, life: 2.5, light: [0.3, 0.1, 0.4], sound: "glass"}),
  gremlin_bomb: P("normal", "bomb", PAL.dark, {w: 10, h: 10, grav: 700, bounce: 0.3, life: 1.8, explode: boom(2.5, 1, true, 8), sound: "fuse"}),
  warlock_flame: P("normal", "orb", ["#ff9a4a", "#8a3a1a", "#ffd0a0"], {w: 10, h: 10, life: 2.5, homing: 1.2, light: [1, 0.55, 0.2], debuff: hit("burning", 0.4, 3), sound: "fire"}),
  cinder_spit: P("normal", "orb", PAL.ember, {w: 10, h: 10, grav: 300, life: 2.5, light: [0.9, 0.4, 0.1], debuff: hit("burning", 0.5, 3), sound: "fire"}),
  eye_beam: P("laser", "orb", ["#ff5a5a", "#a82028", "#ffb0b0"], {w: 8, h: 8, length: 640, life: 0.3, light: [1, 0.3, 0.3], sound: "beam"}),
  saw_blade: P("boomerang", "gear", PAL.cog, {w: 28, h: 28, life: 3.5, spin: 24, debuff: hit("bleeding", 0.5, 4)}),
  judgement_sword: P("falling", "sword", PAL.ember, {w: 12, h: 36, grav: 1600, spawnHeight: 420, life: 2.5, pierce: 99, tileCollide: false, light: [1, 0.5, 0.2], debuff: hit("burning", 0.6, 3), sound: "fire"}),
  ember_rain: P("falling", "orb", FIRE, {w: 8, h: 8, grav: 900, spawnHeight: 420, life: 2.5, light: [1, 0.5, 0.2], debuff: hit("burning", 0.4, 2)}),
  fire_wall: P("wave", "orb", FIRE, {w: 20, h: 64, life: 3, light: [1, 0.5, 0.15], debuff: hit("burning", 0.8, 3)}),
  void_beam: P("laser", "orb", PAL.void, {w: 14, h: 14, length: 900, life: 0.5, light: [0.4, 0.3, 0.7], sound: "void"}),
  star_rain: P("falling", "star", PAL.gold, {w: 12, h: 12, grav: 1100, spawnHeight: 420, life: 2.5, spin: 10, light: [0.6, 0.5, 0.2], explode: boom(1.5, 0.6)}),
  void_wisp: P("normal", "orb", PAL.void, {w: 10, h: 10, life: 5, homing: 2.2, light: [0.3, 0.2, 0.5], trail: trail("#b8aef0", 24)}),
  // ---- boss module additions (core/bosses/*.js); the art keys are the shared ones (tests/content.mjs ART_KEYS)
  hollow_bolt: P("normal", "orb", PAL.void, {w: 12, h: 12, life: 6, light: [0.3, 0.25, 0.5], trail: trail("#b8aef0", 20), sound: "void"}),
  hollow_bolt_big: P("normal", "orb", PAL.void, {w: 20, h: 20, life: 6, light: [0.4, 0.3, 0.6], trail: trail("#e8e0ff", 28), sound: "void"}),
};
