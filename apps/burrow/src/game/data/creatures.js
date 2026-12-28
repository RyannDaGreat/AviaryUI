/**
 * Creature table: every ordinary creature, the player's minions and a few harmless critters. Bosses live in core/bosses.
 * Pure data plus pure helpers; core/ai.js, core/creatures.js, core/spawner.js and art/creatures.js read it.
 *
 * Entry fields:
 *   name, tier (the progression tier its numbers are balanced for), w, h (hit box px), hp, defense, damage (contact damage before the player's defense), speed (px/s),
 *   ai (archetype key of core/ai.js), params (archetype parameters, see CREATURES_NOTES.md), kb (knockback it deals), contact ({debuff} applied by touching),
 *   snd (sound family: flesh squish chitin stone ghost metal ice), blood (hit particle colours), light ([r, g, b] glow it carries), size [sprite w, sprite h],
 *   anim ({animName: frameCount}); `frames` is the expanded table {animName: [atlas keys]} and `sprite` the default pose key,
 *   kbResist (0..1 of knockback ignored), immune (debuff keys that do nothing to it), critter (harmless, no drops), coins (from drops.js COINS), spawn ({biomes, depth [lo, hi] fractions of world height, time, weight, minTier, rare, where, event}), minion (true for player summons).
 *
 * Damage is balanced against a player with 100 health and 0 to 50 defense: contact damage and hit points grow with the tier (see SCHEMA.md tier table).
 * A creature spawned in a world that is further along than its own tier gets TIER_GROWTH more hit points and damage per extra tier (core/creatures.js).
 */
import {COINS} from "./drops.js";
import {MINIONS} from "./items.js";

/** Extra hit points and damage per tier the world is ahead of a creature's own tier: a meadow jelly stays a nuisance but never becomes a free kill. */
export const TIER_GROWTH = 0.2;

/** Default animation frame counts per archetype. A creature entry may override with its own `anim`. */
export const DEFAULT_ANIM = {
  walker: {idle: 2, walk: 4},
  hopper: {idle: 2, crouch: 1, jump: 1},
  flier: {fly: 3},
  swooper: {fly: 3, windup: 1, dive: 1},
  burrower: {idle: 2, windup: 1, rush: 1},
  caster: {idle: 2, windup: 1, fire: 1},
  crawler: {crawl: 3, windup: 1},
  turret: {idle: 1, windup: 1, fire: 1},
  ghost: {idle: 3, windup: 1, rush: 1},
  swimmer: {swim: 3},
  charger: {idle: 2, walk: 4, windup: 1, rush: 2, dazed: 1},
  splitter: {idle: 2, crouch: 1, jump: 1},
  mimic: {disguise: 1, reveal: 1, idle: 2, walk: 4, windup: 1, rush: 2, dazed: 1},
  flutter: {fly: 3},
  minion_ground: {idle: 2, walk: 4},
  minion_fly: {fly: 3},
  minion_orbit: {fly: 3},
  minion_turret: {idle: 1, fire: 1},
};

/**
 * Pure function. Expand frame counts into atlas keys.
 *
 * @param {string} key creature key
 * @param {Object<string, number>} anim animation name -> frame count
 * @returns {Object<string, string[]>}
 *
 * @example expandFrames("dewjelly", {idle: 2}) // {idle: ["cr:dewjelly:idle_0", "cr:dewjelly:idle_1"]}
 */
export function expandFrames(key, anim) {
  const out = {};
  for (const [name, n] of Object.entries(anim)) out[name] = Array.from({length: n}, (_, i) => `cr:${key}:${name}_${i}`);
  return out;
}

/** Pure function. One table row. @example row("Dewjelly", 1, [14, 12], [24, 0, 10], 60, "hopper", {}, {}).hp // 24 */
const row = (name, tier, [w, h], [hp, defense, damage], speed, ai, params, spawn, extra = {}) => ({name, tier, w, h, hp, defense, damage, speed, ai, params, spawn, ...extra});

