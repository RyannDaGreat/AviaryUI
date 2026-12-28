/**
 * Items you throw by hand (throwables/): the snowball, and its recipes to and from a snow block. Registered last in items.js so saved item
 * ids never move. Held with the arsenal grenade's overhand throw pose (arsenal/poses.js arsenal_throw).
 */
import {BALLS_PER_BLOCK} from "./snowball.js";

/**
 * Command. Registers the throwable items and their recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, o)`
 * @param {Function} R - items.js recipe adder `R(out, n, ins, station)`
 */
export function registerThrowableItems(item, R) {
  // stack: the shared stack size of every material (items.js item() default), not a snowball limit
  item("snowball", "Snowball", "gadget", {hold: "arsenal_throw", throwable: "snowball", icon: {kind: "snowball", c1: "#f4f8fc", c2: "#b8cede"},
    desc: "Throw it to knock things back. Hurts fire creatures."});
  R("snow", 1, [["snowball", BALLS_PER_BLOCK]]);
  R("snowball", BALLS_PER_BLOCK, [["snow", 1]]);
}
