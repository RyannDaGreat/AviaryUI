/**
 * Demos of the bestiary (demos.js lists them): each starts at its atlas row (bestiary/atlas.js), the nearest site of its kind in the sample
 * world. Only the sites whose residents are built appear.
 */
import {demoSpec, subjectOf} from "../universe/index.js";
import {LIVE} from "./sites.js";

/** Kit: food, light, a sword, bandages. */
const KIT = [["trail_loaf", 6], ["torch", 8], ["iron_sword", 1], ["bandage", 4]];
/** The outlaw camps shoot back: the kit plus a rifle and a pistol from the arsenal (military/data.js) with ammo for a fight. */
const GUN_KIT = [...KIT, ["ranger_rifle", 1], ["rnd_rifle", 60], ["pocket_pistol", 1], ["rnd_light", 48]];

/** Pure function. A demo row at a site kind's atlas row. @example demo("safari", "Safari", "mdi:binoculars", "...", 0.28).id // "safari" */
const demo = (kind, name, icon, blurb, time, kit = KIT) => ({
  id: kind, name, icon, blurb, kind,
  get spec() { return demoSpec(kind, {name, mode: "survival", time, give: kit}); },
  get subject() { return subjectOf(kind); },
});

export const BESTIARY_DEMOS = [
  demo("safari", "Safari", "mdi:binoculars", "A lookout over a waterhole on the open savanna. Giraffes browse the tree, zebras graze, elephants come to drink; lions doze in the shade by day. Climb the deck and watch, or walk in: most are shy, a few are not.", 0.28),
  demo("bandit_camp", "Bandit camp", "mdi:campfire", "A bandit camp behind a palisade. One shout and the whole camp comes. A gunman glints red before he fires, then ducks behind a crate to reload: rush him then. The chief carries the armoury key.", 0.3, GUN_KIT),
  demo("pirate_cove", "Pirate cove", "mdi:skull-crossbones", "A beached pirate ship. Keep out of the parrot's sight to sneak in; a blunderbuss fizzes before the shot, so get behind something. The captain parries from the front and draws a revolver at range.", 0.3, GUN_KIT),
  demo("dragon_crag", "Dragon crag", "mdi:fire", "The deadliest place in the world: a crag of basalt and ash with a spiral way up to the Cinder Dragon's roost. Watch for the hiss, the screech and the glowing throat; strike the throat while it glows.", 0.3),
].filter(d => LIVE.has(d.kind));
