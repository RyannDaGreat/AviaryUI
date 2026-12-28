// The moving stairs of the Sunken Library (library/stairs.js): the heading at each dock puts the end of the deck on the ring of the floor above, the deck climbs in half block steps
// that a player can walk, the swing is a smooth, repeating function of the clock, and each flight runs a quarter period behind the one below.
// Run: node tests/library293_stairs.mjs     Exit code 1 when a check fails.
import {dockHeading, flightHeading, swingFraction, deckBlocks, TIMING, DECK} from "../src/game/library/stairs.js";
import {swingStairs, RW, SWING} from "../src/game/deep/biomes/library_layout.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const RAD = Math.PI / 180, STEP_HEIGHT = 0.6, TIP_TOLERANCE = 0.05, MOTION_STEP = 0.01;

for (const s of swingStairs()) {
  const hinge = [RW * Math.cos(s.pivot * RAD), RW * Math.sin(s.pivot * RAD)];
  for (const side of [-1, 1]) {
    const h = dockHeading(s, side) * RAD, tip = [hinge[0] + s.run * Math.cos(h), hinge[1] + s.run * Math.sin(h)], want = RW + SWING.overlap, at = Math.hypot(...tip);
    const dockAngle = ((Math.atan2(tip[1], tip[0]) / RAD) % 360 + 360) % 360, wantAngle = (s.pivot + side * s.dock + 360) % 360;
    check(`flight ${s.m}, dock ${side}: the end of the deck is ${want} blocks from the middle, at the dock angle`, Math.abs(at - want) < TIP_TOLERANCE && Math.abs(dockAngle - wantAngle) < TIP_TOLERANCE, `${at.toFixed(3)} at ${dockAngle.toFixed(2)} (want ${wantAngle.toFixed(2)})`);
  }
  check(`flight ${s.m}: the swing passes the heading straight at the middle of the well`, Math.abs((((flightHeading(s, 0.5) - (s.pivot + 180)) % 360) + 540) % 360 - 180) < 0.5, flightHeading(s, 0.5).toFixed(1));
}

const ids = {step: 1, slab: 2, rail: 3}, deck = deckBlocks(SWING.run, ids), top = new Map();
for (const [x, y, , id] of deck) if (id !== ids.rail) top.set(x, Math.max(top.get(x) ?? -1, y + (id === ids.slab ? 0.5 : 1)));
const rises = [...top.keys()].sort((a, b) => a - b).map((x, i, xs) => top.get(x) - (i ? top.get(xs[i - 1]) : 0));
check("the deck is as wide as it says and has a fence on both edges", deck.filter(c => c[0] === 5 && c[3] !== ids.rail).length === DECK.width && deck.filter(c => c[0] === 5 && c[3] === ids.rail).length === 2);
check("no step rises more than a player steps up", rises.every(r => r >= 0 && r <= STEP_HEIGHT), rises.join());
check("the deck climbs to half a block under the floor above (it ends under the ring, not in the same plane)", top.get(SWING.run - 1) === 8.5 && top.get(0) === 0.5, `${top.get(0)} .. ${top.get(SWING.run - 1)}`);

const period = 2 * (TIMING.dwell + TIMING.sweep);
check("a flight stands docked for the dwell and swings across in the sweep", swingFraction(0, 0) === 0 && swingFraction(0, TIMING.dwell - 0.01) === 0 && swingFraction(0, TIMING.dwell + TIMING.sweep + 0.01) === 1 && swingFraction(0, TIMING.dwell + TIMING.sweep + TIMING.dwell - 0.01) === 1);
let steps = 0, worst = 0;
for (let t = 0; t < 3 * period; t += MOTION_STEP) { worst = Math.max(worst, Math.abs(swingFraction(2, t + MOTION_STEP) - swingFraction(2, t))); steps++; }
check("the swing never jumps", worst < 0.01, `largest change in ${MOTION_STEP}s: ${worst.toFixed(4)}`);
check("it repeats every period", Math.abs(swingFraction(1, 3.3) - swingFraction(1, 3.3 + period)) < 1e-9);
check("each flight is a quarter period behind the one below", [1, 2, 3].every(m => Math.abs(swingFraction(m, 7.7) - swingFraction(0, 7.7 - m * period / 4)) < 1e-9));
check("the four flights are not all docked on one side at once", [0, 0.7, 1.9, 5.5, 12.5, 18.3].some(t => new Set([0, 1, 2, 3].map(m => swingFraction(m, t).toFixed(2))).size > 1));

console.log(failed ? `${failed} checks FAILED` : "all library stair checks passed");
process.exit(failed ? 1 : 0);
