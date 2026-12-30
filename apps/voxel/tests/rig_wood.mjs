// The woodcutter's rig plans (src/game/frontier/world/ woodplans.js, rigplan.js, rigpile.js, rigthings.js): for three bodies, on a flat world, every frame of the fetch, the cut-and-haul to every slot of the
// woodpile, and the return has every hand on its grip and every foot planted (the plan's `ok`), the axe head never goes into the trunk and touches it on every landed blow, the things move hand to place to hand
// the way the plan says, and the events come once.
// Run: node tests/rig_wood.mjs
import {designParts} from "../src/game/people/designer.js";
import {makeAppearance} from "../src/game/people/appearance.js";
import {rigOfParts} from "../src/game/people/limbs.js";
import {lineOf, planAt, stateAt, eventsBetween, runOf} from "../src/game/frontier/world/rigplan.js";
import {fetchPlan, returnPlan, chopPlan, haulPlan, looseLog, LIFT_STAND, CUT_STROKES} from "../src/game/frontier/world/woodplans.js";
import {scaledRig} from "../src/game/frontier/world/rigscene.js";
import {rackOf, frontageOf, RACK_SIDE} from "../src/game/frontier/world/rigthings.js";
import {rickOf, slotOf, ROW_PIECES} from "../src/game/frontier/world/rigpile.js";
/** The woodpile slots a haul is tried to: the three courses of the first stack, the end of the first row, and the first, second and a far row. */
const RICK_SLOTS = [0, 1, 2, 3, ROW_PIECES - 1, ROW_PIECES, ROW_PIECES + 1, 2 * ROW_PIECES + 2, 10 * ROW_PIECES + 11, 30 * ROW_PIECES + 20];
import {hitTimes, strikeSeconds} from "../src/game/frontier/world/rigacts.js";

/** Seconds between the frames of the checks (about a game frame at 30 fps). */
const FRAME = 1 / 30;
/** Blocks a landed blow's head may be off the trunk face (float noise) and the least it may be inside it (never through: negative clearance). */
const TOUCH = 1e-3;
/** Bodies checked: [age, build, scale] (the scale of the age class: ages.js AGE_CLASSES). */
const BODIES = [["adult", "average", 1], ["adult", "stout", 1], ["elder", "lean", 0.95], ["adult", "lean", 0.88]];

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const groundAt = () => 0, straight = (a, b) => [b];
const lot = {x0: 0, z0: 0, x1: 6, z1: 6, face: "s"};

/** Frames of a plan: [t, state] every FRAME seconds to `seconds`. */
const frames = (rig, plan, seconds) => { const out = []; for (let t = 0; t <= seconds; t += FRAME) out.push([t, planAt(rig, plan, t, groundAt)]); return out; };
const planSeconds = plan => lineOf(plan).at(-1).start;

