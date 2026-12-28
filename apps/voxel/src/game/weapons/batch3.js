/**
 * The third batch of the front-line arsenal: two heavy guns (minigun, field mortar), two blades, five more ammo kinds that fit the old and new
 * guns, and three more armour sets (heavy, stealth, pilot). Registered by `registerBatch3Items`, called last in items.js (older ids never move).
 */
import {AMMO, GUNS} from "../military/data.js";
import {registerSets} from "./items.js";

/** Ammo of the third batch, same fields as military/data.js AMMO. */
export const BATCH3_AMMO = {
  rnd_hollow: {name: "Hollow Points", c1: "#e8d8a0", dmg: 1.35, pierce: 0, spread: 1.1, tracer: [1, 0.9, 0.6], desc: "Hit harder, stop in the target. Pistols and light automatics.", per: 18},
  rnd_match: {name: "Match Rounds", c1: "#a8d0a0", dmg: 1.2, pierce: 0, spread: 0.5, tracer: [0.8, 1, 0.8], desc: "Careful loads. Tighter groups, a little more bite.", per: 14},
  rnd_dragon: {name: "Dragon Shells", c1: "#ff6a2a", dmg: 0.9, pierce: 0, fire: true, pellets: 6, tracer: [1, 0.45, 0.1], desc: "Burning shot. Fewer pellets, sets targets alight.", per: 6},
  rnd_flechette: {name: "Flechette Shells", c1: "#a8b4c8", dmg: 0.55, pierce: 1, pellets: 18, spread: 0.8, tracer: [0.8, 0.9, 1], desc: "Many fine darts. Go through a thin wall.", per: 6},
  rnd_mortar: {name: "Mortar Shells", c1: "#8a8a4a", dmg: 1, pierce: 0, tracer: [1, 0.7, 0.3], desc: "A fat shell for the field mortar.", per: 2},
};

/** Which guns also take the new ammo kinds (item keys, old and new). */
const AMMO_FITS = {
  rnd_hollow: ["pocket_pistol", "buzz_smg", "machine_pistol", "suppressed_pistol", "suppressed_smg", "carbine", "marshal_revolver", "magnum_pistol"],
  rnd_match: ["ranger_rifle", "battle_rifle", "assault_rifle", "carbine", "squad_automatic"],
  rnd_dragon: ["scatter_gun", "combat_shotgun", "double_barrel", "sawed_off", "trench_gun"],
  rnd_flechette: ["scatter_gun", "combat_shotgun", "double_barrel", "sawed_off", "trench_gun"],
};

/** The heavy guns, same fields as military/data.js GUNS. */
export const BATCH3_GUNS = {
  minigun: {name: "Minigun", ammo: ["rnd_rifle", "rnd_pierce", "rnd_fire"], dmg: 3.6, pellets: 1, spread: 2.6, cooldown: 0.035, mag: 250, reload: 6, spin: 0.9, kick: 0.7, side: 1.1, auto: true, range: 100, falloff: [30, 100, 0.45], bloom: 0.15, bloomMax: 6,
    pose: "gun_heavy", flash: 0.18, sfx: "mil_minigun", c1: "#3a3e48", c2: "#9a9ea8", tier: 3, desc: "Spins up, then a wall of rounds. 250 in the belt."},
  field_mortar: {name: "Field Mortar", ammo: ["rnd_mortar"], dmg: 30, pellets: 1, spread: 0.8, cooldown: 2.2, mag: 1, reload: 3.2, kick: 6, side: 0.3, auto: false, range: 220,
    proj: {speed: 26, gravity: 12, kind: "grenade", fuse: 3.2, blast: 4.5, bounce: 0.1}, pose: "gun_tube", flash: 0.18, sfx: "mil_mortar", c1: "#5a6240", c2: "#8a8e98", tier: 3, desc: "Lobs a shell in a high arc. Big blast where it lands."},
};

/** Blades: melee weapons like the swords of items.js (`damage`, `reach` in blocks, `cooldown` in seconds). */
export const BLADES = {
  combat_knife: {name: "Combat Knife", damage: 5, reach: 2.6, cooldown: 0.2, dur: 500, c1: "#3a3a40", c2: "#c4c8cc", desc: "A short fast blade. Reach is short.", recipe: [[["iron_ingot", 2], ["fiber", 1]], "bench"]},
  machete: {name: "Machete", damage: 8, reach: 3, cooldown: 0.35, dur: 450, c1: "#5a3a20", c2: "#b8bcc4", desc: "A long blade. Quick and hard.", recipe: [[["iron_ingot", 3], ["#plank", 1], ["fiber", 1]], "bench"]},
};

