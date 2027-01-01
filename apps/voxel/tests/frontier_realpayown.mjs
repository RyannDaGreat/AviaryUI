// econ33 A2 realPayOwn (theory37 row T36-7; the switch is not approved by the owner). On top of realPay: a maker's own household use is valued at the realized price, and with no deal in the window at the last window's average price (realpay.js ownUsePrice).
// Run: node tests/frontier_realpayown.mjs      (RPO_MODE=off runs the behaviour half with the switch off: it must FAIL there, on behaviour)
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {applySwitches, J, G, JOB, JOBS, WORK_AGE} from "../src/game/frontier/v9/data.js";
import {payWeight} from "../src/game/frontier/v9/mind.js";
import {ageOf} from "../src/game/frontier/v9/world.js";
import {ownUsePrice, realPrice} from "../src/game/frontier/v9/realpay.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- pure helper (the doc examples)
check(same(ownUsePrice({real: {day: 4, u: [200], c: [6], last: [3]}}, 0, 5), {price: 3, basis: "realized", age: 1}), "a deal in the window: the realized price");
check(same(ownUsePrice({real: {day: 9, u: [100], c: [3], last: [3]}}, 0, 5), {price: 3, basis: "stale", age: 6}), "no deal for 6 days: the last window's price, named stale, age 6");
check(same(ownUsePrice({}, 0, 5), {price: 0, basis: "none", age: null}), "never traded: price 0, named none");
check(realPrice({real: {day: 9, u: [100], c: [3], last: [3]}}, 0, 5) === 0, "realPrice itself still says 0 there (the old rule)");

// ---- behaviour in the sim: a maker who sold 0 coin on a day his good traded nowhere in the window, whose household kept units of it, books positive pay
const ON = process.env.RPO_MODE !== "off", DAYS = 240, EPS = 1e-6, WINDOW = Math.round(1 / 0.2); // the jobPay moving average (sim.js EMA 0.2)
const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
applySwitches(switchSpecOf("v9", settings) + ",ledger=1,estateChain=1,leaveTakeBack=1,roundDeal=1,coinLand=1,noOutsidePurse=1,mendUpkeep=1,realPay=1,realPayOwn=" + (ON ? 1 : 0));
const sim = createDemoSim("v9", "frontier-1", undefined, settings), w = sim.world;
let seen = 0, positive = 0;
const byJob = {};
for (let d = 0; d < DAYS; d++) {
  const before = new Map();
  for (const n of w.living) if (n.alive && !n.naive && n.job !== J.idle && JOB[JOBS[n.job]].out && ageOf(w, n) >= WORK_AGE[0]) {
    const g = G[JOB[JOBS[n.job]].out], t = w.towns[n.town];
    before.set(n, {job: n.job, bp: n.bp[n.job], g, noTrade: realPrice(t, g, WINDOW) === 0});
  }
  sim.step(1);
  for (const [n, b] of before) {
    if (n.job !== b.job || !n.alive || n.timeShare === 0 || n.inc !== 0) continue;
    const implied = b.bp + (n.bp[b.job] - b.bp) / payWeight(b.job);
    if (b.noTrade && realPrice(w.towns[n.town], b.g, WINDOW) === 0) { seen++; if (implied > EPS) { positive++; byJob[JOBS[b.job]] = (byJob[JOBS[b.job]] ?? 0) + 1; } }
  }
}
console.log("makers with 0 coin sold and no deal in the window: " + seen + " maker-days, positive pay on " + positive + " " + JSON.stringify(byJob) + "; own units by price basis (centi) " + JSON.stringify(w.ownUse ?? null));
check(seen > 0, "the run has makers who sold nothing in a dead market");
check(positive > 0, "a maker who sold 0 but whose household kept his output books > 0 at the last realized price");
check(ON ? (w.ownUse?.stale ?? 0) > 0 : w.ownUse === undefined, ON ? "stale-priced own use happened and is counted" : "off: nothing counted");
process.exit(failed ? 1 : 0);
