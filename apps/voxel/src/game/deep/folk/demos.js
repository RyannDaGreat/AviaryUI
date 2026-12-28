/**
 * The demo of the cave folk: a start beside the trader of a camp in the Root Caverns, with coins and goods to trade. The start is the Places spot of that camp in the
 * sample world (deep/places.js `findCamp`); tests/folk_places.mjs checks that it still is. A change to a camp's placement can move it: run the test and copy the spot.
 */
import {demoAt, BASICS} from "../biomes/nook_demos.js";

/** Where to start: [x, y, z, yaw]. */
const STARTS = {cave_folk: [-144.5, -80, -215.5, 1.571]};
/** What to carry to the camp: coins, and goods the folk ask for. */
const TRADE_GOODS = [["gnome_coin", 20], ["glow_dust", 12], ["bone", 12], ["iron_lump", 8], ["shard_amber", 3]];

export const FOLK_STARTS = STARTS;
export const FOLK_DEMOS = [
  demoAt(STARTS, "cave_folk", "Cave Folk Camp", "mdi:campfire", "A lamp post, a stall and a trader in the Root Caverns, with guards. Trade, bring the trader what it asks for, and read its card. Hit one of its people and the guards come.", [...BASICS, ...TRADE_GOODS]),
];
