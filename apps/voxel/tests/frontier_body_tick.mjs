// A body walks the same whatever the frame length: the share of walking seconds spent pressed on a wall (hit a wall and moved less than 90 percent of the speed cap) is about the same at frames of 16 ms, 0.1 s and 1 s.
// The route-search wait and budget are in game seconds (bodies.js SEARCH_SPACING, SEARCH_CELLS_PER_SECOND); counted in frames they made a long frame walk into walls for seconds (Coldfield: 9-26 percent at 1 s, 0-6 at 0.1 s).
// Run: node tests/frontier_body_tick.mjs   Exit code 1 on a failure. Slow (the 16 ms run is 60 frames a second of game time).
import {makeHeadTown, DAY_SECONDS} from "../src/game/frontier/match/headtown.js";
import {runDays} from "../src/game/frontier/match/embody.js";
import {Bodies, CATCHUP, RUN_MAX} from "../src/game/frontier/world/bodies.js";
import {SPEED_CEILING} from "../src/game/frontier/world/walkspeed.js";

const TOWN = 1; // Coldfield, 63 villagers
const START = 1.3, WINDOW_SECONDS = 120; // a stretch of the morning (clock in days), game seconds
const TICKS = [0.016, 0.1, 1];
// Percentage points between the largest and the smallest share. Measured spread: 9.5 before the route wait and budget were in game seconds, 0.2 after; then 0.6 on the 16/33/50 ms trio because bodies.js turned at a
// waypoint 0.3 blocks away (a 16 ms frame turned earlier than a 50 ms one and cut corners into walls: 2.00 / 1.48 / 1.43 percent, spread over window starts at one frame length only 0.1), fixed with WAYPOINT_REACHED 0.1
// (1.32 / 1.13 / 1.35 / 1.32 percent at 16 / 33 / 50 / 100 ms, agents/.scratchpad/body10/probe_tick.mjs). Not an owner number.
const TOLERANCE = 1;
const HIT_FRACTION = 0.9; // moved less than this share of the speed cap while hitting a wall = pressed on it
const DARK_SPEED = 0.5; // bodies.js DARK_SPEED

/** Command. Runs the town for WINDOW_SECONDS at one tick and returns the share (percent) of walk-intent seconds pressed on a wall. Patches Bodies.prototype.advance for the run and restores it. */
function slideShare(tick) {
  const head = makeHeadTown({simId: "v7", townId: TOWN, work: true});
  head.rt.clock = START;
  const orig = Bodies.prototype.advance;
  let walk = 0, slide = 0;
  Bodies.prototype.advance = function (e, st, w, h, pace, ws, still) {
    const b = e.mob.body, x0 = b.x, z0 = b.z, gap0 = Math.hypot(w.x - b.x, w.z - b.z), under = this.underfoot(b), vmax = Math.min(SPEED_CEILING, Math.min(RUN_MAX, ws * pace * CATCHUP) * under * (st.dark ? DARK_SPEED : 1));
    const r = orig.call(this, e, st, w, h, pace, ws, still);
    if (!w.moving || still || gap0 < 0.02) return r;
    walk += h;
    if (b.hitWall && b.onGround && Math.hypot(b.x - x0, b.z - z0) < HIT_FRACTION * vmax * h) slide += h;
    return r;
  };
  try { runDays(head, WINDOW_SECONDS / DAY_SECONDS, {tick}); } finally { Bodies.prototype.advance = orig; }
  return {walk, share: 100 * slide / walk};
}

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const runs = TICKS.map(tick => ({tick, ...slideShare(tick)}));
for (const r of runs) console.log(`tick ${r.tick} s: walk-intent seconds ${r.walk.toFixed(0)}, pressed on a wall ${r.share.toFixed(1)} percent`);
const shares = runs.map(r => r.share);
check(Math.max(...shares) - Math.min(...shares) <= TOLERANCE, `wall share at frames of ${TICKS.join(", ")} s within ${TOLERANCE} points: ${shares.map(s => s.toFixed(1)).join(", ")}`);
if (failed) { console.log(failed + " FAILED"); process.exit(1); }
console.log("all ok");
