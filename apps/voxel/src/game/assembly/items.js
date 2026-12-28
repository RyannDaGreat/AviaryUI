/**
 * The Hot-Air Balloon item (assembly/balloon.js) and the Submarine item (assembly/submarine.js): craft it at a bench, right click the ground with it to set the balloon up, sneak and right click its helm to pack it up again.
 * Registered last in items.js, so saved item ids never move.
 */
import {hex, lighten, darken} from "../textures/color.js";

/**
 * Command. Registers the balloon item and its recipe.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 */
export function registerBalloonItems(item, R) {
  item("hot_air_balloon", "Hot-Air Balloon", "gadget", {stack: 1, icon: {kind: "balloon", c1: "#c8412f", c2: "#f0ece0"}, desc: "Place on flat ground. Space rises, Shift sinks, the wind steers."});
  R("hot_air_balloon", 1, [["#fluff", 24], ["#plank", 9], ["rope", 12], ["lantern", 1], ["ship_helm", 1]], "bench");
}

/** Command. Balloon: a striped round envelope over two ropes and a basket. c1 is the red stripe, c2 the cloth stripe. */
function balloon(p, ic) {
  const red = hex(ic.c1), cloth = hex(ic.c2), wood = hex("#8a6038"), rope = hex("#b8975a");
  const centre = 7.5, across = 6, tall = 4.6, top = 1;
  for (let y = top; y <= 9; y++) {
    const half = Math.round(across * Math.sqrt(Math.max(0, 1 - ((y - 5) / tall) ** 2)));
    for (let x = Math.round(centre - half); x < Math.round(centre + half); x++) {
      const stripe = ((x >> 1) % 2 === 0) ? red : cloth, edge = x >= Math.round(centre + half) - 2;
      p.set(x, y, edge ? darken(stripe, 0.25) : x <= Math.round(centre - half) + 1 ? lighten(stripe, 0.2) : stripe);
    }
  }
  p.line(5, 9, 6, 12, rope); p.line(10, 9, 9, 12, rope);
  p.rect(6, 12, 4, 2, wood); p.rect(6, 12, 4, 1, lighten(wood, 0.3));
}

export const BALLOON_ICON_PAINTERS = {balloon};

/**
 * Command. Registers the Submarine item and its recipe. A later registration than the balloon's (items.js calls it at the very end), so no saved item id moves.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 */
export function registerSubmarineItem(item, R) {
  item("submarine", "Submarine", "gadget", {stack: 1, icon: {kind: "submarine", c1: "#4e5460", c2: "#408e82"}, aliases: ["sub", "submersible", "u-boat"],
    desc: "Put it on deep water and climb in. Space rises, Shift dives."});
  R("submarine", 1, [["iron_ingot", 24], ["copper_ingot", 8], ["glass", 10], ["lantern", 1], ["ship_helm", 1]], "bench");
}

/** Command. Submarine: a side view, a rounded iron hull with a copper band, a glass canopy and ports, a fin on top and a screw behind. c1 is the hull iron, c2 the copper band. */
function submarine(p, ic) {
  const iron = hex(ic.c1), copper = hex(ic.c2), glass = hex("#9fd8e8");
  p.rect(3, 7, 10, 5, iron); p.rect(2, 8, 12, 3, iron); p.rect(3, 7, 10, 1, lighten(iron, 0.3));   // the hull, lit along the top
  p.rect(3, 11, 10, 1, darken(iron, 0.35));                                                       // the belly in shade
  p.rect(8, 7, 2, 5, copper); p.rect(4, 7, 1, 5, copper);                                         // two copper bands
  p.rect(6, 5, 3, 2, iron); p.rect(7, 5, 1, 2, glass); p.set(6, 4, darken(iron, 0.2));            // the conning fin with a glass top
  p.set(4, 9, glass); p.set(6, 9, glass); p.set(11, 9, glass);                                    // ports
  p.rect(13, 8, 1, 3, copper); p.set(14, 7, darken(copper, 0.3)); p.set(14, 11, darken(copper, 0.3)); // the screw
  p.rect(1, 9, 1, 1, lighten(glass, 0.3));                                                        // the bow viewport
}

export const SUBMARINE_ICON_PAINTERS = {submarine};
