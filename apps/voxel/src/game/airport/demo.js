/**
 * The Airport demo (Demos menu): the sample world at the era of the airport (ERA_AIRPORT), started on the plaza in front of the terminal of the nearest airport, looking in.
 * The start is the Places row "airport" (places.js) of that world, so the demo and the row never disagree.
 */
import {locate, terrainFor} from "../places.js";
import {ERA_AIRPORT} from "../world/era.js";

/** What a visitor carries: a snack, a torch and a few coins for the cafe and the shop. */
const KIT = [["trail_loaf", 4], ["torch", 4], ["gnome_coin", 20]];
/** Late morning: the runway and the planes are lit and the shadows are short. */
const MORNING = 0.2;
const SEED = "penguin";

/** Query (memoized). The spot of the nearest airport of the sample world. */
const spot = (() => { let memo; return () => memo ??= locate("airport", terrainFor(SEED, ERA_AIRPORT), {x: 0, z: 0}); })();

export const AIRPORT_DEMOS = [{
  id: "airport", name: "Airport", icon: "mdi:airport",
  blurb: "A civil airport on flat land: a runway with numbers and lights, a terminal with check-in, a cafe, a shop and four gates, a control tower, hangars with planes you can fly, and a glider behind a biplane for a scenic flight. Rare in the world: look beside the big cities, or find one alone.",
  get spec() { const s = spot(); return {name: "Airport", seed: SEED, era: ERA_AIRPORT, mode: "survival", time: MORNING, give: KIT, player: {x: s.x, y: s.exact ? s.y : undefined, z: s.z, yaw: s.yaw, pitch: s.pitch ?? 0}}; },
  get subject() { const s = spot(); return s.focus ? {focus: s.focus} : {open: true}; },
}];
