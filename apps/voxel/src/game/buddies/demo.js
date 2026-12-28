/**
 * The Buddy demo rows, for demos.js to list after its own: the Buddy Meadow (built at run time by meadow.js, kept apart so this list stays light)
 * and the four gyms (each at its place in the universe atlas, gyms/atlas.js).
 */
import {demoSpec, subjectOf} from "../universe/index.js";
import {GYM_PLACES} from "./gyms/atlas.js";

/** What a visitor carries: twig and copper balls, a sword to weaken creatures, food for the Buddy and for you. */
export const MEADOW_KIT = [["twig_ball", 12], ["copper_ball", 4], ["iron_sword", 1], ["berries", 12], ["trail_loaf", 4], ["torch", 8]];
/** Sundown: dark enough that zombies come out and do not burn (night.js BURN_DAY), light enough to see the meadow. */
export const MEADOW_TIME = 0.475;
/** The sample world of the demo (the universe seed, as in demos.js SAMPLE_SEED). */
const SAMPLE = "penguin";
/** The meadow is built at run time around the start, so only this many blocks ahead must be clear for the demo checker. */
const MEADOW_VIEW = 3;

/** What a gym visitor carries (the gym gives a first visitor a team of Buddies): balls, food for the Buddies, torches. */
const GYM_KIT = [["copper_ball", 6], ["berries", 16], ["trail_loaf", 6], ["torch", 12]];
/** A gym visit starts at a quarter past dawn, so the yard is lit. */
const GYM_TIME = 0.25;

/** Demos of the Buddyballs, for demos.js to list after its own. */
export const BUDDY_DEMOS = [
  {
    id: "buddy_meadow", name: "Buddy Meadow", icon: "mdi:circle-half-full", blurb: "A fenced meadow at sundown full of gentle creatures. Throw a Buddyball to catch one, then let your Buddy meet the zombies at the gate.",
    spec: {name: "Buddy Meadow", seed: SAMPLE, mode: "survival", time: MEADOW_TIME, districts: false, build: "buddy_meadow", give: MEADOW_KIT},
    subject: {open: true, length: MEADOW_VIEW}, // the meadow is built at run time around the start (buddies/meadow.js)
  },
  ...GYM_PLACES.map(([id, name, icon, blurb]) => ({id, name, icon, blurb,
    get spec() { return demoSpec(id, {name, mode: "survival", time: GYM_TIME, give: GYM_KIT, build: id}); }, // build: gyms/sites.js raises the gym at once
    get subject() { return subjectOf(id); }})), // the gym's place in the atlas (gyms/atlas.js); gyms/sites.js raises the gym when the land is in
];
