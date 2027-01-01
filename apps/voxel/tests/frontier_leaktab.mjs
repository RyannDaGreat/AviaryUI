// econ23: a tab above one coin (carry) with a budget of one coin and a unit too dear to buy must stay whole when nothing is bought. Before the fix fill() cut the tab by the coin
// it never paid, and the bills audit threw "leak 1" (world frontier-2, page build + estateChain, leaveTakeBack, roundDeal, noOutsidePurse, day 938). Run: node tests/frontier_leaktab.mjs (about a minute)
import {createDemoSim, demoSettingsOf, setBodySettings, switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {applySwitches} from "../src/game/frontier/v9/data.js";
import {billsAudit} from "../src/game/frontier/v9/economy.js";

const SEED = "frontier-2", DAYS = 940, SWITCHES = ["provisionsBuy", "roundTrip", "tripMeals", "estateChain", "leaveTakeBack", "roundDeal", "noOutsidePurse"], LEAK_TOLERANCE = 1e-6;
const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
applySwitches(switchSpecOf("v9", settings) + "," + SWITCHES.map(k => k + "=1").join(","));
const sim = createDemoSim("v9", SEED, undefined, settings);
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
let threw = null;
try { sim.step(DAYS); } catch (e) { threw = e.message; }
check(threw === null, "no throw over " + DAYS + " days (" + (threw ?? "ok") + ")");
check(Math.abs(billsAudit(sim.world).leak) < LEAK_TOLERANCE * Math.max(1, billsAudit(sim.world).deals), "bills audit leak is 0");
console.log(failed ? failed + " FAILED" : "all leaktab checks passed");
process.exit(failed ? 1 : 0);