/** Pure function. Spawn rule shorthand. `where`: ground (standing on a floor), air (open space), earth (inside solid tiles), water (in liquid). */
const at = (biomes, where, time, weight, extra = {}) => ({biomes, where, time, weight, minTier: 1, ...extra});
const NO_SPAWN = {biomes: [], where: "ground", time: "any", weight: 0, minTier: 1};  // only spawned by bosses, events or items

const WALK = {sight: 14, jump: 1, gap: 2, drop: 3};
const HOP = {sight: 12, rest: [0.6, 1.5], crouch: 0.35};

const BASE = {
  // ---- Meadow
  dewjelly: row("Dewjelly", 1, [14, 12], [24, 0, 10], 60, "hopper", {...HOP, hopVx: 90, hopVy: 300}, at(["meadow"], "ground", "day", 10), {snd: "squish", blood: ["#7ad4ff", "#c0ecff"], size: [18, 16]}),
  thistle_bug: row("Thistle Bug", 1, [16, 12], [30, 2, 12], 55, "walker", {...WALK}, at(["meadow"], "ground", "day", 8), {blood: ["#9ab04a", "#d8e08a"], snd: "chitin", size: [22, 16]}),
  dusk_moth: row("Dusk Moth", 1, [16, 12], [28, 0, 14], 110, "swooper", {sight: 20, altitude: 5, diveSpeed: 230, windup: 0.5, recover: 1.4}, at(["meadow"], "air", "night", 8), {blood: ["#b8a0d8", "#e8dcf4"], size: [26, 18]}),
  hollow_scarecrow: row("Hollow Scarecrow", 1, [14, 28], [60, 4, 18], 45, "walker", {...WALK, sight: 12}, at(["meadow"], "ground", "night", 6), {kb: 1.3, blood: ["#d8c070", "#8a6a2a"], size: [22, 34]}),
  grave_mote: row("Grave Mote", 1, [12, 12], [40, 0, 16], 55, "ghost", {sight: 22, lunge: {range: 5, windup: 0.6, speed: 230, cooldown: 3}}, at(["meadow"], "air", "night", 1, {rare: true}), {snd: "ghost", blood: ["#c8e8d0", "#ffffff"], size: [18, 20], light: [0.2, 0.35, 0.25]}),
  // ---- Dunes
  sand_skitter: row("Sand Skitter", 1, [16, 10], [32, 0, 14], 80, "walker", {...WALK, jump: 2}, at(["dunes", "sand_caverns"], "ground", "day", 9), {snd: "chitin", blood: ["#d9c27a", "#ecdc9a"], size: [22, 14]}),
  glassback_scarab: row("Glassback Scarab", 1, [18, 12], [55, 6, 20], 40, "charger", {sight: 13, windup: 0.6, rushSpeed: 230, rushTime: 0.9, recover: 1, daze: 0.9, jump: 1}, at(["dunes", "sand_caverns"], "ground", "day", 6), {snd: "chitin", kb: 1.2, blood: ["#7ad8c8", "#d8fff4"], size: [24, 16]}),
  dust_wraith: row("Dust Wraith", 1, [14, 20], [45, 0, 18], 60, "ghost", {sight: 22, lunge: {range: 6, windup: 0.6, speed: 240, cooldown: 3}}, at(["dunes", "sand_caverns"], "air", "night", 6), {snd: "ghost", blood: ["#d9c27a", "#f4e8b4"], size: [22, 26]}),
  mirage_hound: row("Mirage Hound", 1, [22, 16], [60, 2, 22], 55, "charger", {sight: 15, windup: 0.55, rushSpeed: 270, rushTime: 0.8, recover: 0.9, daze: 0.8, jump: 1}, at(["dunes"], "ground", "night", 6), {kb: 1.2, size: [30, 22]}),
  // ---- Frostfield
  snow_puff: row("Snow Puff", 1, [14, 14], [30, 0, 12], 60, "hopper", {...HOP, hopVx: 80, hopVy: 320}, at(["frost"], "ground", "day", 10), {snd: "squish", blood: ["#ffffff", "#cdd9e6"], size: [20, 20], immune: ["chilled", "frostbite"]}),
  icicle_hare: row("Icicle Hare", 1, [16, 14], [36, 0, 14], 90, "walker", {...WALK, jump: 2, sight: 15}, at(["frost"], "ground", "day", 8), {blood: ["#e8f4fc", "#9ee8ff"], size: [26, 22], immune: ["chilled", "frostbite"]}),
  rime_wisp: row("Rime Wisp", 1, [12, 14], [40, 0, 14], 70, "caster", {sight: 18, near: 5, far: 9, fly: true, shot: {proj: "frost_bolt", speed: 190, windup: 0.6, cooldown: 2.4, dmg: 1}}, at(["frost"], "air", "night", 7), {snd: "ghost", blood: ["#9ee8ff", "#ffffff"], size: [20, 24], light: [0.2, 0.4, 0.5], immune: ["chilled", "frostbite"]}),
  frostbite_bat: row("Frostbite Bat", 1, [16, 10], [30, 0, 16], 120, "flier", {sight: 18, hoverH: 3, bob: 6, accel: 380}, at(["frost"], "air", "night", 7), {contact: {debuff: {key: "chilled", chance: 0.35, duration: 3}}, blood: ["#9ee8ff", "#ffffff"], size: [26, 18], immune: ["chilled", "frostbite"]}),
  // ---- Bog
  mire_leech: row("Mire Leech", 1, [14, 14], [34, 0, 14], 45, "crawler", {sight: 12, drop: true}, at(["bog"], "ground", "day", 9), {snd: "squish", contact: {debuff: {key: "bleeding", chance: 0.3, duration: 3}}, blood: ["#7a2a3a", "#c0505a"], size: [18, 18]}),
  bog_hopper: row("Bog Hopper", 1, [16, 14], [32, 0, 12], 60, "splitter", {base: "hopper", ...HOP, hopVx: 85, hopVy: 290, split: {count: 2, scale: 0.6, generations: 1}}, at(["bog"], "ground", "day", 8), {snd: "squish", blood: ["#7f9a3a", "#c0d870"], size: [20, 18]}),
  sporecap: row("Sporecap", 1, [14, 18], [50, 2, 15], 40, "caster", {sight: 16, near: 4, far: 8, fly: false, shot: {proj: "spore_shot", speed: 150, windup: 0.7, cooldown: 2.6, dmg: 1, lob: 0.25}}, at(["bog"], "ground", "night", 7), {snd: "squish", blood: ["#b8a0d8", "#e0d0f4"], size: [20, 24]}),
  lantern_gnat: row("Lantern Gnat", 1, [10, 10], [22, 0, 12], 110, "flier", {sight: 16, hoverH: 2, bob: 5, accel: 360}, at(["bog"], "air", "night", 8), {light: [0.55, 0.75, 0.3], blood: ["#e8f08a", "#ffffff"], size: [18, 16]}),
  // ---- Sky
  cloud_finch: row("Cloud Finch", 1, [14, 12], [26, 0, 14], 130, "flier", {sight: 20, hoverH: 4, bob: 8, accel: 320}, at(["sky"], "air", "day", 9), {blood: ["#e8f0ff", "#ffffff"], size: [24, 18]}),
  gale_spirit: row("Gale Spirit", 1, [14, 16], [40, 0, 14], 70, "caster", {sight: 20, near: 6, far: 10, fly: true, shot: {proj: "gale_gust", speed: 210, windup: 0.6, cooldown: 2.2, dmg: 1}}, at(["sky"], "air", "day", 6), {snd: "ghost", blood: ["#d0f0f0", "#ffffff"], size: [24, 24]}),
  thunder_ray: row("Thunder Ray", 1, [28, 14], [70, 2, 22], 80, "flier", {sight: 24, hoverH: 5, bob: 10, accel: 240, shoot: {proj: "thunder_bolt", speed: 0, windup: 0.8, cooldown: 4, dmg: 1.2, beam: 260}}, at(["sky"], "air", "night", 5), {blood: ["#8aa0ff", "#e0e8ff"], size: [40, 22], light: [0.3, 0.35, 0.6]}),
  // ---- Caverns
  cave_newt: row("Cave Newt", 1, [18, 10], [30, 0, 14], 65, "walker", {...WALK}, at(["caverns"], "ground", "any", 9, {depth: [0.38, 0.7]}), {blood: ["#c88a5a", "#f0c090"], size: [24, 14]}),
  stone_slug: row("Stone Slug", 1, [14, 14], [40, 4, 12], 35, "crawler", {sight: 10, drop: false}, at(["caverns", "dirt"], "ground", "any", 8, {depth: [0.3, 0.8]}), {snd: "squish", blood: ["#a0a8b8", "#d0d8e8"], size: [18, 18]}),
  rock_gnat: row("Rock Gnat", 1, [10, 8], [18, 0, 10], 120, "flier", {sight: 16, hoverH: 2, bob: 6, accel: 380}, at(["caverns", "dirt"], "air", "any", 10, {depth: [0.3, 0.8]}), {blood: ["#a0a8b8", "#d0d8e8"], size: [16, 14]}),
  geode_mimic: row("Geode Mimic", 1, [18, 16], [140, 8, 30], 45, "mimic", {reveal: 2.6, windup: 0.5, sight: 12, rushSpeed: 240, rushTime: 0.8, recover: 1.1, daze: 1, jump: 1, revealWindup: 0.5}, at(["caverns"], "ground", "any", 1, {rare: true, depth: [0.45, 0.8]}), {snd: "stone", kb: 1.5, blood: ["#c898f0", "#f0e0ff"], size: [24, 22]}),
  lurkworm: row("Lurkworm", 1, [14, 14], [90, 2, 26], 70, "burrower", {sight: 22, digSpeed: 70, rumble: 0.9, eruptV: 480, exposed: 3.2, cooldown: 2.5}, at(["caverns"], "earth", "any", 5, {depth: [0.5, 0.8]}), {snd: "squish", blood: ["#a07858", "#d8b090"], size: [20, 20]}),
  dripfang: row("Dripfang", 2, [14, 14], [60, 0, 22], 100, "swooper", {sight: 20, altitude: 4, diveSpeed: 260, windup: 0.5, recover: 1.2}, at(["caverns"], "air", "any", 5, {depth: [0.5, 0.8]}), {blood: ["#8a7aa8", "#c8b8e0"], size: [24, 20]}),
  cairn_golem: row("Cairn Golem", 2, [26, 32], [280, 10, 40], 35, "walker", {...WALK, sight: 14, jump: 1}, at(["caverns"], "ground", "any", 1, {rare: true, depth: [0.55, 0.8]}), {snd: "stone", kb: 2, blood: ["#a0a8b8", "#d0d8e8"], size: [34, 40], kbResist: 0.7}),
  // ---- Glowcap Hollow
  sporeling: row("Sporeling", 2, [12, 14], [40, 0, 18], 60, "hopper", {...HOP, hopVx: 85, hopVy: 300}, at(["glowcap"], "ground", "any", 9), {snd: "squish", blood: ["#9ad8ff", "#e0f4ff"], size: [18, 20], light: [0.1, 0.3, 0.4]}),
  glow_fly: row("Glow Fly", 2, [10, 8], [30, 0, 14], 110, "flier", {sight: 16, hoverH: 2, bob: 6, accel: 360}, at(["glowcap"], "air", "any", 8), {light: [0.2, 0.55, 0.5], blood: ["#9affd8", "#ffffff"], size: [18, 14]}),
  fungal_brute: row("Fungal Brute", 2, [22, 26], [150, 6, 32], 45, "walker", {...WALK, sight: 12}, at(["glowcap"], "ground", "any", 4), {snd: "squish", kb: 1.6, blood: ["#b8a0d8", "#e0d0f4"], size: [30, 34], kbResist: 0.5}),
  // ---- Frost caverns
  ice_slug: row("Ice Slug", 2, [14, 14], [70, 4, 22], 35, "crawler", {sight: 10, drop: false}, at(["frost_caverns"], "ground", "any", 9), {snd: "ice", blood: ["#9ee8ff", "#ffffff"], size: [18, 18], immune: ["chilled", "frostbite"]}),
  frost_imp: row("Frost Imp", 2, [14, 16], [60, 0, 24], 80, "caster", {sight: 20, near: 6, far: 10, fly: true, shot: {proj: "icicle", speed: 230, windup: 0.6, cooldown: 2.2, dmg: 1.1}}, at(["frost_caverns"], "air", "any", 7), {snd: "ice", blood: ["#9ee8ff", "#ffffff"], size: [26, 24], immune: ["chilled", "frostbite"]}),
  shard_golem: row("Shard Golem", 3, [24, 30], [260, 12, 44], 35, "walker", {...WALK, sight: 14}, at(["frost_caverns"], "ground", "any", 2, {rare: true}), {snd: "ice", kb: 2, blood: ["#9ee8ff", "#ffffff"], size: [32, 38], immune: ["chilled", "frostbite"], kbResist: 0.7}),
  // ---- Amberhive
  drone: row("Drone", 3, [12, 10], [55, 0, 24], 130, "flier", {sight: 20, hoverH: 3, bob: 7, accel: 400}, at(["amberhive"], "air", "any", 9), {contact: {debuff: {key: "poisoned", chance: 0.3, duration: 3}}, blood: ["#f2c04a", "#ffe890"], size: [22, 18]}),
  hive_guard: row("Hive Guard", 3, [20, 20], [120, 8, 34], 50, "charger", {sight: 14, windup: 0.55, rushSpeed: 250, rushTime: 0.8, recover: 1, daze: 0.9, jump: 1}, at(["amberhive"], "ground", "any", 6), {snd: "chitin", kb: 1.5, blood: ["#f2c04a", "#ffe890"], size: [28, 26], kbResist: 0.3}),
  larva: row("Larva", 3, [14, 14], [50, 0, 20], 40, "crawler", {sight: 10, drop: true}, at(["amberhive"], "ground", "any", 8), {snd: "squish", blood: ["#f6e8b0", "#ffffff"], size: [18, 18]}),
  // ---- Glimmerdeep
  deep_skulker: row("Deep Skulker", 3, [18, 26], [140, 8, 36], 55, "walker", {...WALK, sight: 14, jump: 2}, at(["glimmerdeep"], "ground", "any", 8, {minTier: 2}), {snd: "bone", kb: 1.4, blood: ["#8a92b8", "#c8d0f0"], size: [26, 32], kbResist: 0.3}),
  crystal_bat: row("Crystal Bat", 3, [18, 12], [90, 2, 32], 120, "swooper", {sight: 22, altitude: 5, diveSpeed: 290, windup: 0.5, recover: 1.1}, at(["glimmerdeep"], "air", "any", 7, {minTier: 2}), {snd: "ice", blood: ["#c49cf0", "#f0e0ff"], size: [30, 22]}),
  gem_sprite: row("Gem Sprite", 3, [12, 14], [80, 2, 30], 75, "caster", {sight: 20, near: 6, far: 10, fly: true, shot: {proj: "gem_shard", speed: 240, windup: 0.6, cooldown: 2, dmg: 1, count: 3, spread: 18}}, at(["glimmerdeep"], "air", "any", 6, {minTier: 2}), {snd: "ice", blood: ["#9affd8", "#ffffff"], size: [22, 24], light: [0.25, 0.3, 0.4]}),
  // ---- Cinderdeep
  cinder_imp: row("Cinder Imp", 4, [14, 16], [140, 4, 56], 85, "caster", {sight: 22, near: 6, far: 11, fly: true, shot: {proj: "imp_fire", speed: 250, windup: 0.55, cooldown: 1.9, dmg: 1}}, at(["cinderdeep"], "air", "any", 8), {blood: ["#ff7a3a", "#ffd070"], size: [26, 24], light: [0.6, 0.25, 0.08], immune: ["burning"]}),
  magma_worm: row("Magma Worm", 4, [18, 18], [240, 10, 70], 80, "burrower", {sight: 24, digSpeed: 85, rumble: 0.9, eruptV: 520, exposed: 3, cooldown: 2.2}, at(["cinderdeep"], "earth", "any", 5), {kb: 1.6, contact: {debuff: {key: "burning", chance: 0.5, duration: 3}}, blood: ["#ff7a3a", "#ffd070"], size: [26, 26], light: [0.55, 0.22, 0.06], immune: ["burning"], kbResist: 0.5}),
  ash_hound: row("Ash Hound", 4, [24, 16], [200, 8, 62], 60, "charger", {sight: 16, windup: 0.5, rushSpeed: 300, rushTime: 0.8, recover: 0.9, daze: 0.8, jump: 1}, at(["cinderdeep"], "ground", "any", 6), {kb: 1.5, blood: ["#605a5c", "#ff7a3a"], size: [32, 22], immune: ["burning"], kbResist: 0.3}),
  ember_wraith: row("Ember Wraith", 4, [14, 20], [160, 0, 58], 70, "ghost", {sight: 24, lunge: {range: 6, windup: 0.55, speed: 270, cooldown: 2.6}}, at(["cinderdeep"], "air", "any", 6), {snd: "ghost", contact: {debuff: {key: "burning", chance: 0.4, duration: 3}}, blood: ["#ff7a3a", "#ffd070"], size: [24, 28], light: [0.6, 0.3, 0.1], immune: ["burning"]}),
  // ---- Gloam Moon (event creatures)
  gloamling: row("Gloamling", 2, [14, 24], [70, 4, 26], 60, "walker", {...WALK, sight: 18, jump: 2}, NO_SPAWN, {blood: ["#9a63d9", "#d8b8ff"], size: [22, 30], light: [0.2, 0.1, 0.3]}),
  moon_howler: row("Moon Howler", 2, [22, 16], [90, 4, 32], 60, "charger", {sight: 18, windup: 0.55, rushSpeed: 280, rushTime: 0.8, recover: 0.9, daze: 0.8, jump: 1}, NO_SPAWN, {kb: 1.3, size: [30, 22]}),
  veil_witch: row("Veil Witch", 2, [14, 24], [70, 0, 28], 70, "caster", {sight: 22, near: 7, far: 11, fly: true, shot: {proj: "witch_bolt", speed: 200, windup: 0.7, cooldown: 2.4, dmg: 1}}, NO_SPAWN, {snd: "ghost", blood: ["#9a63d9", "#d8b8ff"], size: [26, 32], light: [0.25, 0.1, 0.35]}),
  // ---- Gremlin Raid (event creatures)
  gremlin_scrapper: row("Gremlin Scrapper", 3, [16, 22], [110, 6, 34], 65, "walker", {...WALK, sight: 18, jump: 2}, NO_SPAWN, {snd: "metal", kb: 1.3, blood: ["#9aa0a8", "#e8c070"], size: [24, 28]}),
  gremlin_sapper: row("Gremlin Sapper", 3, [14, 20], [80, 2, 20], 75, "caster", {sight: 18, near: 5, far: 9, fly: false, shot: {proj: "gremlin_bomb", speed: 230, windup: 0.7, cooldown: 3, dmg: 2, lob: 0.5}}, NO_SPAWN, {snd: "metal", blood: ["#9aa0a8", "#e8c070"], size: [22, 26]}),
  gremlin_warlock: row("Gremlin Warlock", 3, [16, 24], [100, 4, 30], 55, "caster", {sight: 20, near: 6, far: 10, fly: false, shot: {proj: "warlock_flame", speed: 210, windup: 0.7, cooldown: 2.3, dmg: 1.2}}, NO_SPAWN, {snd: "metal", blood: ["#9aa0a8", "#ff9a4a"], size: [24, 30], light: [0.35, 0.18, 0.06], immune: ["burning"]}),
  // ---- Vigil's minion
  eyelet: row("Eyelet", 1, [10, 10], [12, 0, 12], 140, "flier", {sight: 40, hoverH: 2, bob: 5, accel: 420}, NO_SPAWN, {blood: ["#ffe890", "#ffffff"], size: [16, 16], light: [0.5, 0.45, 0.2]}),
  // ---- Shore
  shore_crab: row("Shore Crab", 1, [16, 10], [26, 2, 10], 55, "walker", {...WALK, sight: 10}, at(["shore"], "ground", "day", 9), {snd: "chitin", blood: ["#e8805a", "#ffc0a0"], size: [22, 14]}),
  tide_nipper: row("Tide Nipper", 1, [16, 10], [24, 0, 12], 70, "swimmer", {sight: 14}, at(["shore", "meadow", "bog"], "water", "any", 8), {blood: ["#7ad4ff", "#ffffff"], size: [22, 14]}),
  // ---- Critters (harmless, no drops)
  hazel_wren: row("Hazel Wren", 1, [10, 8], [6, 0, 0], 90, "flutter", {flee: 6}, at(["meadow", "frost"], "air", "day", 6), {blood: ["#c8a070", "#ffffff"], size: [16, 14], critter: true}),
  gull: row("Gull", 1, [14, 8], [8, 0, 0], 90, "flutter", {flee: 7}, at(["shore"], "air", "day", 6), {blood: ["#ffffff", "#c0c8d0"], size: [24, 14], critter: true}),
  cave_moth: row("Cave Moth", 1, [10, 8], [6, 0, 0], 60, "flutter", {flee: 4}, at(["caverns", "dirt", "glowcap"], "air", "any", 6, {depth: [0.3, 0.8]}), {blood: ["#d8c8a8", "#ffffff"], size: [18, 14], critter: true}),
};

