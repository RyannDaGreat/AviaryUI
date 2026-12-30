// The farmer's rig plans (src/game/frontier/world/ farmplans.js, farmround.js, rigplan.js): for four bodies on a flat field, a whole stretch of the day (fetch each tool from the rack outside the gate, plough, reap, sow,
// hang the tool back, lift every cut sheaf from the ground and lay it on the stack, rest at the rack) is ONE plan of exactly the seconds of the round's timeline; every hand is on its grip and every foot planted
// (the plan's `ok`), the tool head touches the soil on every landed blow and never goes through it, and on the blow it is over the cell it works; the things go peg -> hand -> peg and ground -> arms -> stack.
// Run: node tests/rig_farm.mjs
import {designParts} from "../src/game/people/designer.js";
import {makeAppearance} from "../src/game/people/appearance.js";
import {rigOfParts} from "../src/game/people/limbs.js";
import {lineOf, planAt, stateAt, eventsBetween} from "../src/game/frontier/world/rigplan.js";
import {scaledRig} from "../src/game/frontier/world/rigscene.js";
import {toWorld, headPoints} from "../src/game/frontier/world/rigacts.js";
import {roundTimeline, ROUND_WALK_SPEED} from "../src/game/frontier/world/rounds.js";
import {cellsOf} from "../src/game/frontier/world/farming.js";
import {stretchSteps, fitTasks, farmerRound, shareOf, insideField} from "../src/game/frontier/world/farmround.js";
import {planOfTimeline, stackStep, stackSlot, stackPlaces, stackCapacity, stacked, toolId, OP_TOOL, OP_STROKES, soilY, centreOf} from "../src/game/frontier/world/farmplans.js";

/** Seconds between the frames of the checks (about a game frame at 30 fps). */
const FRAME = 1 / 30;
/** Blocks a landed blow's head may be off the soil (float noise) and the farthest from the cell's middle the head's centre may be (the cell is a block: half of it is 0.5). */
const TOUCH = 1e-3, CELL_HALF = 0.5;
/** Bodies checked: [age, build, scale] (the scale of the age class: ages.js AGE_CLASSES). */
const BODIES = [["adult", "average", 1], ["adult", "stout", 1], ["elder", "lean", 0.95], ["adult", "lean", 0.88]];
/** Slots of a stack that are laid to (every one of the first rows) and how many distinct places are asked of the stack. */

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const lot = {x0: 10, z0: 20, x1: 18, z1: 28, face: "s", y: 40}, ground = soilY(lot), groundAt = () => ground, straight = (a, b) => [b];
const cells = cellsOf(lot);
const TASKS = [{k: 0, ops: ["reap"]}, {k: 1, ops: ["plough"]}, {k: 2, ops: ["sow"]}, {k: 3, ops: ["reap", "plough"]}];
const HOME = [4.5, 31.5];

/** The plan of a stretch of tasks with the timeline it is made from. */
function stretchPlan(tasks, base = 7, turn = 0) {
  const round = {pre: stretchSteps(lot, tasks, {turn, base, farmers: 1}), loop: farmerRound(lot, turn, 1).morning.loop}, tl = roundTimeline(round, HOME, straight, ROUND_WALK_SPEED);
  return {round, tl, plan: planOfTimeline(tl)};
}
const stretch = stretchPlan(TASKS), plan = stretch.plan, line = lineOf(plan);
const workSeconds = stretch.tl.preSeconds;

check(Math.abs(line.at(-1).start - workSeconds) < 1e-6, `the plan's work lasts exactly the timeline's work (${workSeconds.toFixed(3)} s): a plan second is a stretch second`);
check(Math.abs(line.at(-1).start + line.at(-1).dur - stretch.tl.preSeconds - stretch.tl.loopSeconds) < 1e-6, "and the rest step lasts the loop's seconds");
check(stretch.round.pre.every(s => s.rig && Number.isFinite(s.dur)), "every step of the stretch is a rig step with its own seconds");
const acts = stretch.round.pre.map(s => s.act).join();
check(acts === "fetch,reap,reap,stow,gather,stack,gather,stack,fetch,plough,stow,fetch,sow,stow,fetch,plough,stow", `the order of the stretch: the scythe, both reaps, the scythe hung back, each sheaf lifted and laid, then the hoe, then the bag, then the hoe again for the cell that is reaped and ploughed in a day (${acts})`);
check(stretch.round.pre.filter(s => s.act === "reap" || s.act === "plough" || s.act === "sow").every(s => s.hitAt > 0 && s.cell !== undefined), "every cell step carries the moment of its last blow (the field's change is on that frame)");
check(stretch.round.pre.filter(s => s.via).every(s => s.via.every(p => Array.isArray(p))), "the walks through the gate carry waypoints");