/** The new armour sets (data.js MILITARY_SETS format). */
export const BATCH3_SETS = [
  {key: "heavy", names: ["Heavy Helmet", "Heavy Plate", "Heavy Leggings", "Heavy Boots"], points: [5, 12, 9, 5], wear: 700, c1: "#4a4e56", c2: "#b8a24a", mat: "slag_steel", extra: ["iron_ingot", 3], station: "forge",
    blurbs: ["Thick helmet with a visor slit.", "The thickest plate. Slow to wear down.", "Armoured thigh and shin guards.", "Heavy steel boots."]},
  {key: "stealth", names: ["Stealth Hood", "Stealth Jacket", "Stealth Trousers", "Stealth Boots"], points: [2, 4, 3, 2], wear: 280, c1: "#2a2e36", c2: "#4a5a66", mat: "hide", extra: ["fiber", 3], station: "bench", effects: {feet: {speed: 0.15}, legs: {speed: 0.1}},
    blurbs: ["A dark hood. Hides the face.", "Dark close-fitting jacket.", "Dark trousers. Quick on your feet.", "Soft boots. Fast and quiet."]},
  {key: "pilot", names: ["Pilot Helmet", "Pilot Jacket", "Pilot Trousers", "Pilot Boots"], points: [3, 5, 4, 2], wear: 340, c1: "#6a7a8a", c2: "#e8c93e", mat: "hide", extra: ["copper_ingot", 2], station: "bench", effects: {head: {breath: 3}, feet: {fall: 0.5}},
    blurbs: ["Flight helmet with an air mask. Breath lasts three times longer.", "Padded flight jacket.", "Flight trousers with straps.", "Boots with shock soles. Soak half a fall."]},
];

/** Recipes: [out, count, inputs, station]. */
const RECIPES = [
  ["rnd_hollow", 18, [["copper_ingot", 1], ["coal", 1]], "bench"],
  ["rnd_match", 14, [["iron_ingot", 1], ["coal", 1], ["copper_ingot", 1]], "bench"],
  ["rnd_dragon", 6, [["copper_ingot", 1], ["coal", 2], ["slag_chunk", 1]], "bench"],
  ["rnd_flechette", 6, [["iron_ingot", 1], ["copper_ingot", 1], ["coal", 1]], "bench"],
  ["rnd_mortar", 2, [["iron_ingot", 2], ["coal", 3], ["slag_chunk", 1]], "bench"],
  ["minigun", 1, [["iron_ingot", 10], ["slag_steel", 3], ["copper_ingot", 4], ["rope", 2]], "forge"],
];

/** Wear of a gun (shots before it breaks). */
const GUN_WEAR = 600;
/** Pack slot size of ammo. */
const AMMO_STACK = 60;

/**
 * Command. Registers the third batch: guns, ammo, blades, armour sets and recipes, and lets the older guns take the new ammo kinds.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function
 */
export function registerBatch3Items(item, R) {
  Object.assign(GUNS, BATCH3_GUNS);
  Object.assign(AMMO, BATCH3_AMMO);
  for (const [kind, guns] of Object.entries(AMMO_FITS)) for (const key of guns) GUNS[key].ammo.push(kind);
  for (const [key, g] of Object.entries(BATCH3_GUNS)) item(key, g.name, "gun", {gun: key, mil: true, pose: g.pose, dur: GUN_WEAR, stack: 1, desc: g.desc, icon: {kind: "wpn_gun", c1: g.c1, c2: g.c2, style: key}});
  const shellStyle = {rnd_dragon: "rnd_shell", rnd_flechette: "rnd_shell", rnd_mortar: "tank_shell", rnd_hollow: "rnd_light", rnd_match: "rnd_rifle"};
  for (const [key, a] of Object.entries(BATCH3_AMMO)) item(key, a.name, "ammo", {stack: AMMO_STACK, desc: a.desc, icon: {kind: "mil_ammo", c1: a.c1, style: shellStyle[key]}});
  for (const [key, b] of Object.entries(BLADES)) { item(key, b.name, "weapon", {damage: b.damage, dur: b.dur, stack: 1, reach: b.reach, cooldown: b.cooldown, desc: b.desc, icon: {kind: "wpn_blade", c1: b.c1, c2: b.c2, style: key}}); R(key, 1, b.recipe[0], b.recipe[1]); }
  registerSets(item, R, BATCH3_SETS);
  for (const [out, n, inputs, station] of RECIPES) R(out, n, inputs, station);
}
