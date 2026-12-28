/**
 * More gun upgrades for the Gunsmith Bench: optics with their own zoom, grips, barrels, a muzzle brake and magazines. Same fields as weapons/data.js ATTACHMENTS
 * plus the shares `tuned` reads (weapons/progress.js): `spreadShare`, `kickShare`, `dmgShare`, `reloadShare`, `magShare`, `rangeShare` (reach), `zoom` (field of view
 * multiplier, lower is closer) and `overlay: false` for a sight with no dark scope ring. Only the best of each slot counts (the highest level the gun has reached,
 * `activeAttachments`). Merged into ATTACHMENTS by `registerAttachItems`, called last in items.js.
 */
import {ATTACHMENTS} from "./data.js";

/** The new upgrades. Recipes are [inputs, station]. */
export const ATTACH2 = {
  red_dot: {name: "Red Dot Sight", slot: "scope", level: 1, zoom: 0.85, overlay: false, spreadShare: 0.08, c1: "#7a2a2a", desc: "Keep it packed. Aim with a dot and a little zoom.", recipe: [[["iron_ingot", 1], ["lens", 1], ["glow_dust", 1]], "gunsmith"]},
  short_scope: {name: "Short Scope", slot: "scope", level: 2, zoom: 0.6, c1: "#3a4a5a", desc: "Keep it packed. Guns of level 2 or more zoom a little.", recipe: [[["iron_ingot", 2], ["lens", 1], ["fiber", 1]], "gunsmith"]},
  long_scope: {name: "Long Scope", slot: "scope", level: 6, zoom: 0.22, c1: "#2a2e38", desc: "Keep it packed. Guns of level 6 or more zoom very far.", recipe: [[["slag_steel", 1], ["iron_ingot", 2], ["lens", 2]], "gunsmith"]},
  vertical_grip: {name: "Vertical Grip", slot: "grip", level: 2, kickShare: 0.2, spreadShare: 0.1, c1: "#4a3a2a", desc: "Keep it packed. Guns of level 2 or more hold steadier.", recipe: [[["iron_ingot", 1], ["#plank", 1], ["fiber", 2]], "gunsmith"]},
  angled_grip: {name: "Angled Grip", slot: "grip", level: 4, reloadShare: 0.1, kickShare: 0.15, c1: "#3a4a3a", desc: "Keep it packed. Level 4 guns reload and settle faster.", recipe: [[["iron_ingot", 2], ["rope", 1], ["jelly", 1]], "gunsmith"]},
  compensator: {name: "Compensator", slot: "brake", level: 3, kickShare: 0.25, c1: "#5a5e68", desc: "Keep it packed. Guns of level 3 or more kick much less.", recipe: [[["iron_ingot", 2], ["slag_steel", 1]], "gunsmith"]},
  long_barrel: {name: "Long Barrel", slot: "barrel", level: 5, rangeShare: 0.3, dmgShare: 0.08, spreadShare: 0.15, c1: "#6a6e78", desc: "Keep it packed. Guns of level 5 or more reach further.", recipe: [[["iron_ingot", 4], ["slag_steel", 2]], "gunsmith"]},
  quick_mag: {name: "Quick Magazine", slot: "mag", level: 3, magShare: 0.1, reloadShare: 0.2, c1: "#6a5a3a", desc: "Keep it packed. Guns of level 3 or more swap magazines faster.", recipe: [[["iron_ingot", 2], ["fiber", 2], ["copper_ingot", 1]], "gunsmith"]},
  drum_mag: {name: "Drum Magazine", slot: "mag", level: 9, magShare: 1, reloadShare: -0.15, c1: "#8a6a2a", desc: "Keep it packed. Level 9 guns hold double, reload slower.", recipe: [[["iron_ingot", 4], ["copper_ingot", 3], ["slag_steel", 1]], "gunsmith"]},
};

/** Command. Adds the upgrades to ATTACHMENTS and registers their items and recipes. @param {Function} item - items.js `item` @param {Function} R - items.js `R` */
export function registerAttachItems(item, R) {
  Object.assign(ATTACHMENTS, ATTACH2);
  for (const [key, a] of Object.entries(ATTACH2)) { item(key, a.name, "gadget", {stack: 1, desc: a.desc, icon: {kind: "wpn_attach", c1: a.c1, style: key}}); R(key, 1, a.recipe[0], a.recipe[1]); }
}
