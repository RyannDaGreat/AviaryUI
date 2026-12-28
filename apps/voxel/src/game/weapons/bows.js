/**
 * Bows and crossbows with special arrows, on the military gun system (military/guns.js flies an `arrow` projectile: it drops with gravity, strikes a creature through
 * `hitMob` so the arrow's special effects of weapons/ammofx.js apply, and sticks in a wall or bursts there). Registered by `registerBowItems`, called last in items.js.
 */
import {AMMO, GUNS} from "../military/data.js";

/** Arrows, same fields as military/data.js AMMO plus the effect fields of weapons/ammofx.js. All bows and crossbows take every kind. */
export const ARROWS = {
  rnd_arrow: {name: "Arrows", c1: "#c8b080", dmg: 1, pierce: 0, tracer: [0.9, 0.85, 0.6], desc: "Wood shafts with iron heads. For bows and crossbows.", per: 8},
  rnd_fire_arrow: {name: "Fire Arrows", c1: "#ff7a2a", dmg: 0.9, pierce: 0, fire: true, burn: 5, tracer: [1, 0.5, 0.15], desc: "Oiled tips that burn. Set targets alight.", per: 6},
  rnd_blast_arrow: {name: "Blast Arrows", c1: "#e8602a", dmg: 0.8, pierce: 0, blast: 1.6, tracer: [1, 0.55, 0.2], desc: "A powder charge in the head. Bursts on hitting.", per: 4},
  rnd_shock_arrow: {name: "Shock Arrows", c1: "#8ab8ff", dmg: 0.9, pierce: 0, shock: 0.6, tracer: [0.55, 0.8, 1], desc: "A copper tip. A spark jumps to two creatures nearby.", per: 6},
  rnd_frost_arrow: {name: "Frost Arrows", c1: "#bfe8ff", dmg: 0.85, pierce: 0, chill: 3, tracer: [0.75, 0.92, 1], desc: "A tip of frozen gel. Slows what it hits.", per: 6},
};

/** The bows and crossbows, same fields as military/data.js GUNS; `proj.kind` "arrow". A bow with `mag` 1 is nocked arrow by arrow (`shell`). */
const ARROW_KINDS = Object.keys(ARROWS);
export const BOWS = {
  hunting_bow: {name: "Hunting Bow", ammo: ARROW_KINDS, dmg: 13, pellets: 1, spread: 0.6, cooldown: 0.5, mag: 1, reload: 0.6, shell: true, kick: 0.6, side: 0.2, auto: false, range: 120, bloom: 0.4,
    proj: {speed: 62, gravity: 9, kind: "arrow", life: 25}, pose: "gun_long", flash: 0.02, sfx: "mil_bow", c1: "#7a5a32", c2: "#d8d0b0", tier: 1, desc: "A light bow. One arrow at a time, a clean arc."},
  longbow: {name: "Longbow", ammo: ARROW_KINDS, dmg: 22, pellets: 1, spread: 0.3, cooldown: 0.9, mag: 1, reload: 0.8, shell: true, kick: 1.2, side: 0.2, auto: false, range: 200, bloom: 0.6, zoom: 0.75,
    proj: {speed: 80, gravity: 6, kind: "arrow", life: 25}, pose: "gun_long", flash: 0.02, sfx: "mil_bow", c1: "#5a3a1a", c2: "#e8e0c0", tier: 2, desc: "A tall bow. Slow to draw, flat and hard hitting."},
  repeater_crossbow: {name: "Repeater Crossbow", ammo: ARROW_KINDS, dmg: 9, pellets: 1, spread: 1, cooldown: 0.32, mag: 8, reload: 2, kick: 0.8, side: 0.3, auto: true, range: 90, bloom: 0.3,
    proj: {speed: 70, gravity: 5, kind: "arrow", life: 25}, pose: "gun_long", flash: 0.02, sfx: "mil_crossbow", c1: "#4a4e48", c2: "#9a9ea8", tier: 2, desc: "A crossbow with a box of eight bolts. Hold to fire."},
  heavy_crossbow: {name: "Heavy Crossbow", ammo: ARROW_KINDS, dmg: 34, pellets: 1, spread: 0.2, cooldown: 1.2, mag: 1, reload: 1.8, shell: true, kick: 2.4, side: 0.3, auto: false, range: 220, bloom: 0.5, zoom: 0.8,
    proj: {speed: 92, gravity: 3, kind: "arrow", life: 25}, pose: "gun_long", flash: 0.02, sfx: "mil_crossbow", c1: "#3a3a40", c2: "#b8bcc4", tier: 3, desc: "A winched crossbow. One heavy bolt, huge punch."},
};

/** Recipes: [out, count, inputs, station]. */
const RECIPES = [
  ["rnd_arrow", 8, [["stick", 2], ["iron_ingot", 1], ["fiber", 1]], "bench"],
  ["rnd_fire_arrow", 6, [["rnd_arrow", 6], ["coal", 1], ["fiber", 1]], "bench"],
  ["rnd_blast_arrow", 4, [["rnd_arrow", 4], ["coal", 2], ["slag_chunk", 1]], "bench"],
  ["rnd_shock_arrow", 6, [["rnd_arrow", 6], ["copper_ingot", 1], ["glow_dust", 1]], "bench"],
  ["rnd_frost_arrow", 6, [["rnd_arrow", 6], ["snowball", 2]], "bench"],
  ["hunting_bow", 1, [["stick", 3], ["fiber", 3], ["#plank", 1]], "bench"],
  ["longbow", 1, [["stick", 2], ["#plank", 3], ["fiber", 4], ["iron_ingot", 1]], "bench"],
  ["repeater_crossbow", 1, [["iron_ingot", 4], ["#plank", 3], ["rope", 2], ["copper_ingot", 2]], "bench"],
  ["heavy_crossbow", 1, [["iron_ingot", 6], ["slag_steel", 2], ["rope", 3], ["#plank", 2]], "forge"],
];

/** Wear of a bow (shots before it breaks), how many arrows stack. */
const BOW_WEAR = 500, ARROW_STACK = 64;

/** Command. Registers the bows, the arrows and their recipes. @param {Function} item - items.js `item` @param {Function} R - items.js `R` */
export function registerBowItems(item, R) {
  Object.assign(GUNS, BOWS);
  Object.assign(AMMO, ARROWS);
  for (const [key, g] of Object.entries(BOWS)) item(key, g.name, "gun", {gun: key, mil: true, pose: g.pose, dur: BOW_WEAR, stack: 1, desc: g.desc, icon: {kind: "wpn_gun", c1: g.c1, c2: g.c2, style: key}});
  for (const [key, a] of Object.entries(ARROWS)) item(key, a.name, "ammo", {stack: ARROW_STACK, desc: a.desc, icon: {kind: "mil_ammo", c1: a.c1, style: "rnd_light"}});
  for (const [out, n, inputs, station] of RECIPES) R(out, n, inputs, station);
}
