/** Places rows of the ship (places.js registers them): the beam station on the ground, the bridge, engineering and the Lantern of the nearest Hesper. */
import {placeSpot} from "./site.js";

/** Menu group of the rows. */
const GROUP = "Starship Hesper";
/** Best hour: late morning, the land below lit and the ship's lights showing. */
const MORNING = 0.18;

/**
 * Pure function. A Places row for a named place of the nearest ship.
 *
 * @example row("bridge", "Starship Hesper: bridge", "...").id // "ship:bridge"
 */
const row = (name, label, blurb) => ({id: `ship:${name}`, label, group: GROUP, blurb, time: MORNING,
  locate: (gen, from) => { const site = gen.vast.nearest("ship", from.x, from.z); return site && placeSpot(site, name); }});

export const PLACES = [
  row("station", "Starship Hesper: beam station", "The little station on the ground under the survey ship. Stand on the pad to go up."),
  row("bridge", "Starship Hesper: bridge", "The bridge of the survey ship Hesper, 300 blocks over the land, with the crew at their stations."),
  row("engineering", "Starship Hesper: engineering", "Three decks tall, with the glowing drive core in the middle and galleries round it."),
  row("lantern", "Starship Hesper: the Lantern", "A glass lounge under the saucer with a glass floor. The land is a long way down."),
];
