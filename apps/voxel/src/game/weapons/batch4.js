/**
 * The fourth batch of the front-line arsenal: the thrown weapons (thrown.js: frag, smoke, flashbang, claymore). Registered by `registerBatch4Items`,
 * called last in items.js (older ids never move). The designs join the arsenal's WEAPONS table so arsenal/runtime.js throws them.
 */
import {WEAPONS} from "../arsenal/designs.js";
import {THROWN, THROWN_RECIPES} from "./thrown.js";

/** Grenades come in stacks; this many fit one pack slot (as arsenal/items.js). */
const THROWN_STACK = 16;

/**
 * Command. Registers the thrown weapons and their recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function
 */
export function registerBatch4Items(item, R) {
  Object.assign(WEAPONS, THROWN);
  for (const [key, w] of Object.entries(THROWN)) item(key, w.name, "gun", {arsenal: key, pose: w.pose, stack: THROWN_STACK, desc: w.desc, icon: {kind: "wpn_throw", style: key, c1: w.c1, c2: w.c2}});
  for (const [out, n, inputs, station] of THROWN_RECIPES) R(out, n, inputs, station);
}
