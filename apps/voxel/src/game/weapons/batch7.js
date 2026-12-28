/**
 * The seventh batch of the front-line arsenal: the named guns of legend.js (variants of a base gun with a perk). They have no recipe: officer and heavy crates
 * (front/loot.js) and bosses (legend.js addBossDrops) hand them out. Registered by `registerBatch7Items`, called last in items.js.
 */
import {GUNS} from "../military/data.js";
import {LEGENDS, variantOf} from "./legend.js";
import {WEAPON_GUN_ART} from "./icons.js";

/** Wear of a gun (shots before it breaks), like the other front-line guns. */
const GUN_WEAR = 900;

/** Command. Registers the named guns (a GUNS row each, and the item). @param {Function} item - items.js `item` */
export function registerBatch7Items(item) {
  for (const [key, l] of Object.entries(LEGENDS)) {
    const gun = variantOf(GUNS[l.base], l);
    GUNS[key] = gun;
    const kind = WEAPON_GUN_ART[l.base] ? "wpn_gun" : "mil_gun"; // the front-line guns have their art in weapons/icons.js, the older ones in military/icons.js
    item(key, gun.name, "gun", {gun: key, mil: true, pose: gun.pose, dur: GUN_WEAR, stack: 1, desc: gun.desc, icon: {kind, c1: gun.c1, c2: gun.c2, style: l.base}});
  }
}
