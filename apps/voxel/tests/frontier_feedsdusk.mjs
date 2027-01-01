// A hungry body on a duty that looks for food is not sent home by the dusk walk budget (day/emergent.js stopRule; need2's K1: a man 250 blocks from home, bar at the low mark, dropped from the unfed duty after 30 s, ate only after the night).
// Not invented numbers: the bar level is hunger.js SPRINT_BLOCKED, the dusk is the day's own duskAt. On the old code the first case answers "home". Run: node tests/frontier_feedsdusk.mjs (a stand-in day, a second)
import assert from "node:assert/strict";
import {EmergentDays} from "../src/game/frontier/world/day/emergent.js";
import {SPRINT_BLOCKED} from "../src/game/frontier/world/day/hunger.js";

const DAY_S = 1000, DUSK = 0.5, LATE_BY_WALK = 480 /* now: 20 s of walk would reach the dusk at 500 s */, LONG_WALK_S = 60, FED_BAR = 15;
const dayOf = (now, {hasMeal = false} = {}) => ({av: {g: {ages: {daySeconds: DAY_S}}}, rule: "body", duskAt: DUSK, hourOf: () => now, hasPackMeal: () => hasMeal, mealAtHome: () => true});
const stop = (day, bar, duty, dark = false) => EmergentDays.prototype.stopRule.call(day, {bar: {hunger: bar}}, {}, LONG_WALK_S, dark, duty);
const FEEDS = {id: "unfed", feeds: true}, PLAIN = {id: "mend", feeds: false};

assert.equal(stop(dayOf(LATE_BY_WALK), SPRINT_BLOCKED, FEEDS), null, "hungry, no meal in the pack, on a food duty: the walk budget does not end it");
assert.equal(stop(dayOf(LATE_BY_WALK), FED_BAR, FEEDS), "home", "not hungry: the dusk sends him home as before");
assert.equal(stop(dayOf(LATE_BY_WALK, {hasMeal: true}), SPRINT_BLOCKED, FEEDS), "home", "hungry but he carries a meal: he eats it on the way home, so home it is");
assert.equal(stop(dayOf(LATE_BY_WALK), SPRINT_BLOCKED, PLAIN), "home", "a duty that does not look for food is ended by the dusk");
assert.equal(stop(dayOf(LATE_BY_WALK), SPRINT_BLOCKED, FEEDS, true), "dark", "the dark still ends it (the light rule)");
console.log("frontier_feedsdusk passed");
