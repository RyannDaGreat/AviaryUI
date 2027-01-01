// econ23 U1: switch mendUpkeep (not approved by the owner). Off (default): flat upkeep of plank, stone, tools, paper and comfort buys, as before. On: only paper upkeep stays,
// no comfort buys, and a hole in a house someone lives in (damage_building) is mended by that household, not by the town's builders.
// Run: node tests/frontier_mendupkeep.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, GOODS, upkeepOf} from "../src/game/frontier/v9/data.js";
import {ordersFor} from "../src/game/frontier/v9/economy.js";
import {poolsOf} from "../src/game/frontier/v9/sim.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const WARM_DAYS = 30, MEND_DAYS = 120, HOLE = 0.25;

/** Command. A fresh page-like world (ledger off) with the switch set, warmed up WARM_DAYS days. */
function fresh(seed, on) { ID.v9.ledger.on = 0; ID.v9.mendUpkeep = on; const sim = iterations.v9.create(seed); sim.step(WARM_DAYS); return sim; }

/** Query. Orders of a kind that the first town with adults has today, for every good, as {good name: count}. */
function ordersOfKind(sim, kind) {
  const w = sim.world, t = w.towns.find(x => x.alive), list = w.living.filter(n => n.alive && n.town === t.id), pools = poolsOf(w, list), ctx = {list}, out = {};
  for (let g = 0; g < GOODS.length; g++) for (const o of ordersFor(w, t, list, pools, g, ctx)) if (o.kind === kind) out[GOODS[g]] = (out[GOODS[g]] || 0) + 1;
  return out;
}

ID.v9.mendUpkeep = 0;
check(upkeepOf("stone") === 0.02 && upkeepOf("plank") === 0.04 && upkeepOf("tools") === 0.02 && upkeepOf("paper") === 0.01, "off: upkeepOf is HOUSEHOLD_UPKEEP");
ID.v9.mendUpkeep = 1;
check(upkeepOf("stone") === 0 && upkeepOf("plank") === 0 && upkeepOf("tools") === 0 && upkeepOf("paper") === 0.01 && upkeepOf("wood") === 0, "on: only paper upkeep stays");
ID.v9.mendUpkeep = 0;

const off = ordersOfKind(fresh("t-mend-orders", 0), "upkeep"), offComfort = ordersOfKind(fresh("t-mend-orders", 0), "comfort");
check(off.stone > 0 && off.plank > 0 && off.tools > 0, "off: households order stone, plank and tools as upkeep (" + JSON.stringify(off) + ")");
check(Object.keys(offComfort).length > 0, "off: households order comforts (" + JSON.stringify(offComfort) + ")");
const sim = fresh("t-mend-orders", 1), onUp = ordersOfKind(sim, "upkeep"), onComfort = ordersOfKind(sim, "comfort");
check(!onUp.stone && !onUp.plank && !onUp.tools && onUp.paper > 0, "on: no stone, plank or tools upkeep, paper stays (" + JSON.stringify(onUp) + ")");
check(Object.keys(onComfort).length === 0, "on: no comfort orders");

/** Command. House 0's hole of HOLE in a town where someone lives in it; step until the mend is done. Returns what the crew was. */
function hole(on) {
  const s = fresh("t-mend-hole", on), w = s.world, t = w.towns.find(x => x.alive && x.houses >= 2);
  const home = w.living.find(n => n.alive && n.town === t.id && n.home === 0), id = t.built.filter(b => b.kind === "house" && !b.ruined)[0].id;
  check(!!home, "on=" + on + ": someone lives in house 0");
  s.command({kind: "damage_building", town: t.id, id, lost: HOLE});
  const p = () => t.projects.find(q => q.mend === id), flag = p().household === true;
  for (const g in p().need) p().need[g] = 0; // the blocks are to hand (this tiny world has no stone market yet): the test is about who does the work
  p().ready = true; const proj = p();
  const crew = new Set(); let days = 0;
  while (p() && days < MEND_DAYS) { s.step(1); days++; }
  for (const k in proj.crew) crew.add(+k); // the finished project object keeps its crew
  if (p()) console.log("     on=" + on + " project left: ready " + p().ready + ", done " + p().done + "/" + p().labor + ", need " + JSON.stringify(p().need));
  return {flag, days, done: !p(), crew: [...crew].map(k => w.npcs[k]), damage: t.built.find(b => b.id === id).damage, member: id};
}
const holeOff = hole(0), holeOn = hole(1);
check(!holeOff.flag, "off: the hole's project is the town's (no household flag)");
check(holeOn.flag, "on: the hole's project is the household's");
check(holeOn.done && holeOn.damage === 0, "on: the household mended the hole (" + holeOn.days + " days)");
check(holeOn.crew.length > 0 && holeOn.crew.every(n => n.head === holeOn.crew[0].head), "on: the crew is one household (" + holeOn.crew.length + " crew)");
check(!holeOff.done && holeOff.crew.length === 0, "off: nobody of the household mends it (this world has no builder in town; the old path waits for one)");
ID.v9.mendUpkeep = 0;
console.log(failed ? failed + " FAILED" : "all mendUpkeep checks passed");
process.exit(failed ? 1 : 0);
