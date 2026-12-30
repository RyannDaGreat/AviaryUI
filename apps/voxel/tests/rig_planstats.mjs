// The counters of a rig plan (planstats.js): units made, units carried to their place, seconds fetching tools, seconds walking. Checked on a farmer's stretch (made = the ops of the tasks, carried = the sheaves delivered) Run: node tests/rig_planstats.mjs
import {planStats, sumStats, ZERO_STATS} from "../src/game/frontier/world/planstats.js";
import {farmerRound} from "../src/game/frontier/world/farmround.js";
import {planOfTimeline} from "../src/game/frontier/world/farmplans.js";
import {roundTimeline, ROUND_WALK_SPEED} from "../src/game/frontier/world/rounds.js";
import {pileSpot} from "../src/game/frontier/world/marketcarry.js";
import "../src/game/frontier/world/shopstyles.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const lot = {x0: 10, z0: 20, x1: 18, z1: 28, face: "s", y: 40}, home = [4.5, 31.5], straight = (a, b) => [b], ROOMY = 1e6;

const walk = planStats({start: {x: 0, z: 0, yaw: 0}, objects: {}, steps: [{kind: "walk", path: [[0, -4]], speed: 2}, {kind: "hold", st: {x: 0, z: -4, yaw: 0}}]});
check(walk.walkSeconds === 2 && walk.made === 0 && walk.carried === 0 && walk.seconds === 2, "a plan of one walk of 4 blocks at 2 blocks a second: 2 walking seconds, nothing made or carried");

const spot = pileSpot({cx: 100, cz: 200, stock: {grain: 5}, y: 40}, "grain");
let made = 0, carried = 0, sawFetch = false;
for (let day = 0; day < 24; day++) {
  const legs = farmerRound(lot, 0, 2, spot).byDay(day, {budgets: [ROOMY, ROOMY, ROOMY], froms: [home, undefined, undefined]});
  for (const half of Object.values(legs)) {
    if (!half.pre.length) continue;
    const s = planStats(planOfTimeline(roundTimeline(half, home, straight, ROUND_WALK_SPEED)));
    check(s.made === half.pre.filter(x => ["reap", "plough", "sow"].includes(x.act)).length && s.carried === half.pre.filter(x => x.act === "deliver").length, `day ${day}: a farmer's stretch makes ${s.made} and carries ${s.carried} as its steps say`);
    made += s.made; carried += s.carried; sawFetch ||= s.fetchSeconds > 0 && s.walkSeconds > 0;
  }
  if (day > 3) break;
}
check(made > 0 && sawFetch, `the farmer's stretches make units (${made}), carry (${carried}) and spend seconds fetching and walking`);

check(sumStats([walk, walk]).walkSeconds === 4 && sumStats([]).made === ZERO_STATS.made, "sumStats adds the counters of plans");

{
  const plan = {start: {x: 0, z: 0, yaw: 0}, objects: {}, steps: [{kind: "walk", path: [[0, -4]], speed: 2}, {kind: "strike", tag: "dig", id: "p", tool: "pick", spec: {}, strikes: 1, st: {x: 0, z: -4, yaw: 0}}, {kind: "hold", st: {x: 0, z: -4, yaw: 0}}]}, half = planStats(plan, 1), over = planStats(plan, 1e6);
  check(half.walkSeconds === 1 && half.made === 0 && over.walkSeconds === 2 && over.made === 1, "stats up to a time: walking counts as far as played, a unit counts when its step is over");
}
{
  const {workDone} = await import("../src/game/frontier/world/workview.js");
  check(workDone({x: 10.5, z: 4.5}, {x: 10.6, z: 4.4}, null) && !workDone({x: 10.5, z: 4.5}, {x: 14, z: 4.4}, null) && !workDone({x: 10.5, z: 4.5}, {x: 10.5, z: 4.5}, {act: "pick"}) && workDone(undefined, {x: 0, z: 0}, null), "a blow counts as work only when the body is at the plan's standing place and not cut off");
}

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