for (const [age, build, scale] of BODIES) {
  const rig = scaledRig(rigOfParts(designParts(makeAppearance({seed: "w" + build, age, build}), {})), scale), body = `${age} ${build} x${scale}`;
  const rack = rackOf(frontageOf(lot), 0, 0), centre = [10.5, 20.5], dir = [1, 0], side = [0, 1], tree = {stand: [9.2, 24], face: centre};
  const rackSt = [rack.stand[0], rack.stand[1]];

  // fetch: take the axe from the peg, walk, stand ready; and back
  const fetch = fetchPlan({start: rackSt, rack, route: straight(rackSt, tree.stand), tree, id: "axe"}), fs = frames(rig, fetch, planSeconds(fetch) + 1);
  check(fs.every(([, s]) => s.ok), `${body}: fetching the axe: every frame has the hand on the grip and the feet planted (${fs.filter(([, s]) => !s.ok).length} bad)`);
  const o0 = stateAt(fetch, 0).objects.axe, oEnd = stateAt(fetch, planSeconds(fetch) + 1).objects.axe;
  check(!o0.held && o0.place && oEnd.held, `${body}: the axe hangs on its peg at the start and is in the hand at the tree`);
  const back = returnPlan({start: {x: 9.2, z: 24, yaw: 0}, rack, route: straight([9.2, 24], rackSt), id: "axe"}), bs = frames(rig, back, planSeconds(back) + 1);
  check(bs.every(([, s]) => s.ok) && !stateAt(back, planSeconds(back) + 1).objects.axe.held, `${body}: returning the axe: every frame ok, the axe on its peg at the end`);

  // chop: the head touches the face on every landed blow, never inside it
  const stand = [centre[0] + 1.534, centre[1]], chop = chopPlan({start: {x: stand[0], z: stand[1], yaw: 0}, stand, centre, id: "axe", strikes: 3}), cs = frames(rig, chop, strikeSeconds(3) + 1);
  const hits = cs.filter(([, s]) => s.hit), through = cs.filter(([, s]) => s.clear !== null && s.clear < -TOUCH);
  check(cs.every(([, s]) => s.ok) && through.length === 0 && hits.every(([, s]) => Math.abs(s.clear) < TOUCH), `${body}: chopping: the head touches the trunk on every landed blow and never goes through (${hits.length} hit frames, ${through.length} frames inside)`);
  check(eventsBetween(chop, 0, 60).filter(e => e.type === "hit").length === 3, `${body}: three blows give three hit events`);

  // haul to every slot of the woodpile
  const rick = rickOf(frontageOf(lot), 0);
  let bad = 0, laidAll = true, hitsBad = 0;
  for (const n of RICK_SLOTS) {
    const slot = slotOf(rick, n), cutStand = [centre[0] + side[0] * 1.534, centre[1] + side[1] * 1.534], liftStand = [centre[0] + side[0] * LIFT_STAND, centre[1] + side[1] * LIFT_STAND];
    const plan = haulPlan({start: {x: 12, z: 24, yaw: 0}, id: "axe", logId: "log", cut: {stand: cutStand, centre, ground: 0}, lift: {stand: liftStand}, logPlace: looseLog(centre, dir, 0),
      pile: {stand: slot.stand, yaw: slot.yaw, place: slot.place}, route: straight, tree, groundAt});
    for (const [, s] of frames(rig, plan, planSeconds(plan) + 1)) { if (!s.ok) bad++; if (s.hit && Math.abs(s.clear) > TOUCH) hitsBad++; }
    const end = stateAt(plan, planSeconds(plan) + 1).objects;
    if (!end.axe.held || end.log.held || !end.log.place) laidAll = false;
  }
  check(bad === 0 && hitsBad === 0, `${body}: cutting and carrying a log to each of the ${RICK_SLOTS.length} woodpile slots (first stack, end of a row, rows 1, 2, 10 and 30): every frame ok (${bad} bad frames), every cut touches the trunk (${hitsBad} off)`);
  check(laidAll, `${body}: at the end of each haul the log lies on the pile and the axe is in the hand`);
  const first = slotOf(rick, 0), plan = haulPlan({start: {x: 12, z: 24, yaw: 0}, id: "axe", logId: "log", cut: {stand: [centre[0], centre[1] + 1.534], centre, ground: 0}, lift: {stand: [centre[0], centre[1] + LIFT_STAND]}, logPlace: looseLog(centre, dir, 0),
    pile: {stand: first.stand, yaw: first.yaw, place: first.place}, route: straight, tree, groundAt});
  const ev = eventsBetween(plan, 0, planSeconds(plan) + 5), types = ev.map(e => e.type + (e.step.tag ? ":" + e.step.tag : ""));
  check(types.filter(t => t === "hit:").length === 0 && ev.filter(e => e.type === "hit").length === CUT_STROKES && ev.some(e => e.step.tag === "drop" && e.type === "open"), `${body}: a haul has ${CUT_STROKES} cut blows and one log laid (${types.join(" ")})`);
  const t1 = planSeconds(plan) / 2, split = [...eventsBetween(plan, 0, t1), ...eventsBetween(plan, t1, planSeconds(plan) + 5)];
  check(split.length === ev.length, `${body}: events read in two halves are the same events once (${split.length} of ${ev.length})`);
}

// a plan continued from another (the strike with its end added) is one run: nothing played twice
{
  const a = {steps: []}, b = {steps: [], run: a};
  check(runOf(a) === a && runOf(b) === a, "runOf: a continuing plan names the first as its run");
  const t = hitTimes(3);
  check(t.length === 3 && t.every((x, i) => i === 0 || x > t[i - 1]), "hitTimes: three blows come in order");
  check(RACK_SIDE < 0, "rack: the post stands to the left of the door");
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