for (const [age, build, scale] of BODIES) {
  const rig = scaledRig(rigOfParts(designParts(makeAppearance({seed: "w" + build, age, build}), {})), scale), body = `${age} ${build} x${scale}`;
  let bad = 0, through = 0, landed = 0, wrongCell = 0, firstBad = null;
  const strikes = line.map((e, i) => [e, i]).filter(([e]) => e.step.kind === "strike");
  for (let t = 0; t <= workSeconds + 0.5; t += FRAME) {
    const s = planAt(rig, plan, t, groundAt);
    if (!s.ok) { bad++; firstBad ??= `${t.toFixed(2)} s in ${s.step.kind} ${s.step.tag ?? ""}`; }
    if (s.clear !== null && s.clear < -TOUCH) through++;
    if (s.hit) {
      landed++;
      if (Math.abs(s.clear) > TOUCH) through++;
      const step = s.step, id = step.id, tool = step.tool, frame = s.objects[id].frame, st = {x: s.x, z: s.z, yaw: s.yaw};
      const pts = headPoints(tool, frame).map(p => toWorld(st, p)), mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, mz = pts.reduce((a, p) => a + p[2], 0) / pts.length;
      const cell = cells.find(c => step.surface && Math.hypot(centreOf(c)[0] - mx, centreOf(c)[1] - mz) < CELL_HALF * 1.5);
      const [cx, cz] = cell ? centreOf(cell) : [NaN, NaN];
      if (!cell || Math.abs(cx - mx) > CELL_HALF || Math.abs(cz - mz) > CELL_HALF) wrongCell++;
    }
  }
  check(bad === 0, `${body}: every frame of the whole stretch has every hand on its grip and every foot planted (${bad} bad${firstBad ? ", first: " + firstBad : ""})`);
  check(through === 0 && landed > 0, `${body}: the head touches the soil on every landed blow and never goes through it (${landed} hit frames, ${through} frames through)`);
  check(wrongCell === 0, `${body}: on every landed blow the head's middle is over the cell it works (${wrongCell} off)`);
  const evs = eventsBetween(plan, 0, workSeconds + 1), hits = evs.filter(e => e.type === "hit");
  check(hits.length === TASKS.reduce((n, t) => n + t.ops.reduce((m, op) => m + OP_STROKES[op], 0), 0) && hits.every(e => e.step.sound), `${body}: a blow of each stroke has its event and its recorded sound (${hits.length} blows)`);
}

// things: each tool on its peg at the start, in the hand while used, on its peg again at the end; each sheaf lies from the last blow of the scythe on its cell, in the arms, then on its slot of the stack
const start = stateAt(plan, 0).objects, end = stateAt(plan, workSeconds + 0.5).objects;
const tools = ["hoe", "scythe", "seedbag"].map(tool => toolId(lot, 0, tool));
check(tools.every(id => start[id] && !start[id].held && start[id].place), "at the start every tool hangs on its peg");
check(tools.every(id => end[id] && !end[id].held && end[id].place && end[id].place.pos.every((v, i) => Math.abs(v - start[id].place.pos[i]) < 1e-9)), "at the end every tool hangs on the same peg again");
const sheaves = Object.keys(plan.objects).filter(id => id.startsWith("sheaf:"));
check(sheaves.length === 2 && sheaves.every(id => !stateAt(plan, 0).objects[id].visible && end[id].visible && !end[id].held), "two sheaves: not there before the scythe's last blow, lying on the stack at the end");
const laidAt = [stackStep(lot, 0, 1, 7, "x").place, stackStep(lot, 0, 1, 8, "x").place];
check(sheaves.every((id, i) => end[id].place.pos.every((v, j) => Math.abs(v - laidAt[i].pos[j]) < 1e-9)), "the sheaves lie on slots 7 and 8 of the stack (the town's grain already there came first)");
let held = 0, wrong = 0;
for (let t = 0; t <= workSeconds; t += FRAME) { const o = stateAt(plan, t).objects, h = Object.entries(o).filter(([, v]) => v.held); held = Math.max(held, h.length); if (h.length > 1) wrong++; }
check(held === 1 && wrong === 0, "never more than one thing in the hands, and never a thing that is neither held nor lying");
const reapHit = line.findIndex(e => e.step.kind === "strike" && e.step.tag === "reap");
check(line[reapHit].step.strikes === 2 && stateAt(plan, line[reapHit].start + 0.5).objects[sheaves[0]].visible === false, "the sheaf is not yet there before the last blow lands");

