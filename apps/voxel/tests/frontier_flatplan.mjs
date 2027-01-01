// flatPlanOf settles on the page's build (town9, main's order). After the plan stage 3 re-bake (43564802a) flatPlanOf threw "the lakes did not settle in 8 passes" for the page's sim: a town's graveyard is chosen on
// the lakes of the pass before, the lakes move with the plan's reach, and the graveyards of towns 2, 3 and 9 jumped between two places for ever (lakes: a cycle of two). Fixed in flatplan.js: on a cycle the graveyards stay.
// The page's build: createDemoSim("v9", seed, undefined, demoSettingsOf("v9", "?real=1")), year 100. For each seed: flatPlanOf does not throw, and no lot, lane end of a lot or graveyard cell of the plan is under water.
// Run: node tests/frontier_flatplan.mjs   (minutes: a year-100 sim per seed)   env: SEEDS=frontier-6,frontier-1
import {createDemoSim, demoSettingsOf} from "../src/game/frontier/world/demosim.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {flatPlanOf, gravesOf, ledgersKeeping} from "../src/game/frontier/world/flatplan.js";
import {makeGround} from "../src/game/frontier/world/paint.js";

const SEEDS = (process.env.SEEDS ?? "frontier-6").split(",");
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

check(gravesOf({towns: [{id: 2, grave: [0, 0, 15, 39]}, {id: 3}]}).get(2).length === 4 && ledgersKeeping(new Map([[2, [0, 0, 15, 39]]])).get(2).entries.length === 0, "the graveyards of a plan are kept in empty ledgers");

for (const seed of SEEDS) {
  const sim = createDemoSim("v9", seed, undefined, demoSettingsOf("v9", "?real=1"));
  sim.step(DEMO.years * sim.snapshot().daysPerYear);
  let plan = null, thrown = null;
  try { plan = flatPlanOf(sim.snapshot()); } catch (e) { thrown = e.message; }
  check(thrown === null, `${seed}: flatPlanOf settles${thrown ? " (" + thrown + ")" : ""}`);
  if (!plan) continue;
  const ground = makeGround(plan), wetLots = [], wetGraves = [];
  for (const t of plan.towns) {
    for (const l of t.lots) if (ground.waterAt(l.x0, l.z0) || ground.waterAt(l.x1, l.z1) || ground.waterAt(l.x0, l.z1) || ground.waterAt(l.x1, l.z0)) wetLots.push(`${t.id}:${l.kind}@${l.x0},${l.z0}`);
    if (t.grave) for (const [x, z] of [[t.grave[0], t.grave[1]], [t.grave[2], t.grave[3]], [t.grave[0], t.grave[3]], [t.grave[2], t.grave[1]]]) if (ground.waterAt(x, z)) wetGraves.push(t.id);
  }
  check(wetLots.length === 0, `${seed}: no lot corner under water (${wetLots.slice(0, 3).join(" ")})`);
  check(wetGraves.length === 0, `${seed}: no graveyard corner under water (towns ${[...new Set(wetGraves)].join(",")})`);
}
if (failed) process.exit(1);
console.log("all flatplan checks pass");
