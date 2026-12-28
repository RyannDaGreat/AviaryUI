/**
 * The shop demo (shopfronts295): the Shopfront Street, a front of every shop kind and every fair role to walk along, started at the west end of the first street,
 * looking east. The site is the flat dry ground of the midway funfair (funfair/demos.js), `tests/shopfronts.mjs` builds the street there and checks it.
 */
import {FAIR_SITES} from "../funfair/demos.js";

/** The kit: coins to try a shop, bread, a torch. */
const STREET_KIT = [["gnome_coin", 12], ["trail_loaf", 4], ["torch", 8]];
/** Where the visitor starts: this many blocks west of the first front, and how far north of the middle (the first street's middle line), in blocks. */
const START_WEST = 46, START_STREET_Z = -13.5, EYE_LIFT = 1, LOOK_EAST = -Math.PI / 2, START_PITCH = 0.05;
/** How close the demo's start must be to its subject (blocks), and how high above the ground the subject is. */
const SUBJECT_WITHIN = 60, SUBJECT_LIFT = 3;

const site = FAIR_SITES.midway;

export const SHOP_DEMOS = [{
  id: "shopfronts", name: "Shopfront Street", icon: "mdi:storefront",
  blurb: "A front for every shop kind, to walk along: two market streets and a fair row. Every seller stands in a stall, booth, tent, cart or small shop of its own, with a counter, goods on show, a lamp and a sign hung at its own height and angle. No two fronts are alike. The last row is the fair: cotton candy, candy apples, donuts, hot food, balloons, ring toss, a shooting gallery, a fortune teller and cider.",
  spec: {name: "Shopfront Street", seed: "penguin", mode: "survival", time: 0.42, give: STREET_KIT, extras: [{kind: "shopfronts", x: site.x, z: site.z}],
    player: {x: site.x - START_WEST + 0.5, y: site.L + EYE_LIFT, z: site.z + START_STREET_Z, yaw: LOOK_EAST, pitch: START_PITCH}},
  subject: {at: [site.x + 0.5, site.L + SUBJECT_LIFT, site.z + START_STREET_Z], within: SUBJECT_WITHIN},
}];
