/**
 * Places rows of the liminal places in the home world: the field stair and spots inside its mall, and the nearest seam (a scrap of the
 * Yellow Rooms in a field). Each looks up the nearest site through the big-structure grid (vast/index.js `nearest`).
 */
import {spots} from "./plan.js";
import {seamSpot} from "../seam.js";
import {GROUP} from "../places.js";

/** Query. The nearest site of a kind, or null (and null in a world without the home world's structures, like an Age). */
const nearest = (gen, kind, from) => gen.vast?.nearest(kind, from.x, from.z) ?? null;

/** Pure function. A spot row from a plan.js spots() entry [x, y, z, yaw, pitch?, focus?]. @example spotOf([1.5, 40, 2.5, 0]) // {x: 1.5, y: 40, z: 2.5, yaw: 0, pitch: 0, exact: true} */
const spotOf = ([x, y, z, yaw, pitch = 0, focus]) => ({x, y, z, yaw, pitch, exact: true, ...(focus && {focus})});

/** Pure function. A Places row for a spot of the nearest mall. */
const mallRow = (key, label, blurb, time = 0.3) => ({id: `fieldstair:${key}`, label, group: GROUP, blurb, time,
  locate: (gen, from) => { const s = nearest(gen, "fieldstair", from); return s && spotOf(spots(s)[key]); }});

export const PLACES = [
  mallRow("field", "Backrooms: the stair in the field", "A concrete stair opening alone in an open field, with a rail round it. It goes down a long, long way.", 0.62),
  mallRow("stair", "Backrooms: the long stair, halfway down", "Halfway down the field stair: lights, then dark, then lights, and a landing every sixteen steps."),
  mallRow("atrium", "Backrooms: the dead mall: the atrium", "The middle of the buried mall: a false skylight, a fountain and escalators. Its lights and music wake when you get here."),
  mallRow("lower", "Backrooms: the dead mall: the lower concourse", "The lower floor of shops, its far end overgrown with grass and trees under the ceiling."),
  mallRow("food", "Backrooms: the dead mall: the food court", "Two storeys high, counters with lit signs and rows of empty tables."),
  mallRow("forest", "Backrooms: the dead mall: the forest shop", "A shop whose grille opens onto a forest at night, under the ground."),
  mallRow("service", "Backrooms: the dead mall: the service corridor", "Bare concrete behind the shops, a loading dock whose door opens onto rock, and a patch of yellow wallpaper that should not be there."),
  {id: "liminal:seam", label: "Backrooms: a scrap of yellow wall in a field", group: GROUP, time: 0.3,
    blurb: "A piece of yellow wallpapered wall standing alone in the grass, with damp carpet and one humming light. Walk into the middle of it.",
    locate: (gen, from) => { const s = nearest(gen, "seam", from); return s && seamSpot(s); }},
];
