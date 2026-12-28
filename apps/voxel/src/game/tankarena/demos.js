/**
 * The Tank Arena demo, for demos.js to list (one import line there): it starts at the arena's place in the universe atlas (atlas.js), at
 * mid-morning, with nothing in the pack (the tanks are the kit).
 */
import {demoSpec, subjectOf} from "../universe/index.js";

/** Mid-morning: the low sun lights the valley from the east, so the shells and their trails read against the sky. */
const ARENA_TIME = 0.3;

export const ARENA_DEMOS = [{
  id: "tank_arena", name: "Tank Arena (turn-based)", icon: "mdi:tank",
  blurb: "Turn-based tank battles in a valley between two mountains. Drive a little, set angle and power, read the wind, pick from fifteen weapons and fire. Bots shoot back.",
  get spec() { return demoSpec("tank_arena", {name: "Tank Arena (turn-based)", mode: "survival", time: ARENA_TIME}); },
  get subject() { return subjectOf("tank_arena"); },
}];
