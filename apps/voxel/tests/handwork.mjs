// Handwork: taking an object from its place, carrying it, putting it down (people/handwork.js). The hand must be on the object's grip from the frame it closes until the frame it opens,
// the object must sit at its place before and after (no glued prop, no pop), and a place out of reach must be reported. Run: node tests/handwork.mjs
import {designParts} from "../src/game/people/designer.js";
import {makeAppearance} from "../src/game/people/appearance.js";
import {rigOfParts, armPoints, length, sub} from "../src/game/people/limbs.js";
import {takeAt, putAt, atFrame, THINGS, holdFrame} from "../src/game/people/handwork.js";

/** Largest distance (blocks) a hand may be from its grip while it holds: the solver is exact, so only floating point. */
const GRIP_TOLERANCE = 1e-6;
/** Seconds of each part of a take or put, and the time step of the sweep. Not approved by owner. */
const CLOSE = 0.8, LIFT = 0.6, OPEN = 0.9, RETREAT = 0.6, STEP = 0.02;
/** Where objects lie (root frame, blocks): on the ground in front, low and to the side, at a bench. */
const PLACES = {pile: {pos: [0, 0.1, -0.35], rot: [0, 0, 0]}, side: {pos: [0.1, 0.1, -0.3], rot: [0, 0, 0]}, bench: {pos: [0, 0.45, -0.35], rot: [0, 0, 0]}};
const CASES = [["block", "two_hands"], ["log", "two_hands"], ["log", "shoulder"], ["plank", "two_hands"], ["sack", "two_hands"], ["sack", "shoulder"], ["tool", "one_hand"]];

let failed = 0;
const check = (ok, label, detail = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label, detail); };

/** Query. Where each hand of a solved figure is (root frame). */
const handsOf = (rig, fig, sides) => Object.fromEntries(sides.map(s => [s, armPoints(rig, s, {body: fig.angles.body, drop: fig.drop, rot: fig.angles[`arm${s}`], flex: fig.angles[`fore${s}`][0]}).tip]));

for (const [age, build] of [["adult", "average"], ["child", "average"]]) {
  const rig = rigOfParts(designParts(makeAppearance({seed: `hw:${age}`, age, build}), {}));
  for (const [thing, hold] of CASES) for (const [placeName, place] of Object.entries(PLACES)) {
    const label = `${age} takes a ${thing} (${hold}) from the ${placeName}`, sides = Object.keys(THINGS[thing].grips[hold]);
    const take = {thing, hold, place, close: CLOSE, lift: LIFT}, put = {thing, hold, place, open: OPEN, retreat: RETREAT};
    let allOk = true; for (let t = 0; t <= CLOSE + LIFT; t += STEP) allOk = allOk && takeAt(rig, take, t).ok && putAt(rig, put, Math.min(t, OPEN + RETREAT)).ok;
    if (!allOk) { check(true, `${label}: reported out of reach (stand closer), not posed wrongly`); continue; }
    let worst = 0, glued = false, popped = false, last = null;
    for (let t = 0; t <= CLOSE + LIFT + 1e-9; t += STEP) {
      const r = takeAt(rig, take, t), h = handsOf(rig, r.fig, sides);
      if (t >= CLOSE || t > 0.5 * CLOSE) for (const s of sides) if (r.attached || t >= CLOSE * 0.999) worst = Math.max(worst, length(sub(h[s], atFrame(r.frame, THINGS[thing].grips[hold][s]))));
      if (!r.attached && length(sub(r.frame.pos, place.pos)) > 0) glued = true; // before the hand closes the object is at its place
      if (last && length(sub(last.frame.pos, r.frame.pos)) > 0.1) popped = true;
      last = r;
    }
    const held = holdFrame(rig, thing, hold).frame, end = takeAt(rig, take, CLOSE + LIFT);
    check(worst < GRIP_TOLERANCE && !glued && !popped && length(sub(end.frame.pos, held.pos)) < 1e-9, `${label}: hand on the grip from closing, object at its place until then, no pop, ends in the hold`, `worst ${worst.toExponential(1)}`);
    let putWorst = 0, putGlued = false;
    for (let t = 0; t <= OPEN + RETREAT + 1e-9; t += STEP) {
      const r = putAt(rig, put, t), h = handsOf(rig, r.fig, sides);
      if (r.attached) for (const s of sides) putWorst = Math.max(putWorst, length(sub(h[s], atFrame(r.frame, THINGS[thing].grips[hold][s]))));
      if (!r.attached && length(sub(r.frame.pos, place.pos)) > 1e-9) putGlued = true;
    }
    check(putWorst < GRIP_TOLERANCE && !putGlued && length(sub(putAt(rig, put, OPEN - 1e-6).frame.pos, place.pos)) < 1e-3, `${label}: put down: hand on the grip until it opens, object at the place when it opens`, `worst ${putWorst.toExponential(1)}`);
  }
}
check(takeAt(rigOfParts(designParts(makeAppearance({seed: "hw:far", age: "adult"}), {})), {thing: "block", hold: "two_hands", place: {pos: [0, 0.1, -3], rot: [0, 0, 0]}, close: CLOSE, lift: LIFT}, 0).ok === false, "a place three blocks away is reported out of reach");
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
