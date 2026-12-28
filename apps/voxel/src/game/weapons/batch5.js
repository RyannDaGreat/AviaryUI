/**
 * The fifth batch of the front-line arsenal: energy guns (pulse pistol, arc rifle, storm caster, plasma rifle, ion cannon) and the energy ammo they burn.
 * Same gun system as military/data.js GUNS (hitscan arcs, or the `plasma` projectile of military/guns.js). Registered by `registerBatch5Items`, called last in items.js.
 */
import {AMMO, GUNS} from "../military/data.js";

/** Ammo of the fifth batch, same fields as military/data.js AMMO. */
export const BATCH5_AMMO = {
  rnd_cell: {name: "Energy Cells", c1: "#4ad0f0", dmg: 1, pierce: 1, tracer: [0.35, 0.9, 1], desc: "Stored light for pulse and arc guns. Go through a thin wall.", per: 24},
  rnd_overcharge: {name: "Overcharged Cells", c1: "#b86af0", dmg: 1.25, pierce: 3, tracer: [0.78, 0.4, 1], desc: "Hotter cells. Hit harder, go through more.", per: 12},
  rnd_plasma: {name: "Plasma Canisters", c1: "#6af0c8", dmg: 1, pierce: 0, tracer: [0.4, 1, 0.85], desc: "A canister of hot gas. Bursts where it lands.", per: 6},
};

/** The energy guns, same fields as military/data.js GUNS. */
export const BATCH5_GUNS = {
  pulse_pistol: {name: "Pulse Pistol", ammo: ["rnd_cell", "rnd_overcharge"], dmg: 6.5, pellets: 1, spread: 0.6, cooldown: 0.16, mag: 18, reload: 1.6, kick: 0.9, side: 0.3, auto: false, range: 90, falloff: [40, 90, 0.6], bloom: 0.5,
    pose: "gun_hand", flash: 0.1, sfx: "mil_pulse", c1: "#3a8aa0", c2: "#c4d8e0", tier: 1, desc: "A sidearm that fires bright bolts. Eighteen cells."},
  arc_rifle: {name: "Arc Rifle", ammo: ["rnd_cell", "rnd_overcharge"], dmg: 5.5, pellets: 1, spread: 0.9, cooldown: 0.09, mag: 36, reload: 2.2, kick: 0.8, side: 0.4, auto: true, range: 120, falloff: [50, 120, 0.55], bloom: 0.25, bloomMax: 3,
    pose: "gun_heavy", flash: 0.12, sfx: "mil_arc", c1: "#2a5a78", c2: "#9ad8f0", tier: 2, desc: "Fast bright bolts that cut through thin walls."},
  storm_caster: {name: "Storm Caster", ammo: ["rnd_cell", "rnd_overcharge"], dmg: 3.2, pellets: 9, spread: 4.4, cooldown: 0.7, mag: 6, reload: 2.4, kick: 5, side: 1, auto: false, range: 38, falloff: [6, 30, 0.2], bloom: 0.5,
    pose: "gun_long", flash: 0.22, sfx: "mil_storm", c1: "#4a3a78", c2: "#b8a0f0", tier: 2, desc: "A burst of nine sparks. Best at close range."},
  plasma_rifle: {name: "Plasma Rifle", ammo: ["rnd_plasma"], dmg: 14, pellets: 1, spread: 0.4, cooldown: 0.35, mag: 12, reload: 2.6, kick: 2.4, side: 0.5, auto: true, range: 140,
    proj: {speed: 42, gravity: 0, kind: "plasma", blast: 1.8, light: 6}, pose: "gun_heavy", flash: 0.2, sfx: "mil_plasma", c1: "#2a6a60", c2: "#a8f0d8", tier: 3, desc: "Glowing balls of plasma that burst on hitting."},
  ion_cannon: {name: "Ion Cannon", ammo: ["rnd_plasma"], dmg: 44, pellets: 1, spread: 0.3, cooldown: 1.6, mag: 3, reload: 3.6, kick: 8, side: 0.4, auto: false, range: 200,
    proj: {speed: 30, gravity: 0, kind: "plasma", blast: 4.6, light: 12}, pose: "gun_tube", flash: 0.3, sfx: "mil_ion", c1: "#3a3a78", c2: "#8ad8f0", tier: 3, desc: "One slow, huge blast of plasma. Three in the chamber."},
};

/** Recipes: [out, count, inputs, station]. */
const RECIPES = [
  ["rnd_cell", 24, [["copper_ingot", 1], ["glow_dust", 1]], "bench"],
  ["rnd_overcharge", 12, [["copper_ingot", 1], ["glow_dust", 2], ["slag_chunk", 1]], "bench"],
  ["rnd_plasma", 6, [["iron_ingot", 1], ["glow_dust", 2], ["coal", 1]], "bench"],
  ["pulse_pistol", 1, [["iron_ingot", 3], ["copper_ingot", 2], ["glow_dust", 2]], "bench"],
  ["arc_rifle", 1, [["iron_ingot", 5], ["copper_ingot", 4], ["glow_dust", 4]], "forge"],
  ["storm_caster", 1, [["iron_ingot", 5], ["copper_ingot", 3], ["glow_dust", 4], ["fiber", 2]], "forge"],
  ["plasma_rifle", 1, [["iron_ingot", 6], ["slag_steel", 2], ["copper_ingot", 4], ["glow_dust", 6]], "forge"],
  ["ion_cannon", 1, [["iron_ingot", 10], ["slag_steel", 4], ["copper_ingot", 6], ["glow_dust", 8]], "forge"],
];

/** Wear of a gun (shots before it breaks), and how many cells or canisters stack. */
const GUN_WEAR = 600, AMMO_STACK = 64;

/** Command. Registers the energy guns, their ammo and recipes. @param {Function} item - items.js `item` @param {Function} R - items.js `R` */
export function registerBatch5Items(item, R) {
  Object.assign(GUNS, BATCH5_GUNS);
  Object.assign(AMMO, BATCH5_AMMO);
  for (const [key, g] of Object.entries(BATCH5_GUNS)) item(key, g.name, "gun", {gun: key, mil: true, pose: g.pose, dur: GUN_WEAR, stack: 1, desc: g.desc, icon: {kind: "wpn_gun", c1: g.c1, c2: g.c2, style: key}});
  for (const [key, a] of Object.entries(BATCH5_AMMO)) item(key, a.name, "ammo", {stack: AMMO_STACK, desc: a.desc, icon: {kind: "mil_ammo", c1: a.c1, style: key === "rnd_plasma" ? "rnd_shell" : "rnd_light"}});
  for (const [out, n, inputs, station] of RECIPES) R(out, n, inputs, station);
}
