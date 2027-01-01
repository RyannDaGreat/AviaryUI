// A world whose town plan is not the plan the land was built from (the sim's defaults changed, the plan was not baked again) puts bodies where nothing was built. The page must say so, once, loudly, and count it.
// Checks: planStaleness counts the lots in only one plan; FrontierRuntime.tellStalePlan sets `planStale`, logs one console error and one "stale_plan" town-log event for a stale plan, nothing for a fresh one, and does not throw.
// Run: node tests/frontier_planstale.mjs   Exit code 1 on a failure.
import {planStaleness, staleWords} from "../src/game/frontier/world/planstale.js";
import {FrontierRuntime} from "../src/game/frontier/world/runtime.js";

const lot = (kind, x0) => ({kind, x0, z0: 0, x1: x0 + 3, z1: 3});
const town = (id, ...lots) => ({id, lots});
const fresh = {towns: [town(0, lot("house", 0), lot("inn", 10)), town(1, lot("house", 50))]};
const stale = {towns: [town(0, lot("house", 0), lot("inn", 11)), town(1, lot("house", 50), lot("farm", 60))]};
let failures = 0;
const check = (name, ok, detail = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${name} ${detail}`); };

const same = planStaleness(fresh, fresh);
check("identical plans: 0 differ", same.differ === 0 && same.total === 3, JSON.stringify(same));
check("identical plans: no words", staleWords(same) === null);
const diff = planStaleness(fresh, stale);
check("moved inn and new farm: 3 of 5 differ", diff.differ === 3 && diff.total === 5, JSON.stringify(diff));
check("words name the counts", staleWords(diff) === "this world's town plan is stale: 3 of 5 lots differ; re-bake needed", staleWords(diff));
check("a town missing from the baked plan: all its lots differ", planStaleness({towns: []}, fresh).differ === 3);

const errors = [], realError = console.error;
console.error = (...a) => errors.push(a.join(" "));
const warned = []; // the runtime also warns on the screen (hud.warn, 752834d96): a recording hud stands in for the page's
const run = (base, plan) => { const rt = {base, plan, state: {snap: {day: 7}}, events: [], hud: {warn: w => warned.push(w)}}; FrontierRuntime.prototype.tellStalePlan.call(rt); return rt; };
let rtStale, rtFresh;
try { rtStale = run(fresh, stale); rtFresh = run(fresh, fresh); } finally { console.error = realError; }
check("stale runtime: planStale counted", rtStale.planStale.differ === 3 && rtStale.planStale.total === 5);
check("stale runtime: one console error", errors.length === 1 && errors[0].includes("plan is stale: 3 of 5"), errors.join("|"));
check("stale runtime: one town-log line", rtStale.events.length === 1 && rtStale.events[0].kind === "stale_plan" && rtStale.events[0].text.includes("re-bake needed") && rtStale.events[0].day === 7);
check("stale runtime: one screen warning, the same words", warned.length === 1 && warned[0] === rtStale.events[0].text, warned.join("|"));
check("fresh runtime: counted 0, no log line, no error, no screen warning", rtFresh.planStale.differ === 0 && rtFresh.events.length === 0 && errors.length === 1 && warned.length === 1);
console.log(failures ? `FAIL: ${failures} checks` : "PASS");
process.exit(failures ? 1 : 0);
