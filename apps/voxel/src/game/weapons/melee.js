/**
 * More melee weapons for the front: a spear that reaches far, a war hammer that hits very hard and slowly, and a curved saber that cuts fast.
 * Same fields as weapons/batch3.js BLADES (damage, reach, cooldown, wear), merged into that table so the Field Guide and the tests see them.
 * Registered by `registerMeleeItems`, called last in items.js.
 */
import {BLADES} from "./batch3.js";

/** Melee weapons: `style` picks the icon painter (weapons/icons.js). Recipes are [inputs, station]. */
export const MELEE = {
  field_spear: {name: "Field Spear", damage: 9, reach: 4.8, cooldown: 0.55, dur: 420, c1: "#6a4a28", c2: "#c4c8cc", icon: "wpn_polearm", desc: "A long spear. Hits from far away.", recipe: [[["stick", 3], ["iron_ingot", 1], ["fiber", 2]], "bench"]},
  war_hammer: {name: "War Hammer", damage: 15, reach: 3.2, cooldown: 0.95, dur: 520, c1: "#4a3420", c2: "#8a8e98", icon: "wpn_polearm", desc: "A heavy steel head. Slow, and hits very hard.", recipe: [[["iron_ingot", 4], ["slag_steel", 1], ["#plank", 2]], "forge"]},
  dusk_saber: {name: "Dusk Saber", damage: 11, reach: 3.5, cooldown: 0.28, dur: 600, c1: "#2a2e36", c2: "#d4dce8", icon: "wpn_blade", desc: "A long curved blade. Very quick.", recipe: [[["iron_ingot", 3], ["slag_steel", 1], ["fiber", 2]], "forge"]},
};

/** Command. Adds the melee weapons to the blade table, registers them as items with their recipes. @param {Function} item - items.js `item` @param {Function} R - items.js `R` */
export function registerMeleeItems(item, R) {
  Object.assign(BLADES, MELEE);
  for (const [key, b] of Object.entries(MELEE)) {
    item(key, b.name, "weapon", {damage: b.damage, dur: b.dur, stack: 1, reach: b.reach, cooldown: b.cooldown, desc: b.desc, icon: {kind: b.icon, c1: b.c1, c2: b.c2, style: key}});
    R(key, 1, b.recipe[0], b.recipe[1]);
  }
}
