// The great coaster demos (coasters/demos.js): each start is the standing spot of the first station of the plan it names, and the plan is the right style and length.
// Run: node tests/coaster_demos.mjs     Exit code 1 when a check fails (the message prints the numbers to put in COASTER_STARTS).
import {planAt} from "../src/game/structures.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {terrainFor} from "../src/game/places.js";
import {UNIVERSE_SEED} from "../src/game/universe/seed.js";
import {COASTER_STARTS, RIDGE_REQUEST, HYPER_REQUEST, EXTREME_REQUEST, WOODEN_REQUEST, INVERTED_REQUEST, LAUNCH_REQUEST, HELL_REQUEST, standAtStation} from "../src/game/coasters/demos.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const gen = terrainFor(UNIVERSE_SEED), ROUND = 1e-3, MIN_LENGTH = {ridge: 1500, hyper: 900, extreme: 1200, wild: 800, sky: 1000, wooden: 900, inverted: 900, launch: 750, hell: 5000}, FORCED = {ridge: RIDGE_REQUEST, hyper: HYPER_REQUEST, extreme: EXTREME_REQUEST, wooden: WOODEN_REQUEST, inverted: INVERTED_REQUEST, launch: LAUNCH_REQUEST, hell: HELL_REQUEST};
/** The grid cell of each natural coaster demo. */
const CELLS = {wild: [-1, 1], sky: [0, -3]};
const rounded = p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, +v.toFixed(3)]));

for (const style of ["ridge", "hyper", "extreme", "wild", "sky", "wooden", "inverted", "launch", "hell"]) {
  const plan = FORCED[style] ? forcedPlan(gen, FORCED[style]) : planAt(gen, "greatcoaster", ...CELLS[style]);
  check(`${style}: a ${style} coaster of at least ${MIN_LENGTH[style]} blocks`, plan?.coaster.style === style && plan.coaster.length >= MIN_LENGTH[style], `${plan?.coaster.style} ${plan?.coaster.length}`);
  const want = standAtStation(plan.coaster.course), have = COASTER_STARTS[style];
  check(`${style}: the start is the standing spot at its station`, ["x", "y", "z", "yaw", "pitch"].every(k => Math.abs(want[k] - have[k]) < 2 * ROUND), `want ${JSON.stringify(rounded(want))}`);
}
console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