// the stack places: the field's own ground only (the margin ring), no two pieces at one place, full places pass the sheaves on, and nothing past the ground
const CAPACITY = stackCapacity(lot), MARGIN_CELLS = 1, PIECE_HALF = 0.5, FARMERS = 3;
const ringOk = pos => { const [x, , z] = pos, inLot = x > lot.x0 && x < lot.x1 + 1 && z > lot.z0 && z < lot.z1 + 1, inMargin = x > lot.x0 - MARGIN_CELLS && x < lot.x1 + 1 + MARGIN_CELLS && z > lot.z0 - MARGIN_CELLS && z < lot.z1 + 1 + MARGIN_CELLS; return !inLot && inMargin; };
const seen = new Set(); let clash = 0, off = 0, atGate = 0;
const door = [Math.floor((lot.x0 + lot.x1) / 2), lot.z1 + 1];
for (let turn = 0; turn < FARMERS; turn++) for (let n = 0; stackSlot(lot, turn, FARMERS, n); n++) {
  const {place, stand} = stackSlot(lot, turn, FARMERS, n), key = place.pos.map(v => v.toFixed(3)).join();
  if (seen.has(key)) clash++; seen.add(key); if (!ringOk(place.pos)) off++;
  if (Math.abs(stand[0] - (door[0] + 0.5)) < PIECE_HALF + 1 && stand[1] > lot.z1 + 1 - PIECE_HALF && stand[1] < lot.z1 + 2) atGate++;
}
check(seen.size === CAPACITY && clash === 0, `the ${FARMERS} farmers' slots are the field's ${CAPACITY} places, each different`);
check(off === 0, "every slot lies in the margin round the field (never over the fence, a crop or beyond the field's own ground)");
check(atGate === 0, "nobody stacks on the gate's doorstep or its two neighbours");
check(stackSlot(lot, 0, 1, CAPACITY) === null && stackSlot(lot, 0, 1, CAPACITY - 1) !== null, "the piece after the last place has no place");
check(stackPlaces(lot).length === 4 && stackPlaces(lot)[0].rick.out[1] === 1, "four places: the gate side first, then the others");
check(stacked(lot, 0, FARMERS, 1e6) + stacked(lot, 1, FARMERS, 1e6) + stacked(lot, 2, FARMERS, 1e6) === CAPACITY, "the farmers' shown sheaves together fill the places exactly");

// the stretch fits its seconds: nothing is left in a hand when it ends
const roomy = fitTasks(lot, TASKS, 0, 1e6, HOME), tight = fitTasks(lot, TASKS, 0, 1, HOME), some = fitTasks(lot, TASKS, 0, workSeconds * 0.6, HOME);
check(roomy.length === TASKS.length && tight.length === 0 && some.length > 0 && some.length < TASKS.length, `a stretch with room does all the tasks, one with no room none, one with room for some does the first ones (${some.length} of ${TASKS.length})`);
check(fitTasks(lot, TASKS, 0, workSeconds + 60, HOME).length === TASKS.length, "a stretch with the plan's own seconds and a minute more fits them all");
check([0, 1, 2].map(t => shareOf(10, t, 3)).join() === "4,3,3" && shareOf(0, 0, 2) === 0, "the town's grain is dealt out to the farmers' stacks");
check(!insideField(lot, [14, 29.5]) && insideField(lot, [14, 24]), "the doorstep is outside the field, the furrows inside it");
check(OP_TOOL.plough === "hoe" && OP_TOOL.reap === "scythe" && OP_TOOL.sow === "seedbag", "ploughing is done with the hoe, reaping with the scythe, sowing with the bag");

// a stretch with nothing to do: the farmer rests at the rack, no tool is taken
const idle = stretchPlan([]), idleLine = lineOf(idle.plan);
check(idle.round.pre.length === 0 && idleLine.length === 2 && idleLine[1].step.kind === "hold" && Object.keys(idle.plan.objects).length === 0, "with nothing to do the farmer walks to the rack and rests there, taking no tool");

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
