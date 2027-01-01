// A duty whose walk was dropped because the body found no way to its spot is not offered again for that spot at once (day/emergent.js offerDuties, run.js refusedPlace).
// Before: the day offered it again the very next frame, the walk was dropped again, 1339 times in 3 days (RIG town 2, miner Wren Wright: 4830 go trips, 0 h of work, the stall spot had no place to stand).
// Run: node tests/frontier_dutyrefused.mjs
import {newRun, stepRun, currentOf} from "../src/game/frontier/world/day/run.js";
import {EmergentDays} from "../src/game/frontier/world/day/emergent.js";
import {collapseWork} from "../src/game/frontier/world/day/tasks.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); return ok; };
const DAY_SECONDS = 720, WALK_HOME = 10, RETRY_AFTER = 31; // a second past the duty's retry (30 s, emergent.js DUTY_RETRY_SECONDS)
const task = (id, kind, leg, doing, extra = {}) => ({id, kind, leg, deadline: 10 * (leg + 1), place: {doing, ...extra}});
const person = {bar: {hunger: 15, saturation: 0}}, still = {interrupt: null};
const em = new EmergentDays(null); let spot = [3, 3];
em.av = {g: {ages: {daySeconds: DAY_SECONDS}}, rt: {packsOn: false}}; em.homeWalkSeconds = () => WALK_HOME;
em.addDuty({id: "sell", wants: () => ({doing: "is selling at the stall", spot}), stops: () => null});
const tasks = collapseWork([task("w:go", "go", 1, "works"), task("w:work", "work", 1, "works"), task("s:go", "go", 5, "is eating", {meal: true}), task("s:eat", "eat", 5, "is eating", {meal: true})].map(t => ({...t, deadline: 360, total: t.kind === "eat" ? 10 : Infinity})), DAY_SECONDS);
const run = newRun({id: 1, k: 0, tasks, now: 100, delay: 0}), ids = () => run.tasks.slice(run.i).map(t => t.id).join();
stepRun(run, 1, {arrived: true}); // at the work
check(em.offerDuties(person, run, still) && currentOf(run).id === "sell:go", "the duty is offered at first");
stepRun(run, 1, {blocked: true, final: true}); // the body searched the whole window: no place to stand at the stall spot
check(run.outcome.dropped.some(d => d.kind === "sell:go" && /no place to stand/.test(d.why)), "the walk to the stall spot was dropped: no place to stand");
check(ids().startsWith("w:work") && em.offerDuties(person, run, still) === false && ids().startsWith("w:work"), "the same duty for the same spot is not offered again at once: the day goes on with the work");
spot = [4, 3];
check(em.offerDuties(person, run, still) === true && currentOf(run).id === "sell:go", "a duty for another spot is offered at once (something changed)");
stepRun(run, 1, {blocked: true, final: true});
spot = [3, 3]; stepRun(run, RETRY_AFTER, {arrived: false, windDone: true}); // the work goes on; the retry is due
check(em.offerDuties(person, run, still) === true && currentOf(run).id === "sell:go", "after the retry the duty is offered again for the old spot");
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
