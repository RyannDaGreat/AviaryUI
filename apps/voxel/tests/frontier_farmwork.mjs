// Frontier farm work (world/farmround.js, farmfx.js, farmacts.js): the farmers' round is the field's work of the sim day, and the impacts of their strokes are the cell changes.
// Run: node tests/frontier_farmwork.mjs
import {dayTasks, tasksOf, cellsOf, opResult, STAGES} from "../src/game/frontier/world/farming.js";
import {farmerRound, stretchSteps, gateRoute, storeOf, standOf, laneWaypoints} from "../src/game/frontier/world/farmround.js";
import {roundTimeline, roundAt} from "../src/game/frontier/world/rounds.js";
import {impactsOf} from "../src/game/frontier/world/farmfx.js";
import {IMPACT, FARM_CYCLE, FARM_CONTACTS, FARM_FX, farmPose} from "../src/game/frontier/world/farmacts.js";
import {CYCLE, CONTACTS, PROPS, soundsBetween, poseOf2} from "../src/game/frontier/world/activities.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const lot = {x0: 10, z0: 20, x1: 16, z1: 26, face: "s"}, home = [3.5, 3.5], straight = (a, b) => [b];

// the round is the day's work: every farmer's ops, in cell order, each at the furrow beside its cell
let allDone = true, sheaves = 0;
for (let day = 0; day < 24; day++) {
  const farmers = 2, want = dayTasks(lot, day, farmers).flatMap(t => t.ops.map(op => `${t.k}:${op}`));
  const got = [];
  for (let turn = 0; turn < farmers; turn++) {
    const r = farmerRound(lot, turn, farmers).byDay(day);
    for (const half of [r.morning, r.afternoon]) for (const s of half.pre) if (s.op && s.op !== "bind" && s.op !== "stack") {
      got.push(`${s.cell}:${s.op}`);
      const c = cellsOf(lot)[s.cell];
      const sa = standOf(c, s.op); if (s.at[0] !== sa[0] || s.at[1] !== sa[1] || s.face[0] !== sa[0] || s.dur !== FARM_CYCLE[s.op]) allDone = false;
      if (s.op === "reap") sheaves++;
    }
  }
  if (JSON.stringify(got.sort()) !== JSON.stringify(want.sort())) allDone = false;
}
check(allDone && sheaves > 0, `the farmers' rounds do exactly the day's tasks (${sheaves} reaps over 24 days), each beside its cell`);
check(farmerRound(lot, 0, 1).byDay(5).morning.pre.length + farmerRound(lot, 0, 1).byDay(5).afternoon.pre.length > 0, "a field with a farmer has work on a day with changes");

// impacts: one per stage-changing step, at the stroke's impact fraction, in time order
const round = farmerRound(lot, 0, 1).byDay(4), tl = roundTimeline(round.morning, home, straight, 1.7), hits = impactsOf(tl);
const steps = round.morning.pre.filter(s => opResult(s.op));
check(hits.length === steps.length && hits.every((h, i) => i === 0 || h.at > hits[i - 1].at), `${hits.length} impacts for ${steps.length} stage-changing steps, in time order`);
let t = 0, timesOk = true;
tl.segs.slice(0, tl.preCount).forEach(seg => { if (seg.kind === "act" && opResult(seg.step.op)) { const h = hits.find(x => x.cell === seg.step.cell && x.op === seg.step.op); if (Math.abs(h.at - (t + IMPACT[seg.step.op] * seg.step.dur)) > 1e-9) timesOk = false; } t += seg.seconds; });
check(timesOk, "each impact is the start of its step plus the stroke's impact fraction");

// the sound is the impact: soundsBetween fires in the interval that holds the impact, and not outside it
let soundOk = true;
for (const act of ["plough", "sow", "reap"]) {
  const at = IMPACT[act] * CYCLE[act], before = soundsBetween(act, at - 0.05, at - 0.001), on = soundsBetween(act, at - 0.001, at + 0.001);
  if (before.length !== 0 || on.length !== 1 || on[0][0] !== FARM_CONTACTS[act][0][1]) soundOk = false;
}
check(soundOk, "plough, sow and reap each make their sound in the one frame that holds the impact (dig_dirt, town_sow, town_scythe)");
check(CYCLE.plough === FARM_CYCLE.plough && PROPS.hoe && PROPS.sheaf && CONTACTS.reap[0][1] === "town_scythe", "the farm acts joined activities.js's tables");

// the reap impact is where the blade crosses the cell: the body's sweep passes straight ahead (yaw 0)
const yaw = k => poseOf2("reap", k * CYCLE.reap).body[1];
check(yaw(IMPACT.reap - 0.02) < 0 && yaw(IMPACT.reap + 0.02) > 0, `the scythe sweeps right to left through straight ahead at the reap impact (yaw ${yaw(IMPACT.reap - 0.02).toFixed(2)} to ${yaw(IMPACT.reap + 0.02).toFixed(2)})`);
const release = FARM_FX.sow[0][0], pinch = k => poseOf2("sow", k * CYCLE.sow).show.includes("seedpinch");
check(pinch(release - 0.02) && !pinch(release + 0.02) && release < IMPACT.sow, "the pinch of seed is in the hand until it is thrown, and the seed leaves the hand before the sow impact (it falls to the soil on it)");
const hoe = k => farmPose("plough", k * FARM_CYCLE.plough).armR[0];
check(hoe(IMPACT.plough - 0.1) > hoe(IMPACT.plough - 0.3) || hoe(IMPACT.plough) > 0, "the hoe comes down to the bite at the plough impact");

// nobody walks across a crop cell: every walk of a stretch, sampled along its straight pieces, stays off the crop cells (furrows and the headland only)
const crop = new Set(cellsOf(lot).map(c => `${c.x},${c.z}`)), SAMPLES_PER_BLOCK = 20;
let trampled = 0, walks = 0;
const crosses = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * SAMPLES_PER_BLOCK); for (let i = 0; i <= n; i++) if (crop.has(`${Math.floor(a[0] + ((b[0] - a[0]) * i) / n)},${Math.floor(a[1] + ((b[1] - a[1]) * i) / n)}`)) return true; return false; };
for (let day = 0; day < 24; day++) for (let turn = 0; turn < 2; turn++) {
  const r = farmerRound(lot, turn, 2).byDay(day);
  for (const half of [r.morning, r.afternoon]) {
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

// leaving and entering: the gate
const route = gateRoute(lot, [11.5, 21.5]);
check(route.length === 4 && route.at(-1)[0] === 11.5, "the way in goes out-of-gate, gate, inside, spot");
const store = storeOf(lot);
check(store.stand[0] < store.face[0] && store.face[0] === lot.x1 - 0.5, "the store's stand is beside the sheaf stack");

// with nobody to work: no steps, only the rest
const idle = farmerRound(lot, 0, 1).morning;
check(idle.pre.length === 0 && idle.loop[0].act === "repair" && idle.loop[0].via.length >= 3, "a plain stretch is mending the fence, reached by the gate");
check(stretchSteps(lot, []).length === 0, "no tasks, no steps");
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
