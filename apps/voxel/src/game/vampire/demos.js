/**
 * The Vampire Castle demo, for demos.js to list (one import line there): it starts at the castle's place in the universe atlas (atlas.js), at dusk,
 * with a kit that makes the cheat plain: torches and a lantern to shadow the vampires with, a sword, and bandages.
 */
import {demoSpec, subjectOf} from "../universe/index.js";
import {tierSet} from "../armor/catalog.js";

/** Dusk: the sun is down, so the vampires are out on their grounds and the pikes stand against the last red light. */
const DUSK = 0.54;
/** What a visitor carries: light first (the whole trick), then a sword, bread and bandages, and two Plague Cures (they lift a vampire's curse too, vampire/curse.js). */
const KIT = [["torch", 24], ["hand_lantern", 1], ["glow_stick", 8], ["iron_sword", 1], ["trail_loaf", 6], ["bandage", 6], ["antidote", 2]];

export const VAMPIRE_DEMOS = [{
  id: "vampire_castle", name: "Vampire Castle", icon: "mdi:castle",
  blurb: "A dark castle on a crag, a road lined with pikes, and vampires that keep to their grounds. Sunlight burns them, and so does a lamp held close. Walk up at dusk with your torches; the Lord sleeps in the crypt. A bite may curse you: a minute and a half later you are a vampire (quick at night, burning in the sun, left alone by the castle) until you drink a Plague Cure.",
  get spec() { return demoSpec("vampire_castle", {name: "Vampire Castle", mode: "survival", time: DUSK, give: KIT, wear: tierSet("hide")}); },
  get subject() { return subjectOf("vampire_castle"); },
}];
