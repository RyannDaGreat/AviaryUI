// Frontier farm work (world/farmround.js, farmplans.js, farmfx.js): the farmers' round is the field's work of the sim day, as steps of the rig, and the impacts of their strokes are the cell changes.
// Run: node tests/frontier_farmwork.mjs
import {dayTasks, cellsOf, opResult} from "../src/game/frontier/world/farming.js";
import {farmerRound, gateRoute, laneWaypoints} from "../src/game/frontier/world/farmround.js";
import {roundTimeline} from "../src/game/frontier/world/rounds.js";
import {impactsOf} from "../src/game/frontier/world/farmfx.js";
import {standFor, OP_TOOL, OP_SOUND, PUFF, soilY} from "../src/game/frontier/world/farmplans.js";
import {hitTimes} from "../src/game/frontier/world/rigacts.js";
import {TURN_SECONDS} from "../src/game/frontier/world/rigplan.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const lot = {x0: 10, z0: 20, x1: 16, z1: 26, face: "s", y: 40}, home = [3.5, 3.5], straight = (a, b) => [b];
/** Seconds so long that no task is left out, and a grain stock of the town. */
const ROOMY = 1e6, GRAIN = 50;
const ctx = {budgets: [ROOMY, ROOMY, ROOMY], froms: [home, undefined, undefined], grain: GRAIN};
const CELL_OPS = new Set(["plough", "sow", "reap"]);

// the round is the day's work: every farmer's ops, each at its furrow beside its cell, with its tool's sound
let allDone = true, sheaves = 0;
for (let day = 0; day < 24; day++) {
  const farmers = 2, want = dayTasks(lot, day, farmers).flatMap(t => t.ops.map(op => `${t.k}:${op}`));
  const got = [];
  for (let turn = 0; turn < farmers; turn++) {
    const r = farmerRound(lot, turn, farmers).byDay(day, ctx);
    for (const half of Object.values(r)) for (const s of half.pre) if (CELL_OPS.has(s.act)) {
      got.push(`${s.cell}:${s.op}`);
      const sa = standFor(cellsOf(lot)[s.cell], OP_TOOL[s.op]);
      if (s.at[0] !== sa[0] || s.at[1] !== sa[1] || s.rig.step.tool !== OP_TOOL[s.op] || s.rig.step.sound !== OP_SOUND[s.op]) allDone = false;
      if (s.op === "reap") sheaves++;
    }
  }
  if (JSON.stringify(got.sort()) !== JSON.stringify(want.sort())) allDone = false;
}
check(allDone && sheaves > 0, `the farmers' rounds do exactly the day's tasks (${sheaves} reaps over 24 days), each beside its cell, with its tool and its recorded sound`);
check(farmerRound(lot, 0, 1).byDay(5, ctx).morning.pre.length > 0, "a field with a farmer has work on a day with changes");
{ // a stretch with no time passes its tasks on: the same work, in the next stretch with time, once
  const shifted = farmerRound(lot, 0, 1).byDay(5, {...ctx, budgets: [0, ROOMY, ROOMY]}), whole = farmerRound(lot, 0, 1).byDay(5, ctx);
  check(shifted.morning.pre.length === 0 && shifted.market.pre.length === whole.morning.pre.length && shifted.afternoon.pre.length === 0, "tasks the work leg has no time for go to the market leg, once");
}

// every reaped cell's sheaf is lifted and laid on the stack: as many gathers and stacks as reaps
let balanced = true;
for (let day = 0; day < 24; day++) for (const half of ["morning", "market", "afternoon"]) {
  const acts = farmerRound(lot, 0, 1).byDay(day, ctx)[half].pre.map(s => s.act), n = a => acts.filter(x => x === a).length;
  if (n("reap") !== n("gather") || n("gather") !== n("stack") || n("fetch") !== n("stow")) balanced = false;
}
check(balanced, "every cut sheaf is gathered and laid on the stack, and every tool fetched is hung back");

// impacts: one per stage-changing step, at the moment of the last blow of its strike, in time order
const round = farmerRound(lot, 0, 1).byDay(4, ctx), tl = roundTimeline(round.morning, home, straight, 1.7), hits = impactsOf(tl);
const steps = round.morning.pre.filter(s => opResult(s.op));
check(hits.length === steps.length && hits.every((h, i) => i === 0 || h.at > hits[i - 1].at), `${hits.length} impacts for ${steps.length} stage-changing steps, in time order`);
let t = 0, timesOk = true;
tl.segs.slice(0, tl.preCount).forEach(seg => {
  if (seg.kind === "act" && opResult(seg.step.op)) {
    const h = hits.find(x => x.cell === seg.step.cell && x.op === seg.step.op), blow = TURN_SECONDS + hitTimes(seg.step.rig.step.strikes).at(-1);
    if (Math.abs(h.at - (t + blow)) > 1e-9) timesOk = false;
  }
  t += seg.seconds;
});
check(timesOk, "each impact is the start of its step plus the moment its last blow lands in the rig plan");
check(["plough", "sow", "reap"].every(op => PUFF[op] && OP_SOUND[op]), "plough, sow and reap each have a puff and a sound");

// nobody walks across a crop cell: every walk of a stretch, sampled along its straight pieces, stays off the crop cells (furrows, the headland and outside the fence)
const crop = new Set(cellsOf(lot).map(c => `${c.x},${c.z}`)), SAMPLES_PER_BLOCK = 20;
let trampled = 0, walks = 0;
const crosses = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * SAMPLES_PER_BLOCK); for (let i = 0; i <= n; i++) if (crop.has(`${Math.floor(a[0] + ((b[0] - a[0]) * i) / n)},${Math.floor(a[1] + ((b[1] - a[1]) * i) / n)}`)) return true; return false; };
for (let day = 0; day < 24; day++) for (let turn = 0; turn < 2; turn++) {
  const r = farmerRound(lot, turn, 2).byDay(day, ctx);
  for (const half of Object.values(r)) {
    let at = null;
    for (const s of [...half.pre, half.loop[0]]) {
      const pts = [...(at && !s.via ? [at] : []), ...(s.via ?? []), s.at];
      for (let i = 1; i < pts.length; i++) { walks++; if (crosses(pts[i - 1], pts[i])) trampled++; }
      at = s.at;
    }
  }
}
check(walks > 0 && trampled === 0, `no walk of a farmer's round crosses a crop cell (${walks} walks over 24 days, ${trampled} through crops)`);
check(laneWaypoints({x0: 0, z0: 0}, [3.5, 1.25], [3.5, 3.25]).length === 2 && laneWaypoints({x0: 0, z0: 0}, [3.5, 1.25], [4.5, 1.5]).length === 0, "walks between furrows go by the headland, walks along one furrow go straight");

// the gate
const route = gateRoute(lot, [11.5, 21.5]);
check(route.length === 4 && route.at(-1)[0] === 11.5, "the way in goes out-of-gate, gate, inside, spot");

// with nobody to work: no steps, only the rest at the rack, which is outside the fence
const idle = farmerRound(lot, 0, 1).morning;
const rackAt = idle.loop[0].at;
check(idle.pre.length === 0 && idle.loop[0].act === "rest" && idle.loop[0].doing === "rests by the tool rack" && rackAt[1] > lot.z1, "a plain stretch is rest by the tool rack, outside the field's gate");
check(soilY(lot) === 41, "the soil's surface is one above the lot's level");
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
