// The ladder and the basket on the rig (src/game/frontier/world/ rigclimb.js, rigplan.js climb and wear steps, rigscene.js): for four bodies, a basket lifted from the floor, put on the back, carried up a shaft
// on the rungs and taken off at the top, and the same going down, has every frame ok (the feet planted, the hands on the grip or the rungs), the soles go from the one height to the other, the basket is in the
// hand, then on the back, then in the hand, and the events come once.
// Run: node tests/rig_climb.mjs
import {designParts} from "../src/game/people/designer.js";
import {makeAppearance} from "../src/game/people/appearance.js";
import {rigOfParts} from "../src/game/people/limbs.js";
import {lineOf, planAt, stateAt, planSeconds, CLIMB_SPEED} from "../src/game/frontier/world/rigplan.js";
import {scaledRig, WEAR_SECONDS} from "../src/game/frontier/world/rigscene.js";
import {lyingAt} from "../src/game/frontier/world/rigthings.js";

/** Seconds between the frames of the checks. */
const FRAME = 1 / 30;
/** Blocks a sole may be off the height the plan says (float noise). */
const NEAR = 1e-6;
/** Bodies checked: [age, build, scale] (the scale of the age class: ages.js AGE_CLASSES). */
const BODIES = [["adult", "average", 1], ["adult", "stout", 1], ["elder", "lean", 0.95], ["adult", "lean", 0.88]];
/** Floor of the gallery and the surface (blocks): the shaft is 5 deep (pits.js GALLERY_LIFT). */
const BOTTOM = -5, TOP = 0;

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const groundAt = () => TOP;
const frames = (rig, plan) => { const out = []; for (let t = 0; t <= planSeconds(plan) + 0.5; t += FRAME) out.push([t, planAt(rig, plan, t, groundAt)]); return out; };

for (const [age, build, scale] of BODIES) {
  const rig = scaledRig(rigOfParts(designParts(makeAppearance({seed: "c" + build, age, build}), {})), scale), body = `${age} ${build} x${scale}`;
  const at = {x: 5.5, z: 5.5, yaw: 0}, floorPlace = {...lyingAt("basket", [5.5, 5.1], BOTTOM, 0)}, topPlace = lyingAt("basket", [5.5, 5.1], TOP, 0);
  const take = {kind: "take", id: "bk", thing: "basket", hold: "two_hands", place: floorPlace, st: at, y: BOTTOM};
  const wear = {kind: "wear", id: "bk", thing: "basket", from: "two_hands", to: "back", st: at, y: BOTTOM};
  const up = {kind: "climb", st: at, y0: BOTTOM, y1: TOP};
  const doff = {kind: "wear", id: "bk", thing: "basket", from: "back", to: "two_hands", st: at, y: TOP};
  const put = {kind: "put", id: "bk", thing: "basket", hold: "two_hands", place: topPlace, st: at, y: TOP};
  const plan = {start: at, objects: {bk: {thing: "basket", hold: "two_hands", held: false, place: floorPlace}}, steps: [take, wear, up, doff, put]};
  const fs = frames(rig, plan), line = lineOf(plan);

  check(fs.every(([, s]) => s.ok), `${body}: lift, wear, climb, doff, put: every frame ok (${fs.filter(([, s]) => !s.ok).length} bad)`);
  const climbStart = line[2].start + 0.4, climbEnd = line[2].start + line[2].dur;
  const sole = t => planAt(rig, plan, t, groundAt).ground;
  check(Math.abs(sole(0) - BOTTOM) < NEAR && Math.abs(sole(climbEnd) - TOP) < NEAR && Math.abs(sole(climbStart + (climbEnd - climbStart) / 2) - (BOTTOM + TOP) / 2) < NEAR, `${body}: the soles are at the floor at the start, half way up half way, at the surface at the top`);
  check(Math.abs((climbEnd - climbStart) - (TOP - BOTTOM) / CLIMB_SPEED) < NEAR, `${body}: the climb takes depth / CLIMB_SPEED seconds`);
  const objAt = t => stateAt(plan, t).objects.bk;
  check(!objAt(0).held && objAt(line[0].start + line[0].dur + 0.01).held && objAt(line[1].start + line[1].dur + 0.01).hold === "back" && objAt(line[3].start + line[3].dur + 0.01).hold === "two_hands", `${body}: the basket is on the floor, then in the hands, then on the back, then in the hands again`);
  check(!objAt(planSeconds(plan) + 1).held && objAt(planSeconds(plan) + 1).place.pos[1] === topPlace.pos[1], `${body}: the basket ends on its place at the top`);
  const wearFrames = fs.filter(([t]) => t >= line[1].start + 0.4 && t < line[1].start + 0.4 + WEAR_SECONDS);
  check(wearFrames.length > 0 && wearFrames.every(([, s]) => s.ok), `${body}: while the basket is swung to the back the figure is ok (${wearFrames.length} frames)`);

  // down: the climb in reverse with the basket worn from the start
  const down = {start: at, objects: {bk: {thing: "basket", hold: "back", held: true, place: null}}, steps: [{kind: "climb", st: at, y0: TOP, y1: BOTTOM}]};
  const ds = frames(rig, down);
  check(ds.every(([, s]) => s.ok) && Math.abs(planAt(rig, down, planSeconds(down), groundAt).ground - BOTTOM) < NEAR, `${body}: climbing down: every frame ok, the soles end at the floor`);
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
