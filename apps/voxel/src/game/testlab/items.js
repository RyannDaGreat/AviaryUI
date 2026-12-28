/**
 * The facility's old Gate Emitter: registered so saved item ids never move, but replaced by the Portal Gun (`replacedBy`: inventories
 * load it as one, the creative pack hides it). The case hands out the Portal Gun itself (testlab/runtime.js).
 */
import {LEGACY_GUN_KEY, LEGACY_GUN_NAME} from "./constants.js";

/**
 * Command. Registers the Gate Emitter. Called from items.js at the very end (saved item ids never move).
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 */
export function registerTestlabItems(item) {
  item(LEGACY_GUN_KEY, LEGACY_GUN_NAME, "gadget", {stack: 1, replacedBy: "portal_gun", hold: "portalgun", icon: {kind: "portal_gun", c1: "#ff4a26", c2: "#2f8cff"}});
}
