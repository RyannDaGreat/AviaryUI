/**
 * The sixth batch of the front-line arsenal: five special ammo kinds with effects (explosive, armour-piercing, shock, frost, thermite) that fit the old and new guns.
 * The effects themselves are in weapons/ammofx.js and military/guns.js. Registered by `registerBatch6Items`, called last in items.js.
 */
import {AMMO, GUNS} from "../military/data.js";

/** Ammo of the sixth batch, same fields as military/data.js AMMO plus the effect fields of weapons/ammofx.js. */
export const BATCH6_AMMO = {
  rnd_explosive: {name: "Explosive Rounds", c1: "#e8602a", dmg: 0.7, pierce: 0, blast: 1.2, tracer: [1, 0.55, 0.2], desc: "Burst on a creature. Weaker hit, small blast.", per: 8},
  rnd_ap: {name: "Armour-Piercing Rounds", c1: "#9aa0a8", dmg: 1.15, pierce: 4, breach: 6, tracer: [0.8, 0.82, 0.9], desc: "Go through hard walls and four creatures.", per: 10},
  rnd_shock: {name: "Shock Rounds", c1: "#8ab8ff", dmg: 0.85, pierce: 0, shock: 0.5, tracer: [0.55, 0.8, 1], desc: "A spark jumps to two creatures nearby.", per: 12},
  rnd_frost: {name: "Frost Rounds", c1: "#bfe8ff", dmg: 0.8, pierce: 0, chill: 3, tracer: [0.75, 0.92, 1], desc: "Slow what they hit for three seconds.", per: 12},
  rnd_thermite: {name: "Thermite Rounds", c1: "#ff9a3a", dmg: 0.9, pierce: 0, fire: true, burn: 7, tracer: [1, 0.7, 0.25], desc: "Burn what they hit for seven seconds.", per: 8},
};

/** Which guns take each new ammo kind (item keys). */
const RIFLES = ["assault_rifle", "battle_rifle", "marksman_rifle", "light_machine_gun", "squad_automatic", "carbine", "ranger_rifle", "minigun", "anti_materiel_rifle", "suppressed_sniper"];
const LIGHT = ["pocket_pistol", "marshal_revolver", "buzz_smg", "machine_pistol", "suppressed_pistol", "suppressed_smg", "magnum_pistol", "carbine", "assault_rifle", "battle_rifle", "squad_automatic"];
const AMMO_FITS = {
  rnd_explosive: ["assault_rifle", "battle_rifle", "marksman_rifle", "magnum_pistol", "ranger_rifle", "carbine", "squad_automatic", "light_machine_gun"],
  rnd_ap: RIFLES,
  rnd_shock: LIGHT,
  rnd_frost: LIGHT,
  rnd_thermite: RIFLES,
};

/** Recipes: [out, count, inputs, station]. */
const RECIPES = [
  ["rnd_explosive", 8, [["iron_ingot", 1], ["coal", 2], ["slag_chunk", 1]], "bench"],
  ["rnd_ap", 10, [["iron_ingot", 1], ["slag_steel", 1], ["coal", 1]], "bench"],
  ["rnd_shock", 12, [["copper_ingot", 2], ["glow_dust", 1]], "bench"],
  ["rnd_frost", 12, [["iron_ingot", 1], ["snowball", 2], ["coal", 1]], "bench"],
  ["rnd_thermite", 8, [["iron_ingot", 1], ["coal", 2], ["slag_chunk", 2]], "bench"],
];

/** How many rounds stack. */
const AMMO_STACK = 64;

/** Command. Registers the special ammo, adds it to the guns that take it, and the recipes. @param {Function} item - items.js `item` @param {Function} R - items.js `R` */
export function registerBatch6Items(item, R) {
  Object.assign(AMMO, BATCH6_AMMO);
  for (const [kind, guns] of Object.entries(AMMO_FITS)) for (const key of guns) if (!GUNS[key].ammo.includes(kind)) GUNS[key].ammo.push(kind);
  const style = {rnd_explosive: "rnd_rifle", rnd_ap: "rnd_rifle", rnd_shock: "rnd_light", rnd_frost: "rnd_light", rnd_thermite: "rnd_rifle"};
  for (const [key, a] of Object.entries(BATCH6_AMMO)) item(key, a.name, "ammo", {stack: AMMO_STACK, desc: a.desc, icon: {kind: "mil_ammo", c1: a.c1, style: style[key]}});
  for (const [out, n, inputs, station] of RECIPES) R(out, n, inputs, station);
}
