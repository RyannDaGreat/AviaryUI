/**
 * The eighth batch of the front-line arsenal: tank shell variants (weapons/mounts.js). Registered by `registerBatch8Items`, called last in items.js.
 */
import {AMMO} from "../military/data.js";
import {MOUNT_AMMO, MOUNT_RECIPES} from "./mounts.js";

/** How many shells stack. */
const SHELL_STACK = 16;

/** Command. Registers the shell variants and their recipes. @param {Function} item - items.js `item` @param {Function} R - items.js `R` */
export function registerBatch8Items(item, R) {
  Object.assign(AMMO, MOUNT_AMMO);
  for (const [key, a] of Object.entries(MOUNT_AMMO)) item(key, a.name, "ammo", {stack: SHELL_STACK, desc: a.desc, icon: {kind: "mil_ammo", c1: a.c1, style: "tank_shell"}});
  for (const [out, n, inputs, station] of MOUNT_RECIPES) R(out, n, inputs, station);
}
