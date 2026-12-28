// Places arrival checker without a browser: for every kind of the Places registry (src/game/places.js) it finds the nearest instance from a few
// origins, arrives like the game does (an exact spot is stood on as given, any other is settled on open ground; the player then falls to the ground)
// and runs the arrival checks of src/game/arrival.js (src/game/startcheck.js): solid ground, no lava or drop in the first steps, no wall in the face,
// the focus (the middle of the structure) in view and not hidden, or an open view where a spot has no focus.
// Run: node tests/places_node.mjs [kindIdPart ...]     Exit code 1 when a kind fails.
import {placeKinds, locate, terrainFor} from "../src/game/places.js";
import {findOpenGround} from "../src/game/spawn.js";
import {viewProblems} from "../src/game/arrival.js";
import {LiteWorld, landY} from "./lite_world.mjs";

const SEED = "penguin";
/** Where the searches start (x, z): the world's middle and two far corners, so a kind is checked at three different places. */
const ORIGINS = [[0, 0], [2500, 1800], [-2200, -2600]];
/** The most an arrival may fall before it counts as arriving in mid-air. */
const MAX_SETTLE_FALL = 1.5;

const wanted = process.argv.slice(2), terrain = terrainFor(SEED), world = new LiteWorld(SEED);
let failed = 0, checked = 0;
for (const kind of placeKinds()) {
  if (wanted.length && !wanted.some(w => kind.id.includes(w))) continue;
  for (const [ox, oz] of ORIGINS) {
    let spot;
    try { spot = locate(kind.id, terrain, {x: ox, z: oz}); } catch (e) { console.log("FAIL", kind.id.padEnd(34), `locate threw from ${ox},${oz}: ${e.message}`); failed++; continue; }
    if (!spot) { console.log("none", kind.id.padEnd(34), `from ${ox},${oz}`); continue; }
    let [x, y, z] = [spot.x, spot.y, spot.z];
    if (!spot.exact) [x, y, z] = findOpenGround(world, Math.floor(x), Math.floor(z));
    const ground = landY(world, x, y, z), problems = [];
    if (y - ground > MAX_SETTLE_FALL) problems.push(`arrives ${(y - ground).toFixed(1)} blocks above the ground`);
    problems.push(...viewProblems(world, [x, ground, z], spot.yaw ?? 0, spot.pitch ?? 0, spot.focus));
    checked++;
    if (problems.length) failed++;
    console.log(problems.length ? "FAIL" : "ok  ", kind.id.padEnd(34), `from ${ox},${oz}`.padEnd(16), problems.join("; "), JSON.stringify({pos: [x, ground, z].map(v => +v.toFixed(1)), yaw: +(spot.yaw ?? 0).toFixed(2), moved: !!spot.focus && spot.exact}));
  }
}
console.log(`${checked - failed}/${checked} arrivals pass`);
process.exit(failed ? 1 : 0);