/** Behaviour key of a minion -> the AI archetype that drives it. */
const MINION_AI = {ground_follow: "minion_ground", fly_follow: "minion_fly", orbit: "minion_orbit", turret: "minion_turret"};

/**
 * Pure function. The creature table entry of a player minion from its MINIONS record, sized and drawn like the creature it recolours.
 *
 * @param {object} m MINIONS record
 * @param {object} base the table entry of `m.art`
 * @returns {object}
 */
function minionRow(m, base) {
  const ai = MINION_AI[m.behavior];
  return row(m.name, 1, [base.w, base.h], [m.hp, 0, 0], m.speed, ai, {range: m.range, projectile: m.projectile ?? null, dmg: m.dmg, jump: 2, gap: 3, drop: 6},
    NO_SPAWN, {minion: true, size: base.size, blood: base.blood, snd: base.snd, tint: m.c, art: m.art, light: base.light});
}

/** Pure function. Finish a row: coins, default animation table, expanded frame keys and the default sprite key. */
function finish(key, def) {
  const anim = def.anim ?? DEFAULT_ANIM[def.ai] ?? DEFAULT_ANIM.walker;
  const frames = expandFrames(key, anim);
  const first = Object.values(frames)[0][0];
  return {key, kb: 1, kbResist: 0, immune: [], contact: null, snd: "flesh", critter: false, minion: false, light: null, coins: COINS[key] ?? null, ...def, anim, frames, sprite: frames.idle?.[0] ?? first};
}

/** Query (built once at load). Every creature, keyed. Minions come last and reuse the sprite plan of the creature in their `art` field. */
export const CREATURES = (() => {
  const out = {};
  for (const [key, def] of Object.entries(BASE)) out[key] = finish(key, def);
  for (const m of Object.values(MINIONS)) {
    if (!out[m.art]) throw new Error(`minion ${m.key} recolours unknown creature art "${m.art}"`);
    out[m.key] = finish(m.key, minionRow(m, out[m.art]));
  }
  return out;
})();

/** Query. The table entry of a creature; throws for an unknown key so typos fail loudly. @example creatureDef("dewjelly").hp // 24 */
export function creatureDef(key) {
  const d = CREATURES[key];
  if (!d) throw new Error(`unknown creature "${key}"`);
  return d;
}

/**
 * Pure function. Hit point and damage multiplier for a creature of `creatureTier` in a world at `worldTier`.
 *
 * @example tierScale(1, 1) // 1
 * @example tierScale(1, 6) // 2
 */
export const tierScale = (creatureTier, worldTier) => 1 + TIER_GROWTH * Math.max(0, worldTier - creatureTier);
